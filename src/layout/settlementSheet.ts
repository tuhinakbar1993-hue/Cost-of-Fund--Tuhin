import { AppSettings, SettlementResult } from '../types';
import { formatDDMMYYYYDots } from '../utils/date';
import { allBorders, CellStyle, Sheet, SheetCell, SheetMerge, SheetRow } from './types';

/**
 * Exact Settlement Summary Excel template specification (57 rows x 12 columns A:L).
 * Content spans B:K (cols 2..11). Print area is A1:L57 (or A1:L<lastRow> when remarks > 5).
 */
export const SETTLEMENT_TEMPLATE = {
  sheetName: 'Cust Name',
  fillGreen: 'FFE2EFDA',
  borderColor: 'FF000000',
  fontName: 'Times New Roman' as const,
  // Original three-decimal custom number formats (full 6-decimal numeric precision retained in cells)
  fmtMillionDash: '0.000;-0.000;"-"',
  fmtMillionZero: '0.000',
  fmtMillionAcc: '_(* #,##0.000_);_(* \\(#,##0.000\\);_(* "-"??_);_(@_)',
  fmtPercent: '0.00%',
  // Excel default column width at Normal style (11pt Calibri) is 8.43 characters
  defaultColWidthChars: 8.43,
  columns: [
    { col: 'A', widthChars: 5.3789, isDefaultWidth: false },
    { col: 'B', widthChars: 4.9766, isDefaultWidth: false },
    { col: 'C', widthChars: 8.43, isDefaultWidth: true },
    { col: 'D', widthChars: 6.8594, isDefaultWidth: false },
    { col: 'E', widthChars: 4.9766, isDefaultWidth: false },
    { col: 'F', widthChars: 8.43, isDefaultWidth: true },
    { col: 'G', widthChars: 8.43, isDefaultWidth: true },
    { col: 'H', widthChars: 6.8594, isDefaultWidth: false },
    { col: 'I', widthChars: 4.9766, isDefaultWidth: false },
    { col: 'J', widthChars: 17.0820, isDefaultWidth: false },
    { col: 'K', widthChars: 23.9453, isDefaultWidth: false },
    { col: 'L', widthChars: 3.7656, isDefaultWidth: false },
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
    header1: 18.75,
    spacerThin: 2.25, // Row 4
    proprietor: 16.50, // Row 7
    standard: 14.45, // Rows 2-3, 5-6, 8-57+
  },
  page: {
    paper: 'A4' as const,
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
};

const COL_A = SETTLEMENT_TEMPLATE.colStart.A;
const COL_B = SETTLEMENT_TEMPLATE.colStart.B;
const COL_C = SETTLEMENT_TEMPLATE.colStart.C;
const COL_E = SETTLEMENT_TEMPLATE.colStart.E;
const COL_F = SETTLEMENT_TEMPLATE.colStart.F;
const COL_J = SETTLEMENT_TEMPLATE.colStart.J;
const COL_K = SETTLEMENT_TEMPLATE.colStart.K;
const COL_L = SETTLEMENT_TEMPLATE.colStart.L;

function baseStyle(overrides: Partial<CellStyle> = {}): CellStyle {
  return {
    fontName: SETTLEMENT_TEMPLATE.fontName,
    fontSize: 10.5,
    hAlign: 'left',
    vAlign: 'top',
    ...overrides,
  };
}

function getTemplateRowHeight(r: number): number {
  if (r === 1) return SETTLEMENT_TEMPLATE.rowHeights.header1;
  if (r === 4) return SETTLEMENT_TEMPLATE.rowHeights.spacerThin;
  if (r === 7) return SETTLEMENT_TEMPLATE.rowHeights.proprietor;
  return SETTLEMENT_TEMPLATE.rowHeights.standard;
}

function spanWidthChars(startCol: number, endCol: number): number {
  let sum = 0;
  for (let c = startCol; c <= endCol; c++) {
    sum += SETTLEMENT_TEMPLATE.columns[c - 1].widthChars;
  }
  return sum;
}

function estimateWrappedHeight(
  text: string,
  startCol: number,
  endCol: number,
  baseHeight: number,
  fontSizePt = 10.5
): number {
  const trimmed = text.trim();
  if (!trimmed) return baseHeight;

  // Approximate character capacity in Times New Roman across Excel width units
  const charsPerUnit = 10.5 / fontSizePt * 1.12;
  const maxCharsPerLine = Math.max(12, Math.floor(spanWidthChars(startCol, endCol) * charsPerUnit));

  const paragraphs = trimmed.split(/\r?\n/);
  let totalLines = 0;
  for (const para of paragraphs) {
    if (!para.length) {
      totalLines += 1;
      continue;
    }
    totalLines += Math.ceil(para.length / maxCharsPerLine);
  }

  if (totalLines <= 1) return baseHeight;
  const lineHeightPt = fontSizePt * 1.3;
  return Math.max(baseHeight, Number((totalLines * lineHeightPt + 2).toFixed(2)));
}

export function buildSettlementSheet(
  res: SettlementResult,
  settings: AppSettings,
  customerName: string,
  branchName: string,
  settlementDate: string
): Sheet {
  const columns = SETTLEMENT_TEMPLATE.columns.map((col) => ({
    widthChars: col.widthChars,
    widthPx: col.widthChars * 7,
    ...(col.isDefaultWidth ? { isDefaultWidth: true } : {}),
  }));

  const cells: SheetCell[] = [];
  const merges: SheetMerge[] = [];

  const remarkRowCount = Math.max(5, settings.remarks.length);
  const lastRow = 52 + remarkRowCount;

  const rowHeights: number[] = [];
  for (let r = 1; r <= lastRow; r++) {
    rowHeights.push(getTemplateRowHeight(r));
  }

  const ensureRowHeight = (r: number, heightPt: number) => {
    if (heightPt > rowHeights[r - 1]) {
      rowHeights[r - 1] = heightPt;
    }
  };

  const addMergedRange = (
    r: number,
    startCol: number,
    endCol: number
  ) => {
    if (endCol > startCol) {
      merges.push({ startRow: r, startCol, endRow: r, endCol });
    }
  };

  const addBorderedMergedRow = (
    r: number,
    startCol: number,
    endCol: number,
    value: string | number | null,
    style: CellStyle
  ) => {
    addMergedRange(r, startCol, endCol);
    for (let c = startCol; c <= endCol; c++) {
      cells.push({
        r,
        c,
        value: c === startCol ? value : null,
        style: { ...style, borders: allBorders() },
      });
    }
  };

  const addBlankSpacerRow = (r: number) => {
    // Preserve exact template blank merged spacer rows (B<r>:K<r>) with no border and no fill
    addMergedRange(r, COL_B, COL_K);
  };

  const { fillGreen, fmtMillionDash, fmtMillionZero, fmtMillionAcc, fmtPercent } =
    SETTLEMENT_TEMPLATE;

  // Header text preserving exact template defaults when unmodified
  const header1 = settings.settlementHeader1;
  const header2 = settings.settlementHeader2;
  const header3 = settings.settlementHeader3;

  // Rows 1-3: Bank & Division headers (B1:K1, B2:K2, B3:K3)
  addBorderedMergedRow(
    1,
    COL_B,
    COL_K,
    header1,
    baseStyle({ fontSize: 12, bold: true, hAlign: 'center', vAlign: 'top', wrapText: true })
  );
  addBorderedMergedRow(
    2,
    COL_B,
    COL_K,
    header2,
    baseStyle({ bold: true, hAlign: 'center', vAlign: 'top' })
  );
  addBorderedMergedRow(
    3,
    COL_B,
    COL_K,
    header3,
    baseStyle({ bold: true, hAlign: 'center', vAlign: 'top' })
  );

  // Row 4: thin spacer (B4:K4, 2.25pt, no borders)
  addBlankSpacerRow(4);

  // Rows 5-9: Customer & sanction info (B5:K5 .. B9:K9)
  const branchLine = `Branch Name: ${branchName || ''}`;
  const clientLine = `Client Name: ${customerName || ''}`;
  const proprietorLine = `Proprietor/Directors: ${settings.proprietorDirectors || ''}`;
  const firstSanctionLine = `1st sanction date: ${settings.firstSanctionDate || ''}`;
  const lastSanctionLine = `Last sanction date & CL status: ${settings.lastSanctionDateAndCl || ''}`;

  addBorderedMergedRow(5, COL_B, COL_K, branchLine, baseStyle({ bold: true, wrapText: true }));
  addBorderedMergedRow(6, COL_B, COL_K, clientLine, baseStyle({ bold: true, wrapText: true }));
  addBorderedMergedRow(7, COL_B, COL_K, proprietorLine, baseStyle({ bold: true, wrapText: true }));
  addBorderedMergedRow(8, COL_B, COL_K, firstSanctionLine, baseStyle({ bold: true, wrapText: true }));
  addBorderedMergedRow(9, COL_B, COL_K, lastSanctionLine, baseStyle({ bold: true, wrapText: true }));

  ensureRowHeight(5, estimateWrappedHeight(branchLine, COL_B, COL_K, rowHeights[4]));
  ensureRowHeight(6, estimateWrappedHeight(clientLine, COL_B, COL_K, rowHeights[5]));
  ensureRowHeight(7, estimateWrappedHeight(proprietorLine, COL_B, COL_K, rowHeights[6]));
  ensureRowHeight(8, estimateWrappedHeight(firstSanctionLine, COL_B, COL_K, rowHeights[7]));
  ensureRowHeight(9, estimateWrappedHeight(lastSanctionLine, COL_B, COL_K, rowHeights[8]));

  // Row 10: B10 = Figure in BDT Million (unmerged, no border, left aligned; overflows across C10:K10)
  cells.push({
    r: 10,
    c: COL_B,
    value: 'Figure in BDT Million',
    style: baseStyle({ bold: true, hAlign: 'left', vAlign: 'top' }),
  });

  // Row 11: Section A Banner (B11:K11)
  addBorderedMergedRow(
    11,
    COL_B,
    COL_K,
    `A ) Liability Position as per CBS (Dated ${formatDDMMYYYYDots(settlementDate)})`,
    baseStyle({ bold: true, hAlign: 'left', vAlign: 'top', fillArgb: fillGreen })
  );

  // Row 12: Section A Table Header (B12, C12:J12, K12)
  cells.push({
    r: 12,
    c: COL_B,
    value: 'SL',
    style: baseStyle({ bold: true, hAlign: 'center', vAlign: 'top', fillArgb: fillGreen, borders: allBorders() }),
  });
  addBorderedMergedRow(
    12,
    COL_C,
    COL_J,
    'Particular',
    baseStyle({ bold: true, hAlign: 'center', vAlign: 'top', fillArgb: fillGreen })
  );
  cells.push({
    r: 12,
    c: COL_K,
    value: 'Amount',
    style: baseStyle({ bold: true, hAlign: 'center', vAlign: 'top', fillArgb: fillGreen, borders: allBorders() }),
  });

  // Rows 13-19: Section A items (B, C:J, K)
  const secAItems: Array<{ sl: number; label: string; val: number | null; numFmt: string }> = [
    { sl: 1, label: 'Principal', val: res.aPrincipal, numFmt: fmtMillionDash },
    { sl: 2, label: 'Charges (Legal & Others)', val: res.aCharges, numFmt: fmtMillionZero },
    { sl: 3, label: 'Charged Profit', val: res.aChargedProfit, numFmt: fmtMillionDash },
    { sl: 4, label: 'Gestation Rent', val: null, numFmt: fmtMillionDash },
    { sl: 5, label: 'Compensation', val: res.aCompensation, numFmt: fmtMillionDash },
    { sl: 6, label: 'Uncharged Compensation', val: res.aUnchargedCompensation, numFmt: fmtMillionDash },
    { sl: 7, label: 'Uncharged Profit', val: null, numFmt: fmtMillionDash },
  ];

  secAItems.forEach((item, idx) => {
    const r = 13 + idx;
    cells.push({
      r,
      c: COL_B,
      value: item.sl,
      style: baseStyle({ hAlign: 'center', vAlign: 'top', borders: allBorders() }),
    });
    addBorderedMergedRow(
      r,
      COL_C,
      COL_J,
      item.label,
      baseStyle({ hAlign: 'left', vAlign: 'top', wrapText: true })
    );
    cells.push({
      r,
      c: COL_K,
      value: item.val,
      style: baseStyle({ hAlign: 'right', vAlign: 'top', borders: allBorders(), numFmt: item.numFmt }),
    });
  });

  // Row 20: Total Liability (A) (B20:J20, K20 = SUM(K13:K19))
  addBorderedMergedRow(20, COL_B, COL_J, 'Total Liability (A) ', baseStyle({ bold: true, hAlign: 'right', vAlign: 'top' }));
  cells.push({
    r: 20,
    c: COL_K,
    formula: 'SUM(K13:K19)',
    cachedValue: res.totalLiabilityA,
    style: baseStyle({ bold: true, hAlign: 'right', vAlign: 'top', borders: allBorders(), numFmt: fmtMillionDash }),
  });

  // Row 21: blank spacer (B21:K21)
  addBlankSpacerRow(21);

  // Row 22: Section B Banner (B22:K22)
  addBorderedMergedRow(
    22,
    COL_B,
    COL_K,
    'B) Settlement Amount Covering Cost of Fund',
    baseStyle({ bold: true, hAlign: 'left', vAlign: 'top', fillArgb: fillGreen })
  );

  // Row 23: Section B Table Header (B23, C23:J23, K23)
  cells.push({
    r: 23,
    c: COL_B,
    value: 'SL',
    style: baseStyle({ bold: true, hAlign: 'center', vAlign: 'top', fillArgb: fillGreen, borders: allBorders() }),
  });
  addBorderedMergedRow(
    23,
    COL_C,
    COL_J,
    'Particular',
    baseStyle({ bold: true, hAlign: 'center', vAlign: 'top', fillArgb: fillGreen })
  );
  cells.push({
    r: 23,
    c: COL_K,
    value: 'Amount',
    style: baseStyle({ bold: true, hAlign: 'center', vAlign: 'top', fillArgb: fillGreen, borders: allBorders() }),
  });

  // Rows 24-27: Section B items (exact labels & original spellings preserved)
  const secBItems = [
    { sl: 1, label: 'Actual Principal (Customer withdrawn from bank)', val: res.bActualPrincipal },
    { sl: 2, label: 'Charges (Legal & Others) ', val: res.bCharges },
    { sl: 3, label: 'Cost of Fund  ', val: res.bCostOfFund },
    { sl: 4, label: 'Acutal Total Repayment', val: res.bActualTotalRepayment },
  ];

  secBItems.forEach((item, idx) => {
    const r = 24 + idx;
    cells.push({
      r,
      c: COL_B,
      ...(idx === 0 ? { value: item.sl } : { formula: `B${r - 1}+1`, cachedValue: item.sl }),
      style: baseStyle({ hAlign: 'center', vAlign: 'top', borders: allBorders() }),
    });
    addBorderedMergedRow(
      r,
      COL_C,
      COL_J,
      item.label,
      baseStyle({ hAlign: 'left', vAlign: 'top', wrapText: true })
    );
    cells.push({
      r,
      c: COL_K,
      value: item.val,
      style: baseStyle({ hAlign: 'right', vAlign: 'top', borders: allBorders(), numFmt: fmtMillionDash }),
    });
  });

  // Row 28: Total Settlement amount (B=1+2+3-4) (B28:J28, K28 = SUM(K24:K26)-K27)
  addBorderedMergedRow(
    28,
    COL_B,
    COL_J,
    'Total Settlement amount (B=1+2+3-4)',
    baseStyle({ bold: true, hAlign: 'right', vAlign: 'top' })
  );
  cells.push({
    r: 28,
    c: COL_K,
    formula: 'SUM(K24:K26)-K27',
    cachedValue: res.totalSettlementB,
    style: baseStyle({ bold: true, hAlign: 'right', vAlign: 'top', borders: allBorders(), numFmt: fmtMillionDash }),
  });

  // Row 29: blank spacer (B29:K29)
  addBlankSpacerRow(29);

  // Row 30: Section C Banner (B30:J30, K30 = (K20-K28))
  addBorderedMergedRow(
    30,
    COL_B,
    COL_J,
    'C) Proposed Waiver Covering Cost of Fund (A-B)',
    baseStyle({ bold: true, hAlign: 'left', vAlign: 'top', fillArgb: fillGreen })
  );
  cells.push({
    r: 30,
    c: COL_K,
    formula: '(K20-K28)',
    cachedValue: res.proposedWaiverC,
    style: baseStyle({
      bold: true,
      hAlign: 'right',
      vAlign: 'top',
      fillArgb: fillGreen,
      borders: allBorders(),
      numFmt: fmtMillionAcc,
    }),
  });

  // Row 31: blank spacer (B31:K31)
  addBlankSpacerRow(31);

  // Row 32: Waiver Breakdown Table Header (B32, C32:J32, K32)
  cells.push({
    r: 32,
    c: COL_B,
    value: 'SL',
    style: baseStyle({ bold: true, hAlign: 'center', vAlign: 'top', fillArgb: fillGreen, borders: allBorders() }),
  });
  addBorderedMergedRow(
    32,
    COL_C,
    COL_J,
    'Particular ',
    baseStyle({ bold: true, hAlign: 'center', vAlign: 'top', fillArgb: fillGreen })
  );
  cells.push({
    r: 32,
    c: COL_K,
    value: 'Amount',
    style: baseStyle({ bold: true, hAlign: 'center', vAlign: 'top', fillArgb: fillGreen, borders: allBorders() }),
  });

  // Rows 33-36: Mirror K13..K15 (Gestation Rent left blank)
  const mirror1: Array<{ sl: number; label: string; ref: string | null; val: number | null; fmt: string }> = [
    { sl: 1, label: 'Principal', ref: 'K13', val: res.aPrincipal, fmt: fmtMillionDash },
    { sl: 2, label: 'Charges (Legal & Others) ', ref: 'K14', val: res.aCharges, fmt: fmtMillionZero },
    { sl: 3, label: 'Charged Profit ', ref: 'K15', val: res.aChargedProfit, fmt: fmtMillionDash },
    { sl: 4, label: 'Gestation Rent ', ref: null, val: null, fmt: fmtMillionDash },
  ];
  mirror1.forEach((m, idx) => {
    const r = 33 + idx;
    cells.push({
      r,
      c: COL_B,
      value: m.sl,
      style: baseStyle({ hAlign: 'center', vAlign: 'top', borders: allBorders() }),
    });
    addBorderedMergedRow(
      r,
      COL_C,
      COL_J,
      m.label,
      baseStyle({ hAlign: 'left', vAlign: 'top', wrapText: true })
    );
    cells.push({
      r,
      c: COL_K,
      ...(m.ref !== null ? { formula: m.ref, cachedValue: m.val } : { value: null }),
      style: baseStyle({ hAlign: 'right', vAlign: 'top', borders: allBorders(), numFmt: m.fmt }),
    });
  });

  // Row 37: Current Principal (1+2+3+4) (B37 blank, C37:J37, K37 = (SUM(K33:K36)))
  cells.push({
    r: 37,
    c: COL_B,
    value: null,
    style: baseStyle({ hAlign: 'center', vAlign: 'top', borders: allBorders() }),
  });
  addBorderedMergedRow(
    37,
    COL_C,
    COL_J,
    'Current Principal (1+2+3+4)',
    baseStyle({ bold: true, hAlign: 'right', vAlign: 'top' })
  );
  cells.push({
    r: 37,
    c: COL_K,
    formula: '(SUM(K33:K36))',
    cachedValue: res.currentPrincipal1to4,
    style: baseStyle({ bold: true, hAlign: 'right', vAlign: 'middle', borders: allBorders(), numFmt: fmtMillionDash }),
  });

  // Rows 38-40: SL 6, 7, 8 (5 intentionally skipped; Uncharged Profit left blank)
  const mirror2: Array<{ sl: number; label: string; ref: string | null; val: number | null }> = [
    { sl: 6, label: 'Compensation', ref: 'K17', val: res.aCompensation },
    { sl: 7, label: 'Uncharged Compensation', ref: 'K18', val: res.aUnchargedCompensation },
    { sl: 8, label: 'Uncharged Profit', ref: null, val: null },
  ];
  mirror2.forEach((m, idx) => {
    const r = 38 + idx;
    cells.push({
      r,
      c: COL_B,
      value: m.sl,
      style: baseStyle({ hAlign: 'center', vAlign: 'top', borders: allBorders() }),
    });
    addBorderedMergedRow(
      r,
      COL_C,
      COL_J,
      m.label,
      baseStyle({ hAlign: 'left', vAlign: 'top', wrapText: true })
    );
    cells.push({
      r,
      c: COL_K,
      ...(m.ref !== null ? { formula: m.ref, cachedValue: m.val } : { value: null }),
      style: baseStyle({ hAlign: 'right', vAlign: 'top', borders: allBorders(), numFmt: fmtMillionDash }),
    });
  });

  // Row 41: Total (B41:J41, K41 = SUM(K33:K40)-K37)
  addBorderedMergedRow(41, COL_B, COL_J, 'Total', baseStyle({ bold: true, hAlign: 'right', vAlign: 'top' }));
  cells.push({
    r: 41,
    c: COL_K,
    formula: 'SUM(K33:K40)-K37',
    cachedValue: res.secondTableTotal,
    style: baseStyle({ bold: true, hAlign: 'right', vAlign: 'top', borders: allBorders(), numFmt: fmtMillionDash }),
  });

  // Row 42: blank spacer (B42:K42)
  addBlankSpacerRow(42);

  // Row 43: Security Valuation Header (B43, C43:J43, K43)
  const valuer = settings.valuerName.trim();
  const valDate = settings.valuationDate.trim();
  const valuationTitle =
    valuer || valDate
      ? `Security Valuation by ${valuer || '…........'} on ${valDate || '….........'}`
      : 'Security Valuation by …........ on ….........';

  cells.push({
    r: 43,
    c: COL_B,
    value: 'SL',
    style: baseStyle({ bold: true, hAlign: 'center', vAlign: 'top', fillArgb: fillGreen, borders: allBorders() }),
  });
  addBorderedMergedRow(
    43,
    COL_C,
    COL_J,
    valuationTitle,
    baseStyle({ bold: true, hAlign: 'left', vAlign: 'top', wrapText: true, fillArgb: fillGreen })
  );
  ensureRowHeight(43, estimateWrappedHeight(valuationTitle, COL_C, COL_J, rowHeights[42]));
  cells.push({
    r: 43,
    c: COL_K,
    value: 'Amount',
    style: baseStyle({ bold: true, hAlign: 'center', vAlign: 'top', fillArgb: fillGreen, borders: allBorders() }),
  });

  // Rows 44-46: MV, FSV, Liability to FSV Coverage (%)
  cells.push({ r: 44, c: COL_B, value: 1, style: baseStyle({ hAlign: 'center', vAlign: 'top', borders: allBorders() }) });
  addBorderedMergedRow(44, COL_C, COL_J, 'Market Value (MV)', baseStyle({ hAlign: 'left', vAlign: 'top' }));
  cells.push({
    r: 44,
    c: COL_K,
    value: res.mv !== null ? res.mv : 0,
    style: baseStyle({ hAlign: 'right', vAlign: 'top', borders: allBorders(), numFmt: fmtMillionDash }),
  });

  cells.push({ r: 45, c: COL_B, value: 2, style: baseStyle({ hAlign: 'center', vAlign: 'top', borders: allBorders() }) });
  addBorderedMergedRow(45, COL_C, COL_J, 'Forced Sale Value (FSV)', baseStyle({ hAlign: 'left', vAlign: 'top' }));
  cells.push({
    r: 45,
    c: COL_K,
    value: res.fsv !== null ? res.fsv : 0,
    style: baseStyle({ hAlign: 'right', vAlign: 'top', borders: allBorders(), numFmt: fmtMillionDash }),
  });

  cells.push({ r: 46, c: COL_B, value: 3, style: baseStyle({ hAlign: 'center', vAlign: 'top', borders: allBorders() }) });
  addBorderedMergedRow(46, COL_C, COL_J, 'Liability to FSV Coverage (%)', baseStyle({ hAlign: 'left', vAlign: 'top' }));
  if (res.fsvCoverageRatio !== null) {
    const useFormula =
      settings.fsvCoverageOverridePct === null && res.fsv !== null && res.totalLiabilityA > 0;
    cells.push({
      r: 46,
      c: COL_K,
      ...(useFormula
        ? { formula: 'K45/K20', cachedValue: res.fsvCoverageRatio }
        : { value: res.fsvCoverageRatio }),
      style: baseStyle({ bold: true, hAlign: 'center', vAlign: 'top', borders: allBorders(), numFmt: fmtPercent }),
    });
  } else {
    cells.push({
      r: 46,
      c: COL_K,
      value: '-',
      style: baseStyle({ bold: true, hAlign: 'center', vAlign: 'top', borders: allBorders() }),
    });
  }

  // Row 47: blank spacer (B47:K47)
  addBlankSpacerRow(47);

  // Row 48: Legal Position Header (B48, C48:J48, K48)
  cells.push({
    r: 48,
    c: COL_B,
    value: 'SL',
    style: baseStyle({ bold: true, hAlign: 'center', vAlign: 'top', fillArgb: fillGreen, borders: allBorders() }),
  });
  addBorderedMergedRow(
    48,
    COL_C,
    COL_J,
    'Legal Position',
    baseStyle({ bold: true, hAlign: 'center', vAlign: 'top', fillArgb: fillGreen })
  );
  cells.push({
    r: 48,
    c: COL_K,
    value: 'Particulars',
    style: baseStyle({ bold: true, hAlign: 'center', vAlign: 'top', fillArgb: fillGreen, borders: allBorders() }),
  });

  // Rows 49-50: NI ACT & Artharin (B, C:E, F:K)
  const niActVal = settings.niActText.trim() || '-';
  const artharinVal = settings.artharinText.trim() || '-';

  cells.push({ r: 49, c: COL_B, value: 1, style: baseStyle({ hAlign: 'center', vAlign: 'top', borders: allBorders() }) });
  addBorderedMergedRow(49, COL_C, COL_E, 'NI ACT', baseStyle({ hAlign: 'left', vAlign: 'top' }));
  addBorderedMergedRow(49, COL_F, COL_K, niActVal, baseStyle({ hAlign: 'center', vAlign: 'top', wrapText: true }));
  ensureRowHeight(49, estimateWrappedHeight(niActVal, COL_F, COL_K, rowHeights[48]));

  cells.push({ r: 50, c: COL_B, value: 2, style: baseStyle({ hAlign: 'center', vAlign: 'top', borders: allBorders() }) });
  addBorderedMergedRow(50, COL_C, COL_E, 'Artharin & Other', baseStyle({ hAlign: 'left', vAlign: 'top' }));
  addBorderedMergedRow(50, COL_F, COL_K, artharinVal, baseStyle({ hAlign: 'center', vAlign: 'top', wrapText: true }));
  ensureRowHeight(50, estimateWrappedHeight(artharinVal, COL_F, COL_K, rowHeights[49]));

  // Row 51: blank spacer (B51:K51)
  addBlankSpacerRow(51);

  // Row 52: Remarks Banner (B52:K52)
  addBorderedMergedRow(
    52,
    COL_B,
    COL_K,
    'Remarks',
    baseStyle({ bold: true, hAlign: 'left', vAlign: 'top', fillArgb: fillGreen })
  );

  // Rows 53-57+: Five numbered remarks minimum, expands dynamically if more remarks exist
  for (let i = 0; i < remarkRowCount; i++) {
    const r = 53 + i;
    const remarkText = settings.remarks[i] || '';
    cells.push({
      r,
      c: COL_B,
      value: i + 1,
      style: baseStyle({ hAlign: 'center', vAlign: 'middle', borders: allBorders() }),
    });
    addBorderedMergedRow(
      r,
      COL_C,
      COL_K,
      remarkText,
      baseStyle({ hAlign: 'center', vAlign: 'top', wrapText: true })
    );
    ensureRowHeight(r, estimateWrappedHeight(remarkText, COL_C, COL_K, rowHeights[r - 1]));
  }

  // Ensure row count covers print area cleanly
  const rows: SheetRow[] = rowHeights.map((heightPt) => ({ heightPt }));

  return {
    name: SETTLEMENT_TEMPLATE.sheetName,
    columns,
    rows,
    cells,
    merges,
    page: {
      paper: SETTLEMENT_TEMPLATE.page.paper,
      orientation: SETTLEMENT_TEMPLATE.page.orientation,
      margins: { ...SETTLEMENT_TEMPLATE.page.margins },
      fitToPage: SETTLEMENT_TEMPLATE.page.fitToPage,
      fitWidth: SETTLEMENT_TEMPLATE.page.fitWidth,
      fitHeight: SETTLEMENT_TEMPLATE.page.fitHeight,
      hCenter: SETTLEMENT_TEMPLATE.page.hCenter,
      vCenter: SETTLEMENT_TEMPLATE.page.vCenter,
      printArea: `A${COL_A}:L${lastRow}`,
      showGridLines: SETTLEMENT_TEMPLATE.page.showGridLines,
      viewShowGridLines: SETTLEMENT_TEMPLATE.page.viewShowGridLines,
    },
  };
}

// Re-export column limit helper for external QA checks
export const SETTLEMENT_TOTAL_COLS = COL_L;
