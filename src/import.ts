// Entrada `@syno/exp-ui/import`: CSV e prévia da importação, sem React, sem CSS
// e sem "use client". Pode ser importada no servidor (server actions, services).

export { CSV_DELIMITER, downloadCsv, parseCsv, toCsv } from "./lib/csv";
export type {
  CsvDelimiter,
  CsvDelimiterOption,
  CsvRow,
  ParseCsvOptions,
} from "./lib/csv";
export {
  IMPORT_FIRST_DATA_LINE,
  buildErrorRows,
  countImportLines,
  describeChanges,
  summarizeImport,
} from "./lib/import-preview";
export type {
  ImportLineStatus,
  ImportPreview,
  ImportPreviewLine,
  ImportSummaryLabels,
} from "./lib/import-preview";
