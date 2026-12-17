import React, { useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  Loader2,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { OcrReportKind, runGeminiOcr } from '../parsers/geminiOcr';
import { parseLedgerPdf } from '../parsers/ledger';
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

  const handleLedgerFiles = async (files: FileList | File[]) => {
    const fileArr = Array.from(files).filter((f) => f.name.toLowerCase().endsWith('.pdf'));
    if (fileArr.length === 0) return;

    setBusySlot('ledger');
    clearError('ledger');
    try {
      const collected: LedgerReport[] = [];
      const noTextFiles: File[] = [];

      for (const file of fileArr) {
        const buf = await file.arrayBuffer();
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
      }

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
      setError('ledger', err instanceof Error ? err.message : 'Failed to parse ledger PDF.');
    } finally {
      setBusySlot(null);
    }
  };

  const handleOutstandingFile = async (file: File | undefined) => {
    if (!file) return;
    setBusySlot('outstanding');
    clearError('outstanding');
    try {
      const buf = await file.arrayBuffer();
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
    } catch (err) {
      setError('outstanding', err instanceof Error ? err.message : 'Failed to parse Outstanding PDF.');
    } finally {
      setBusySlot(null);
    }
  };

  const handlePartyPerformanceFile = async (file: File | undefined) => {
    if (!file) return;
    setBusySlot('partyPerformance');
    clearError('partyPerformance');
    try {
      const buf = await file.arrayBuffer();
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
    } catch (err) {
      setError(
        'partyPerformance',
        err instanceof Error ? err.message : 'Failed to parse Party Performance PDF.'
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

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900">1. Upload Bank Reports</h2>
          <p className="text-sm text-slate-600 mt-0.5">
            Upload the three PDF reports for one borrower. Multiple ledger PDFs (or multi-account
            ledger PDFs) are supported.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onLoadSample}
            disabled={loadingSample}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg cursor-pointer whitespace-nowrap disabled:opacity-60"
          >
            <FolderOpen className="w-4 h-4 text-emerald-900" />
            {loadingSample ? 'Loading sample...' : 'Load sample case'}
          </button>
          <button
            type="button"
            onClick={onContinue}
            disabled={ledgers.length === 0}
            className="px-5 py-2 text-sm font-semibold text-white bg-emerald-900 hover:bg-emerald-950 rounded-lg cursor-pointer whitespace-nowrap disabled:opacity-40 disabled:cursor-not-allowed"
          >
            Continue to Review
          </button>
        </div>
      </div>

      {/* Three drop zones */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Zone 1: Investment Ledger */}
        <div
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            if (e.dataTransfer.files.length) handleLedgerFiles(e.dataTransfer.files);
          }}
          className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-4"
        >
          <div className="space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-xs font-medium text-slate-500">Report 1 (Multiple allowed)</p>
                <h3 className="text-base font-bold text-slate-900">Investment Ledger Report</h3>
              </div>
              {ledgers.length > 0 && (
                <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0" />
              )}
            </div>

            <div
              onClick={() => ledgerInputRef.current?.click()}
              className="border border-dashed border-slate-300 hover:border-emerald-800 rounded-lg p-5 text-center cursor-pointer transition-colors bg-slate-50/70"
            >
              <input
                ref={ledgerInputRef}
                type="file"
                accept=".pdf,application/pdf"
                multiple
                className="hidden"
                onChange={(e) => {
                  if (e.target.files?.length) handleLedgerFiles(e.target.files);
                  e.target.value = '';
                }}
              />
              {busySlot === 'ledger' ? (
                <Loader2 className="w-6 h-6 text-emerald-800 animate-spin mx-auto" />
              ) : (
                <Upload className="w-6 h-6 text-slate-400 mx-auto" />
              )}
              <p className="text-sm font-medium text-slate-700 mt-2">
                Drop ledger PDF(s) or browse
              </p>
              <p className="text-xs text-slate-500 mt-0.5">One PDF per account or combined</p>
            </div>

            {ledgers.length > 0 && (
              <div className="text-xs space-y-1.5 pt-1">
                {ledgers.map((l) => (
                  <div
                    key={l.id}
                    className="flex items-center justify-between gap-2 py-1.5 px-2.5 bg-emerald-50/70 border border-emerald-200 rounded-md text-emerald-950"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold truncate font-mono tabular-nums">
                        A/C {l.accountNo} · {l.accountName || 'Borrower'}
                      </p>
                      <p className="text-emerald-800 tabular-nums">
                        {l.transactions.length} rows · To {formatDDMMYYYY(l.toDate || l.printDate)} · Bal{' '}
                        {l.currentBalance.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onSetLedgers(ledgers.filter((x) => x.id !== l.id))}
                      title="Remove ledger"
                      className="text-slate-500 hover:text-red-700 p-1 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            {slotErrors.ledger && (
              <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-md p-2.5">
                {slotErrors.ledger}
              </p>
            )}
          </div>

          {ocrEnabled && needsOcrFiles.ledger && (
            <button
              type="button"
              onClick={() => triggerOcr('ledger')}
              disabled={busySlot === 'ocr-ledger'}
              className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg cursor-pointer"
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
          className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-4"
        >
          <div className="space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-xs font-medium text-slate-500">Report 2</p>
                <h3 className="text-base font-bold text-slate-900">Customer Outstanding Report</h3>
              </div>
              {outstanding && <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0" />}
            </div>

            <div
              onClick={() => outInputRef.current?.click()}
              className="border border-dashed border-slate-300 hover:border-emerald-800 rounded-lg p-5 text-center cursor-pointer transition-colors bg-slate-50/70"
            >
              <input
                ref={outInputRef}
                type="file"
                accept=".pdf,application/pdf"
                className="hidden"
                onChange={(e) => {
                  handleOutstandingFile(e.target.files?.[0]);
                  e.target.value = '';
                }}
              />
              {busySlot === 'outstanding' ? (
                <Loader2 className="w-6 h-6 text-emerald-800 animate-spin mx-auto" />
              ) : (
                <FileSpreadsheet className="w-6 h-6 text-slate-400 mx-auto" />
              )}
              <p className="text-sm font-medium text-slate-700 mt-2">
                Drop Outstanding PDF or browse
              </p>
              <p className="text-xs text-slate-500 mt-0.5">CIS ID, CL Status, Grand Total</p>
            </div>

            {outstanding && (
              <div className="text-xs py-2 px-3 bg-emerald-50/70 border border-emerald-200 rounded-md text-emerald-950 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold">
                    {outstanding.customerName || 'Customer'} (CIS {outstanding.cisId || '-'})
                  </span>
                  <button
                    type="button"
                    onClick={() => onSetOutstanding(null)}
                    className="text-slate-500 hover:text-red-700 p-0.5 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
                <p className="text-emerald-800 tabular-nums">
                  {outstanding.accounts.length} account(s) · Status:{' '}
                  {outstanding.accounts.map((a) => a.status).join(', ')} · NET Out:{' '}
                  {outstanding.grandTotal.netOut.toLocaleString('en-US', {
                    minimumFractionDigits: 2,
                  })}
                </p>
              </div>
            )}

            {slotErrors.outstanding && (
              <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-md p-2.5">
                {slotErrors.outstanding}
              </p>
            )}
          </div>

          {ocrEnabled && needsOcrFiles.outstanding && (
            <button
              type="button"
              onClick={() => triggerOcr('outstanding')}
              disabled={busySlot === 'ocr-outstanding'}
              className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg cursor-pointer"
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
          className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-4"
        >
          <div className="space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-xs font-medium text-slate-500">Report 3</p>
                <h3 className="text-base font-bold text-slate-900">Party Performance Report</h3>
              </div>
              {partyPerformance && (
                <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0" />
              )}
            </div>

            <div
              onClick={() => ppInputRef.current?.click()}
              className="border border-dashed border-slate-300 hover:border-emerald-800 rounded-lg p-5 text-center cursor-pointer transition-colors bg-slate-50/70"
            >
              <input
                ref={ppInputRef}
                type="file"
                accept=".pdf,application/pdf"
                className="hidden"
                onChange={(e) => {
                  handlePartyPerformanceFile(e.target.files?.[0]);
                  e.target.value = '';
                }}
              />
              {busySlot === 'partyPerformance' ? (
                <Loader2 className="w-6 h-6 text-emerald-800 animate-spin mx-auto" />
              ) : (
                <FileText className="w-6 h-6 text-slate-400 mx-auto" />
              )}
              <p className="text-sm font-medium text-slate-700 mt-2">
                Drop Party Performance PDF or browse
              </p>
              <p className="text-xs text-slate-500 mt-0.5">Branch, Disbursement, Recovery</p>
            </div>

            {partyPerformance && (
              <div className="text-xs py-2 px-3 bg-emerald-50/70 border border-emerald-200 rounded-md text-emerald-950 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold">
                    {partyPerformance.branchName || 'Branch'} · {partyPerformance.customerName}
                  </span>
                  <button
                    type="button"
                    onClick={() => onSetPartyPerformance(null)}
                    className="text-slate-500 hover:text-red-700 p-0.5 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
                <p className="text-emerald-800 tabular-nums">
                  Print {formatDDMMYYYY(partyPerformance.printDate)} · Total Recovery:{' '}
                  {partyPerformance.customerTotal.total.recovery.toLocaleString('en-US', {
                    minimumFractionDigits: 2,
                  })}
                </p>
              </div>
            )}

            {slotErrors.partyPerformance && (
              <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-md p-2.5">
                {slotErrors.partyPerformance}
              </p>
            )}
          </div>

          {ocrEnabled && needsOcrFiles.partyPerformance && (
            <button
              type="button"
              onClick={() => triggerOcr('partyPerformance')}
              disabled={busySlot === 'ocr-partyPerformance'}
              className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg cursor-pointer"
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
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
          <div className="text-xs text-slate-600 space-y-0.5">
            <p className="font-semibold text-slate-800">
              Optional Gemini OCR fallback for scanned PDFs (OFF by default)
            </p>
            <p>
              Warning: If turned on and invoked on a scanned PDF, pages will be sent to
              Google&apos;s Gemini API. Standard text-layer bank PDFs are always parsed locally in
              your browser.
            </p>
          </div>
        </div>
        <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-800 shrink-0 cursor-pointer">
          <input
            type="checkbox"
            checked={ocrEnabled}
            onChange={(e) => setOcrEnabled(e.target.checked)}
            className="w-4 h-4 accent-emerald-900 rounded cursor-pointer"
          />
          Enable Gemini OCR fallback
        </label>
      </div>

      {allReady && (
        <div className="flex items-center justify-between bg-emerald-50 border border-emerald-200 rounded-xl px-5 py-3.5 text-sm text-emerald-950">
          <span className="font-medium">
            All three reports parsed successfully. Review extracted tables or proceed to Settings.
          </span>
          <button
            type="button"
            onClick={onContinue}
            className="px-4 py-1.5 text-xs font-semibold text-white bg-emerald-900 hover:bg-emerald-950 rounded-lg cursor-pointer whitespace-nowrap"
          >
            Review Data
          </button>
        </div>
      )}
    </div>
  );
}
