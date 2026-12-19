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
          <h2 className="text-xl font-bold text-blue-950">4. Generated Documents &amp; Exports</h2>
          <p className="text-sm text-blue-900/75 mt-0.5">
            {customerName || 'Borrower'} · {branchName || 'Branch'} · Live preview and exports share
            one layout model.
          </p>
        </div>

        <button
          type="button"
          onClick={downloadZip}
          disabled={blocked || downloading !== null}
          className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-gradient-to-r from-blue-700 to-purple-700 hover:from-blue-800 hover:to-purple-800 rounded-lg cursor-pointer whitespace-nowrap disabled:opacity-40 disabled:cursor-not-allowed"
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
        <div className="bg-red-50 border border-red-200 rounded-xl p-4 space-y-2">
          <div className="flex items-center gap-2 text-sm font-bold text-red-900">
            <AlertCircle className="w-4 h-4 text-red-700" />
            Export is blocked until these errors are resolved:
          </div>
          {errors.map((e) => (
            <p key={e.id} className="text-xs text-red-800 pl-6">
              <strong>{e.title}:</strong> {e.detail}
            </p>
          ))}
        </div>
      )}

      {warnings.length > 0 && (
        <div className="bg-purple-50 border border-purple-200 rounded-xl p-3.5 space-y-1">
          {warnings.map((w) => (
            <div key={w.id} className="flex items-start gap-2 text-xs text-purple-950">
              <AlertTriangle className="w-4 h-4 text-purple-700 shrink-0 mt-0.5" />
              <span>
                <strong>{w.title}:</strong> {w.detail}
              </span>
            </div>
          ))}
        </div>
      )}

      {exportError && (
        <p className="text-sm text-red-800 bg-red-50 border border-red-200 rounded-lg px-4 py-2.5">
          {exportError}
        </p>
      )}

      {/* Key figures summary */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 glass-panel-strong border border-blue-200 rounded-xl p-4">
        <div>
          <p className="text-[11px] font-medium text-blue-900/65">Total Cost of Fund</p>
          <p className="text-base font-bold text-blue-950 font-mono tabular-nums mt-0.5">
            {fmtBdt(cofResult.totalCof)}
          </p>
        </div>
        <div>
          <p className="text-[11px] font-medium text-blue-900/65">Already Realized</p>
          <p className="text-base font-bold text-blue-950 font-mono tabular-nums mt-0.5">
            {fmtBdt(cofResult.totalAlreadyRealized)}
          </p>
        </div>
        <div>
          <p className="text-[11px] font-medium text-blue-900/65">Surplus / Deficit</p>
          <p className="text-base font-bold text-blue-950 font-mono tabular-nums mt-0.5">
            {fmtBdt(cofResult.surplusDeficit)}
          </p>
        </div>
        <div>
          <p className="text-[11px] font-medium text-blue-900/65">Total Liability (A)</p>
          <p className="text-base font-bold text-blue-950 font-mono tabular-nums mt-0.5">
            {settlementResult.totalLiabilityA.toFixed(4)} Mn
          </p>
        </div>
        <div>
          <p className="text-[11px] font-medium text-blue-900/65">Settlement Amt (B)</p>
          <p className="text-base font-bold text-blue-950 font-mono tabular-nums mt-0.5">
            {settlementResult.totalSettlementB.toFixed(4)} Mn
          </p>
        </div>
        <div>
          <p className="text-[11px] font-medium text-blue-900/65">Proposed Waiver (A-B)</p>
          <p className="text-base font-bold text-purple-800 font-mono tabular-nums mt-0.5">
            {settlementResult.proposedWaiverC.toFixed(4)} Mn
          </p>
        </div>
      </div>

      {/* Download buttons for both documents */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="glass-panel-strong border border-blue-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-blue-950">Cost of Fund</h3>
            <p className="text-xs text-blue-900/65">A4 Landscape · Sheet: Calculation of COF (2)</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={blocked || downloading !== null}
              onClick={() => downloadXlsx(cofSheet, 'Cost_of_Fund.xlsx')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-blue-950 bg-blue-50 border border-blue-200 hover:bg-blue-100 rounded-lg cursor-pointer disabled:opacity-40"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              Excel
            </button>
            <button
              type="button"
              disabled={blocked || downloading !== null}
              onClick={() => downloadDocx(cofSheet, 'Cost_of_Fund.docx')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-purple-950 bg-purple-50 border border-purple-200 hover:bg-purple-100 rounded-lg cursor-pointer disabled:opacity-40"
            >
              <FileType2 className="w-3.5 h-3.5" />
              Word
            </button>
            <button
              type="button"
              disabled={blocked || downloading !== null}
              onClick={() => downloadPdf(cofSheet, 'Cost_of_Fund.pdf')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-purple-950 bg-purple-50 border border-purple-200 hover:bg-purple-100 rounded-lg cursor-pointer disabled:opacity-40"
            >
              <FileText className="w-3.5 h-3.5" />
              PDF
            </button>
          </div>
        </div>

        <div className="glass-panel-strong border border-blue-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-blue-950">Settlement Summary</h3>
            <p className="text-xs text-blue-900/65">
              A4 Portrait · Print Area {settlementSheet.page.printArea || 'A1:E57'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={blocked || downloading !== null}
              onClick={() => downloadXlsx(settlementSheet, 'Settlement_Summary.xlsx')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-blue-950 bg-blue-50 border border-blue-200 hover:bg-blue-100 rounded-lg cursor-pointer disabled:opacity-40"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              Excel
            </button>
            <button
              type="button"
              disabled={blocked || downloading !== null}
              onClick={() => downloadDocx(settlementSheet, 'Settlement_Summary.docx')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-purple-950 bg-purple-50 border border-purple-200 hover:bg-purple-100 rounded-lg cursor-pointer disabled:opacity-40"
            >
              <FileType2 className="w-3.5 h-3.5" />
              Word
            </button>
            <button
              type="button"
              disabled={blocked || downloading !== null}
              onClick={() => downloadPdf(settlementSheet, 'Settlement_Summary.pdf')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-purple-950 bg-purple-50 border border-purple-200 hover:bg-purple-100 rounded-lg cursor-pointer disabled:opacity-40"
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
          <div className="flex items-center gap-1 p-1 bg-blue-100/80 rounded-lg">
            <button
              type="button"
              onClick={() => setActiveDoc('cof')}
              className={`px-4 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                activeDoc === 'cof'
                  ? 'bg-white text-blue-950 shadow-sm'
                  : 'text-blue-900/75 hover:text-blue-950'
              }`}
            >
              Preview: Cost of Fund
            </button>
            <button
              type="button"
              onClick={() => setActiveDoc('settlement')}
              className={`px-4 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                activeDoc === 'settlement'
                  ? 'bg-white text-blue-950 shadow-sm'
                  : 'text-blue-900/75 hover:text-blue-950'
              }`}
            >
              Preview: Settlement Summary
            </button>
          </div>

          <div className="flex items-center gap-2 text-xs text-blue-900/75">
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(0.5, Number((z - 0.1).toFixed(2))))}
              className="p-1.5 bg-white border border-blue-200 rounded-md hover:bg-blue-50 cursor-pointer"
              aria-label="Zoom out"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <span className="font-mono tabular-nums w-12 text-center">
              {Math.round(zoom * 100)}%
            </span>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(1.4, Number((z + 0.1).toFixed(2))))}
              className="p-1.5 bg-white border border-blue-200 rounded-md hover:bg-blue-50 cursor-pointer"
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
