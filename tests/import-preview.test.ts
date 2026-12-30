import { describe, expect, it } from "vitest";

import {
  buildErrorRows,
  countImportLines,
  decideImport,
  describeChanges,
  describeNotImported,
  type ImportPreviewLine,
  summarizeImport,
} from "@/lib/import-preview";

// Vem de tests/components/shared/list-components.test.ts do Leader.
describe("prévia da importação", () => {
  const lines: ImportPreviewLine[] = [
    {
      line: 2,
      status: "nova",
      record: "A",
      outcome: "Cria",
      raw: { nome: "A" },
    },
    {
      line: 3,
      status: "erro",
      record: "B",
      outcome: "Nome: obrigatório",
      raw: { nome: "" },
    },
    {
      line: 4,
      status: "igual",
      record: "C",
      outcome: "Já está assim",
      raw: { nome: "C" },
    },
  ];

  it("conta por situação", () => {
    expect(countImportLines(lines)).toEqual({
      nova: 1,
      altera: 0,
      igual: 1,
      erro: 1,
    });
  });

  it("resume com os textos de sempre", () => {
    const texts = (counts: Parameters<typeof summarizeImport>[0]) =>
      summarizeImport(counts).map(({ text }) => text);

    expect(texts({ nova: 3, altera: 0, igual: 2, erro: 0 })).toEqual([
      "3 novas",
      "0 alteradas",
      "2 iguais (ignoradas)",
      "0 com erro",
    ]);
    expect(texts({ nova: 1, altera: 1, igual: 1, erro: 1 })).toEqual([
      "1 nova",
      "1 alterada",
      "1 igual (ignoradas)",
      "1 com erro",
    ]);
  });

  it("resume com os textos da tela e mantém o padrão no que faltar", () => {
    expect(
      summarizeImport(
        { nova: 1, altera: 2, igual: 0, erro: 0 },
        {
          nova: { one: "foco novo", many: "focos novos" },
          altera: { one: "foco alterado", many: "focos alterados" },
        },
      ),
    ).toEqual([
      { status: "nova", text: "1 foco novo" },
      { status: "altera", text: "2 focos alterados" },
      { status: "igual", text: "0 iguais (ignoradas)" },
      { status: "erro", text: "0 com erro" },
    ]);
  });

  it("monta o CSV das linhas com erro com a coluna motivo", () => {
    expect(buildErrorRows(["nome"], lines)).toEqual({
      header: ["nome", "motivo"],
      rows: [{ nome: "", motivo: "Nome: obrigatório" }],
    });
  });

  it("não repete a coluna motivo que já veio no arquivo", () => {
    expect(buildErrorRows(["motivo", "nome"], lines).header).toEqual([
      "nome",
      "motivo",
    ]);
  });

  it("descreve as mudanças", () => {
    expect(
      describeChanges([
        { column: "seq_ativo", from: "1", to: "7" },
        { column: "tipo_ativo", from: "", to: "G" },
      ]),
    ).toBe("Muda: seq_ativo 1 → 7; tipo_ativo (vazio) → G");
  });
});

describe("o que a gaveta permite importar", () => {
  const line = (status: ImportPreviewLine["status"]): ImportPreviewLine => ({
    line: 2,
    status,
    record: "A",
    outcome: "",
    raw: {},
  });
  const blockedNotice =
    "Nada será importado enquanto houver erro. Corrija as linhas e escolha o arquivo de novo.";

  it("sem a opção, qualquer erro bloqueia o arquivo inteiro", () => {
    const blocked = {
      canApply: false,
      label: "Corrija os erros para importar",
      notice: blockedNotice,
    };
    expect(decideImport({ lines: [line("nova"), line("erro")] })).toEqual(
      blocked,
    );
    expect(decideImport({ lines: [line("erro")] })).toEqual(blocked);
    expect(decideImport({ lines: [line("igual"), line("erro")] })).toEqual(
      blocked,
    );
  });

  it("com a opção, importa as válidas e avisa quantas ficam de fora", () => {
    expect(
      decideImport(
        { lines: [line("nova"), line("altera"), line("erro"), line("erro")] },
        true,
      ),
    ).toEqual({
      canApply: true,
      label: "Importar 2",
      notice: "2 linhas com erro não serão importadas.",
    });
    expect(
      decideImport({ lines: [line("nova"), line("erro")] }, true).notice,
    ).toBe("1 linha com erro não será importada.");
  });

  it("com a opção e sem linha a gravar, não há o que importar", () => {
    const nothing = {
      canApply: false,
      label: "Nada a importar",
      notice:
        "Nenhuma linha a importar. Corrija as linhas com erro e escolha o arquivo de novo.",
    };
    expect(decideImport({ lines: [line("erro")] }, true)).toEqual(nothing);
    expect(
      decideImport({ lines: [line("igual"), line("erro")] }, true),
    ).toEqual(nothing);
  });

  it.each([false, true])(
    "sem erro nas linhas ou com erro no arquivo, a opção não muda nada (%s)",
    (allowPartial) => {
      expect(decideImport({ lines: [line("nova")] }, allowPartial)).toEqual({
        canApply: true,
        label: "Importar 1",
      });
      expect(decideImport({ lines: [line("igual")] }, allowPartial)).toEqual({
        canApply: false,
        label: "Nada a importar",
      });
      expect(
        decideImport({ lines: [], fileError: "Falta uma coluna." }, allowPartial),
      ).toEqual({
        canApply: false,
        label: "Corrija os erros para importar",
        notice: "Falta uma coluna.",
      });
    },
  );

  it("descreve as linhas não importadas", () => {
    expect(describeNotImported(1)).toBe("1 linha não foi importada.");
    expect(describeNotImported(3)).toBe("3 linhas não foram importadas.");
  });
});
