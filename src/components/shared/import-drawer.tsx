"use client";

import { CircleAlert, createLucideIcon, Download } from "lucide-react";
import type { ChangeEvent } from "react";
import { useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  type CsvDelimiterOption,
  type CsvRow,
  downloadCsv,
  parseCsv,
} from "@/lib/csv";
import {
  buildErrorRows,
  countImportLines,
  decideImport,
  describeNotImported,
  type ImportLineStatus,
  type ImportPreview,
  type ImportPreviewLine,
  type ImportSummaryLabels,
  summarizeImport,
} from "@/lib/import-preview";
import { cn } from "@/lib/utils";

export type ImportDrawerProps = {
  open: boolean;
  onClose: () => void;
  recordLabel: string;
  template: {
    filename: string;
    header: readonly string[];
    rows: readonly CsvRow[];
  };
  errorsFilename: string;
  /** Pode ser assíncrona: enquanto não resolve, a gaveta mostra "Conferindo...". */
  buildPreview: (
    header: readonly string[],
    rows: readonly CsvRow[],
  ) => ImportPreview | Promise<ImportPreview>;
  onApply: (file: {
    header: string[];
    rows: CsvRow[];
    lines: ImportPreviewLine[];
  }) => Promise<boolean | ImportDrawerResult>;
  /** Libera a importação das linhas válidas quando há linhas com erro. Padrão: desligado, qualquer erro bloqueia o arquivo inteiro. */
  allowPartial?: boolean;
  /** Separador na leitura do arquivo. Padrão `','`; `'auto'` aceita `,` ou `;`. */
  delimiter?: CsvDelimiterOption;
  /** Textos do resumo da prévia por situação, com singular e plural (ex.: "foco novo", "focos novos"). Situação sem texto usa o padrão. */
  summaryLabels?: ImportSummaryLabels;
};

export type ImportDrawerResult = {
  /** Linhas que não foram gravadas, com o motivo em `outcome`. Com alguma, a gaveta continua aberta para mostrá-las. */
  notImported: ImportPreviewLine[];
};

type LoadedFile = {
  name: string;
  header: string[];
  rows: CsvRow[];
  /** `null` enquanto a prévia assíncrona não resolve. */
  preview: ImportPreview | null;
};

// Ícone FileUp do lucide-react 0.542 (o do 1.x mudou o canto da folha), para a
// gaveta ficar igual à que o Leader usava.
const FileUpIcon = createLucideIcon("file-up", [
  [
    "path",
    {
      d: "M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z",
      key: "1rqfz7",
    },
  ],
  ["path", { d: "M14 2v4a2 2 0 0 0 2 2h4", key: "tnqrlb" }],
  ["path", { d: "M12 12v6", key: "3ahymv" }],
  ["path", { d: "m15 15-3-3-3 3", key: "15xj92" }],
]);

// Cores em hex (as da paleta do Tailwind 3), que o Tailwind 4 gera em oklch
// com um tom um pouco diferente.
const statusStyles: Record<
  ImportLineStatus,
  { label: string; className: string }
> = {
  erro: { label: "erro", className: "bg-[#fee2e2] text-[#b91c1c]" },
  altera: { label: "altera", className: "bg-[#fef3c7] text-[#92400e]" },
  nova: { label: "nova", className: "bg-[#d1fae5] text-[#047857]" },
  igual: { label: "igual", className: "bg-[#F1F5F9] text-[#64748B]" },
};

// A animação de entrada e saída pela direita fica em index.css
// (.exp-import-drawer), sem depender do plugin de animação do projeto.
const drawerClassName = cn(
  "exp-import-drawer",
  "left-auto right-0 top-0 h-dvh max-h-dvh w-full max-w-[760px] translate-x-0 translate-y-0",
  "flex flex-col gap-4 overflow-hidden rounded-none p-6 sm:rounded-none",
);

function previewFailure(error: unknown): ImportPreview {
  const detail =
    error instanceof Error && error.message ? error.message : "Tente de novo.";

  return {
    lines: [],
    fileError: `Não foi possível conferir o arquivo. ${detail}`,
  };
}

function isPromiseLike<T>(value: T | PromiseLike<T>): value is PromiseLike<T> {
  return (
    typeof (value as PromiseLike<T> | null | undefined)?.then === "function"
  );
}

