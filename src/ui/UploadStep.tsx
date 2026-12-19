import React, { useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  Layers,
  Loader2,
  Sparkles,
  Trash2,
  Upload,
  XCircle,
  Zap,
} from 'lucide-react';
import {
  BatchFileReportItem,
  DocumentCategory,
  processBulkFiles,
} from '../parsers/batchProcessor';
import { OcrReportKind, runGeminiOcr } from '../parsers/geminiOcr';
import { parseLedgerPdf } from '../parsers/ledger';
import {
  extractDocxContent,
  extractExcelContent,
  tryParseLedgerFromTables,
  tryParseOutstandingFromTables,
  tryParsePartyPerformanceFromTables,
} from '../parsers/officeExtract';
import { parseOutstandingPdf } from '../parsers/outstanding';
import { parsePartyPerformancePdf } from '../parsers/partyPerformance';
import { extractPdfText } from '../parsers/pdfText';
import { LedgerReport, OutstandingReport, PartyPerformanceReport } from '../types';
import { formatDDMMYYYY } from '../utils/date';

interface UploadStepProps {
  ledgers: LedgerReport[];
  outstanding: OutstandingReport | null;
  partyPerformance: PartyPerformanceReport | null;
  onSetLedgers: (ledgers: LedgerReport[]) => void;
  onSetOutstanding: (out: OutstandingReport | null) => void;
  onSetPartyPerformance: (pp: PartyPerformanceReport | null) => void;
  onLoadSample: () => Promise<void>;
  loadingSample: boolean;
  onContinue: () => void;
}

function categoryLabel(cat: DocumentCategory): string {
  switch (cat) {
    case 'ledger':
      return 'Investment Ledger';
    case 'outstanding':
      return 'Customer Outstanding';
    case 'partyPerformance':
      return 'Party Performance';
    default:
      return 'Unclassified';
  }
}

