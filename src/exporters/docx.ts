import {
  AlignmentType,
  BorderStyle,
  Document,
  HeightRule,
  Packer,
  PageOrientation,
  Paragraph,
  Table,
  TableCell,
  TableLayoutType,
  TableRow,
  TextRun,
  VerticalAlign,
  WidthType,
} from 'docx';
import { formatCellDisplay } from '../layout/formatCell';
import { computePrintScale, Sheet, SheetCell, SheetMerge } from '../layout/types';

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
  return {
    maxRow: Math.min(Number(m[2]), sheet.rows.length),
    maxCol: Math.min(maxCol, sheet.columns.length),
  };
}

const NONE_BORDER = { style: BorderStyle.NONE, size: 0, color: 'auto' };
const THIN_BORDER = { style: BorderStyle.SINGLE, size: 4, color: '000000' }; // 4/8pt = 0.5pt

export async function sheetToDocxBlob(sheet: Sheet): Promise<Blob> {
  const { maxRow, maxCol } = parsePrintAreaBounds(sheet);
  const metrics = computePrintScale(sheet, maxRow, maxCol);
  const s = metrics.scale;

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
    const endRow = Math.min(m.endRow, maxRow);
    const endCol = Math.min(m.endCol, maxCol);
    mergeByAnchor.set(`${m.startRow}:${m.startCol}`, {
      ...m,
      endRow,
      endCol,
    });
    for (let r = m.startRow; r <= endRow; r++) {
      for (let c = m.startCol; c <= endCol; c++) {
        if (r !== m.startRow || c !== m.startCol) {
          mergedSkip.add(`${r}:${c}`);
        }
      }
    }
  }

  const colWidthsTwips = sheet.columns
    .slice(0, maxCol)
    .map((col) => Math.max(40, Math.round(col.widthPx * 0.75 * s * 20)));

  const tableRows: TableRow[] = [];

  for (let r = 1; r <= maxRow; r++) {
    const rowHeightTwips = Math.max(30, Math.round(sheet.rows[r - 1].heightPt * s * 20));
    const rowCells: TableCell[] = [];

    for (let c = 1; c <= maxCol; c++) {
      const key = `${r}:${c}`;
      if (mergedSkip.has(key)) continue;

      const merge = mergeByAnchor.get(key);
      let colSpan = merge ? merge.endCol - merge.startCol + 1 : 1;
      const rowSpan = merge ? merge.endRow - merge.startRow + 1 : 1;

      const cell = cellMap.get(key);
      const style = cell?.style;
      const text = cell ? formatCellDisplay(cell) : '';

      // Word tables clip overflowing text; span empty unbordered neighbors (e.g., B10 label)
      let skipExtra = 0;
      if (
        text &&
        !style?.wrapText &&
        !style?.borders?.right &&
        (style?.hAlign || 'left') === 'left' &&
        colSpan === 1 &&
        rowSpan === 1
      ) {
        let nextC = c + 1;
        while (nextC <= maxCol) {
          if (mergedSkip.has(`${r}:${nextC}`) || mergeByAnchor.has(`${r}:${nextC}`)) break;
          const nb = cellMap.get(`${r}:${nextC}`);
          if (nb && (formatCellDisplay(nb) || nb.style.borders?.left || nb.style.fillArgb)) break;
          colSpan++;
          skipExtra++;
          nextC++;
        }
      }

      let cellWidthTwips = 0;
      for (let cc = c; cc < c + colSpan; cc++) {
        cellWidthTwips += colWidthsTwips[cc - 1];
      }
      if (skipExtra > 0) {
        c += skipExtra;
      }

      // Font size in half-points (rounded to nearest 0.5pt)
      const scaledPt = Math.max(5, Math.round((style?.fontSize ?? 10.5) * s * 2) / 2);
      const halfPoints = Math.round(scaledPt * 2);

      const alignment =
        style?.hAlign === 'center'
          ? AlignmentType.CENTER
          : style?.hAlign === 'right'
            ? AlignmentType.RIGHT
            : AlignmentType.LEFT;

      const verticalAlign =
        style?.vAlign === 'middle'
          ? VerticalAlign.CENTER
          : style?.vAlign === 'bottom'
            ? VerticalAlign.BOTTOM
            : VerticalAlign.TOP;

      const borders = style?.borders;
      const cellBorders = {
        top: borders?.top ? THIN_BORDER : NONE_BORDER,
        bottom: borders?.bottom ? THIN_BORDER : NONE_BORDER,
        left: borders?.left ? THIN_BORDER : NONE_BORDER,
        right: borders?.right ? THIN_BORDER : NONE_BORDER,
      };

      const fillHex = style?.fillArgb
        ? style.fillArgb.length === 8
          ? style.fillArgb.slice(2)
          : style.fillArgb
        : undefined;

      rowCells.push(
        new TableCell({
          columnSpan: colSpan > 1 ? colSpan : undefined,
          rowSpan: rowSpan > 1 ? rowSpan : undefined,
          width: { size: cellWidthTwips, type: WidthType.DXA },
          verticalAlign,
          margins: {
            top: 0,
            bottom: 0,
            left: 30,
            right: 30,
          },
          borders: cellBorders,
          shading: fillHex ? { fill: fillHex } : undefined,
          children: [
            new Paragraph({
              alignment,
              spacing: { before: 0, after: 0, line: 240 },
              children: text
                ? [
                    new TextRun({
                      text,
                      font: 'Times New Roman',
                      size: halfPoints,
                      bold: Boolean(style?.bold),
                      italics: Boolean(style?.italic),
                      color: '000000',
                    }),
                  ]
                : [],
            }),
          ],
        })
      );
    }

    tableRows.push(
      new TableRow({
        height: { value: rowHeightTwips, rule: HeightRule.EXACT },
        cantSplit: true,
        children: rowCells,
      })
    );
  }

  const table = new Table({
    layout: TableLayoutType.FIXED,
    alignment: sheet.page.hCenter ? AlignmentType.CENTER : AlignmentType.LEFT,
    columnWidths: colWidthsTwips,
    borders: {
      top: NONE_BORDER,
      bottom: NONE_BORDER,
      left: NONE_BORDER,
      right: NONE_BORDER,
      insideHorizontal: NONE_BORDER,
      insideVertical: NONE_BORDER,
    },
    rows: tableRows,
  });

  // A4 in twips: 11906 x 16838
  const isLandscape = sheet.page.orientation === 'landscape';

  const doc = new Document({
    sections: [
      {
        properties: {
          page: {
            size: {
              width: isLandscape ? 16838 : 11906,
              height: isLandscape ? 11906 : 16838,
              orientation: isLandscape
                ? PageOrientation.LANDSCAPE
                : PageOrientation.PORTRAIT,
            },
            margin: {
              top: Math.round(sheet.page.margins.top * 1440),
              bottom: Math.round(sheet.page.margins.bottom * 1440),
              left: Math.round(sheet.page.margins.left * 1440),
              right: Math.round(sheet.page.margins.right * 1440),
              header: Math.round(sheet.page.margins.header * 1440),
              footer: Math.round(sheet.page.margins.footer * 1440),
            },
          },
          verticalAlign: sheet.page.vCenter ? VerticalAlign.CENTER : VerticalAlign.TOP,
        },
        children: [table],
      },
    ],
  });

  return Packer.toBlob(doc);
}