export function ImportDrawer({
  open,
  onClose,
  recordLabel,
  template,
  errorsFilename,
  buildPreview,
  onApply,
  delimiter,
  summaryLabels,
  allowPartial = false,
}: ImportDrawerProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<LoadedFile | null>(null);
  const [notImported, setNotImported] = useState<ImportPreviewLine[] | null>(
    null,
  );
  const [applying, setApplying] = useState(false);
  const applyingRef = useRef(false);
  // Cada arquivo escolhido (ou o fechamento) invalida a leitura anterior, para
  // uma prévia que demora não sobrescrever a do arquivo mais novo.
  const requestRef = useRef(0);

  const checking = file !== null && file.preview === null;
  const readLines = file?.preview?.lines ?? [];
  const lines = notImported ?? readLines;
  const counts = countImportLines(lines);
  const fileError = file?.preview?.fileError;
  const decision = decideImport({ lines, fileError }, allowPartial);
  const notice = notImported
    ? describeNotImported(notImported.length)
    : decision.notice;

  async function handleFile(event: ChangeEvent<HTMLInputElement>) {
    const chosen = event.target.files?.[0];
    event.target.value = "";
    if (!chosen) return;

    setNotImported(null);
    requestRef.current += 1;
    const request = requestRef.current;
    const isCurrent = () => request === requestRef.current;

    const text = await chosen.text();
    if (!isCurrent()) return;

    const parsed = parseCsv(text, { delimiter });
    const loaded = {
      name: chosen.name,
      header: parsed.header,
      rows: parsed.rows,
    };

    if (parsed.errors.length > 0) {
      setFile({
        ...loaded,
        preview: {
          lines: [],
          fileError: `Não foi possível ler o arquivo. ${parsed.errors[0]}`,
        },
      });
      return;
    }
    if (parsed.rows.length === 0) {
      setFile({
        ...loaded,
        preview: {
          lines: [],
          fileError: "O arquivo não tem linhas para importar.",
        },
      });
      return;
    }

    let result: ImportPreview | Promise<ImportPreview>;
    try {
      result = buildPreview(parsed.header, parsed.rows);
    } catch (error) {
      setFile({ ...loaded, preview: previewFailure(error) });
      return;
    }
    if (!isPromiseLike(result)) {
      setFile({ ...loaded, preview: result });
      return;
    }

    setFile({ ...loaded, preview: null });
    try {
      const preview = await result;
      if (isCurrent()) setFile({ ...loaded, preview });
    } catch (error) {
      if (isCurrent()) setFile({ ...loaded, preview: previewFailure(error) });
    }
  }

  function close() {
    if (applyingRef.current) return;
    requestRef.current += 1;
    setFile(null);
    setNotImported(null);
    onClose();
  }

  async function apply() {
    if (applyingRef.current || checking || notImported || !decision.canApply) {
      return;
    }

    applyingRef.current = true;
    setApplying(true);
    try {
      if (!file) return;
      const done = await onApply({
        header: file.header,
        rows: file.rows,
        lines: lines.filter(
          (line) => line.status === "nova" || line.status === "altera",
        ),
      });
      if (typeof done === "object" && done.notImported.length > 0) {
        setNotImported(done.notImported);
      } else if (done) {
        applyingRef.current = false;
        close();
      }
    } finally {
      applyingRef.current = false;
      setApplying(false);
    }
  }

  function downloadErrors() {
    if (!file) return;
    const { header, rows } = buildErrorRows(file.header, lines);
    downloadCsv(errorsFilename, header, rows);
  }

  const mainLabel = !file
    ? "Importar"
    : checking
      ? "Conferindo..."
      : applying
        ? "Importando..."
        : decision.label;

  return (
    <Dialog open={open} onOpenChange={(next) => !next && close()}>
      <DialogContent className={drawerClassName}>
        <DialogHeader className="text-left">
          <DialogTitle className="text-lg font-semibold text-[var(--primary)]">
            Importar planilha
          </DialogTitle>
          <DialogDescription>
            {!file
              ? "Escolha um arquivo CSV no layout do modelo."
              : checking
                ? `${file.name} · conferindo...`
                : `${file.name} · ${readLines.length.toLocaleString("pt-BR")} ${readLines.length === 1 ? "linha lida" : "linhas lidas"}`}
          </DialogDescription>
        </DialogHeader>

        <input
          ref={inputRef}
          type="file"
          accept=".csv,text/csv"
          className="sr-only"
          onChange={handleFile}
          tabIndex={-1}
          aria-hidden
        />
        <div className="flex flex-col gap-2">
          <button
            type="button"
            className="focus-visible:ring-ring flex w-full flex-col items-center gap-1 rounded-lg border-2 border-dashed border-[#CBD5E1] px-4 py-5 text-sm text-[#475569] transition-colors hover:border-primary hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2"
            onClick={() => inputRef.current?.click()}
            disabled={applying}
          >
            <FileUpIcon className="h-5 w-5 text-primary" aria-hidden />
            {file ? (
              <span>
                <strong className="font-medium">{file.name}</strong> · clique
                para trocar
              </span>
            ) : (
              <span>Clique para escolher o arquivo CSV</span>
            )}
          </button>
          <button
            type="button"
            className="self-start text-sm font-medium text-primary underline-offset-2 hover:underline"
            onClick={() =>
              downloadCsv(template.filename, template.header, template.rows)
            }
          >
            <Download className="mr-1 inline h-3.5 w-3.5" aria-hidden />
            Baixar modelo
          </button>
        </div>

        {checking && (
          <p
            className="rounded-md bg-[#F1F5F9] px-3 py-2 text-sm text-[#475569]"
            role="status"
          >
            Conferindo o arquivo...
          </p>
        )}

        {file && !checking && !fileError && !notImported && (
          <ul
            className="flex flex-wrap gap-2 text-xs font-medium"
            aria-label="Resumo da prévia"
          >
            {summarizeImport(counts, summaryLabels).map(({ status, text }) => (
              <li
                key={status}
                className={cn(
                  "rounded-full px-3 py-1",
                  statusStyles[status].className,
                )}
              >
                {text}
              </li>
            ))}
          </ul>
        )}

        {notice && file && !checking && (
          <div
            className="flex items-start gap-2 rounded-md border border-[#fecaca] bg-[#fef2f2] px-3 py-2 text-sm text-[#b91c1c]"
            role="alert"
          >
            <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
            <p>
              {notice}{" "}
              {counts.erro > 0 && (
                <button
                  type="button"
                  className="font-medium underline underline-offset-2"
                  onClick={downloadErrors}
                >
                  Baixar linhas com erro
                </button>
              )}
            </p>
          </div>
        )}

        {file && !notice && !decision.canApply && lines.length > 0 && (
          <p className="rounded-md bg-[#F1F5F9] px-3 py-2 text-sm text-[#475569]">
            Todas as linhas já estão assim; nada muda.
          </p>
        )}

        {lines.length > 0 && (
          <div className="flex min-h-0 flex-1 flex-col gap-2">
            <p className="text-xs font-semibold uppercase tracking-wide text-[#64748B]">
              {notImported
                ? "Linhas não importadas"
                : "Prévia · nada é gravado até você aplicar"}
            </p>
            <div className="min-h-0 flex-1 overflow-y-auto rounded-md border border-[var(--border)]">
              <table className="w-full table-fixed text-sm">
                <thead className="bg-muted sticky top-0 text-xs text-[#475569]">
                  <tr>
                    <th className="w-[64px] px-2 py-2 text-center font-medium">
                      Linha
                    </th>
                    <th className="w-[96px] px-2 py-2 text-center font-medium">
                      Situação
                    </th>
                    <th className="px-2 py-2 text-left font-medium">
                      {recordLabel}
                    </th>
                    <th className="px-2 py-2 text-left font-medium">
                      {notImported ? "Motivo" : "O que acontece"}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {lines.map((line) => (
                    <tr
                      key={line.line}
                      className="border-t border-[var(--border)]"
                    >
                      <td className="px-2 py-1.5 text-center tabular-nums">
                        {line.line}
                      </td>
                      <td className="px-2 py-1.5 text-center">
                        <span
                          className={cn(
                            "rounded-full px-2 py-0.5 text-xs font-medium",
                            statusStyles[line.status].className,
                          )}
                        >
                          {statusStyles[line.status].label}
                        </span>
                      </td>
                      <td className="truncate px-2 py-1.5" title={line.record}>
                        {line.record || "-"}
                      </td>
                      <td
                        className={cn(
                          "px-2 py-1.5 [overflow-wrap:anywhere]",
                          line.status === "erro" && "text-[#b91c1c]",
                        )}
                      >
                        {line.outcome}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        <div className="mt-auto flex flex-wrap items-center justify-end gap-3 border-t border-[var(--border)] pt-4">
          {file && (
            <Button
              type="button"
              variant="link"
              className="mr-auto px-0 text-primary"
              onClick={() => inputRef.current?.click()}
              disabled={applying}
            >
              Escolher outro arquivo
            </Button>
          )}
          <Button
            type="button"
            variant="main-outline"
            className="rounded-full"
            onClick={close}
            disabled={applying}
          >
            {notImported ? "Fechar" : "Cancelar"}
          </Button>
          {!notImported && (
            <Button
              type="button"
              variant="main"
              className="rounded-full"
              onClick={() => void apply()}
              disabled={!file || checking || !decision.canApply || applying}
            >
              {mainLabel}
            </Button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
