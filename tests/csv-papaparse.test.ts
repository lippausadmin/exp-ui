import Papa from "papaparse";
import { describe, expect, it } from "vitest";

import { type CsvRow, parseCsv, toCsv } from "@/lib/csv";

// Comparação automática com o papaparse (que o csv.ts do Leader usava), com as
// mesmas opções de antes. Vale para arquivos válidos: nos inválidos as mensagens
// agora são em português e a linha segue a numeração da prévia.

function papaParse(text: string, delimiter: string) {
  const result = Papa.parse<CsvRow>(text.replace(/^\uFEFF/, ""), {
    header: true,
    delimiter,
    skipEmptyLines: "greedy",
    transformHeader: (header) => header.trim(),
  });
  return {
    header: result.meta.fields ?? [],
    rows: result.data,
    errors: result.errors,
  };
}

function papaUnparse(header: readonly string[], rows: readonly CsvRow[]) {
  return Papa.unparse(
    {
      fields: [...header],
      data: rows.map((row) => header.map((key) => row[key] ?? "")),
    },
    { delimiter: ",", newline: "\r\n" },
  );
}

// Gerador determinístico (mulberry32), para a falha ser reproduzível.
function random(seed: number) {
  let state = seed;
  return () => {
    state |= 0;
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const PIECES = [
  "a",
  "Z",
  "7",
  "Ávila",
  "ção",
  " ",
  ",",
  ";",
  '"',
  "'",
  "\t",
  "-",
  "=1+2",
  "\u00a0",
];

function makeCase(seed: number) {
  const next = random(seed);
  const pick = <T>(items: readonly T[]) =>
    items[Math.floor(next() * items.length)];
  const newline = pick(["\r\n", "\n", "\r"]);
  const delimiter = pick([",", ";"]);
  const columns = 1 + Math.floor(next() * 5);
  const header = Array.from(
    { length: columns },
    (_, index) => pick(["", " ", "  "]) + `col_${index}` + pick(["", " "]),
  );
  const value = () => {
    const size = Math.floor(next() * 4);
    let text = Array.from({ length: size }, () => pick(PIECES)).join("");
    if (next() < 0.1) text += newline === "\r" ? "\r" : "\n";
    return text;
  };
  const rows = Array.from({ length: Math.floor(next() * 6) }, () =>
    header.map(() => value()),
  );
  const quote = (text: string) => {
    const mustQuote =
      text.includes(delimiter) || /["\r\n]/.test(text) || text.startsWith('"');
    return mustQuote || next() < 0.2 ? `"${text.replaceAll('"', '""')}"` : text;
  };
  const lines = [header, ...rows].map((fields) =>
    fields.map(quote).join(delimiter),
  );
  if (next() < 0.3) lines.splice(1 + Math.floor(next() * lines.length), 0, "");
  let text = lines.join(newline);
  if (next() < 0.5) text += newline;
  if (next() < 0.3) text = "\uFEFF" + text;

  return { text, delimiter, header };
}

describe("comparação com o papaparse", () => {
  it("lê igual em arquivos válidos gerados ao acaso", () => {
    let compared = 0;
    for (let seed = 1; seed <= 3000; seed += 1) {
      const { text, delimiter } = makeCase(seed);
      const expected = papaParse(text, delimiter);
      // Só arquivos que o papaparse aceita sem erro.
      if (expected.errors.length > 0) continue;
      const received = parseCsv(text, { delimiter: delimiter as "," | ";" });

      expect(received, `seed ${seed}: ${JSON.stringify(text)}`).toEqual({
        header: expected.header,
        rows: expected.rows,
        errors: [],
      });
      compared += 1;
    }
    expect(compared).toBeGreaterThan(2000);
  });

  it("'auto' lê igual ao papaparse com o separador do arquivo", () => {
    for (let seed = 5001; seed <= 6000; seed += 1) {
      const { text, delimiter, header } = makeCase(seed);
      if (header.length < 2) continue;
      const expected = papaParse(text, delimiter);
      if (expected.errors.length > 0) continue;

      expect(parseCsv(text, { delimiter: "auto" }), `seed ${seed}`).toEqual({
        header: expected.header,
        rows: expected.rows,
        errors: [],
      });
    }
  });

  it("gera igual ao Papa.unparse", () => {
    for (let seed = 9001; seed <= 11000; seed += 1) {
      const { text, delimiter } = makeCase(seed);
      const parsed = papaParse(text, delimiter);
      if (parsed.errors.length > 0) continue;
      const header = [...new Set(parsed.header)];

      expect(toCsv(header, parsed.rows), `seed ${seed}`).toBe(
        papaUnparse(header, parsed.rows),
      );
    }
  });

  it("acusa erro nos mesmos arquivos em que o papaparse acusa", () => {
    const broken = [
      "a,b\n1",
      "a,b\n1,2,3",
      'a,b\n1,"2',
      'a,b\n"1"x,2',
      'a\n"x"y\n',
    ];
    for (const text of broken) {
      expect(papaParse(text, ",").errors.length, text).toBeGreaterThan(0);
      expect(parseCsv(text).errors.length, text).toBeGreaterThan(0);
    }
  });
});