export function UploadStep({
  ledgers,
  outstanding,
  partyPerformance,
  onSetLedgers,
  onSetOutstanding,
  onSetPartyPerformance,
  onLoadSample,
  loadingSample,
  onContinue,
}: UploadStepProps) {
  const [ocrEnabled, setOcrEnabled] = useState(false);
  const [busySlot, setBusySlot] = useState<string | null>(null);
  const [slotErrors, setSlotErrors] = useState<Record<string, string>>({});
  const [needsOcrFiles, setNeedsOcrFiles] = useState<{
    ledger?: File[];
    outstanding?: File;
    partyPerformance?: File;
  }>({});

  // Bulk batch upload state
  const [batchBusy, setBatchBusy] = useState(false);
  const [batchItems, setBatchItems] = useState<BatchFileReportItem[]>([]);
  const [batchDurationMs, setBatchDurationMs] = useState<number | null>(null);
  const [batchOcrBusyId, setBatchOcrBusyId] = useState<string | null>(null);
  const [bulkDragging, setBulkDragging] = useState(false);

  const bulkInputRef = useRef<HTMLInputElement>(null);
  const ledgerInputRef = useRef<HTMLInputElement>(null);
  const outInputRef = useRef<HTMLInputElement>(null);
  const ppInputRef = useRef<HTMLInputElement>(null);

  const setError = (slot: string, msg: string) => {
    setSlotErrors((prev) => ({ ...prev, [slot]: msg }));
  };
  const clearError = (slot: string) => {
    setSlotErrors((prev) => {
      const next = { ...prev };
      delete next[slot];
      return next;
    });
  };

  const handleBulkUpload = async (files: FileList | File[]) => {
    if (!files || files.length === 0) return;
    setBatchBusy(true);
    clearError('bulk');
    try {
      const result = await processBulkFiles(files, ledgers, outstanding, partyPerformance);
      onSetLedgers(result.ledgers);
      if (result.outstanding) onSetOutstanding(result.outstanding);
      if (result.partyPerformance) onSetPartyPerformance(result.partyPerformance);
      setBatchItems(result.items);
      setBatchDurationMs(result.totalDurationMs);
    } catch (err) {
      setError('bulk', err instanceof Error ? err.message : 'Bulk extraction failed.');
    } finally {
      setBatchBusy(false);
    }
  };

  const handleBatchItemOcr = async (item: BatchFileReportItem) => {
    const kind: OcrReportKind =
      item.category === 'outstanding'
        ? 'outstanding'
        : item.category === 'partyPerformance'
          ? 'partyPerformance'
          : 'ledger';
    setBatchOcrBusyId(item.id);
    clearError('bulk');
    try {
      const data = await runGeminiOcr(item.file, kind);
      if (kind === 'ledger') {
        const res = data as LedgerReport[];
        onSetLedgers([...ledgers, ...res]);
      } else if (kind === 'outstanding') {
        onSetOutstanding(data as OutstandingReport);
      } else {
        onSetPartyPerformance(data as PartyPerformanceReport);
      }
      setBatchItems((prev) =>
        prev.map((x) =>
          x.id === item.id
            ? {
                ...x,
                status: 'success',
                needsOcr: false,
                summary: `Extracted via Gemini OCR (${categoryLabel(kind)})`,
                warnings: [],
              }
            : x
        )
      );
    } catch (err) {
      setError('bulk', err instanceof Error ? err.message : 'Gemini OCR failed.');
    } finally {
      setBatchOcrBusyId(null);
    }
  };

  const handleLedgerFiles = async (files: FileList | File[]) => {
    const fileArr = Array.from(files).filter((f) =>
      /\.(pdf|docx|xlsx|xls)$/i.test(f.name)
    );
    if (fileArr.length === 0) return;

    setBusySlot('ledger');
    clearError('ledger');
    try {
      const collected: LedgerReport[] = [];
      const noTextFiles: File[] = [];

      await Promise.all(
        fileArr.map(async (file) => {
          const ext = file.name.split('.').pop()?.toLowerCase() || '';
          const buf = await file.arrayBuffer();
          if (ext === 'pdf') {
            const extracted = await extractPdfText(buf);
            if (!extracted.hasTextLayer) {
              noTextFiles.push(file);
            } else {
              const parsed = parseLedgerPdf(extracted, file.name);
              if (parsed.every((p) => p.transactions.length === 0)) {
                noTextFiles.push(file);
              }
              collected.push(...parsed);
            }
          } else {
            const office =
              ext === 'docx'
                ? await extractDocxContent(buf)
                : await extractExcelContent(buf, ext as 'xlsx' | 'xls');
            let parsed = parseLedgerPdf(office.extracted, file.name);
            if (parsed.every((p) => p.transactions.length === 0)) {
              const tbl = tryParseLedgerFromTables(office.tables, file.name);
              if (tbl.length > 0) parsed = tbl;
            }
            collected.push(...parsed);
          }
        })
      );

      if (noTextFiles.length > 0) {
        setNeedsOcrFiles((prev) => ({ ...prev, ledger: noTextFiles }));
        setError(
          'ledger',
          `${noTextFiles.map((f) => f.name).join(', ')} has no readable text layer or 0 matched rows. Enable Gemini OCR fallback below if this is a scanned PDF.`
        );
      } else {
        setNeedsOcrFiles((prev) => ({ ...prev, ledger: undefined }));
      }

      if (collected.length > 0) {
        onSetLedgers(collected);
      }
    } catch (err) {
      setError('ledger', err instanceof Error ? err.message : 'Failed to parse ledger file.');
    } finally {
      setBusySlot(null);
    }
  };

  const handleOutstandingFile = async (file: File | undefined) => {
    if (!file) return;
    setBusySlot('outstanding');
    clearError('outstanding');
    try {
      const ext = file.name.split('.').pop()?.toLowerCase() || '';
      const buf = await file.arrayBuffer();
      if (ext === 'pdf') {
        const extracted = await extractPdfText(buf);
        if (!extracted.hasTextLayer) {
          setNeedsOcrFiles((prev) => ({ ...prev, outstanding: file }));
          setError(
            'outstanding',
            `${file.name} has no readable text layer. Enable Gemini OCR fallback below if this is a scanned PDF.`
          );
          return;
        }
        const parsed = parseOutstandingPdf(extracted, file.name);
        if (parsed.accounts.length === 0) {
          setNeedsOcrFiles((prev) => ({ ...prev, outstanding: file }));
        } else {
          setNeedsOcrFiles((prev) => ({ ...prev, outstanding: undefined }));
        }
        onSetOutstanding(parsed);
      } else {
        const office =
          ext === 'docx'
            ? await extractDocxContent(buf)
            : await extractExcelContent(buf, ext as 'xlsx' | 'xls');
        let parsed = parseOutstandingPdf(office.extracted, file.name);
        if (parsed.accounts.length === 0) {
          const tbl = tryParseOutstandingFromTables(office.tables, file.name);
          if (tbl) parsed = tbl;
        }
        onSetOutstanding(parsed);
      }
    } catch (err) {
      setError('outstanding', err instanceof Error ? err.message : 'Failed to parse Outstanding file.');
    } finally {
      setBusySlot(null);
    }
  };

  const handlePartyPerformanceFile = async (file: File | undefined) => {
    if (!file) return;
    setBusySlot('partyPerformance');
    clearError('partyPerformance');
    try {
      const ext = file.name.split('.').pop()?.toLowerCase() || '';
      const buf = await file.arrayBuffer();
      if (ext === 'pdf') {
        const extracted = await extractPdfText(buf);
        if (!extracted.hasTextLayer) {
          setNeedsOcrFiles((prev) => ({ ...prev, partyPerformance: file }));
          setError(
            'partyPerformance',
            `${file.name} has no readable text layer. Enable Gemini OCR fallback below if this is a scanned PDF.`
          );
          return;
        }
        const parsed = parsePartyPerformancePdf(extracted, file.name);
        onSetPartyPerformance(parsed);
      } else {
        const office =
          ext === 'docx'
            ? await extractDocxContent(buf)
            : await extractExcelContent(buf, ext as 'xlsx' | 'xls');
        let parsed = parsePartyPerformancePdf(office.extracted, file.name);
        if (parsed.uncertainFields.includes('customerTotal')) {
          const tbl = tryParsePartyPerformanceFromTables(office.tables, file.name);
          if (tbl) parsed = tbl;
        }
        onSetPartyPerformance(parsed);
      }
    } catch (err) {
      setError(
        'partyPerformance',
        err instanceof Error ? err.message : 'Failed to parse Party Performance file.'
      );
    } finally {
      setBusySlot(null);
    }
  };

  const triggerOcr = async (kind: OcrReportKind) => {
    setBusySlot(`ocr-${kind}`);
    clearError(kind);
    try {
      if (kind === 'ledger' && needsOcrFiles.ledger?.length) {
        const all: LedgerReport[] = [];
        for (const f of needsOcrFiles.ledger) {
          const res = (await runGeminiOcr(f, 'ledger')) as LedgerReport[];
          all.push(...res);
        }
        onSetLedgers(all);
        setNeedsOcrFiles((prev) => ({ ...prev, ledger: undefined }));
      } else if (kind === 'outstanding' && needsOcrFiles.outstanding) {
        const res = (await runGeminiOcr(needsOcrFiles.outstanding, 'outstanding')) as OutstandingReport;
        onSetOutstanding(res);
        setNeedsOcrFiles((prev) => ({ ...prev, outstanding: undefined }));
      } else if (kind === 'partyPerformance' && needsOcrFiles.partyPerformance) {
        const res = (await runGeminiOcr(
          needsOcrFiles.partyPerformance,
          'partyPerformance'
        )) as PartyPerformanceReport;
        onSetPartyPerformance(res);
        setNeedsOcrFiles((prev) => ({ ...prev, partyPerformance: undefined }));
      }
    } catch (err) {
      setError(kind, err instanceof Error ? err.message : 'Gemini OCR failed.');
    } finally {
      setBusySlot(null);
    }
  };

  const allReady = ledgers.length > 0 && Boolean(outstanding) && Boolean(partyPerformance);
  const batchSuccessCount = batchItems.filter((i) => i.status === 'success').length;
  const batchAttentionCount = batchItems.filter((i) => i.status === 'attention').length;
  const batchFailedCount = batchItems.filter((i) => i.status === 'failed').length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-bold text-slate-900 tracking-tight">
            1. Upload Bank Reports
          </h2>
          <p className="text-sm text-slate-600 mt-1">
            Upload all reports together in a single batch (PDF, Word, Excel) or use the individual
            report slots below.
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onLoadSample}
            disabled={loadingSample}
            className="btn-secondary px-4 py-2 text-sm rounded-xl"
          >
            <FolderOpen className="w-4 h-4 text-[#1d4ed8]" />
            {loadingSample ? 'Loading sample...' : 'Load sample case'}
          </button>
          <button
            type="button"
            onClick={onContinue}
            disabled={ledgers.length === 0}
            className="btn-primary px-5 py-2 text-sm rounded-xl"
          >
            Continue to Review
          </button>
        </div>
      </div>

      {/* Bulk Batch Upload Zone */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          if (!bulkDragging) setBulkDragging(true);
        }}
        onDragLeave={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node)) {
            setBulkDragging(false);
          }
        }}
        onDrop={(e) => {
          e.preventDefault();
          setBulkDragging(false);
          if (e.dataTransfer.files.length) handleBulkUpload(e.dataTransfer.files);
        }}
        className={`rounded-2xl p-6 sm:p-7 border-2 border-dashed transition-all duration-200 space-y-4 ${
          bulkDragging
            ? 'border-[#1d4ed8] bg-blue-50/80 shadow-[0_0_0_4px_rgba(37,99,235,0.12)]'
            : 'surface-card border-slate-300/90 hover:border-blue-400'
        }`}
      >
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-5">
          <div className="flex items-start gap-4">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#0f2557] to-[#2563eb] text-white flex items-center justify-center shrink-0 shadow-md shadow-blue-900/20">
              {batchBusy ? (
                <Loader2 className="w-5 h-5 animate-spin" />
              ) : (
                <Zap className="w-5 h-5" />
              )}
            </div>
            <div className="space-y-1">
              <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
                <h3 className="font-display text-base font-bold text-slate-900">
                  Bulk Batch Upload &amp; Parallel Extraction
                </h3>
                <span className="text-xs font-medium text-slate-500">
                  PDF · DOCX · XLSX · XLS
                </span>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed max-w-2xl">
                Drop all Ledger, Outstanding, and Party Performance files simultaneously. Files are
                extracted in parallel, auto-classified, and immediately populated below.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <input
              ref={bulkInputRef}
              type="file"
              accept=".pdf,.docx,.xlsx,.xls,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel"
              multiple
              className="hidden"
              onChange={(e) => {
                if (e.target.files?.length) handleBulkUpload(e.target.files);
                e.target.value = '';
              }}
            />
            <button
              type="button"
              onClick={() => bulkInputRef.current?.click()}
              disabled={batchBusy}
              className="btn-primary px-5 py-2.5 text-xs rounded-xl"
            >
              <Layers className="w-4 h-4" />
              {batchBusy ? 'Extracting batch...' : 'Select All Files (Batch)'}
            </button>
          </div>
        </div>

        {slotErrors.bulk && (
          <p className="text-xs text-rose-800 bg-rose-50 border border-rose-200 rounded-xl px-3.5 py-2.5">
            {slotErrors.bulk}
          </p>
        )}

        {/* Batch Status Summary & Per-File Results */}
        {batchItems.length > 0 && (
          <div className="pt-4 border-t border-slate-200/80 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-medium text-slate-600">
                <span className="text-slate-900 font-semibold tabular-nums">
                  Processed {batchItems.length} file(s)
                  {batchDurationMs !== null ? ` in ${batchDurationMs} ms` : ''}
                </span>
                <span className="text-slate-300" aria-hidden="true">·</span>
                <span className="text-teal-700 tabular-nums">Successful: {batchSuccessCount}</span>
                {batchAttentionCount > 0 && (
                  <>
                    <span className="text-slate-300" aria-hidden="true">·</span>
                    <span className="text-amber-700 tabular-nums">
                      Needs Attention: {batchAttentionCount}
                    </span>
                  </>
                )}
                {batchFailedCount > 0 && (
                  <>
                    <span className="text-slate-300" aria-hidden="true">·</span>
                    <span className="text-rose-700 tabular-nums">Failed: {batchFailedCount}</span>
                  </>
                )}
              </div>
              <button
                type="button"
                onClick={() => {
                  setBatchItems([]);
                  setBatchDurationMs(null);
                }}
                className="text-slate-500 hover:text-rose-700 font-medium cursor-pointer transition-colors"
              >
                Clear batch log
              </button>
            </div>

            <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
              {batchItems.map((item) => (
                <div
                  key={item.id}
                  className={`flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl border text-xs ${
                    item.status === 'success'
                      ? 'bg-teal-50/50 border-teal-200/80 text-slate-900'
                      : item.status === 'attention'
                        ? 'bg-amber-50/70 border-amber-200/80 text-amber-950'
                        : 'bg-rose-50 border-rose-200/80 text-rose-950'
                  }`}
                >
                  <div className="flex items-start gap-2.5 min-w-0">
                    {item.status === 'success' ? (
                      <CheckCircle2 className="w-4 h-4 text-teal-600 shrink-0 mt-0.5" />
                    ) : item.status === 'attention' ? (
                      <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                    ) : (
                      <XCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                    )}
                    <div className="min-w-0 space-y-0.5">
                      <p className="font-semibold truncate">
                        {item.fileName}{' '}
                        <span className="font-mono font-normal text-[11px] text-slate-500 tabular-nums">
                          (.{item.extension} · {categoryLabel(item.category)} · {item.durationMs} ms)
                        </span>
                      </p>
                      <p className="text-slate-600">{item.summary}</p>
                    </div>
                  </div>

                  {item.needsOcr && ocrEnabled && (
                    <button
                      type="button"
                      onClick={() => handleBatchItemOcr(item)}
                      disabled={batchOcrBusyId === item.id}
                      className="btn-primary px-3 py-1.5 text-[11px] rounded-lg shrink-0"
                    >
                      <Sparkles className="w-3 h-3" />
                      {batchOcrBusyId === item.id ? 'Reading OCR...' : 'Run Gemini OCR'}
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Three Individual Drop Zones */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Zone 1: Investment Ledger */}
        <div
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            if (e.dataTransfer.files.length) handleLedgerFiles(e.dataTransfer.files);
          }}
          className="surface-card surface-card-hover rounded-2xl p-5 flex flex-col justify-between gap-4"
        >
          <div className="space-y-3.5">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-xs font-medium text-slate-500">Report 1 · Multiple allowed</p>
                <h3 className="font-display text-base font-bold text-slate-900 mt-0.5">
                  Investment Ledger Report
                </h3>
              </div>
              {ledgers.length > 0 && (
                <CheckCircle2 className="w-5 h-5 text-teal-600 shrink-0" />
              )}
            </div>

            <div
              onClick={() => ledgerInputRef.current?.click()}
              className="group border border-dashed border-slate-300 hover:border-[#1d4ed8] hover:bg-blue-50/40 rounded-xl p-5 text-center cursor-pointer transition-all duration-150 bg-slate-50/60"
            >
              <input
                ref={ledgerInputRef}
                type="file"
                accept=".pdf,.docx,.xlsx,.xls"
                multiple
                className="hidden"
                onChange={(e) => {
                  if (e.target.files?.length) handleLedgerFiles(e.target.files);
                  e.target.value = '';
                }}
              />
              {busySlot === 'ledger' ? (
                <Loader2 className="w-6 h-6 text-[#1d4ed8] animate-spin mx-auto" />
              ) : (
                <Upload className="w-6 h-6 text-slate-400 group-hover:text-[#1d4ed8] transition-colors mx-auto" />
              )}
              <p className="text-sm font-medium text-slate-800 mt-2">
                Drop ledger file(s) or browse
              </p>
              <p className="text-xs text-slate-500 mt-0.5">
                PDF, Word, or Excel · Single or combined
              </p>
            </div>

            {ledgers.length > 0 && (
              <div className="text-xs divide-y divide-slate-200/80 border-t border-slate-200/80 pt-1">
                {ledgers.map((l) => (
                  <div
                    key={l.id}
                    className="flex items-center justify-between gap-2 py-2 text-slate-900"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold truncate font-mono tabular-nums text-[11px]">
                        A/C {l.accountNo} · {l.accountName || 'Borrower'}
                      </p>
                      <p className="text-slate-500 tabular-nums mt-0.5">
                        {l.transactions.length} rows · To {formatDDMMYYYY(l.toDate || l.printDate)} · Bal{' '}
                        {l.currentBalance.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onSetLedgers(ledgers.filter((x) => x.id !== l.id))}
                      title="Remove ledger"
                      className="text-slate-400 hover:text-rose-600 p-1.5 rounded-lg hover:bg-rose-50 cursor-pointer transition-colors shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            {slotErrors.ledger && (
              <p className="text-xs text-rose-900 bg-rose-50 border border-rose-200 rounded-xl p-2.5">
                {slotErrors.ledger}
              </p>
            )}
          </div>

          {ocrEnabled && needsOcrFiles.ledger && (
            <button
              type="button"
              onClick={() => triggerOcr('ledger')}
              disabled={busySlot === 'ocr-ledger'}
              className="btn-primary w-full px-3 py-2 text-xs rounded-xl"
            >
              <Sparkles className="w-3.5 h-3.5" />
              {busySlot === 'ocr-ledger' ? 'Reading with Gemini...' : 'Read with Gemini (OCR)'}
            </button>
          )}
        </div>

        {/* Zone 2: Customer Outstanding */}
        <div
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            handleOutstandingFile(e.dataTransfer.files[0]);
          }}
          className="surface-card surface-card-hover rounded-2xl p-5 flex flex-col justify-between gap-4"
        >
          <div className="space-y-3.5">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-xs font-medium text-slate-500">Report 2</p>
                <h3 className="font-display text-base font-bold text-slate-900 mt-0.5">
                  Customer Outstanding Report
                </h3>
              </div>
              {outstanding && <CheckCircle2 className="w-5 h-5 text-teal-600 shrink-0" />}
            </div>

            <div
              onClick={() => outInputRef.current?.click()}
              className="group border border-dashed border-slate-300 hover:border-[#1d4ed8] hover:bg-blue-50/40 rounded-xl p-5 text-center cursor-pointer transition-all duration-150 bg-slate-50/60"
            >
              <input
                ref={outInputRef}
                type="file"
                accept=".pdf,.docx,.xlsx,.xls"
                className="hidden"
                onChange={(e) => {
                  handleOutstandingFile(e.target.files?.[0]);
                  e.target.value = '';
                }}
              />
              {busySlot === 'outstanding' ? (
                <Loader2 className="w-6 h-6 text-[#1d4ed8] animate-spin mx-auto" />
              ) : (
                <FileSpreadsheet className="w-6 h-6 text-slate-400 group-hover:text-[#1d4ed8] transition-colors mx-auto" />
              )}
              <p className="text-sm font-medium text-slate-800 mt-2">
                Drop Outstanding file or browse
              </p>
              <p className="text-xs text-slate-500 mt-0.5">CIS ID, CL Status, Grand Total</p>
            </div>

            {outstanding && (
              <div className="text-xs pt-2.5 border-t border-slate-200/80 text-slate-900 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold truncate">
                    {outstanding.customerName || 'Customer'} (CIS {outstanding.cisId || '-'})
                  </span>
                  <button
                    type="button"
                    onClick={() => onSetOutstanding(null)}
                    className="text-slate-400 hover:text-rose-600 p-1 rounded-lg hover:bg-rose-50 cursor-pointer transition-colors shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
                <p className="text-slate-500 tabular-nums">
                  {outstanding.accounts.length} account(s) · Status:{' '}
                  {outstanding.accounts.map((a) => a.status).join(', ')} · NET Out:{' '}
                  {outstanding.grandTotal.netOut.toLocaleString('en-US', {
                    minimumFractionDigits: 2,
                  })}
                </p>
              </div>
            )}

            {slotErrors.outstanding && (
              <p className="text-xs text-rose-900 bg-rose-50 border border-rose-200 rounded-xl p-2.5">
                {slotErrors.outstanding}
              </p>
            )}
          </div>

          {ocrEnabled && needsOcrFiles.outstanding && (
            <button
              type="button"
              onClick={() => triggerOcr('outstanding')}
              disabled={busySlot === 'ocr-outstanding'}
              className="btn-primary w-full px-3 py-2 text-xs rounded-xl"
            >
              <Sparkles className="w-3.5 h-3.5" />
              {busySlot === 'ocr-outstanding' ? 'Reading with Gemini...' : 'Read with Gemini (OCR)'}
            </button>
          )}
        </div>

        {/* Zone 3: Party Performance */}
        <div
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            handlePartyPerformanceFile(e.dataTransfer.files[0]);
          }}
          className="surface-card surface-card-hover rounded-2xl p-5 flex flex-col justify-between gap-4"
        >
          <div className="space-y-3.5">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-xs font-medium text-slate-500">Report 3</p>
                <h3 className="font-display text-base font-bold text-slate-900 mt-0.5">
                  Party Performance Report
                </h3>
              </div>
              {partyPerformance && (
                <CheckCircle2 className="w-5 h-5 text-teal-600 shrink-0" />
              )}
            </div>

            <div
              onClick={() => ppInputRef.current?.click()}
              className="group border border-dashed border-slate-300 hover:border-[#1d4ed8] hover:bg-blue-50/40 rounded-xl p-5 text-center cursor-pointer transition-all duration-150 bg-slate-50/60"
            >
              <input
                ref={ppInputRef}
                type="file"
                accept=".pdf,.docx,.xlsx,.xls"
                className="hidden"
                onChange={(e) => {
                  handlePartyPerformanceFile(e.target.files?.[0]);
                  e.target.value = '';
                }}
              />
              {busySlot === 'partyPerformance' ? (
                <Loader2 className="w-6 h-6 text-[#1d4ed8] animate-spin mx-auto" />
              ) : (
                <FileText className="w-6 h-6 text-slate-400 group-hover:text-[#1d4ed8] transition-colors mx-auto" />
              )}
              <p className="text-sm font-medium text-slate-800 mt-2">
                Drop Party Performance file or browse
              </p>
              <p className="text-xs text-slate-500 mt-0.5">Branch, Disbursement, Recovery</p>
            </div>

            {partyPerformance && (
              <div className="text-xs pt-2.5 border-t border-slate-200/80 text-slate-900 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold truncate">
                    {partyPerformance.branchName || 'Branch'} · {partyPerformance.customerName}
                  </span>
                  <button
                    type="button"
                    onClick={() => onSetPartyPerformance(null)}
                    className="text-slate-400 hover:text-rose-600 p-1 rounded-lg hover:bg-rose-50 cursor-pointer transition-colors shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
                <p className="text-slate-500 tabular-nums">
                  Print {formatDDMMYYYY(partyPerformance.printDate)} · Total Recovery:{' '}
                  {partyPerformance.customerTotal.total.recovery.toLocaleString('en-US', {
                    minimumFractionDigits: 2,
                  })}
                </p>
              </div>
            )}

            {slotErrors.partyPerformance && (
              <p className="text-xs text-rose-900 bg-rose-50 border border-rose-200 rounded-xl p-2.5">
                {slotErrors.partyPerformance}
              </p>
            )}
          </div>

          {ocrEnabled && needsOcrFiles.partyPerformance && (
            <button
              type="button"
              onClick={() => triggerOcr('partyPerformance')}
              disabled={busySlot === 'ocr-partyPerformance'}
              className="btn-primary w-full px-3 py-2 text-xs rounded-xl"
            >
              <Sparkles className="w-3.5 h-3.5" />
              {busySlot === 'ocr-partyPerformance'
                ? 'Reading with Gemini...'
                : 'Read with Gemini (OCR)'}
            </button>
          )}
        </div>
      </div>

      {/* Optional Gemini OCR toggle */}
      <div className="surface-card rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-8 h-8 rounded-lg bg-amber-50 border border-amber-200/70 text-amber-600 flex items-center justify-center shrink-0 mt-0.5">
            <AlertTriangle className="w-4 h-4" />
          </div>
          <div className="text-xs text-slate-600 space-y-0.5 leading-relaxed">
            <p className="font-semibold text-slate-900">
              Optional Gemini OCR fallback for scanned PDFs (OFF by default)
            </p>
            <p>
              Warning: If turned on and invoked on a scanned PDF, pages will be sent to
              Google&apos;s Gemini API (protected by approved user verification). Standard
              text-layer bank PDFs, Word, and Excel files are parsed locally in your browser.
            </p>
          </div>
        </div>
        <label className="inline-flex items-center gap-2.5 text-xs font-semibold text-slate-800 shrink-0 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={ocrEnabled}
            onChange={(e) => setOcrEnabled(e.target.checked)}
            className="w-4 h-4 accent-[#1d4ed8] rounded cursor-pointer"
          />
          Enable Gemini OCR fallback
        </label>
      </div>

      {allReady && (
        <div className="flex flex-wrap items-center justify-between gap-3 bg-teal-50/70 border border-teal-200 rounded-2xl px-5 py-4 text-sm text-teal-950">
          <span className="font-medium flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-teal-600 shrink-0" />
            All three reports parsed successfully. Review extracted tables or proceed to Settings.
          </span>
          <button
            type="button"
            onClick={onContinue}
            className="btn-primary px-4 py-2 text-xs rounded-xl"
          >
            Review Data
          </button>
        </div>
      )}
    </div>
  );
}
