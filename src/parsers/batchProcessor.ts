import { LedgerReport, OutstandingReport, PartyPerformanceReport } from '../types';
import { parseLedgerPdf } from './ledger';
import {
  extractDocxContent,
  extractExcelContent,
  OfficeExtractionResult,
  tryParseLedgerFromTables,
  tryParseOutstandingFromTables,
  tryParsePartyPerformanceFromTables,
} from './officeExtract';
import { parseOutstandingPdf } from './outstanding';
import { parsePartyPerformancePdf } from './partyPerformance';
import { ExtractedPdf, extractPdfText } from './pdfText';

export type DocumentCategory = 'ledger' | 'outstanding' | 'partyPerformance' | 'unknown';
export type BatchFileStatus = 'success' | 'attention' | 'failed';

export interface BatchFileReportItem {
  id: string;
  file: File;
  fileName: string;
  fileSize: number;
  extension: string;
  category: DocumentCategory;
  status: BatchFileStatus;
  summary: string;
  durationMs: number;
  needsOcr: boolean;
  warnings: string[];
}

export interface BatchProcessOutput {
  items: BatchFileReportItem[];
  ledgers: LedgerReport[];
  outstanding: OutstandingReport | null;
  partyPerformance: PartyPerformanceReport | null;
  totalDurationMs: number;
}

export function getFileExtension(fileName: string): string {
  const idx = fileName.lastIndexOf('.');
  return idx >= 0 ? fileName.slice(idx + 1).toLowerCase() : '';
}

export function classifyDocument(text: string, fileName: string): DocumentCategory {
  const lowerText = text.toLowerCase();
  const lowerName = fileName.toLowerCase();

  let ledgerScore = 0;
  let outScore = 0;
  let ppScore = 0;

  if (/investment\s+ledger\s+report|a\/c\s*no\s*:|date\s+of\s+opening|debit\s+principal|b\/f/.test(lowerText)) {
    ledgerScore += 4;
  }
  if (/customer\s+outstanding\s+report|cis\s*id|unapplied\s*pro|net\s*out|grand\s*total/.test(lowerText)) {
    outScore += 4;
  }
  if (/party\s+performance|perform[ae]nce\s+report\s+of|customer\s+total|sanction\s+amount|disbursement\s+amt/.test(lowerText)) {
    ppScore += 4;
  }

  if (/ledger|^\d{9,}/.test(lowerName)) ledgerScore += 2;
  if (/outstanding/.test(lowerName)) outScore += 2;
  if (/party|performance/.test(lowerName)) ppScore += 2;

  const maxScore = Math.max(ledgerScore, outScore, ppScore);
  if (maxScore === 0) return 'unknown';
  if (ledgerScore === maxScore) return 'ledger';
  if (outScore === maxScore) return 'outstanding';
  return 'partyPerformance';
}

interface SingleFileResult {
  item: BatchFileReportItem;
  ledgers?: LedgerReport[];
  outstanding?: OutstandingReport;
  partyPerformance?: PartyPerformanceReport;
}

