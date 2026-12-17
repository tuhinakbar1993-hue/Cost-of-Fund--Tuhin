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

export async function extractPdfText(buffer: ArrayBuffer): Promise<ExtractedPdf> {
  ensureWorker();
  const data = new Uint8Array(buffer);
  const doc = await pdfjsLib.getDocument({ data, verbosity: 0 }).promise;
  const pages: PdfPageText[] = [];
  let totalChars = 0;

  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p);
    const tc = await page.getTextContent();
    const lines: { y: number; items: PdfTextItem[] }[] = [];

    for (const item of tc.items) {
      if (!('str' in item)) continue;
      const str = item.str;
      if (!str || !str.trim()) continue;
      const x = item.transform[4];
      const y = item.transform[5];
      totalChars += str.trim().length;

      let line = lines.find((l) => Math.abs(l.y - y) <= 2.5);
      if (!line) {
        line = { y, items: [] };
        lines.push(line);
      }
      line.items.push({ x, y, str: str.trim() });
    }

    lines.sort((a, b) => b.y - a.y);
    const pageLines: PdfLine[] = lines.map((l) => {
      l.items.sort((a, b) => a.x - b.x);
      return {
        y: l.y,
        items: l.items,
        text: l.items.map((i) => i.str).join(' ').replace(/\s+/g, ' ').trim(),
      };
    });

    pages.push({
      pageNumber: p,
      lines: pageLines,
      rawText: pageLines.map((l) => l.text).join('\n'),
    });
  }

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
