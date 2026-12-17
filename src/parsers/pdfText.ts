import * as pdfjsLib from 'pdfjs-dist';

let workerConfigured = false;

function ensureWorker() {
  if (!workerConfigured && typeof window !== 'undefined') {
    pdfjsLib.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.mjs';
    workerConfigured = true;
  }
}

export interface PdfTextItem {
  x: number;
  y: number;
  str: string;
}

export interface PdfLine {
  y: number;
  text: string;
  items: PdfTextItem[];
}

export interface PdfPageText {
  pageNumber: number;
  lines: PdfLine[];
  rawText: string;
}

export interface ExtractedPdf {
  pages: PdfPageText[];
  hasTextLayer: boolean;
  totalChars: number;
}

interface LineBucket {
  y: number;
  items: PdfTextItem[];
}

const Y_TOLERANCE = 2.5;

async function extractSinglePage(
  doc: pdfjsLib.PDFDocumentProxy,
  pageNumber: number
): Promise<{ page: PdfPageText; charCount: number }> {
  const page = await doc.getPage(pageNumber);
  const tc = await page.getTextContent();

  // O(1) spatial Y-bucket lookup instead of O(N^2) linear scan per item
  const buckets = new Map<number, LineBucket[]>();
  const allLines: LineBucket[] = [];
  let charCount = 0;

  for (let i = 0; i < tc.items.length; i++) {
    const item = tc.items[i];
    if (!('str' in item)) continue;
    const trimmed = item.str.trim();
    if (!trimmed) continue;

    const x = item.transform[4];
    const y = item.transform[5];
    charCount += trimmed.length;

    const bKey = Math.round(y / Y_TOLERANCE);
    let matched: LineBucket | undefined;

    for (let k = bKey - 1; k <= bKey + 1; k++) {
      const candidates = buckets.get(k);
      if (!candidates) continue;
      for (let j = 0; j < candidates.length; j++) {
        if (Math.abs(candidates[j].y - y) <= Y_TOLERANCE) {
          matched = candidates[j];
          break;
        }
      }
      if (matched) break;
    }

    if (!matched) {
      matched = { y, items: [] };
      allLines.push(matched);
      const list = buckets.get(bKey);
      if (list) list.push(matched);
      else buckets.set(bKey, [matched]);
    }
    matched.items.push({ x, y, str: trimmed });
  }

  allLines.sort((a, b) => b.y - a.y);

  const pageLines: PdfLine[] = new Array(allLines.length);
  const rawParts: string[] = new Array(allLines.length);

  for (let i = 0; i < allLines.length; i++) {
    const l = allLines[i];
    l.items.sort((a, b) => a.x - b.x);
    const text = l.items.map((it) => it.str).join(' ').replace(/\s+/g, ' ').trim();
    pageLines[i] = {
      y: l.y,
      items: l.items,
      text,
    };
    rawParts[i] = text;
  }

  return {
    page: {
      pageNumber,
      lines: pageLines,
      rawText: rawParts.join('\n'),
    },
    charCount,
  };
}

export async function extractPdfText(buffer: ArrayBuffer): Promise<ExtractedPdf> {
  ensureWorker();
  const data = new Uint8Array(buffer);
  const doc = await pdfjsLib.getDocument({ data, verbosity: 0 }).promise;

  // Parallel extraction across all pages for near-instant throughput
  const pageNumbers = Array.from({ length: doc.numPages }, (_, idx) => idx + 1);
  const pageResults = await Promise.all(pageNumbers.map((p) => extractSinglePage(doc, p)));

  const pages: PdfPageText[] = new Array(pageResults.length);
  let totalChars = 0;

  for (let i = 0; i < pageResults.length; i++) {
    pages[i] = pageResults[i].page;
    totalChars += pageResults[i].charCount;
  }

  // Release pdf.js document memory cleanly
  void doc.cleanup();

  return {
    pages,
    hasTextLayer: totalChars >= 30,
    totalChars,
  };
}

export function parseNumber(raw: string | undefined | null): number {
  if (!raw) return 0;
  const cleaned = raw.replace(/,/g, '').trim();
  if (!cleaned || cleaned === '-') return 0;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : 0;
}
