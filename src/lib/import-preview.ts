import type { CsvRow } from "./csv";

export type ImportLineStatus = "erro" | "altera" | "nova" | "igual";

export type ImportPreviewLine = {
  line: number;
  status: ImportLineStatus;
  record: string;
  outcome: string;
  raw: CsvRow;
};

export type ImportPreview = {
  lines: ImportPreviewLine[];

  fileError?: string;
};

export const IMPORT_FIRST_DATA_LINE = 2;

export function countImportLines(lines: readonly ImportPreviewLine[]) {
  const counts: Record<ImportLineStatus, number> = {
    nova: 0,
    altera: 0,
    igual: 0,
    erro: 0,
  };
  lines.forEach((line) => {
    counts[line.status] += 1;
  });

  return counts;
}

export function buildErrorRows(
  header: readonly string[],
  lines: readonly ImportPreviewLine[],
) {
  const errorHeader = [
    ...header.filter((column) => column !== "motivo"),
    "motivo",
  ];
  const rows = lines
    .filter((line) => line.status === "erro")
    .map((line) => ({ ...line.raw, motivo: line.outcome }));

  return { header: errorHeader, rows };
}

export function describeChanges(
  changes: readonly { column: string; from: string; to: string }[],
) {
  return `Muda: ${changes
    .map(
      ({ column, from, to }) =>
        `${column} ${from || "(vazio)"} → ${to || "(vazio)"}`,
    )
    .join("; ")}`;
}
