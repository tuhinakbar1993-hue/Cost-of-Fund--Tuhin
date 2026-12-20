import React, { useState } from 'react';
import { saveAs } from 'file-saver';
import {
  AlertCircle,
  AlertTriangle,
  Archive,
  FileSpreadsheet,
  FileText,
  FileType2,
  Loader2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { sheetToDocxBlob } from '../exporters/docx';
import { sheetToPdfBytes } from '../exporters/pdf';
import { sheetToXlsxBuffer } from '../exporters/xlsx';
import { buildAllExportsZip } from '../exporters/zip';
import { Sheet } from '../layout/types';
import { CofResult, SettlementResult, ValidationMessage } from '../types';
import { SheetPreview } from './SheetPreview';

interface OutputsStepProps {
  cofSheet: Sheet;
  settlementSheet: Sheet;
  cofResult: CofResult;
  settlementResult: SettlementResult;
  validations: ValidationMessage[];
  customerName: string;
  branchName: string;
}

export function OutputsStep({
  cofSheet,
  settlementSheet,
  cofResult,
  settlementResult,
  validations,
  customerName,
  branchName,
}: OutputsStepProps) {
  const [activeDoc, setActiveDoc] = useState<'cof' | 'settlement'>('cof');
  const [zoom, setZoom] = useState(0.85);
  const [downloading, setDownloading] = useState<string | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);

  const errors = validations.filter((v) => v.severity === 'error');
  const warnings = validations.filter((v) => v.severity === 'warning');
  const blocked = errors.length > 0;

  const handleDownload = async (
    key: string,
    fn: () => Promise<void>
  ) => {
    if (blocked) return;
    setDownloading(key);
    setExportError(null);
    try {
      await fn();
    } catch (err) {
      setExportError(err instanceof Error ? err.message : 'Export failed.');
    } finally {
      setDownloading(null);
    }
  };

  const downloadXlsx = (sheet: Sheet, filename: string) =>
    handleDownload(filename, async () => {
      const bytes = await sheetToXlsxBuffer(sheet);
      saveAs(
        new Blob([bytes.buffer as ArrayBuffer], {
          type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        }),
        filename
      );
    });

  const downloadDocx = (sheet: Sheet, filename: string) =>
    handleDownload(filename, async () => {
      const blob = await sheetToDocxBlob(sheet);
      saveAs(blob, filename);
    });

  const downloadPdf = (sheet: Sheet, filename: string) =>
    handleDownload(filename, async () => {
      const bytes = await sheetToPdfBytes(sheet);
      saveAs(new Blob([bytes.buffer as ArrayBuffer], { type: 'application/pdf' }), filename);
    });

  const downloadZip = () =>
    handleDownload('zip', async () => {
      const blob = await buildAllExportsZip(cofSheet, settlementSheet);
      saveAs(blob, 'Cost_of_Fund_and_Settlement_Summary.zip');
    });

  const fmtBdt = (n: number) =>
    n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-bold text-slate-900 tracking-tight">
            4. Generated Documents &amp; Exports
          </h2>
          <p className="text-sm text-slate-600 mt-1">
            {customerName || 'Borrower'}
            <span className="mx-2 text-slate-300" aria-hidden="true">·</span>
            {branchName || 'Branch'}
            <span className="mx-2 text-slate-300" aria-hidden="true">·</span>
            Live preview and exports share one layout model
          </p>
        </div>

        <button
          type="button"
          onClick={downloadZip}
          disabled={blocked || downloading !== null}
          className="btn-primary px-5 py-2.5 text-sm rounded-xl"
        >
          {downloading === 'zip' ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <Archive className="w-4 h-4" />
          )}
          Download all (ZIP)
        </button>
      </div>

      {/* Blocking errors & warnings */}
      {errors.length > 0 && (
        <div className="bg-rose-50 border border-rose-200 rounded-2xl p-4 space-y-2">
          <div className="flex items-center gap-2 text-sm font-bold text-rose-900">
            <AlertCircle className="w-4 h-4 text-rose-700 shrink-0" />
            Export is blocked until these errors are resolved:
          </div>
          {errors.map((e) => (
            <p key={e.id} className="text-xs text-rose-800 pl-6 leading-relaxed">
              <strong>{e.title}:</strong> {e.detail}
            </p>
          ))}
        </div>
      )}

      {warnings.length > 0 && (
        <div className="bg-amber-50/80 border border-amber-200/90 rounded-2xl p-4 space-y-1.5">
          {warnings.map((w) => (
            <div key={w.id} className="flex items-start gap-2.5 text-xs text-amber-950">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <span>
                <strong>{w.title}:</strong> {w.detail}
              </span>
            </div>
          ))}
        </div>
      )}

      {exportError && (
        <p className="text-sm text-rose-800 bg-rose-50 border border-rose-200 rounded-xl px-4 py-3">
          {exportError}
        </p>
      )}

      {/* Key Figures Summary Strip (hairline divided, single elevation) */}
      <div className="surface-card rounded-2xl overflow-hidden grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 divide-y sm:divide-y-0 sm:divide-x divide-slate-200/80">
        <div className="p-4">
          <p className="text-[11px] font-medium text-slate-500">Total Cost of Fund</p>
          <p className="text-base font-bold text-slate-900 font-mono tabular-nums mt-1">
            {fmtBdt(cofResult.totalCof)}
          </p>
        </div>
        <div className="p-4">
          <p className="text-[11px] font-medium text-slate-500">Already Realized</p>
          <p className="text-base font-bold text-slate-900 font-mono tabular-nums mt-1">
            {fmtBdt(cofResult.totalAlreadyRealized)}
          </p>
        </div>
        <div className="p-4">
          <p className="text-[11px] font-medium text-slate-500">Surplus / Deficit</p>
          <p className="text-base font-bold text-slate-900 font-mono tabular-nums mt-1">
            {fmtBdt(cofResult.surplusDeficit)}
          </p>
        </div>
        <div className="p-4">
          <p className="text-[11px] font-medium text-slate-500">Total Liability (A)</p>
          <p className="text-base font-bold text-slate-900 font-mono tabular-nums mt-1">
            {settlementResult.totalLiabilityA.toFixed(4)} Mn
          </p>
        </div>
        <div className="p-4">
          <p className="text-[11px] font-medium text-slate-500">Settlement Amt (B)</p>
          <p className="text-base font-bold text-slate-900 font-mono tabular-nums mt-1">
            {settlementResult.totalSettlementB.toFixed(4)} Mn
          </p>
        </div>
        <div className="p-4 bg-blue-50/50">
          <p className="text-[11px] font-medium text-[#1d4ed8]">Proposed Waiver (A-B)</p>
          <p className="text-base font-bold text-[#0f2557] font-mono tabular-nums mt-1">
            {settlementResult.proposedWaiverC.toFixed(4)} Mn
          </p>
        </div>
      </div>

      {/* Document Export Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="surface-card surface-card-hover rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-0.5">
            <h3 className="font-display text-sm font-bold text-slate-900">Cost of Fund</h3>
            <p className="text-xs text-slate-500">A4 Landscape · Sheet: Calculation of COF (2)</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={blocked || downloading !== null}
              onClick={() => downloadXlsx(cofSheet, 'Cost_of_Fund.xlsx')}
              className="btn-secondary px-3 py-1.5 text-xs rounded-lg text-teal-800 border-teal-200 hover:bg-teal-50 hover:border-teal-300"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              Excel
            </button>
            <button
              type="button"
              disabled={blocked || downloading !== null}
              onClick={() => downloadDocx(cofSheet, 'Cost_of_Fund.docx')}
              className="btn-secondary px-3 py-1.5 text-xs rounded-lg text-[#1d4ed8] border-blue-200 hover:bg-blue-50 hover:border-blue-300"
            >
              <FileType2 className="w-3.5 h-3.5" />
              Word
            </button>
            <button
              type="button"
              disabled={blocked || downloading !== null}
              onClick={() => downloadPdf(cofSheet, 'Cost_of_Fund.pdf')}
              className="btn-secondary px-3 py-1.5 text-xs rounded-lg text-rose-700 border-rose-200 hover:bg-rose-50 hover:border-rose-300"
            >
              <FileText className="w-3.5 h-3.5" />
              PDF
            </button>
          </div>
        </div>

        <div className="surface-card surface-card-hover rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-0.5">
            <h3 className="font-display text-sm font-bold text-slate-900">Settlement Summary</h3>
            <p className="text-xs text-slate-500">
              A4 Portrait · Print Area {settlementSheet.page.printArea || 'A1:L57'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={blocked || downloading !== null}
              onClick={() => downloadXlsx(settlementSheet, 'Settlement_Summary.xlsx')}
              className="btn-secondary px-3 py-1.5 text-xs rounded-lg text-teal-800 border-teal-200 hover:bg-teal-50 hover:border-teal-300"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              Excel
            </button>
            <button
              type="button"
              disabled={blocked || downloading !== null}
              onClick={() => downloadDocx(settlementSheet, 'Settlement_Summary.docx')}
              className="btn-secondary px-3 py-1.5 text-xs rounded-lg text-[#1d4ed8] border-blue-200 hover:bg-blue-50 hover:border-blue-300"
            >
              <FileType2 className="w-3.5 h-3.5" />
              Word
            </button>
            <button
              type="button"
              disabled={blocked || downloading !== null}
              onClick={() => downloadPdf(settlementSheet, 'Settlement_Summary.pdf')}
              className="btn-secondary px-3 py-1.5 text-xs rounded-lg text-rose-700 border-rose-200 hover:bg-rose-50 hover:border-rose-300"
            >
              <FileText className="w-3.5 h-3.5" />
              PDF
            </button>
          </div>
        </div>
      </div>

      {/* Live Preview controls */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex items-center gap-1 p-1 bg-slate-200/70 rounded-xl">
            <button
              type="button"
              onClick={() => setActiveDoc('cof')}
              className={`px-4 py-1.5 text-xs font-semibold rounded-lg transition-all duration-150 cursor-pointer whitespace-nowrap ${
                activeDoc === 'cof'
                  ? 'bg-white text-[#0f2557] shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Preview: Cost of Fund
            </button>
            <button
              type="button"
              onClick={() => setActiveDoc('settlement')}
              className={`px-4 py-1.5 text-xs font-semibold rounded-lg transition-all duration-150 cursor-pointer whitespace-nowrap ${
                activeDoc === 'settlement'
                  ? 'bg-white text-[#0f2557] shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Preview: Settlement Summary
            </button>
          </div>

          <div className="inline-flex items-center gap-1.5 p-1 bg-white border border-slate-200 rounded-xl text-xs text-slate-600 shadow-xs">
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(0.5, Number((z - 0.1).toFixed(2))))}
              className="p-1.5 rounded-lg hover:bg-slate-100 hover:text-slate-900 cursor-pointer transition-colors"
              aria-label="Zoom out"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <span className="font-mono tabular-nums w-12 text-center font-medium text-slate-800">
              {Math.round(zoom * 100)}%
            </span>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(1.4, Number((z + 0.1).toFixed(2))))}
              className="p-1.5 rounded-lg hover:bg-slate-100 hover:text-slate-900 cursor-pointer transition-colors"
              aria-label="Zoom in"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <SheetPreview
          sheet={activeDoc === 'cof' ? cofSheet : settlementSheet}
          zoom={zoom}
        />
      </div>
    </div>
  );
}
