import type ExcelJS from 'exceljs';

/**
 * Definitive master template blueprint for `Settlement_Summary(2).xlsx`
 * Sheet: `Cust Name`, 57 rows x 12 columns (A:L), main content in B:K, print area A1:L57.
 */
export const SETTLEMENT_TEMPLATE = {
  sheetName: 'Cust Name',
  baseRowCount: 57,
  totalCols: 12, // A..L
  fillGreen: 'FFE2EFDA',
  borderColor: 'FF000000',
  fontColor: 'FF000000',
  fontName: 'Times New Roman' as const,
  // Exact Excel custom 4-decimal number formats (full 6-decimal numeric precision retained in cells)
  fmtMillionDash: '0.0000;\\-0.0000;"-"',
  fmtMillionZero: '0.0000',
  fmtMillionAcc: '_(* #,##0.0000_);_(* \\(#,##0.0000\\);_(* "-"??_);_(@_)',
  fmtPercent: '0.00%',
  // Excel default column width at Normal style (11pt Calibri) is 8.43 characters
  defaultColWidthChars: 8.43,
  columns: [
    { col: 'A', widthChars: 5.42578125, isDefaultWidth: false },
    { col: 'B', widthChars: 5.0, isDefaultWidth: false },
    { col: 'C', widthChars: 8.43, isDefaultWidth: true },
    { col: 'D', widthChars: 6.85546875, isDefaultWidth: false },
    { col: 'E', widthChars: 5.0, isDefaultWidth: false },
    { col: 'F', widthChars: 8.43, isDefaultWidth: true },
    { col: 'G', widthChars: 8.43, isDefaultWidth: true },
    { col: 'H', widthChars: 6.85546875, isDefaultWidth: false },
    { col: 'I', widthChars: 5.0, isDefaultWidth: false },
    { col: 'J', widthChars: 17.140625, isDefaultWidth: false },
    { col: 'K', widthChars: 24.0, isDefaultWidth: false },
    { col: 'L', widthChars: 3.7109375, isDefaultWidth: false },
  ] as const,
  colStart: {
    A: 1,
    B: 2,
    C: 3,
    D: 4,
    E: 5,
    F: 6,
    G: 7,
    H: 8,
    I: 9,
    J: 10,
    K: 11,
    L: 12,
  },
  rowHeights: {
    header1: 18.75, // Row 1
    spacerThin: 2.25, // Row 4
    proprietor: 16.5, // Row 7
    standard: 14.45, // Rows 2-3, 5-6, 8-57+ (and worksheet defaultRowHeight)
  },
  page: {
    paper: 'A4' as const,
    paperSize: 9, // A4 in Excel
    orientation: 'portrait' as const,
    margins: {
      left: 0.25,
      right: 0.25,
      top: 0.75,
      bottom: 0.75,
      header: 0.3,
      footer: 0.3,
    },
    fitToPage: true,
    fitWidth: 1,
    fitHeight: 1,
    hCenter: true,
    vCenter: true,
    showGridLines: false,
    viewShowGridLines: false,
  },
} as const;

/**
 * Exact 59 merged cell ranges from the reference `Settlement_Summary(2).xlsx` workbook.
 */
export const SETTLEMENT_BASE_MERGES: readonly string[] = [
  'B1:K1',
  'B2:K2',
  'B3:K3',
  'B4:K4',
  'B5:K5',
  'B6:K6',
  'B7:K7',
  'B8:K8',
  'B9:K9',
  'B10:K10',
  'B11:K11',
  'C12:J12',
  'C13:J13',
  'C14:J14',
  'C15:J15',
  'C16:J16',
  'C17:J17',
  'C18:J18',
  'C19:J19',
  'B20:J20',
  'B21:K21',
  'B22:K22',
  'C23:J23',
  'C24:J24',
  'C25:J25',
  'C26:J26',
  'C27:J27',
  'B28:J28',
  'B29:K29',
  'B30:J30',
  'B31:K31',
  'C32:J32',
  'C33:J33',
  'C34:J34',
  'C35:J35',
  'C36:J36',
  'C37:J37',
  'C38:J38',
  'C39:J39',
  'C40:J40',
  'B41:J41',
  'B42:K42',
  'C43:J43',
  'C44:J44',
  'C45:J45',
  'C46:J46',
  'B47:K47',
  'C48:J48',
  'C49:E49',
  'F49:K49',
  'C50:E50',
  'F50:K50',
  'B51:K51',
  'B52:K52',
  'C53:K53',
  'C54:K54',
  'C55:K55',
  'C56:K56',
  'C57:K57',
] as const;