async function processSingleFile(file: File, index: number): Promise<SingleFileResult> {
  const t0 = performance.now();
  const ext = getFileExtension(file.name);
  const id = `batch-${index}-${file.name}-${file.size}`;

  if (!['pdf', 'docx', 'xlsx', 'xls'].includes(ext)) {
    return {
      item: {
        id,
        file,
        fileName: file.name,
        fileSize: file.size,
        extension: ext || 'file',
        category: 'unknown',
        status: 'failed',
        summary: `Unsupported format ".${ext || 'unknown'}". Upload PDF, Word (.docx), or Excel (.xlsx, .xls).`,
        durationMs: Math.round(performance.now() - t0),
        needsOcr: false,
        warnings: [],
      },
    };
  }

  try {
    let extracted: ExtractedPdf;
    let officeResult: OfficeExtractionResult | null = null;

    const buffer = await file.arrayBuffer();
    if (ext === 'pdf') {
      extracted = await extractPdfText(buffer);
    } else if (ext === 'docx') {
      officeResult = await extractDocxContent(buffer);
      extracted = officeResult.extracted;
    } else {
      officeResult = await extractExcelContent(buffer, ext as 'xlsx' | 'xls');
      extracted = officeResult.extracted;
    }

    const combinedText = extracted.pages.map((p) => p.rawText).join('\n');

    if (ext === 'pdf' && !extracted.hasTextLayer) {
      const guessedCategory = classifyDocument('', file.name);
      return {
        item: {
          id,
          file,
          fileName: file.name,
          fileSize: file.size,
          extension: ext,
          category: guessedCategory,
          status: 'attention',
          summary: 'Scanned PDF detected (no embedded text layer). Ready for Gemini OCR fallback.',
          durationMs: Math.round(performance.now() - t0),
          needsOcr: true,
          warnings: ['No readable text layer in PDF.'],
        },
      };
    }

    const category = classifyDocument(combinedText, file.name);

    if (category === 'ledger') {
      let parsed = parseLedgerPdf(extracted, file.name);
      if (parsed.every((p) => p.transactions.length === 0) && officeResult) {
        const tblParsed = tryParseLedgerFromTables(officeResult.tables, file.name);
        if (tblParsed.length > 0) parsed = tblParsed;
      }

      const totalRows = parsed.reduce((sum, l) => sum + l.transactions.length, 0);
      const warnings = parsed.flatMap((l) => l.warnings);
      const needsAttention = totalRows === 0;

      return {
        item: {
          id,
          file,
          fileName: file.name,
          fileSize: file.size,
          extension: ext,
          category: 'ledger',
          status: needsAttention ? 'attention' : 'success',
          summary: needsAttention
            ? 'Classified as Investment Ledger, but 0 transaction rows matched.'
            : `${parsed.length} account(s) · ${totalRows} transaction rows extracted`,
          durationMs: Math.round(performance.now() - t0),
          needsOcr: needsAttention && ext === 'pdf',
          warnings,
        },
        ledgers: parsed,
      };
    }

    if (category === 'outstanding') {
      let parsed = parseOutstandingPdf(extracted, file.name);
      if (parsed.accounts.length === 0 && officeResult) {
        const tblParsed = tryParseOutstandingFromTables(officeResult.tables, file.name);
        if (tblParsed) parsed = tblParsed;
      }

      const needsAttention = parsed.accounts.length === 0;
      return {
        item: {
          id,
          file,
          fileName: file.name,
          fileSize: file.size,
          extension: ext,
          category: 'outstanding',
          status: needsAttention ? 'attention' : 'success',
          summary: needsAttention
            ? 'Classified as Outstanding Report, but 0 account rows matched.'
            : `${parsed.customerName || 'Customer'} · ${parsed.accounts.length} account(s) · NET Out ${parsed.grandTotal.netOut.toLocaleString('en-US', { minimumFractionDigits: 2 })}`,
          durationMs: Math.round(performance.now() - t0),
          needsOcr: needsAttention && ext === 'pdf',
          warnings: parsed.warnings,
        },
        outstanding: parsed,
      };
    }

    if (category === 'partyPerformance') {
      let parsed = parsePartyPerformancePdf(extracted, file.name);
      if (parsed.uncertainFields.includes('customerTotal') && officeResult) {
        const tblParsed = tryParsePartyPerformanceFromTables(officeResult.tables, file.name);
        if (tblParsed) parsed = tblParsed;
      }

      const hasWarnings = parsed.warnings.length > 0;
      return {
        item: {
          id,
          file,
          fileName: file.name,
          fileSize: file.size,
          extension: ext,
          category: 'partyPerformance',
          status: hasWarnings ? 'attention' : 'success',
          summary: `${parsed.branchName || 'Branch'} · ${parsed.customerName || 'Customer'} · Recovery ${parsed.customerTotal.total.recovery.toLocaleString('en-US', { minimumFractionDigits: 2 })}`,
          durationMs: Math.round(performance.now() - t0),
          needsOcr: parsed.uncertainFields.includes('customerTotal') && ext === 'pdf',
          warnings: parsed.warnings,
        },
        partyPerformance: parsed,
      };
    }

    return {
      item: {
        id,
        file,
        fileName: file.name,
        fileSize: file.size,
        extension: ext,
        category: 'unknown',
        status: 'attention',
        summary: 'Could not auto-classify document type. Please upload into its specific slot below or verify file contents.',
        durationMs: Math.round(performance.now() - t0),
        needsOcr: ext === 'pdf',
        warnings: ['Document classification uncertain.'],
      },
    };
  } catch (err) {
    return {
      item: {
        id,
        file,
        fileName: file.name,
        fileSize: file.size,
        extension: ext,
        category: 'unknown',
        status: 'failed',
        summary: err instanceof Error ? err.message : 'Extraction failed.',
        durationMs: Math.round(performance.now() - t0),
        needsOcr: false,
        warnings: [],
      },
    };
  }
}

export async function processBulkFiles(
  files: FileList | File[],
  existingLedgers: LedgerReport[],
  existingOutstanding: OutstandingReport | null,
  existingPartyPerformance: PartyPerformanceReport | null
): Promise<BatchProcessOutput> {
  const start = performance.now();
  const fileArr = Array.from(files);

  // Concurrent worker pool (max 6 files at once)
  const concurrency = Math.min(6, Math.max(1, fileArr.length));
  const results: SingleFileResult[] = new Array(fileArr.length);
  let cursor = 0;

  const worker = async () => {
    while (true) {
      const idx = cursor++;
      if (idx >= fileArr.length) break;
      results[idx] = await processSingleFile(fileArr[idx], idx);
    }
  };

  await Promise.all(Array.from({ length: concurrency }, () => worker()));

  const ledgerMap = new Map<string, LedgerReport>();
  for (const l of existingLedgers) {
    ledgerMap.set(l.accountNo || l.id, l);
  }

  let nextOutstanding = existingOutstanding;
  let nextPartyPerformance = existingPartyPerformance;

  for (const r of results) {
    if (r.ledgers) {
      for (const l of r.ledgers) {
        if (l.transactions.length > 0 || !ledgerMap.has(l.accountNo || l.id)) {
          ledgerMap.set(l.accountNo || l.id, l);
        }
      }
    }
    if (r.outstanding && (r.outstanding.accounts.length > 0 || !nextOutstanding)) {
      nextOutstanding = r.outstanding;
    }
    if (r.partyPerformance) {
      nextPartyPerformance = r.partyPerformance;
    }
  }

  return {
    items: results.map((r) => r.item),
    ledgers: Array.from(ledgerMap.values()),
    outstanding: nextOutstanding,
    partyPerformance: nextPartyPerformance,
    totalDurationMs: Math.round(performance.now() - start),
  };
}
