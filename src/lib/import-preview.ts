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

export type ImportDecision = {
  canApply: boolean;
  /** Texto do botão principal. */
  label: string;
  /** Aviso acima da prévia; sem erro no arquivo, não há aviso. */
  notice?: string;
};

/**
 * O que a gaveta permite fazer com a prévia. Sem `allowPartial`, qualquer erro
 * bloqueia o arquivo inteiro; com ela, as linhas com erro só ficam de fora.
 * `fileError` sempre bloqueia.
 */
export function decideImport(
  { lines, fileError }: ImportPreview,
  allowPartial = false,
): ImportDecision {
  const counts = countImportLines(lines);
  const toWrite = counts.nova + counts.altera;
  const importLabel = `Importar ${toWrite.toLocaleString("pt-BR")}`;
  const nothingLabel = "Nada a importar";

  if (fileError || (counts.erro > 0 && !allowPartial)) {
    return {
      canApply: false,
      label: "Corrija os erros para importar",
      notice:
        fileError ??
        "Nada será importado enquanto houver erro. Corrija as linhas e escolha o arquivo de novo.",
    };
  }
  if (counts.erro === 0) {
    return toWrite === 0
      ? { canApply: false, label: nothingLabel }
      : { canApply: true, label: importLabel };
  }
  if (toWrite === 0) {
    return {
      canApply: false,
      label: nothingLabel,
      notice:
        "Nenhuma linha a importar. Corrija as linhas com erro e escolha o arquivo de novo.",
    };
  }

  return {
    canApply: true,
    label: importLabel,
    notice:
      counts.erro === 1
        ? "1 linha com erro não será importada."
        : `${counts.erro.toLocaleString("pt-BR")} linhas com erro não serão importadas.`,
  };
}

/** Aviso depois de importar em parte. */
export function describeNotImported(count: number) {
  return count === 1
    ? "1 linha não foi importada."
    : `${count.toLocaleString("pt-BR")} linhas não foram importadas.`;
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
