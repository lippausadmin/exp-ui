import { describe, expect, it } from "vitest";

import {
  buildErrorRows,
  countImportLines,
  describeChanges,
  type ImportPreviewLine,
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