/**
 * Exact expected formulas for the Settlement Summary template.
 */
export const SETTLEMENT_EXPECTED_FORMULAS: Readonly<Record<string, string>> = {
  B25: 'B24+1',
  B26: 'B25+1',
  B27: 'B26+1',
  K20: 'SUM(K13:K19)',
  K28: 'SUM(K24:K26)-K27',
  K30: '(K20-K28)',
  K33: 'K13',
  K34: 'K14',
  K35: 'K15',
  K37: 'SUM(K33:K36)',
  K38: 'K17',
  K39: 'K18',
  K41: 'SUM(K33:K40)-K37',
};

/**
 * Anchor cells that must carry the exact #E2EFDA green fill.
 */
export const SETTLEMENT_GREEN_FILL_CELLS: readonly string[] = [
  'B11',
  'B12',
  'C12',
  'K12',
  'B22',
  'B23',
  'C23',
  'K23',
  'B30',
  'K30',
  'B32',
  'C32',
  'K32',
  'B43',
  'C43',
  'K43',
  'B48',
  'C48',
  'K48',
  'B52',
] as const;

/**
 * Blank spacer rows (merged B<r>:K<r>, no border, no fill).
 */
export const SETTLEMENT_SPACER_ROWS: readonly number[] = [4, 21, 29, 31, 42, 47, 51];

/**
 * Exact expected number formats by cell address.
 */
export const SETTLEMENT_EXPECTED_NUMFMTS: Readonly<Record<string, string>> = {
  K13: SETTLEMENT_TEMPLATE.fmtMillionDash,
  K14: SETTLEMENT_TEMPLATE.fmtMillionZero,
  K15: SETTLEMENT_TEMPLATE.fmtMillionDash,
  K16: SETTLEMENT_TEMPLATE.fmtMillionDash,
  K17: SETTLEMENT_TEMPLATE.fmtMillionDash,
  K18: SETTLEMENT_TEMPLATE.fmtMillionDash,
  K19: SETTLEMENT_TEMPLATE.fmtMillionDash,
  K20: SETTLEMENT_TEMPLATE.fmtMillionDash,
  K24: SETTLEMENT_TEMPLATE.fmtMillionDash,
  K25: SETTLEMENT_TEMPLATE.fmtMillionDash,
  K26: SETTLEMENT_TEMPLATE.fmtMillionDash,
  K27: SETTLEMENT_TEMPLATE.fmtMillionDash,
  K28: SETTLEMENT_TEMPLATE.fmtMillionDash,
  K30: SETTLEMENT_TEMPLATE.fmtMillionAcc,
  K33: SETTLEMENT_TEMPLATE.fmtMillionDash,
  K34: SETTLEMENT_TEMPLATE.fmtMillionZero,
  K35: SETTLEMENT_TEMPLATE.fmtMillionDash,
  K36: SETTLEMENT_TEMPLATE.fmtMillionDash,
  K37: SETTLEMENT_TEMPLATE.fmtMillionDash,
  K38: SETTLEMENT_TEMPLATE.fmtMillionDash,
  K39: SETTLEMENT_TEMPLATE.fmtMillionDash,
  K40: SETTLEMENT_TEMPLATE.fmtMillionDash,
  K41: SETTLEMENT_TEMPLATE.fmtMillionDash,
  K44: SETTLEMENT_TEMPLATE.fmtMillionDash,
  K45: SETTLEMENT_TEMPLATE.fmtMillionDash,
};

export interface TemplateValidationIssue {
  category:
    | 'metadata'
    | 'merges'
    | 'dimensions'
    | 'font'
    | 'fill'
    | 'border'
    | 'alignment'
    | 'wrap'
    | 'numFmt'
    | 'formula'
    | 'pageSetup'
    | 'excelCompat';
  cellOrRange: string;
  message: string;
}

export interface TemplateValidationResult {
  valid: boolean;
  checkedCount: number;
  issues: TemplateValidationIssue[];
}

function approxEq(a: number | undefined, b: number, tol = 1e-4): boolean {
  return typeof a === 'number' && Math.abs(a - b) <= tol;
}

