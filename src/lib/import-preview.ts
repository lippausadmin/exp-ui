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

export type ImportSummaryLabels = Partial<
  Record<ImportLineStatus, { one: string; many: string }>
>;

const defaultSummaryLabels: Required<ImportSummaryLabels> = {
  nova: { one: "nova", many: "novas" },
  altera: { one: "alterada", many: "alteradas" },
  igual: { one: "igual (ignoradas)", many: "iguais (ignoradas)" },
  erro: { one: "com erro", many: "com erro" },
};

const summaryOrder: readonly ImportLineStatus[] = [
  "nova",
  "altera",
  "igual",
  "erro",
];

/** Resumo da prévia, na ordem da gaveta: "3 novas", "0 alteradas"... */
export function summarizeImport(
  counts: Readonly<Record<ImportLineStatus, number>>,
  labels: ImportSummaryLabels = {},
) {
  return summaryOrder.map((status) => {
    const { one, many } = labels[status] ?? defaultSummaryLabels[status];
    const count = counts[status];

    return { status, text: `${count} ${count === 1 ? one : many}` };
  });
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
