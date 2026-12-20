import { AppSettings, SettlementResult } from '../types';
import { formatDDMMYYYYDots } from '../utils/date';
import { allBorders, CellStyle, Sheet, SheetCell, SheetMerge, SheetRow } from './types';

const COL_WIDTHS = [5.453125, 5, 55.81640625, 24, 3.7265625];
const FILL_GREEN = 'FFE2EFDA';
const FMT_MILLION_DASH = '0.0000;-0.0000;"-"';
const FMT_MILLION_ZERO = '0.0000';
const FMT_MILLION_ACC = '_(* #,##0.0000_);_(* \\(#,##0.0000\\);_(* "-"??_);_(@_)';

function baseStyle(overrides: Partial<CellStyle> = {}): CellStyle {
  return {
    fontName: 'Times New Roman',
    fontSize: 10.5,
    hAlign: 'left',
    vAlign: 'top',
    ...overrides,
  };
}

export function buildSettlementSheet(
  res: SettlementResult,
  settings: AppSettings,
  customerName: string,
  branchName: string,
  settlementDate: string
): Sheet {
  const columns = COL_WIDTHS.map((w) => ({
    widthChars: w,
    widthPx: w * 7,
  }));

  const cells: SheetCell[] = [];
  const merges: SheetMerge[] = [];

  const remarkRowCount = Math.max(5, settings.remarks.length);
  const lastRow = 52 + remarkRowCount;

  const rowHeights: number[] = [];
  for (let r = 1; r <= lastRow; r++) {
    if (r === 1) rowHeights.push(18.75);
    else if (r === 4) rowHeights.push(2.25);
    else if (r === 7) rowHeights.push(16.5);
    else rowHeights.push(14.5);
  }
  const rows: SheetRow[] = rowHeights.map((heightPt) => ({ heightPt }));

  const addBorderedMergedRow = (
    r: number,
    startCol: number,
    endCol: number,
    value: string | number | null,
    style: CellStyle
  ) => {
    if (endCol > startCol) {
      merges.push({ startRow: r, startCol, endRow: r, endCol });
    }
    for (let c = startCol; c <= endCol; c++) {
      cells.push({
        r,
        c,
        value: c === startCol ? value : null,
        style: { ...style, borders: allBorders() },
      });
    }
  };

  // Row 1-3: Bank & Division headers
  addBorderedMergedRow(1, 2, 4, settings.settlementHeader1, baseStyle({ fontSize: 12, bold: true, hAlign: 'center', wrapText: true }));
  addBorderedMergedRow(2, 2, 4, settings.settlementHeader2, baseStyle({ bold: true, hAlign: 'center' }));
  addBorderedMergedRow(3, 2, 4, settings.settlementHeader3, baseStyle({ bold: true, hAlign: 'center' }));

  // Row 4: thin spacer (2.25pt, no borders)
  merges.push({ startRow: 4, startCol: 2, endRow: 4, endCol: 4 });

  // Rows 5-9: Customer & sanction info
  addBorderedMergedRow(5, 2, 4, `Branch Name: ${branchName || ''}`, baseStyle({ bold: true }));
  addBorderedMergedRow(6, 2, 4, `Client Name: ${customerName || ''}`, baseStyle({ bold: true }));
  addBorderedMergedRow(
    7,
    2,
    4,
    `Proprietor/Directors: ${settings.proprietorDirectors || ''}`,
    baseStyle({ bold: true, wrapText: true })
  );
  addBorderedMergedRow(
    8,
    2,
    4,
    `1st sanction date: ${settings.firstSanctionDate || ''}`,
    baseStyle({ bold: true })
  );
  addBorderedMergedRow(
    9,
    2,
    4,
    `Last sanction date & CL status: ${settings.lastSanctionDateAndCl || ''}`,
    baseStyle({ bold: true })
  );

  // Row 10: Figure in BDT Million (D10, right, no border)
  cells.push({
    r: 10,
    c: 4,
    value: 'Figure in BDT Million',
    style: baseStyle({ bold: true, hAlign: 'right' }),
  });

  // Row 11: Section A Banner
  addBorderedMergedRow(
    11,
    2,
    4,
    `A ) Liability Position as per CBS (Dated ${formatDDMMYYYYDots(settlementDate)})`,
    baseStyle({ bold: true, fillArgb: FILL_GREEN })
  );

  // Row 12: Section A Header
  cells.push({
    r: 12,
    c: 2,
    value: 'SL',
    style: baseStyle({ bold: true, hAlign: 'center', fillArgb: FILL_GREEN, borders: allBorders() }),
  });
  cells.push({
    r: 12,
    c: 3,
    value: 'Particular',
    style: baseStyle({ bold: true, hAlign: 'left', fillArgb: FILL_GREEN, borders: allBorders() }),
  });
  cells.push({
    r: 12,
    c: 4,
    value: 'Amount',
    style: baseStyle({ bold: true, hAlign: 'center', fillArgb: FILL_GREEN, borders: allBorders() }),
  });

  // Rows 13-19: Section A items
  const secAItems: Array<{ sl: number; label: string; val: number | null; numFmt: string }> = [
    { sl: 1, label: 'Principal', val: res.aPrincipal, numFmt: FMT_MILLION_DASH },
    { sl: 2, label: 'Charges (Legal & Others)', val: res.aCharges, numFmt: FMT_MILLION_ZERO },
    { sl: 3, label: 'Charged Profit', val: res.aChargedProfit, numFmt: FMT_MILLION_DASH },
    { sl: 4, label: 'Gestation Rent', val: null, numFmt: FMT_MILLION_DASH },
    { sl: 5, label: 'Compensation', val: res.aCompensation, numFmt: FMT_MILLION_DASH },
    { sl: 6, label: 'Uncharged Compensation', val: res.aUnchargedCompensation, numFmt: FMT_MILLION_DASH },
    { sl: 7, label: 'Uncharged Profit', val: null, numFmt: FMT_MILLION_DASH },
  ];

  secAItems.forEach((item, idx) => {
    const r = 13 + idx;
    cells.push({
      r,
      c: 2,
      value: item.sl,
      style: baseStyle({ hAlign: 'center', borders: allBorders() }),
    });
    cells.push({
      r,
      c: 3,
      value: item.label,
      style: baseStyle({ hAlign: 'left', wrapText: true, borders: allBorders() }),
    });
    cells.push({
      r,
      c: 4,
      value: item.val,
      style: baseStyle({ hAlign: 'right', borders: allBorders(), numFmt: item.numFmt }),
    });
  });

  // Row 20: Total Liability (A)
  addBorderedMergedRow(20, 2, 3, 'Total Liability (A) ', baseStyle({ bold: true, hAlign: 'right' }));
  cells.push({
    r: 20,
    c: 4,
    formula: 'SUM(D13:D19)',
    cachedValue: res.totalLiabilityA,
    style: baseStyle({ bold: true, hAlign: 'right', borders: allBorders(), numFmt: FMT_MILLION_DASH }),
  });

  // Row 22: Section B Banner
  addBorderedMergedRow(
    22,
    2,
    4,
    'B) Settlement Amount Covering Cost of Fund',
    baseStyle({ bold: true, fillArgb: FILL_GREEN })
  );

  // Row 23: Header (NO fill in sample)
  cells.push({
    r: 23,
    c: 2,
    value: 'SL',
    style: baseStyle({ bold: true, hAlign: 'center', borders: allBorders() }),
  });
  cells.push({
    r: 23,
    c: 3,
    value: 'Particular',
    style: baseStyle({ bold: true, hAlign: 'left', borders: allBorders() }),
  });
  cells.push({
    r: 23,
    c: 4,
    value: 'Amount',
    style: baseStyle({ bold: true, hAlign: 'center', borders: allBorders() }),
  });

  // Rows 24-27: Section B items (exact labels & spellings)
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
      c: 2,
      ...(idx === 0 ? { value: item.sl } : { formula: `B${r - 1}+1`, cachedValue: item.sl }),
      style: baseStyle({ hAlign: 'center', borders: allBorders() }),
    });
    cells.push({
      r,
      c: 3,
      value: item.label,
      style: baseStyle({ hAlign: 'left', wrapText: true, borders: allBorders() }),
    });
    cells.push({
      r,
      c: 4,
      value: item.val,
      style: baseStyle({ hAlign: 'right', borders: allBorders(), numFmt: FMT_MILLION_DASH }),
    });
  });

  // Row 28: Total Settlement amount (B=1+2+3-4)
  addBorderedMergedRow(28, 2, 3, 'Total Settlement amount (B=1+2+3-4)', baseStyle({ bold: true, hAlign: 'right' }));
  cells.push({
    r: 28,
    c: 4,
    formula: 'SUM(D24:D26)-D27',
    cachedValue: res.totalSettlementB,
    style: baseStyle({ bold: true, hAlign: 'right', borders: allBorders(), numFmt: FMT_MILLION_DASH }),
  });

  // Row 30: Section C Banner
  addBorderedMergedRow(
    30,
    2,
    3,
    'C) Proposed Waiver Covering Cost of Fund (A-B)',
    baseStyle({ bold: true, hAlign: 'left', fillArgb: FILL_GREEN })
  );
  cells.push({
    r: 30,
    c: 4,
    formula: '(D20-D28)',
    cachedValue: res.proposedWaiverC,
    style: baseStyle({
      bold: true,
      hAlign: 'center',
      fillArgb: FILL_GREEN,
      borders: allBorders(),
      numFmt: FMT_MILLION_ACC,
    }),
  });

  // Row 32: Second table header (with fill)
  cells.push({
    r: 32,
    c: 2,
    value: 'SL',
    style: baseStyle({ bold: true, hAlign: 'center', fillArgb: FILL_GREEN, borders: allBorders() }),
  });
  cells.push({
    r: 32,
    c: 3,
    value: 'Particular ',
    style: baseStyle({ bold: true, hAlign: 'left', fillArgb: FILL_GREEN, borders: allBorders() }),
  });
  cells.push({
    r: 32,
    c: 4,
    value: 'Amount',
    style: baseStyle({ bold: true, hAlign: 'center', fillArgb: FILL_GREEN, borders: allBorders() }),
  });

  // Rows 33-36: Mirror D13..D16 (Gestation Rent left blank)
  const mirror1: Array<{ sl: number; label: string; ref: string | null; val: number | null; fmt: string }> = [
    { sl: 1, label: 'Principal', ref: 'D13', val: res.aPrincipal, fmt: FMT_MILLION_DASH },
    { sl: 2, label: 'Charges (Legal & Others) ', ref: 'D14', val: res.aCharges, fmt: FMT_MILLION_ZERO },
    { sl: 3, label: 'Charged Profit ', ref: 'D15', val: res.aChargedProfit, fmt: FMT_MILLION_DASH },
    { sl: 4, label: 'Gestation Rent ', ref: null, val: null, fmt: FMT_MILLION_DASH },
  ];
  mirror1.forEach((m, idx) => {
    const r = 33 + idx;
    cells.push({
      r,
      c: 2,
      value: m.sl,
      style: baseStyle({ hAlign: 'center', borders: allBorders() }),
    });
    cells.push({
      r,
      c: 3,
      value: m.label,
      style: baseStyle({ hAlign: 'left', wrapText: true, borders: allBorders() }),
    });
    cells.push({
      r,
      c: 4,
      ...(m.ref !== null ? { formula: m.ref, cachedValue: m.val } : { value: null }),
      style: baseStyle({ hAlign: 'right', borders: allBorders(), numFmt: m.fmt }),
    });
  });

  // Row 37: Current Principal (1+2+3+4)
  cells.push({
    r: 37,
    c: 2,
    value: null,
    style: baseStyle({ borders: allBorders() }),
  });
  cells.push({
    r: 37,
    c: 3,
    value: 'Current Principal (1+2+3+4)',
    style: baseStyle({ bold: true, hAlign: 'right', borders: allBorders() }),
  });
  cells.push({
    r: 37,
    c: 4,
    formula: '(SUM(D33:D36))',
    cachedValue: res.currentPrincipal1to4,
    style: baseStyle({ bold: true, hAlign: 'right', vAlign: 'middle', borders: allBorders(), numFmt: FMT_MILLION_DASH }),
  });

  // Rows 38-40: SL 6, 7, 8 (5 intentionally skipped; Uncharged Profit left blank)
  const mirror2: Array<{ sl: number; label: string; ref: string | null; val: number | null }> = [
    { sl: 6, label: 'Compensation', ref: 'D17', val: res.aCompensation },
    { sl: 7, label: 'Uncharged Compensation', ref: 'D18', val: res.aUnchargedCompensation },
    { sl: 8, label: 'Uncharged Profit', ref: null, val: null },
  ];
  mirror2.forEach((m, idx) => {
    const r = 38 + idx;
    cells.push({
      r,
      c: 2,
      value: m.sl,
      style: baseStyle({ hAlign: 'center', borders: allBorders() }),
    });
    cells.push({
      r,
      c: 3,
      value: m.label,
      style: baseStyle({ hAlign: 'left', wrapText: true, borders: allBorders() }),
    });
    cells.push({
      r,
      c: 4,
      ...(m.ref !== null ? { formula: m.ref, cachedValue: m.val } : { value: null }),
      style: baseStyle({ hAlign: 'right', borders: allBorders(), numFmt: FMT_MILLION_DASH }),
    });
  });

  // Row 41: Total
  addBorderedMergedRow(41, 2, 3, 'Total', baseStyle({ bold: true, hAlign: 'right' }));
  cells.push({
    r: 41,
    c: 4,
    formula: 'SUM(D33:D40)-D37',
    cachedValue: res.secondTableTotal,
    style: baseStyle({ bold: true, hAlign: 'right', borders: allBorders(), numFmt: FMT_MILLION_DASH }),
  });

  // Row 43: Security Valuation header
  const valuer = settings.valuerName.trim();
  const valDate = settings.valuationDate.trim();
  const valuationTitle =
    valuer || valDate
      ? `Security Valuation by ${valuer || '…........'} on ${valDate || '….........'}`
      : 'Security Valuation by …........ on ….........';

  cells.push({
    r: 43,
    c: 2,
    value: 'SL',
    style: baseStyle({ bold: true, hAlign: 'center', fillArgb: FILL_GREEN, borders: allBorders() }),
  });
  cells.push({
    r: 43,
    c: 3,
    value: valuationTitle,
    style: baseStyle({ bold: true, hAlign: 'left', wrapText: true, fillArgb: FILL_GREEN, borders: allBorders() }),
  });
  cells.push({
    r: 43,
    c: 4,
    value: 'Amount',
    style: baseStyle({ bold: true, hAlign: 'center', fillArgb: FILL_GREEN, borders: allBorders() }),
  });

  // Rows 44-46: MV, FSV, Coverage
  cells.push({ r: 44, c: 2, value: 1, style: baseStyle({ hAlign: 'center', borders: allBorders() }) });
  cells.push({ r: 44, c: 3, value: 'Market Value (MV)', style: baseStyle({ borders: allBorders() }) });
  cells.push({
    r: 44,
    c: 4,
    value: res.mv !== null ? res.mv : 0,
    style: baseStyle({ hAlign: 'center', borders: allBorders(), numFmt: FMT_MILLION_DASH }),
  });

  cells.push({ r: 45, c: 2, value: 2, style: baseStyle({ hAlign: 'center', borders: allBorders() }) });
  cells.push({ r: 45, c: 3, value: 'Forced Sale Value (FSV)', style: baseStyle({ borders: allBorders() }) });
  cells.push({
    r: 45,
    c: 4,
    value: res.fsv !== null ? res.fsv : 0,
    style: baseStyle({ hAlign: 'center', borders: allBorders(), numFmt: FMT_MILLION_DASH }),
  });

  cells.push({ r: 46, c: 2, value: 3, style: baseStyle({ hAlign: 'center', borders: allBorders() }) });
  cells.push({ r: 46, c: 3, value: 'Liability to FSV Coverage (%)', style: baseStyle({ borders: allBorders() }) });
  if (res.fsvCoverageRatio !== null) {
    const useFormula =
      settings.fsvCoverageOverridePct === null && res.fsv !== null && res.totalLiabilityA > 0;
    cells.push({
      r: 46,
      c: 4,
      ...(useFormula
        ? { formula: 'D45/D20', cachedValue: res.fsvCoverageRatio }
        : { value: res.fsvCoverageRatio }),
      style: baseStyle({ bold: true, hAlign: 'center', borders: allBorders(), numFmt: '0.00%' }),
    });
  } else {
    cells.push({
      r: 46,
      c: 4,
      value: '-',
      style: baseStyle({ bold: true, hAlign: 'center', borders: allBorders() }),
    });
  }

  // Row 48: Legal Position header
  cells.push({
    r: 48,
    c: 2,
    value: 'SL',
    style: baseStyle({ bold: true, hAlign: 'center', fillArgb: FILL_GREEN, borders: allBorders() }),
  });
  cells.push({
    r: 48,
    c: 3,
    value: 'Legal Position',
    style: baseStyle({ bold: true, hAlign: 'left', fillArgb: FILL_GREEN, borders: allBorders() }),
  });
  cells.push({
    r: 48,
    c: 4,
    value: 'Particulars',
    style: baseStyle({ bold: true, hAlign: 'center', fillArgb: FILL_GREEN, borders: allBorders() }),
  });

  // Rows 49-50: NI ACT, Artharin & Other
  cells.push({ r: 49, c: 2, value: 1, style: baseStyle({ hAlign: 'center', borders: allBorders() }) });
  cells.push({ r: 49, c: 3, value: 'NI ACT', style: baseStyle({ borders: allBorders() }) });
  cells.push({
    r: 49,
    c: 4,
    value: settings.niActText.trim() || '-',
    style: baseStyle({ hAlign: 'center', wrapText: true, borders: allBorders() }),
  });

  cells.push({ r: 50, c: 2, value: 2, style: baseStyle({ hAlign: 'center', borders: allBorders() }) });
  cells.push({ r: 50, c: 3, value: 'Artharin & Other', style: baseStyle({ borders: allBorders() }) });
  cells.push({
    r: 50,
    c: 4,
    value: settings.artharinText.trim() || '-',
    style: baseStyle({ hAlign: 'center', wrapText: true, borders: allBorders() }),
  });

  // Row 52: Remarks Banner
  addBorderedMergedRow(
    52,
    2,
    4,
    'Remarks',
    baseStyle({ bold: true, hAlign: 'left', fillArgb: FILL_GREEN })
  );

  // Rows 53+: Remarks (minimum 5 rows preserved, expands dynamically for unlimited remarks)
  for (let i = 0; i < remarkRowCount; i++) {
    const r = 53 + i;
    cells.push({
      r,
      c: 2,
      value: i + 1,
      style: baseStyle({ hAlign: 'center', vAlign: 'middle', borders: allBorders() }),
    });
    addBorderedMergedRow(
      r,
      3,
      4,
      settings.remarks[i] || '',
      baseStyle({ hAlign: 'center', vAlign: 'top', wrapText: true })
    );
  }

  return {
    name: 'Cust Name',
    columns,
    rows,
    cells,
    merges,
    page: {
      paper: 'A4',
      orientation: 'portrait',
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
      printArea: `A1:E${lastRow}`,
      showGridLines: false,
    },
  };
}