function getExpectedMerges(lastRow: number): string[] {
  const out = [...SETTLEMENT_BASE_MERGES];
  for (let r = 58; r <= lastRow; r++) {
    out.push(`C${r}:K${r}`);
  }
  return out;
}

function hasAllThinBlackBorders(border: Partial<ExcelJS.Borders> | undefined): boolean {
  if (!border) return false;
  const sides: Array<'top' | 'bottom' | 'left' | 'right'> = ['top', 'bottom', 'left', 'right'];
  return sides.every(
    (s) => border[s]?.style === 'thin' && (border[s]?.color?.argb ?? '').toUpperCase() === 'FF000000'
  );
}

export interface TemplateValidationOptions {
  /** Enable when validating a workbook reloaded via ExcelJS wb.xlsx.load() (handles ExcelJS parser truncating 10.5pt to 10 and stripping backslash before '-'). */
  readBack?: boolean;
}

/**
 * Performs comprehensive automated validation of a generated Settlement Summary
 * ExcelJS workbook against the master `Settlement_Summary(2).xlsx` blueprint.
 */
export function validateSettlementWorkbook(
  wb: ExcelJS.Workbook,
  options: TemplateValidationOptions = {}
): TemplateValidationResult {
  const { readBack = false } = options;
  const issues: TemplateValidationIssue[] = [];
  let checkedCount = 0;

  const ws = wb.getWorksheet(SETTLEMENT_TEMPLATE.sheetName);
  checkedCount++;
  if (!ws) {
    return {
      valid: false,
      checkedCount,
      issues: [
        {
          category: 'metadata',
          cellOrRange: 'sheet',
          message: `Missing worksheet named "${SETTLEMENT_TEMPLATE.sheetName}".`,
        },
      ],
    };
  }

  const lastRow = Math.max(SETTLEMENT_TEMPLATE.baseRowCount, ws.rowCount);

  // 1. Page Setup, Print Area & Margins (A4 Portrait, centered, fit-to-page, no gridlines)
  const ps = ws.pageSetup;
  const expectedPrintArea = `A1:L${lastRow}`;
  const pageChecks: Array<[boolean, string]> = [
    [ps.paperSize === SETTLEMENT_TEMPLATE.page.paperSize, `Expected A4 paperSize=9, got ${ps.paperSize}`],
    [ps.orientation === SETTLEMENT_TEMPLATE.page.orientation, `Expected portrait orientation, got ${ps.orientation}`],
    [ps.fitToPage === true, `Expected fitToPage=true, got ${ps.fitToPage}`],
    [ps.fitToWidth === 1, `Expected fitToWidth=1, got ${ps.fitToWidth}`],
    [ps.fitToHeight === 1, `Expected fitToHeight=1, got ${ps.fitToHeight}`],
    [ps.horizontalCentered === true, `Expected horizontalCentered=true, got ${ps.horizontalCentered}`],
    [ps.verticalCentered === true, `Expected verticalCentered=true, got ${ps.verticalCentered}`],
    [ps.showGridLines === false, `Expected pageSetup.showGridLines=false, got ${ps.showGridLines}`],
    [ws.views?.[0]?.showGridLines === false, `Expected view showGridLines=false, got ${ws.views?.[0]?.showGridLines}`],
    [ps.printArea === expectedPrintArea, `Expected printArea="${expectedPrintArea}", got "${ps.printArea}"`],
    [approxEq(ps.margins?.left, 0.25), `Expected left margin 0.25, got ${ps.margins?.left}`],
    [approxEq(ps.margins?.right, 0.25), `Expected right margin 0.25, got ${ps.margins?.right}`],
    [approxEq(ps.margins?.top, 0.75), `Expected top margin 0.75, got ${ps.margins?.top}`],
    [approxEq(ps.margins?.bottom, 0.75), `Expected bottom margin 0.75, got ${ps.margins?.bottom}`],
    [approxEq(ps.margins?.header, 0.3), `Expected header margin 0.30, got ${ps.margins?.header}`],
    [approxEq(ps.margins?.footer, 0.3), `Expected footer margin 0.30, got ${ps.margins?.footer}`],
  ];
  for (const [ok, message] of pageChecks) {
    checkedCount++;
    if (!ok) issues.push({ category: 'pageSetup', cellOrRange: 'pageSetup', message });
  }

  // 2. Column Widths
  for (let i = 0; i < SETTLEMENT_TEMPLATE.columns.length; i++) {
    const spec = SETTLEMENT_TEMPLATE.columns[i];
    const col = ws.getColumn(i + 1);
    checkedCount++;
    if (spec.isDefaultWidth) {
      if (typeof col.width === 'number') {
        issues.push({
          category: 'dimensions',
          cellOrRange: spec.col,
          message: `Column ${spec.col} should retain Excel default width, got ${col.width}.`,
        });
      }
    } else if (!approxEq(col.width, spec.widthChars, 0.01)) {
      issues.push({
        category: 'dimensions',
        cellOrRange: spec.col,
        message: `Column ${spec.col} width expected ${spec.widthChars}, got ${col.width}.`,
      });
    }
  }

  // 3. Row Heights & Default Row Height
  checkedCount++;
  if (!approxEq(ws.properties.defaultRowHeight, SETTLEMENT_TEMPLATE.rowHeights.standard, 0.01)) {
    issues.push({
      category: 'dimensions',
      cellOrRange: 'defaultRowHeight',
      message: `Expected defaultRowHeight ${SETTLEMENT_TEMPLATE.rowHeights.standard}, got ${ws.properties.defaultRowHeight}.`,
    });
  }
  for (let r = 1; r <= lastRow; r++) {
    const minExpected =
      r === 1
        ? SETTLEMENT_TEMPLATE.rowHeights.header1
        : r === 4
          ? SETTLEMENT_TEMPLATE.rowHeights.spacerThin
          : r === 7
            ? SETTLEMENT_TEMPLATE.rowHeights.proprietor
            : SETTLEMENT_TEMPLATE.rowHeights.standard;
    const actual = ws.getRow(r).height;
    checkedCount++;
    if (typeof actual !== 'number' || actual + 0.01 < minExpected) {
      issues.push({
        category: 'dimensions',
        cellOrRange: `Row ${r}`,
        message: `Row ${r} height expected >= ${minExpected}, got ${actual}.`,
      });
    }
  }

  // 4. Merged Cell Ranges (exact match, no missing or extra merges)
  const expectedMerges = getExpectedMerges(lastRow);
  const expectedMergeSet = new Set(expectedMerges);
  const actualMerges = ws.model.merges ?? [];
  const actualMergeSet = new Set(actualMerges);

  for (const m of expectedMerges) {
    checkedCount++;
    if (!actualMergeSet.has(m)) {
      issues.push({ category: 'merges', cellOrRange: m, message: `Missing required merged range ${m}.` });
    }
  }
  for (const m of actualMerges) {
    checkedCount++;
    if (!expectedMergeSet.has(m)) {
      issues.push({ category: 'merges', cellOrRange: m, message: `Unexpected extra merged range ${m}.` });
    }
  }

  // 5. Formulas & References
  for (const [addr, expectedFormula] of Object.entries(SETTLEMENT_EXPECTED_FORMULAS)) {
    const val = ws.getCell(addr).value;
    const actualFormula =
      val && typeof val === 'object' && 'formula' in val ? val.formula : undefined;
    checkedCount++;
    if (actualFormula !== expectedFormula) {
      issues.push({
        category: 'formula',
        cellOrRange: addr,
        message: `Formula mismatch at ${addr}: expected "${expectedFormula}", got "${actualFormula}".`,
      });
    }
  }

  // 6. Number Formats
  const normalizeNumFmt = (fmt: string | undefined) =>
    readBack && fmt ? fmt.replace(/\\([-()])/g, '$1') : fmt;
  for (const [addr, expectedFmt] of Object.entries(SETTLEMENT_EXPECTED_NUMFMTS)) {
    const actualFmt = ws.getCell(addr).numFmt;
    checkedCount++;
    if (normalizeNumFmt(actualFmt) !== normalizeNumFmt(expectedFmt)) {
      issues.push({
        category: 'numFmt',
        cellOrRange: addr,
        message: `Number format mismatch at ${addr}: expected "${expectedFmt}", got "${actualFmt}".`,
      });
    }
  }
  const k46 = ws.getCell('K46');
  const k46Val = k46.value;
  const k46IsNumericOrFormula =
    typeof k46Val === 'number' ||
    (k46Val !== null && typeof k46Val === 'object' && 'formula' in k46Val);
  if (k46IsNumericOrFormula) {
    checkedCount++;
    if (k46.numFmt !== SETTLEMENT_TEMPLATE.fmtPercent) {
      issues.push({
        category: 'numFmt',
        cellOrRange: 'K46',
        message: `Expected K46 percentage format "${SETTLEMENT_TEMPLATE.fmtPercent}", got "${k46.numFmt}".`,
      });
    }
  }

  // 7. Fonts, Boldness, Alignments & Text Wrapping
  const checkFont = (addr: string, size: number, bold: boolean) => {
    const f = ws.getCell(addr).font;
    checkedCount++;
    if (f?.name !== SETTLEMENT_TEMPLATE.fontName) {
      issues.push({
        category: 'font',
        cellOrRange: addr,
        message: `Expected font "${SETTLEMENT_TEMPLATE.fontName}" at ${addr}, got "${f?.name}".`,
      });
    }
    if (readBack && size === 10.5) {
      if (!approxEq(f?.size, 10.5, 0.01) && !approxEq(f?.size, 10, 0.01)) {
        issues.push({
          category: 'font',
          cellOrRange: addr,
          message: `Expected font size ${size} at ${addr}, got ${f?.size}.`,
        });
      }
    } else if (!approxEq(f?.size, size, 0.01)) {
      issues.push({
        category: 'font',
        cellOrRange: addr,
        message: `Expected font size ${size} at ${addr}, got ${f?.size}.`,
      });
    }
    if (Boolean(f?.bold) !== bold) {
      issues.push({
        category: 'font',
        cellOrRange: addr,
        message: `Expected bold=${bold} at ${addr}, got ${Boolean(f?.bold)}.`,
      });
    }
  };

  const checkAlign = (
    addr: string,
    hAlign: ExcelJS.Alignment['horizontal'],
    vAlign: ExcelJS.Alignment['vertical'],
    wrapText?: boolean
  ) => {
    const a = ws.getCell(addr).alignment;
    checkedCount++;
    if (a?.horizontal !== hAlign || a?.vertical !== vAlign) {
      issues.push({
        category: 'alignment',
        cellOrRange: addr,
        message: `Alignment mismatch at ${addr}: expected (${hAlign}, ${vAlign}), got (${a?.horizontal}, ${a?.vertical}).`,
      });
    }
    if (wrapText !== undefined && Boolean(a?.wrapText) !== wrapText) {
      issues.push({
        category: 'wrap',
        cellOrRange: addr,
        message: `wrapText mismatch at ${addr}: expected ${wrapText}, got ${Boolean(a?.wrapText)}.`,
      });
    }
  };

  checkFont('B1', 12, true);
  checkAlign('B1', 'center', 'top', true);
  checkFont('B2', 10.5, true);
  checkAlign('B2', 'center', 'top');
  checkFont('B3', 10.5, true);
  checkAlign('B3', 'center', 'top');

  for (let r = 5; r <= 9; r++) {
    checkFont(`B${r}`, 10.5, true);
    checkAlign(`B${r}`, 'left', 'top', true);
  }
  checkFont('B10', 10.5, true);
  checkAlign('B10', 'left', 'top');

  for (const addr of ['B11', 'B22', 'B30', 'B52']) {
    checkFont(addr, 10.5, true);
    checkAlign(addr, 'left', 'top');
  }

  for (const addr of ['B12', 'C12', 'K12', 'B23', 'C23', 'K23', 'B32', 'C32', 'K32', 'B43', 'K43', 'B48', 'C48', 'K48']) {
    checkFont(addr, 10.5, true);
    checkAlign(addr, 'center', 'top');
  }
  checkFont('C43', 10.5, true);
  checkAlign('C43', 'left', 'top', true);

  for (const addr of ['B20', 'B28', 'C37', 'B41', 'K20', 'K28', 'K30', 'K41']) {
    checkFont(addr, 10.5, true);
    checkAlign(addr, 'right', 'top');
  }
  checkFont('K37', 10.5, true);
  checkAlign('K37', 'right', 'middle');

  for (const r of [13, 14, 15, 16, 17, 18, 19, 24, 25, 26, 27, 33, 34, 35, 36, 38, 39, 40, 44, 45]) {
    checkFont(`B${r}`, 10.5, false);
    checkAlign(`B${r}`, 'center', 'top');
    checkFont(`C${r}`, 10.5, false);
    checkAlign(`C${r}`, 'left', 'top');
    checkFont(`K${r}`, 10.5, false);
    checkAlign(`K${r}`, 'right', 'top');
  }

  for (let r = 53; r <= lastRow; r++) {
    checkFont(`B${r}`, 10.5, false);
    checkAlign(`B${r}`, 'center', 'middle');
    checkFont(`C${r}`, 10.5, false);
    checkAlign(`C${r}`, 'left', 'top', true);
  }

  // 8. Green Fills (#E2EFDA) & Borders
  const greenSet = new Set(SETTLEMENT_GREEN_FILL_CELLS);
  for (const addr of SETTLEMENT_GREEN_FILL_CELLS) {
    const fill = ws.getCell(addr).fill;
    const argb = fill && fill.type === 'pattern' ? fill.fgColor?.argb?.toUpperCase() : undefined;
    checkedCount++;
    if (argb !== SETTLEMENT_TEMPLATE.fillGreen) {
      issues.push({
        category: 'fill',
        cellOrRange: addr,
        message: `Expected fill ${SETTLEMENT_TEMPLATE.fillGreen} at ${addr}, got ${argb ?? 'none'}.`,
      });
    }
  }

  // Ensure no unexpected fills appear on non-green anchor cells
  for (const addr of ['B1', 'B2', 'B3', 'B5', 'B10', 'B13', 'K13', 'K20', 'K28', 'K37', 'K41', 'B53', 'C53']) {
    if (greenSet.has(addr)) continue;
    const fill = ws.getCell(addr).fill;
    const hasFill = fill && fill.type === 'pattern' && fill.pattern === 'solid';
    checkedCount++;
    if (hasFill) {
      issues.push({
        category: 'fill',
        cellOrRange: addr,
        message: `Unexpected background fill at ${addr}.`,
      });
    }
  }

  // Verify thin black borders on table/banner anchors & no borders on spacers / row 10
  for (const addr of ['B1', 'B5', 'B11', 'B12', 'K12', 'K20', 'K28', 'K30', 'K37', 'K41', 'B43', 'B48', 'B52', 'B53', 'C53']) {
    checkedCount++;
    if (!hasAllThinBlackBorders(ws.getCell(addr).border)) {
      issues.push({
        category: 'border',
        cellOrRange: addr,
        message: `Expected thin black continuous borders at ${addr}.`,
      });
    }
  }

  for (const r of [...SETTLEMENT_SPACER_ROWS, 10]) {
    const border = ws.getCell(`B${r}`).border;
    const hasAnyBorder = Boolean(border?.top || border?.bottom || border?.left || border?.right);
    checkedCount++;
    if (hasAnyBorder) {
      issues.push({
        category: 'border',
        cellOrRange: `B${r}:K${r}`,
        message: `Row ${r} must not have borders.`,
      });
    }
  }

  // 9. Exact Static Labels Check & Excel Compatibility
  const staticChecks: Array<[string, string]> = [
    ['B10', 'Figure in BDT Million'],
    ['B12', 'SL'],
    ['C12', 'Particular'],
    ['K12', 'Amount'],
    ['B22', 'B) Settlement Amount Covering Cost of Fund'],
    ['C27', 'Acutal Total Repayment'],
    ['B30', 'C) Proposed Waiver Covering Cost of Fund (A-B)'],
    ['C37', 'Current Principal (1+2+3+4)'],
    ['B41', 'Total'],
    ['C48', 'Legal Position'],
    ['K48', 'Particulars'],
    ['C49', 'NI ACT'],
    ['C50', 'Artharin & Other'],
    ['B52', 'Remarks'],
  ];
  for (const [addr, expected] of staticChecks) {
    checkedCount++;
    const actual = ws.getCell(addr).value;
    if (actual !== expected) {
      issues.push({
        category: 'metadata',
        cellOrRange: addr,
        message: `Expected "${expected}" at ${addr}, got "${String(actual)}".`,
      });
    }
  }

  checkedCount++;
  const invalidSheetChars = /[\\/?*[\]:]/.test(ws.name) || ws.name.length > 31;
  if (invalidSheetChars) {
    issues.push({
      category: 'excelCompat',
      cellOrRange: 'sheetName',
      message: `Worksheet name "${ws.name}" is incompatible with Microsoft Excel.`,
    });
  }

  return {
    valid: issues.length === 0,
    checkedCount,
    issues,
  };
}
