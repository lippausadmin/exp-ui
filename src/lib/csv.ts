// CSV da importação e exportação das telas de cadastro (sem dependências).
//
// Leitura: cabeçalho na primeira linha não vazia (nomes sem espaços nas pontas),
// campos entre aspas com "" para aspas, quebra de linha CRLF, LF ou CR (também
// dentro de aspas), BOM ignorado e linhas vazias ignoradas. Geração: vírgula,
// aspas só quando o valor precisa, linhas separadas por CRLF e BOM no download
// para o Excel abrir em UTF-8. Para arquivos válidos, o resultado é o mesmo do
// papaparse com { header: true, skipEmptyLines: 'greedy' } (ver tests/csv-papaparse).

export type CsvRow = Record<string, string>;

export type CsvDelimiter = "," | ";";

/** `'auto'` escolhe `,` ou `;` pelo que aparece mais no cabeçalho. */
export type CsvDelimiterOption = CsvDelimiter | "auto";

export type ParseCsvOptions = {
  /** Padrão: `CSV_DELIMITER` (vírgula). */
  delimiter?: CsvDelimiterOption;
};

export const CSV_DELIMITER: CsvDelimiter = ",";

const BOM = "\uFEFF";
const QUOTE = '"';

function formatField(value: unknown, delimiter: string) {
  const text = String(value ?? "").replaceAll(QUOTE, '""');
  const needsQuotes =
    text.includes(delimiter) ||
    /["\r\n\uFEFF]/.test(text) ||
    text.startsWith(" ") ||
    text.endsWith(" ");

  return needsQuotes ? `${QUOTE}${text}${QUOTE}` : text;
}

export function toCsv(header: readonly string[], rows: readonly CsvRow[]) {
  if (header.length === 0) return "";

  const lines = [
    header.map((column) => formatField(column, CSV_DELIMITER)),
    ...rows.map((row) =>
      header.map((column) => formatField(row[column], CSV_DELIMITER)),
    ),
  ].map((fields) => fields.join(CSV_DELIMITER));

  // Como o Papa.unparse: sem linhas de dados, o cabeçalho termina com CRLF.
  return rows.length === 0 ? `${lines[0]}\r\n` : lines.join("\r\n");
}

type RawRow = { fields: string[] };
type QuoteIssue = { row: number; message: string };

function isLineBreak(char: string | undefined) {
  return char === "\r" || char === "\n";
}

function tokenize(text: string, delimiter: string) {
  const rows: RawRow[] = [];
  const issues: QuoteIssue[] = [];
  let fields: string[] = [];
  let field = "";
  let atFieldStart = true;
  let index = 0;

  const endField = () => {
    fields.push(field);
    field = "";
    atFieldStart = true;
  };
  const endRow = () => {
    endField();
    rows.push({ fields });
    fields = [];
  };

  while (index < text.length) {
    const char = text[index];

    if (atFieldStart && char === QUOTE) {
      const row = rows.length;
      let closed = false;
      index += 1;
      while (index < text.length) {
        if (text[index] === QUOTE) {
          if (text[index + 1] === QUOTE) {
            field += QUOTE;
            index += 2;
            continue;
          }
          closed = true;
          index += 1;
          break;
        }
        field += text[index];
        index += 1;
      }
      atFieldStart = false;
      if (!closed) {
        issues.push({ row, message: "aspas abertas e não fechadas." });
        break;
      }

      let after = index;
      while (text[after] === " " || text[after] === "\t") after += 1;
      if (
        after >= text.length ||
        text[after] === delimiter ||
        isLineBreak(text[after])
      ) {
        index = after;
      } else {
        issues.push({
          row,
          message: "texto depois das aspas que fecham o campo.",
        });
      }
      continue;
    }

    if (char === delimiter) {
      endField();
      index += 1;
      continue;
    }

    if (isLineBreak(char)) {
      endRow();
      index += char === "\r" && text[index + 1] === "\n" ? 2 : 1;
      continue;
    }

    field += char;
    atFieldStart = false;
    index += 1;
  }

  if (fields.length > 0 || field !== "" || !atFieldStart) endRow();

  return { rows, issues };
}

function isBlank(fields: readonly string[]) {
  return fields.join("").trim() === "";
}

/** Mesmo critério do papaparse: `nome`, `nome_1`, `nome_2`... */
function uniqueHeader(names: readonly string[]) {
  const counts = new Map<string, number>();
  const used = new Set<string>();

  return names.map((name) => {
    const count = counts.get(name) ?? 0;
    counts.set(name, count + 1);
    let unique = count > 0 ? `${name}_${count}` : name;
    while (used.has(unique)) unique = `${unique}_${count}`;
    used.add(unique);
    return unique;
  });
}

function detectDelimiter(text: string): CsvDelimiter {
  let commas = 0;
  let semicolons = 0;
  let inQuotes = false;
  let seen = false;

  for (const char of text) {
    if (char === QUOTE) inQuotes = !inQuotes;
    if (inQuotes) continue;
    if (isLineBreak(char)) {
      if (seen) break;
      continue;
    }
    if (char.trim() !== "") seen = true;
    if (char === ",") commas += 1;
    if (char === ";") semicolons += 1;
  }

  return semicolons > commas ? ";" : ",";
}

export function parseCsv(text: string, options: ParseCsvOptions = {}) {
  const content = text.replace(/^\uFEFF/, "");
  const option = options.delimiter ?? CSV_DELIMITER;
  const delimiter = option === "auto" ? detectDelimiter(content) : option;
  const { rows: raw, issues } = tokenize(content, delimiter);

  // Linha como o usuário vê na prévia: 1 é o cabeçalho e os dados começam em 2,
  // sem contar as linhas vazias.
  const lineOf: number[] = [];
  const kept: string[][] = [];
  raw.forEach(({ fields }) => {
    lineOf.push(kept.length + 1);
    if (!isBlank(fields)) kept.push(fields);
  });

  const errors: { line: number; message: string }[] = issues.map((issue) => ({
    line: lineOf[issue.row] ?? kept.length + 1,
    message: issue.message,
  }));

  const [headerFields, ...dataRows] = kept;
  const header = uniqueHeader((headerFields ?? []).map((name) => name.trim()));
  const rows = dataRows.map((fields, index) => {
    if (fields.length !== header.length) {
      errors.push({
        line: index + 2,
        message: `esperava ${header.length} ${header.length === 1 ? "coluna" : "colunas"} e encontrou ${fields.length}.`,
      });
    }
    const row: CsvRow = {};
    fields.slice(0, header.length).forEach((value, column) => {
      row[header[column]] = value;
    });
    return row;
  });

  return {
    header,
    rows,
    errors: errors
      .sort((a, b) => a.line - b.line)
      .map((error) => `Linha ${error.line}: ${error.message}`),
  };
}

export function downloadCsv(
  filename: string,
  header: readonly string[],
  rows: readonly CsvRow[],
) {
  const blob = new Blob([BOM + toCsv(header, rows)], {
    type: "text/csv;charset=utf-8",
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
