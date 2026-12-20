import { jsPDF } from 'jspdf';
import { formatCellDisplay } from '../layout/formatCell';
import { computePrintScale, Sheet, SheetCell, SheetMerge } from '../layout/types';

interface LoadedFontSet {
  regular: string;
  bold: string;
  italic: string;
  boldItalic: string;
}

let cachedFonts: LoadedFontSet | null = null;

function arrayBufferToBase64(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

async function loadEmbeddedSerifFonts(): Promise<LoadedFontSet | null> {
  if (cachedFonts) return cachedFonts;
  if (typeof window === 'undefined' || typeof fetch === 'undefined') return null;

  try {
    const [reg, bold, italic, boldItalic] = await Promise.all([
      fetch('/fonts/LiberationSerif-Regular.ttf').then((r) => (r.ok ? r.arrayBuffer() : null)),
      fetch('/fonts/LiberationSerif-Bold.ttf').then((r) => (r.ok ? r.arrayBuffer() : null)),
      fetch('/fonts/LiberationSerif-Italic.ttf').then((r) => (r.ok ? r.arrayBuffer() : null)),
      fetch('/fonts/LiberationSerif-BoldItalic.ttf').then((r) => (r.ok ? r.arrayBuffer() : null)),
    ]);
    if (!reg || !bold || !italic || !boldItalic) return null;
    cachedFonts = {
      regular: arrayBufferToBase64(reg),
      bold: arrayBufferToBase64(bold),
      italic: arrayBufferToBase64(italic),
      boldItalic: arrayBufferToBase64(boldItalic),
    };
    return cachedFonts;
  } catch {
    return null;
  }
}

function parsePrintAreaBounds(sheet: Sheet): { maxRow: number; maxCol: number } {
  if (!sheet.page.printArea) {
    return { maxRow: sheet.rows.length, maxCol: sheet.columns.length };
  }
  const m = sheet.page.printArea.match(/^[A-Z]+\d+:([A-Z]+)(\d+)$/i);
  if (!m) {
    return { maxRow: sheet.rows.length, maxCol: sheet.columns.length };
  }
  const colStr = m[1].toUpperCase();
  let maxCol = 0;
  for (let i = 0; i < colStr.length; i++) {
    maxCol = maxCol * 26 + (colStr.charCodeAt(i) - 64);
  }
  const maxRow = Number(m[2]);
  return {
    maxRow: Math.min(maxRow, sheet.rows.length),
    maxCol: Math.min(maxCol, sheet.columns.length),
  };
}

function argbToRgb(argb: string): [number, number, number] {
  const hex = argb.length === 8 ? argb.slice(2) : argb;
  const r = parseInt(hex.slice(0, 2), 16);
  const g = parseInt(hex.slice(2, 4), 16);
  const b = parseInt(hex.slice(4, 6), 16);
  return [r, g, b];
}

export async function sheetToPdfBytes(sheet: Sheet): Promise<Uint8Array> {
  const { maxRow, maxCol } = parsePrintAreaBounds(sheet);
  const metrics = computePrintScale(sheet, maxRow, maxCol);
  const s = metrics.scale;

  const doc = new jsPDF({
    orientation: sheet.page.orientation,
    unit: 'pt',
    format: 'a4',
    compress: true,
  });

  const fonts = await loadEmbeddedSerifFonts();
  const fontFamily = fonts ? 'Tinos' : 'times';
  if (fonts) {
    doc.addFileToVFS('Tinos-Regular.ttf', fonts.regular);
    doc.addFont('Tinos-Regular.ttf', 'Tinos', 'normal');
    doc.addFileToVFS('Tinos-Bold.ttf', fonts.bold);
    doc.addFont('Tinos-Bold.ttf', 'Tinos', 'bold');
    doc.addFileToVFS('Tinos-Italic.ttf', fonts.italic);
    doc.addFont('Tinos-Italic.ttf', 'Tinos', 'italic');
    doc.addFileToVFS('Tinos-BoldItalic.ttf', fonts.boldItalic);
    doc.addFont('Tinos-BoldItalic.ttf', 'Tinos', 'bolditalic');
  }

  // Build quick lookup maps
  const cellMap = new Map<string, SheetCell>();
  for (const c of sheet.cells) {
    if (c.r <= maxRow && c.c <= maxCol) {
      cellMap.set(`${c.r}:${c.c}`, c);
    }
  }

  const mergeByAnchor = new Map<string, SheetMerge>();
  const mergedSkip = new Set<string>();
  for (const m of sheet.merges) {
    if (m.startRow > maxRow || m.startCol > maxCol) continue;
    const clampedEndRow = Math.min(m.endRow, maxRow);
    const clampedEndCol = Math.min(m.endCol, maxCol);
    mergeByAnchor.set(`${m.startRow}:${m.startCol}`, {
      ...m,
      endRow: clampedEndRow,
      endCol: clampedEndCol,
    });
    for (let r = m.startRow; r <= clampedEndRow; r++) {
      for (let c = m.startCol; c <= clampedEndCol; c++) {
        if (r !== m.startRow || c !== m.startCol) {
          mergedSkip.add(`${r}:${c}`);
        }
      }
    }
  }

  // Precompute scaled column X positions
  const colWidthsPt = sheet.columns
    .slice(0, maxCol)
    .map((c) => c.widthPx * 0.75 * s);
  const scaledContentWidth = colWidthsPt.reduce((a, b) => a + b, 0);

  const marginLeftPt = sheet.page.margins.left * 72;
  const marginTopPt = sheet.page.margins.top * 72;
  const marginBottomPt = sheet.page.margins.bottom * 72;

  const baseX = sheet.page.hCenter
    ? marginLeftPt + Math.max(0, (metrics.availWidthPt - scaledContentWidth) / 2)
    : marginLeftPt;

  const colOffsets: number[] = [baseX];
  for (let c = 0; c < maxCol; c++) {
    colOffsets.push(colOffsets[c] + colWidthsPt[c]);
  }

  const rowHeightsPt = sheet.rows.slice(0, maxRow).map((r) => r.heightPt * s);
  const scaledContentHeight = rowHeightsPt.reduce((a, b) => a + b, 0);

  const startY = sheet.page.vCenter
    ? marginTopPt + Math.max(0, (metrics.availHeightPt - scaledContentHeight) / 2)
    : marginTopPt;

  // Paginate rows if fitHeight === 0 and content exceeds 1 page
  const maxPageY = metrics.pageHeightPt - marginBottomPt;
  const rowPageAssignments: number[] = [];
  const rowYOffsets: number[] = [];
  let curPage = 0;
  let curY = startY;

  for (let r = 1; r <= maxRow; r++) {
    const h = rowHeightsPt[r - 1];
    if (sheet.page.fitHeight === 0 && curY + h > maxPageY + 0.5 && r > 1) {
      curPage++;
      curY = marginTopPt;
    }
    rowPageAssignments[r] = curPage;
    rowYOffsets[r] = curY;
    curY += h;
  }

  const totalPages = Math.max(1, curPage + 1);

  for (let pageIdx = 0; pageIdx < totalPages; pageIdx++) {
    if (pageIdx > 0) doc.addPage();

    for (let r = 1; r <= maxRow; r++) {
      if (rowPageAssignments[r] !== pageIdx) continue;

      for (let c = 1; c <= maxCol; c++) {
        const key = `${r}:${c}`;
        if (mergedSkip.has(key)) continue;

        const merge = mergeByAnchor.get(key);
        const endRow = merge ? merge.endRow : r;
        const endCol = merge ? merge.endCol : c;

        const cell = cellMap.get(key);
        const x = colOffsets[c - 1];
        const y = rowYOffsets[r];
        const w = colOffsets[endCol] - x;
        let h = 0;
        for (let rr = r; rr <= endRow; rr++) {
          if (rowPageAssignments[rr] === pageIdx) {
            h += rowHeightsPt[rr - 1];
          }
        }

        if (!cell && !merge) continue;

        const style = cell?.style;

        // Fill
        if (style?.fillArgb) {
          const [fr, fg, fb] = argbToRgb(style.fillArgb);
          doc.setFillColor(fr, fg, fb);
          doc.rect(x, y, w, h, 'F');
        }

        // Borders (check anchor cell and outer edges of merged region)
        const borders = style?.borders;
        if (borders) {
          doc.setDrawColor(0, 0, 0);
          doc.setLineWidth(0.5);
          if (borders.top) doc.line(x, y, x + w, y);
          if (borders.bottom) doc.line(x, y + h, x + w, y + h);
          if (borders.left) doc.line(x, y, x, y + h);
          if (borders.right) doc.line(x + w, y, x + w, y + h);
        }

        // Text
        if (cell) {
          const text = formatCellDisplay(cell);
          if (text) {
            const fontStyle =
              cell.style.bold && cell.style.italic
                ? 'bolditalic'
                : cell.style.bold
                  ? 'bold'
                  : cell.style.italic
                    ? 'italic'
                    : 'normal';
            const fontSizePt = Math.max(5.5, cell.style.fontSize * s);
            doc.setFont(fontFamily, fontStyle);
            doc.setFontSize(fontSizePt);
            doc.setTextColor(0, 0, 0);

            const padX = 2.5 * s;
            let drawW = w;
            if (
              !cell.style.wrapText &&
              !borders?.right &&
              (cell.style.hAlign || 'left') === 'left' &&
              endCol === c
            ) {
              let nextC = c + 1;
              while (nextC <= maxCol) {
                const nb = cellMap.get(`${r}:${nextC}`);
                if (mergedSkip.has(`${r}:${nextC}`)) break;
                if (nb && (formatCellDisplay(nb) || nb.style.borders?.left || nb.style.fillArgb)) break;
                drawW += colWidthsPt[nextC - 1];
                nextC++;
              }
            }
            const innerW = Math.max(2, drawW - padX * 2);
            const lines: string[] = cell.style.wrapText
              ? (doc.splitTextToSize(text, Math.max(2, w - padX * 2)) as string[])
              : [text];

            const lineHeight = fontSizePt * 1.15;
            const totalTextH = lines.length * lineHeight;

            let textBaseY: number;
            if (cell.style.vAlign === 'middle') {
              textBaseY = y + (h - totalTextH) / 2 + fontSizePt * 0.82;
            } else if (cell.style.vAlign === 'bottom') {
              textBaseY = y + h - totalTextH + fontSizePt * 0.82 - 1.5 * s;
            } else {
              // top
              textBaseY = y + fontSizePt * 0.88 + 1.2 * s;
            }

            const hAlign = cell.style.hAlign || 'left';
            const textX =
              hAlign === 'center'
                ? x + w / 2
                : hAlign === 'right'
                  ? x + w - padX
                  : x + padX;

            // Draw lines clipped within cell vertical bounds
            for (let li = 0; li < lines.length; li++) {
              const ly = textBaseY + li * lineHeight;
              if (ly > y + h + 1) break;
              doc.text(lines[li], textX, ly, {
                align: hAlign,
                maxWidth: cell.style.wrapText ? undefined : innerW,
              });
            }
          }
        }
      }
    }
  }

  return new Uint8Array(doc.output('arraybuffer'));
}
