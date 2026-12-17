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
    <div className="space-y-6 animate-fade-slide-up">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-blue-950">1. Upload Bank Reports</h2>
          <p className="text-sm text-blue-900/75 mt-0.5">
            Upload all reports together in a single batch (PDF, Word `.docx`, Excel `.xlsx`/`.xls`)
            or use the individual report slots below.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onLoadSample}
            disabled={loadingSample}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-blue-900 bg-white border border-blue-200 hover:bg-blue-50 rounded-lg cursor-pointer whitespace-nowrap disabled:opacity-60"
          >
            <FolderOpen className="w-4 h-4 text-purple-700" />
            {loadingSample ? 'Loading sample...' : 'Load sample case'}
          </button>
          <button
            type="button"
            onClick={onContinue}
            disabled={ledgers.length === 0}
            className="px-5 py-2 text-sm font-semibold text-white bg-gradient-to-r from-blue-700 to-purple-700 hover:from-blue-800 hover:to-purple-800 rounded-lg cursor-pointer whitespace-nowrap disabled:opacity-40 disabled:cursor-not-allowed"
          >
            Continue to Review
          </button>
        </div>
      </div>

      {/* Bulk Batch Upload Zone */}
      <div
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          if (e.dataTransfer.files.length) handleBulkUpload(e.dataTransfer.files);
        }}
        className="glass-panel-strong border-2 border-dashed border-purple-300 hover:border-blue-600 rounded-2xl p-6 transition-all space-y-4 shadow-sm"
      >
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="p-3 rounded-xl bg-gradient-to-br from-blue-700 to-purple-700 text-white shrink-0">
              {batchBusy ? (
                <Loader2 className="w-5 h-5 animate-spin" />
              ) : (
                <Zap className="w-5 h-5" />
              )}
            </div>
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-base font-bold text-blue-950">
                  Bulk Batch Upload &amp; Ultra-Fast Parallel Extraction
                </h3>
                <span className="text-[11px] font-semibold text-purple-800 bg-purple-100 border border-purple-200 px-2 py-0.5 rounded-md">
                  PDF · DOCX · XLSX · XLS
                </span>
              </div>
              <p className="text-xs text-blue-900/75">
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
              className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold text-white bg-gradient-to-r from-blue-700 to-purple-700 hover:from-blue-800 hover:to-purple-800 rounded-xl shadow-sm cursor-pointer disabled:opacity-60 whitespace-nowrap"
            >
              <Layers className="w-4 h-4" />
              {batchBusy ? 'Extracting batch...' : 'Select All Files (Batch)'}
            </button>
          </div>
        </div>

        {slotErrors.bulk && (
          <p className="text-xs text-red-800 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
            {slotErrors.bulk}
          </p>
        )}

        {/* Batch Status Summary & Per-File Results */}
        {batchItems.length > 0 && (
          <div className="pt-3 border-t border-blue-100 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex flex-wrap items-center gap-3 font-medium">
                <span className="text-blue-950 font-semibold">
                  Processed {batchItems.length} file(s)
                  {batchDurationMs !== null ? ` in ${batchDurationMs} ms` : ''}
                </span>
                <span className="text-blue-800">Successful: {batchSuccessCount}</span>
                {batchAttentionCount > 0 && (
                  <span className="text-purple-800">Needs Attention: {batchAttentionCount}</span>
                )}
                {batchFailedCount > 0 && (
                  <span className="text-red-700">Failed: {batchFailedCount}</span>
                )}
              </div>
              <button
                type="button"
                onClick={() => {
                  setBatchItems([]);
                  setBatchDurationMs(null);
                }}
                className="text-blue-800 hover:text-red-700 font-medium cursor-pointer"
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
                      ? 'bg-blue-50/75 border-blue-200 text-blue-950'
                      : item.status === 'attention'
                        ? 'bg-purple-50/85 border-purple-200 text-purple-950'
                        : 'bg-red-50 border-red-200 text-red-950'
                  }`}
                >
                  <div className="flex items-start gap-2.5 min-w-0">
                    {item.status === 'success' ? (
                      <CheckCircle2 className="w-4 h-4 text-blue-700 shrink-0 mt-0.5" />
                    ) : item.status === 'attention' ? (
                      <AlertTriangle className="w-4 h-4 text-purple-700 shrink-0 mt-0.5" />
                    ) : (
                      <XCircle className="w-4 h-4 text-red-700 shrink-0 mt-0.5" />
                    )}
                    <div className="min-w-0 space-y-0.5">
                      <p className="font-semibold truncate">
                        {item.fileName}{' '}
                        <span className="font-mono font-normal text-[11px] opacity-75">
                          (.{item.extension} · {categoryLabel(item.category)} · {item.durationMs} ms)
                        </span>
                      </p>
                      <p className="opacity-85">{item.summary}</p>
                    </div>
                  </div>

                  {item.needsOcr && ocrEnabled && (
                    <button
                      type="button"
                      onClick={() => handleBatchItemOcr(item)}
                      disabled={batchOcrBusyId === item.id}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-semibold text-white bg-gradient-to-r from-blue-700 to-purple-700 hover:from-blue-800 hover:to-purple-800 rounded-lg cursor-pointer shrink-0 disabled:opacity-50"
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

      {/* Three Individual Drop Zones (Preserved 100% + Extended to accept Word/Excel too) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Zone 1: Investment Ledger */}
        <div
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            if (e.dataTransfer.files.length) handleLedgerFiles(e.dataTransfer.files);
          }}
          className="glass-panel-strong border border-blue-200 rounded-xl p-5 flex flex-col justify-between gap-4"
        >
          <div className="space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-xs font-medium text-purple-800">Report 1 (Multiple allowed)</p>
                <h3 className="text-base font-bold text-blue-950">Investment Ledger Report</h3>
              </div>
              {ledgers.length > 0 && (
                <CheckCircle2 className="w-5 h-5 text-blue-700 shrink-0" />
              )}
            </div>

            <div
              onClick={() => ledgerInputRef.current?.click()}
              className="border border-dashed border-blue-300 hover:border-purple-600 rounded-lg p-5 text-center cursor-pointer transition-colors bg-blue-50/40"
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
                <Loader2 className="w-6 h-6 text-blue-700 animate-spin mx-auto" />
              ) : (
                <Upload className="w-6 h-6 text-blue-600 mx-auto" />
              )}
              <p className="text-sm font-medium text-blue-950 mt-2">
                Drop ledger file(s) or browse
              </p>
              <p className="text-xs text-blue-900/65 mt-0.5">
                PDF, Word, or Excel · Single or combined
              </p>
            </div>

            {ledgers.length > 0 && (
              <div className="text-xs space-y-1.5 pt-1">
                {ledgers.map((l) => (
                  <div
                    key={l.id}
                    className="flex items-center justify-between gap-2 py-1.5 px-2.5 bg-blue-50/80 border border-blue-200 rounded-md text-blue-950"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold truncate font-mono tabular-nums">
                        A/C {l.accountNo} · {l.accountName || 'Borrower'}
                      </p>
                      <p className="text-blue-800 tabular-nums">
                        {l.transactions.length} rows · To {formatDDMMYYYY(l.toDate || l.printDate)} · Bal{' '}
                        {l.currentBalance.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onSetLedgers(ledgers.filter((x) => x.id !== l.id))}
                      title="Remove ledger"
                      className="text-blue-700 hover:text-red-700 p-1 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            {slotErrors.ledger && (
              <p className="text-xs text-red-900 bg-red-50 border border-red-200 rounded-md p-2.5">
                {slotErrors.ledger}
              </p>
            )}
          </div>

          {ocrEnabled && needsOcrFiles.ledger && (
            <button
              type="button"
              onClick={() => triggerOcr('ledger')}
              disabled={busySlot === 'ocr-ledger'}
              className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold text-white bg-gradient-to-r from-blue-700 to-purple-700 hover:from-blue-800 hover:to-purple-800 rounded-lg cursor-pointer"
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
          className="glass-panel-strong border border-blue-200 rounded-xl p-5 flex flex-col justify-between gap-4"
        >
          <div className="space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-xs font-medium text-purple-800">Report 2</p>
                <h3 className="text-base font-bold text-blue-950">Customer Outstanding Report</h3>
              </div>
              {outstanding && <CheckCircle2 className="w-5 h-5 text-blue-700 shrink-0" />}
            </div>

            <div
              onClick={() => outInputRef.current?.click()}
              className="border border-dashed border-blue-300 hover:border-purple-600 rounded-lg p-5 text-center cursor-pointer transition-colors bg-blue-50/40"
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
                <Loader2 className="w-6 h-6 text-blue-700 animate-spin mx-auto" />
              ) : (
                <FileSpreadsheet className="w-6 h-6 text-blue-600 mx-auto" />
              )}
              <p className="text-sm font-medium text-blue-950 mt-2">
                Drop Outstanding file or browse
              </p>
              <p className="text-xs text-blue-900/65 mt-0.5">CIS ID, CL Status, Grand Total</p>
            </div>

            {outstanding && (
              <div className="text-xs py-2 px-3 bg-blue-50/80 border border-blue-200 rounded-md text-blue-950 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold">
                    {outstanding.customerName || 'Customer'} (CIS {outstanding.cisId || '-'})
                  </span>
                  <button
                    type="button"
                    onClick={() => onSetOutstanding(null)}
                    className="text-blue-700 hover:text-red-700 p-0.5 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
                <p className="text-blue-800 tabular-nums">
                  {outstanding.accounts.length} account(s) · Status:{' '}
                  {outstanding.accounts.map((a) => a.status).join(', ')} · NET Out:{' '}
                  {outstanding.grandTotal.netOut.toLocaleString('en-US', {
                    minimumFractionDigits: 2,
                  })}
                </p>
              </div>
            )}

            {slotErrors.outstanding && (
              <p className="text-xs text-red-900 bg-red-50 border border-red-200 rounded-md p-2.5">
                {slotErrors.outstanding}
              </p>
            )}
          </div>

          {ocrEnabled && needsOcrFiles.outstanding && (
            <button
              type="button"
              onClick={() => triggerOcr('outstanding')}
              disabled={busySlot === 'ocr-outstanding'}
              className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold text-white bg-gradient-to-r from-blue-700 to-purple-700 hover:from-blue-800 hover:to-purple-800 rounded-lg cursor-pointer"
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
          className="glass-panel-strong border border-blue-200 rounded-xl p-5 flex flex-col justify-between gap-4"
        >
          <div className="space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-xs font-medium text-purple-800">Report 3</p>
                <h3 className="text-base font-bold text-blue-950">Party Performance Report</h3>
              </div>
              {partyPerformance && (
                <CheckCircle2 className="w-5 h-5 text-blue-700 shrink-0" />
              )}
            </div>

            <div
              onClick={() => ppInputRef.current?.click()}
              className="border border-dashed border-blue-300 hover:border-purple-600 rounded-lg p-5 text-center cursor-pointer transition-colors bg-blue-50/40"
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
                <Loader2 className="w-6 h-6 text-blue-700 animate-spin mx-auto" />
              ) : (
                <FileText className="w-6 h-6 text-blue-600 mx-auto" />
              )}
              <p className="text-sm font-medium text-blue-950 mt-2">
                Drop Party Performance file or browse
              </p>
              <p className="text-xs text-blue-900/65 mt-0.5">Branch, Disbursement, Recovery</p>
            </div>

            {partyPerformance && (
              <div className="text-xs py-2 px-3 bg-blue-50/80 border border-blue-200 rounded-md text-blue-950 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold">
                    {partyPerformance.branchName || 'Branch'} · {partyPerformance.customerName}
                  </span>
                  <button
                    type="button"
                    onClick={() => onSetPartyPerformance(null)}
                    className="text-blue-700 hover:text-red-700 p-0.5 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
                <p className="text-blue-800 tabular-nums">
                  Print {formatDDMMYYYY(partyPerformance.printDate)} · Total Recovery:{' '}
                  {partyPerformance.customerTotal.total.recovery.toLocaleString('en-US', {
                    minimumFractionDigits: 2,
                  })}
                </p>
              </div>
            )}

            {slotErrors.partyPerformance && (
              <p className="text-xs text-red-900 bg-red-50 border border-red-200 rounded-md p-2.5">
                {slotErrors.partyPerformance}
              </p>
            )}
          </div>

          {ocrEnabled && needsOcrFiles.partyPerformance && (
            <button
              type="button"
              onClick={() => triggerOcr('partyPerformance')}
              disabled={busySlot === 'ocr-partyPerformance'}
              className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold text-white bg-gradient-to-r from-blue-700 to-purple-700 hover:from-blue-800 hover:to-purple-800 rounded-lg cursor-pointer"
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
      <div className="glass-panel-strong border border-purple-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <AlertTriangle className="w-4 h-4 text-purple-700 shrink-0 mt-0.5" />
          <div className="text-xs text-blue-900/80 space-y-0.5">
            <p className="font-semibold text-blue-950">
              Optional Gemini OCR fallback for scanned PDFs (OFF by default)
            </p>
            <p>
              Warning: If turned on and invoked on a scanned PDF, pages will be sent to
              Google&apos;s Gemini API (protected by approved user verification). Standard
              text-layer bank PDFs, Word, and Excel files are parsed locally in your browser.
            </p>
          </div>
        </div>
        <label className="inline-flex items-center gap-2 text-xs font-semibold text-blue-950 shrink-0 cursor-pointer">
          <input
            type="checkbox"
            checked={ocrEnabled}
            onChange={(e) => setOcrEnabled(e.target.checked)}
            className="w-4 h-4 accent-purple-700 rounded cursor-pointer"
          />
          Enable Gemini OCR fallback
        </label>
      </div>

      {allReady && (
        <div className="flex items-center justify-between bg-gradient-to-r from-blue-50 to-purple-50 border border-blue-200 rounded-xl px-5 py-3.5 text-sm text-blue-950">
          <span className="font-medium">
            All three reports parsed successfully. Review extracted tables or proceed to Settings.
          </span>
          <button
            type="button"
            onClick={onContinue}
            className="px-4 py-1.5 text-xs font-semibold text-white bg-gradient-to-r from-blue-700 to-purple-700 hover:from-blue-800 hover:to-purple-800 rounded-lg cursor-pointer whitespace-nowrap"
          >
            Review Data
          </button>
        </div>
      )}
    </div>
  );
}
