import ExcelJS from 'exceljs';
import { CellBorders, Sheet } from '../layout/types';

function convertBorders(b?: CellBorders): Partial<ExcelJS.Borders> | undefined {
  if (!b) return undefined;
  const thin: ExcelJS.Border = { style: 'thin', color: { argb: 'FF000000' } };
  const out: Partial<ExcelJS.Borders> = {};
  if (b.top) out.top = thin;
  if (b.bottom) out.bottom = thin;
  if (b.left) out.left = thin;
  if (b.right) out.right = thin;
  return out;
}

export async function sheetToXlsxBuffer(sheet: Sheet): Promise<Uint8Array> {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Cost of Fund';
  wb.created = new Date();

  const ws = wb.addWorksheet(sheet.name, {
    properties: {
      defaultRowHeight: 14.5,
    },
    views: [{ showGridLines: sheet.page.viewShowGridLines ?? true }],
    pageSetup: {
      paperSize: 9, // A4
      orientation: sheet.page.orientation,
      fitToPage: sheet.page.fitToPage,
      fitToWidth: sheet.page.fitWidth,
      fitToHeight: sheet.page.fitHeight,
      horizontalCentered: sheet.page.hCenter,
      verticalCentered: sheet.page.vCenter,
      showGridLines: sheet.page.showGridLines,
      margins: {
        left: sheet.page.margins.left,
        right: sheet.page.margins.right,
        top: sheet.page.margins.top,
        bottom: sheet.page.margins.bottom,
        header: sheet.page.margins.header,
        footer: sheet.page.margins.footer,
      },
      ...(sheet.page.printArea ? { printArea: sheet.page.printArea } : {}),
    },
  });

  // Set column widths (preserve native Excel default width when flagged)
  ws.columns = sheet.columns.map((col) =>
    col.isDefaultWidth ? {} : { width: col.widthChars }
  );

  // Set row heights
  sheet.rows.forEach((row, idx) => {
    ws.getRow(idx + 1).height = row.heightPt;
  });

  // Populate cells
  for (const cell of sheet.cells) {
    const wsCell = ws.getCell(cell.r, cell.c);

    if (cell.formula !== undefined) {
      wsCell.value = {
        formula: cell.formula,
        result: cell.cachedValue instanceof Date ? cell.cachedValue : (cell.cachedValue ?? undefined),
      };
    } else if (cell.value !== undefined && cell.value !== null) {
      wsCell.value = cell.value;
    }

    wsCell.font = {
      name: cell.style.fontName,
      size: cell.style.fontSize,
      bold: Boolean(cell.style.bold),
      italic: Boolean(cell.style.italic),
      color: { argb: 'FF000000' },
    };

    if (cell.style.hAlign || cell.style.vAlign || cell.style.wrapText) {
      wsCell.alignment = {
        horizontal: cell.style.hAlign,
        vertical: cell.style.vAlign,
        wrapText: Boolean(cell.style.wrapText),
      };
    }

    if (cell.style.fillArgb) {
      wsCell.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: cell.style.fillArgb },
      };
    }

    const border = convertBorders(cell.style.borders);
    if (border) {
      wsCell.border = border;
    }

    if (cell.style.numFmt) {
      wsCell.numFmt = cell.style.numFmt;
    }
  }

  // Apply merges
  for (const m of sheet.merges) {
    ws.mergeCells(m.startRow, m.startCol, m.endRow, m.endCol);
  }

  const buffer = await wb.xlsx.writeBuffer();
  return new Uint8Array(buffer);
}
