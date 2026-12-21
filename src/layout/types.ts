export type HorizontalAlign = 'left' | 'center' | 'right';
export type VerticalAlign = 'top' | 'middle' | 'bottom';

export interface CellBorders {
  top?: boolean;
  bottom?: boolean;
  left?: boolean;
  right?: boolean;
}

export interface CellStyle {
  fontName: 'Times New Roman';
  fontSize: number; // pt
  bold?: boolean;
  italic?: boolean;
  hAlign?: HorizontalAlign;
  vAlign?: VerticalAlign;
  wrapText?: boolean;
  fillArgb?: string; // e.g. 'FFEFEFEF', 'FFE2EFDA'
  borders?: CellBorders;
  numFmt?: string;
}

export type CellRawValue = string | number | Date | null;

export interface SheetCell {
  r: number; // 1-indexed row
  c: number; // 1-indexed col
  value?: CellRawValue;
  formula?: string;
  cachedValue?: CellRawValue;
  style: CellStyle;
}

export interface SheetMerge {
  startRow: number; // 1-indexed
  startCol: number; // 1-indexed
  endRow: number;
  endCol: number;
}

export interface SheetColumn {
  widthChars: number;
  widthPx: number;
  isDefaultWidth?: boolean;
}

export interface SheetRow {
  heightPt: number;
}

export interface SheetPageSetup {
  paper: 'A4';
  orientation: 'landscape' | 'portrait';
  margins: {
    left: number; // inches
    right: number;
    top: number;
    bottom: number;
    header: number;
    footer: number;
  };
  fitToPage: boolean;
  fitWidth: number;
  fitHeight: number;
  hCenter: boolean;
  vCenter: boolean;
  printArea?: string; // e.g. 'A1:L57'
  showGridLines: boolean;
  viewShowGridLines?: boolean;
  defaultRowHeightPt?: number;
}

export interface Sheet {
  name: string;
  columns: SheetColumn[];
  rows: SheetRow[];
  cells: SheetCell[];
  merges: SheetMerge[];
  page: SheetPageSetup;
}

export function allBorders(): CellBorders {
  return { top: true, bottom: true, left: true, right: true };
}

export function colLetter(c: number): string {
  let s = '';
  let n = c;
  while (n > 0) {
    const rem = (n - 1) % 26;
    s = String.fromCharCode(65 + rem) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

/**
 * Computes print scale factor shared by PDF and Word renderers so they match Excel print layout.
 */
export function computePrintScale(sheet: Sheet, maxRow?: number, maxCol?: number): {
  scale: number;
  contentWidthPt: number;
  contentHeightPt: number;
  availWidthPt: number;
  availHeightPt: number;
  pageWidthPt: number;
  pageHeightPt: number;
} {
  // A4 in points: 595.28 x 841.89
  const isLandscape = sheet.page.orientation === 'landscape';
  const pageWidthPt = isLandscape ? 841.89 : 595.28;
  const pageHeightPt = isLandscape ? 595.28 : 841.89;

  const availWidthPt =
    pageWidthPt - (sheet.page.margins.left + sheet.page.margins.right) * 72;
  const availHeightPt =
    pageHeightPt - (sheet.page.margins.top + sheet.page.margins.bottom) * 72;

  const colCount = maxCol ? Math.min(maxCol, sheet.columns.length) : sheet.columns.length;
  const rowCount = maxRow ? Math.min(maxRow, sheet.rows.length) : sheet.rows.length;

  const contentWidthPt = sheet.columns
    .slice(0, colCount)
    .reduce((sum, col) => sum + col.widthPx * 0.75, 0);
  const contentHeightPt = sheet.rows
    .slice(0, rowCount)
    .reduce((sum, row) => sum + row.heightPt, 0);

  const widthScale = sheet.page.fitWidth > 0 ? availWidthPt / contentWidthPt : 1;
  const heightScale = sheet.page.fitHeight > 0 ? availHeightPt / contentHeightPt : 1;

  const scale = Math.min(1, widthScale, heightScale);

  return {
    scale,
    contentWidthPt,
    contentHeightPt,
    availWidthPt,
    availHeightPt,
    pageWidthPt,
    pageHeightPt,
  };
}
