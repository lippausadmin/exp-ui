import { describe, expect, it } from "vitest";

import { parseCsv, toCsv } from "@/lib/csv";

// Os três primeiros casos vêm de tests/hooks/csv.test.ts do Leader.
describe("csv", () => {
  it("gera o CSV no layout com vírgula e aspas quando precisa", () => {
    expect(
      toCsv(
        ["cod_ativo", "nome"],
        [
          { cod_ativo: "1", nome: "MESA, GRANDE" },
          { cod_ativo: "", nome: "NOVO" },
        ],
      ),
    ).toBe('cod_ativo,nome\r\n1,"MESA, GRANDE"\r\n,NOVO');
  });

  it("lê de volta o que gerou, com BOM e linhas vazias", () => {
    const text = `\uFEFF${toCsv(["cod_ativo", "nome"], [{ cod_ativo: "1", nome: "Ávila, A" }])}\r\n\r\n`;

    expect(parseCsv(text)).toEqual({
      header: ["cod_ativo", "nome"],
      rows: [{ cod_ativo: "1", nome: "Ávila, A" }],
      errors: [],
    });
  });

  it("tira os espaços dos nomes das colunas", () => {
    expect(parseCsv(" nome , seq_ativo\nA,1").header).toEqual([
      "nome",
      "seq_ativo",
    ]);
  });

  it("aspas, aspas dobradas e quebra de linha dentro do campo", () => {
    const rows = [{ nome: 'Disse "oi"', obs: "linha 1\nlinha 2", x: " a " }];
    const text = toCsv(["nome", "obs", "x"], rows);

    expect(text).toBe('nome,obs,x\r\n"Disse ""oi""","linha 1\nlinha 2"," a "');
    expect(parseCsv(text).rows).toEqual(rows);
  });

  it("aceita CRLF, LF e CR como fim de linha", () => {
    for (const newline of ["\r\n", "\n", "\r"]) {
      expect(parseCsv(["a,b", "1,2", "3,4"].join(newline)).rows).toEqual([
        { a: "1", b: "2" },
        { a: "3", b: "4" },
      ]);
    }
  });

  it("ignora linhas só com separadores ou espaços", () => {
    expect(parseCsv("a,b\n,\n 1,2\n  \n").rows).toEqual([{ a: " 1", b: "2" }]);
  });

  it("valor vazio e campo entre aspas vazio", () => {
    expect(parseCsv('a,b,c\n"",,x').rows).toEqual([{ a: "", b: "", c: "x" }]);
  });

  it("aspas no meio de um campo sem aspas ficam como estão", () => {
    expect(parseCsv('a,b\n12" tela,2').rows).toEqual([
      { a: '12" tela', b: "2" },
    ]);
  });

  it("renomeia colunas repetidas como o papaparse", () => {
    expect(parseCsv("a,a,a\n1,2,3").header).toEqual(["a", "a_1", "a_2"]);
    expect(parseCsv("a,b,a,b\n1,2,3,4").rows).toEqual([
      { a: "1", b: "2", a_1: "3", b_1: "4" },
    ]);
  });

  it("arquivo vazio", () => {
    expect(parseCsv("")).toEqual({ header: [], rows: [], errors: [] });
    expect(parseCsv("\uFEFF\r\n")).toEqual({
      header: [],
      rows: [],
      errors: [],
    });
  });

  it("só o cabeçalho", () => {
    expect(parseCsv("a,b\r\n")).toEqual({
      header: ["a", "b"],
      rows: [],
      errors: [],
    });
  });

  describe("erros, com a linha como na prévia", () => {
    it("colunas a menos ou a mais", () => {
      expect(parseCsv("a,b\n1,2\n\n3\n4,5,6").errors).toEqual([
        "Linha 3: esperava 2 colunas e encontrou 1.",
        "Linha 4: esperava 2 colunas e encontrou 3.",
      ]);
    });

    it("aspas sem fechar", () => {
      expect(parseCsv('a,b\n1,2\n3,"abc\n5,6').errors).toEqual([
        "Linha 3: aspas abertas e não fechadas.",
      ]);
    });

    it("texto depois das aspas que fecham o campo", () => {
      expect(parseCsv('a,b\n"1"x,2').errors).toEqual([
        "Linha 2: texto depois das aspas que fecham o campo.",
      ]);
    });

    it("espaços entre as aspas e o separador são aceitos", () => {
      expect(parseCsv('a,b\n"1"  ,2').errors).toEqual([]);
      expect(parseCsv('a,b\n"1"  ,2').rows).toEqual([{ a: "1", b: "2" }]);
    });
  });

  describe("separador", () => {
    it("padrão vírgula: arquivo com ; vira uma coluna só", () => {
      expect(parseCsv("a;b\n1;2").header).toEqual(["a;b"]);
    });

    it("ponto e vírgula explícito", () => {
      expect(parseCsv('a;b\n"1;5";2,5', { delimiter: ";" }).rows).toEqual([
        { a: "1;5", b: "2,5" },
      ]);
    });

    it("auto escolhe pelo cabeçalho", () => {
      expect(parseCsv("a;b;c\n1,5;2;3", { delimiter: "auto" })).toEqual({
        header: ["a", "b", "c"],
        rows: [{ a: "1,5", b: "2", c: "3" }],
        errors: [],
      });
      expect(
        parseCsv("\uFEFF\n\na,b\n1;5,2", { delimiter: "auto" }).rows,
      ).toEqual([{ a: "1;5", b: "2" }]);
      expect(parseCsv('"x;y",b\n1,2', { delimiter: "auto" }).header).toEqual([
        "x;y",
        "b",
      ]);
    });
  });
});

describe("toCsv sem linhas", () => {
  it("só o cabeçalho, com CRLF no fim (como o Papa.unparse)", () => {
    expect(toCsv(["a", "b"], [])).toBe("a,b\r\n");
    expect(toCsv([], [])).toBe("");
  });
});
