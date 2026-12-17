import { buildCofNoteText } from '../data/defaults';
import { AppSettings, CofResult } from '../types';
import { formatDDMMYYYYDots, isoToExcelDate } from '../utils/date';
import { allBorders, Sheet, SheetCell, SheetMerge, SheetRow } from './types';

const ACCOUNTING_FMT = '_(* #,##0.00_);_(* \\(#,##0.00\\);_(* "-"??_);_(@_)';
const COF_COL_WIDTHS = [8, 17, 14, 14, 14, 20, 18, 18, 20, 3, 3, 10, 12];

export function buildCofSheet(
  cof: CofResult,
  settings: AppSettings,
  customerName: string,
  clStatus: string,
  branchName: string,
  cofDate: string
): Sheet {
  const columns = COF_COL_WIDTHS.map((w) => ({
    widthChars: w,
    widthPx: w * 7,
  }));

  const cells: SheetCell[] = [];
  const merges: SheetMerge[] = [];
  const rowHeights = new Map<number, number>();

  const setHeight = (r: number, pt: number) => {
    rowHeights.set(r, pt);
  };

  setHeight(1, 16);
  setHeight(2, 14.65);
  setHeight(3, 13.4);
  setHeight(4, 30);

  // Row 1: Bank name
  merges.push({ startRow: 1, startCol: 1, endRow: 1, endCol: 9 });
  cells.push({
    r: 1,
    c: 1,
    value: settings.cofTitleLine1,
    style: {
      fontName: 'Times New Roman',
      fontSize: 16,
      bold: true,
      hAlign: 'center',
      vAlign: 'middle',
    },
  });

  // Row 2: Customer (CL Status: BL) – BRANCH
  merges.push({ startRow: 2, startCol: 1, endRow: 2, endCol: 9 });
  cells.push({
    r: 2,
    c: 1,
    value: `${customerName || 'CUSTOMER NAME'} (CL Status: ${clStatus || 'N/A'}) \u2013 ${branchName || 'BRANCH'}`,
    style: {
      fontName: 'Times New Roman',
      fontSize: 14,
      bold: true,
      hAlign: 'center',
      vAlign: 'middle',
    },
  });

  // Row 3: Cost of Fund (as on dd.mm.yyyy)
  merges.push({ startRow: 3, startCol: 1, endRow: 3, endCol: 9 });
  cells.push({
    r: 3,
    c: 1,
    value: `Cost of Fund (as on ${formatDDMMYYYYDots(cofDate)})`,
    style: {
      fontName: 'Times New Roman',
      fontSize: 13,
      bold: true,
      hAlign: 'center',
      vAlign: 'middle',
    },
  });

  // Row 4: Table headers A4:I4 (exact spelling including Disbursment Date)
  const headers = [
    'Serial No',
    'Account No',
    'Disbursment Date',
    'Adjustment Date',
    'Effective Days',
    'Principal',
    'Rate of Cost of Fund',
    'Time Period (In Year)',
    'Cost of Fund',
  ];
  headers.forEach((h, i) => {
    cells.push({
      r: 4,
      c: i + 1,
      value: h,
      style: {
        fontName: 'Times New Roman',
        fontSize: 11,
        bold: true,
        hAlign: 'center',
        vAlign: 'middle',
        wrapText: true,
        fillArgb: 'FFEFEFEF',
        borders: allBorders(),
      },
    });
  });

  // Rate table header L4:M4 (no fill)
  cells.push({
    r: 4,
    c: 12,
    value: 'Year',
    style: {
      fontName: 'Times New Roman',
      fontSize: 11,
      bold: true,
      hAlign: 'center',
      vAlign: 'middle',
      borders: allBorders(),
    },
  });
  cells.push({
    r: 4,
    c: 13,
    value: 'Rate',
    style: {
      fontName: 'Times New Roman',
      fontSize: 11,
      bold: true,
      hAlign: 'center',
      vAlign: 'middle',
      borders: allBorders(),
    },
  });

  // Rate table rows L5:M{4+rates.length}
  const sortedRates = [...settings.rates].sort((a, b) => a.year - b.year);
  const rateStartRow = 5;
  const rateEndRow = rateStartRow + Math.max(sortedRates.length, 1) - 1;

  sortedRates.forEach((rt, idx) => {
    const r = rateStartRow + idx;
    if (!rowHeights.has(r)) setHeight(r, 14.5);
    cells.push({
      r,
      c: 12,
      value: rt.year,
      style: {
        fontName: 'Times New Roman',
        fontSize: 10,
        hAlign: 'center',
        vAlign: 'middle',
        borders: allBorders(),
      },
    });
    cells.push({
      r,
      c: 13,
      value: rt.rate ?? 0,
      style: {
        fontName: 'Times New Roman',
        fontSize: 10,
        hAlign: 'right',
        vAlign: 'middle',
        borders: allBorders(),
        numFmt: '0.00"%"',
      },
    });
  });

  // Period rows starting at row 5
  let curRow = 5;
  const multiAccount = cof.accounts.length > 1;
  const subTotalRows: number[] = [];

  for (const accBlock of cof.accounts) {
    const blockStart = curRow;

    if (accBlock.rows.length === 0) {
      setHeight(curRow, 13.4);
      cells.push({
        r: curRow,
        c: 1,
        value: accBlock.serialNo,
        style: { fontName: 'Times New Roman', fontSize: 11, hAlign: 'center', vAlign: 'middle', borders: allBorders() },
      });
      cells.push({
        r: curRow,
        c: 2,
        value: accBlock.accountNo,
        style: { fontName: 'Times New Roman', fontSize: 11, hAlign: 'center', vAlign: 'middle', borders: allBorders(), numFmt: '@' },
      });
      for (let c = 3; c <= 9; c++) {
        cells.push({
          r: curRow,
          c,
          value: null,
          style: { fontName: 'Times New Roman', fontSize: 11, hAlign: 'center', vAlign: 'middle', borders: allBorders() },
        });
      }
      curRow++;
    } else {
      for (let i = 0; i < accBlock.rows.length; i++) {
        const pRow = accBlock.rows[i];
        const r = curRow;
        setHeight(r, 13.4);

        // Col A & B (merged across block)
        cells.push({
          r,
          c: 1,
          value: i === 0 ? accBlock.serialNo : null,
          style: {
            fontName: 'Times New Roman',
            fontSize: 11,
            hAlign: 'center',
            vAlign: 'middle',
            borders: allBorders(),
          },
        });
        cells.push({
          r,
          c: 2,
          value: i === 0 ? accBlock.accountNo : null,
          style: {
            fontName: 'Times New Roman',
            fontSize: 11,
            hAlign: 'center',
            vAlign: 'middle',
            borders: allBorders(),
            numFmt: '@',
          },
        });

        // Col C: Start Date
        cells.push({
          r,
          c: 3,
          value: isoToExcelDate(pRow.startDate),
          style: {
            fontName: 'Times New Roman',
            fontSize: 11,
            hAlign: 'center',
            vAlign: 'middle',
            borders: allBorders(),
            numFmt: 'dd/mm/yyyy',
          },
        });

        // Col D: End Date
        cells.push({
          r,
          c: 4,
          value: isoToExcelDate(pRow.endDate),
          style: {
            fontName: 'Times New Roman',
            fontSize: 11,
            hAlign: 'center',
            vAlign: 'middle',
            borders: allBorders(),
            numFmt: 'dd/mm/yyyy',
          },
        });

        // Col E: Effective Days = D{r}-C{r}+1
        cells.push({
          r,
          c: 5,
          formula: `D${r}-C${r}+1`,
          cachedValue: pRow.effectiveDays,
          style: {
            fontName: 'Times New Roman',
            fontSize: 11,
            hAlign: 'center',
            vAlign: 'middle',
            borders: allBorders(),
            numFmt: '#,##0',
          },
        });

        // Col F: Principal
        cells.push({
          r,
          c: 6,
          value: pRow.principal,
          style: {
            fontName: 'Times New Roman',
            fontSize: 11,
            hAlign: 'right',
            vAlign: 'middle',
            borders: allBorders(),
            numFmt: ACCOUNTING_FMT,
          },
        });

        // Col G: Rate VLOOKUP
        cells.push({
          r,
          c: 7,
          formula: `VLOOKUP(YEAR(C${r}),$L$${rateStartRow}:$M$${rateEndRow},2,FALSE)`,
          cachedValue: pRow.rate ?? 0,
          style: {
            fontName: 'Times New Roman',
            fontSize: 11,
            hAlign: 'center',
            vAlign: 'middle',
            borders: allBorders(),
            numFmt: '0.00',
          },
        });

        // Col H: Time Period = E{r}/365
        cells.push({
          r,
          c: 8,
          formula: `E${r}/365`,
          cachedValue: pRow.timePeriodYears,
          style: {
            fontName: 'Times New Roman',
            fontSize: 11,
            hAlign: 'right',
            vAlign: 'middle',
            borders: allBorders(),
            numFmt: '0.00',
          },
        });

        // Col I: Cost of Fund = F{r}*G{r}*H{r}/100
        cells.push({
          r,
          c: 9,
          formula: `F${r}*G${r}*H${r}/100`,
          cachedValue: pRow.costOfFund,
          style: {
            fontName: 'Times New Roman',
            fontSize: 11,
            hAlign: 'right',
            vAlign: 'middle',
            borders: allBorders(),
            numFmt: ACCOUNTING_FMT,
          },
        });

        curRow++;
      }

      const blockEnd = curRow - 1;
      if (blockEnd > blockStart) {
        merges.push({ startRow: blockStart, startCol: 1, endRow: blockEnd, endCol: 1 });
        merges.push({ startRow: blockStart, startCol: 2, endRow: blockEnd, endCol: 2 });
      }
    }

    if (multiAccount) {
      const subRow = curRow;
      setHeight(subRow, 13.4);
      const blockEnd = subRow - 1;
      cells.push({
        r: subRow,
        c: 1,
        value: 'Sub-total',
        style: {
          fontName: 'Times New Roman',
          fontSize: 11,
          bold: true,
          hAlign: 'center',
          vAlign: 'middle',
          borders: allBorders(),
        },
      });
      for (let c = 2; c <= 7; c++) {
        cells.push({
          r: subRow,
          c,
          value: null,
          style: { fontName: 'Times New Roman', fontSize: 11, borders: allBorders() },
        });
      }
      cells.push({
        r: subRow,
        c: 8,
        value: 'Cost of Fund',
        style: {
          fontName: 'Times New Roman',
          fontSize: 11,
          bold: true,
          hAlign: 'center',
          vAlign: 'middle',
          borders: allBorders(),
        },
      });
      cells.push({
        r: subRow,
        c: 9,
        formula: `SUM(I${blockStart}:I${blockEnd})`,
        cachedValue: accBlock.subTotalCof,
        style: {
          fontName: 'Times New Roman',
          fontSize: 11,
          bold: true,
          hAlign: 'right',
          vAlign: 'middle',
          borders: allBorders(),
          numFmt: ACCOUNTING_FMT,
        },
      });
      subTotalRows.push(subRow);
      curRow++;
    }
  }

  // Total row T
  const totalRow = curRow;
  setHeight(totalRow, 14.65);

  cells.push({
    r: totalRow,
    c: 1,
    value: 'Total',
    style: {
      fontName: 'Times New Roman',
      fontSize: 11,
      bold: true,
      hAlign: 'center',
      vAlign: 'middle',
      borders: allBorders(),
    },
  });
  for (let c = 2; c <= 7; c++) {
    cells.push({
      r: totalRow,
      c,
      value: null,
      style: { fontName: 'Times New Roman', fontSize: 11, borders: allBorders() },
    });
  }
  cells.push({
    r: totalRow,
    c: 8,
    value: 'Cost of Fund',
    style: {
      fontName: 'Times New Roman',
      fontSize: 11,
      bold: true,
      hAlign: 'center',
      vAlign: 'middle',
      borders: allBorders(),
    },
  });

  const totalFormula = multiAccount
    ? subTotalRows.map((r) => `I${r}`).join('+')
    : totalRow > 5
      ? `SUM(I5:I${totalRow - 1})`
      : '0';

  cells.push({
    r: totalRow,
    c: 9,
    formula: totalFormula,
    cachedValue: cof.totalCof,
    style: {
      fontName: 'Times New Roman',
      fontSize: 11,
      bold: true,
      hAlign: 'right',
      vAlign: 'middle',
      borders: allBorders(),
      numFmt: ACCOUNTING_FMT,
    },
  });

  // Row T+1: Secondary Total row (only G and I bordered)
  const totalPlus1 = totalRow + 1;
  setHeight(totalPlus1, 14.65);
  cells.push({
    r: totalPlus1,
    c: 7,
    value: 'Total',
    style: {
      fontName: 'Times New Roman',
      fontSize: 11,
      bold: true,
      hAlign: 'center',
      vAlign: 'middle',
      borders: allBorders(),
    },
  });
  cells.push({
    r: totalPlus1,
    c: 9,
    formula: `I${totalRow}`,
    cachedValue: cof.totalCof,
    style: {
      fontName: 'Times New Roman',
      fontSize: 11,
      bold: true,
      hAlign: 'right',
      vAlign: 'middle',
      borders: allBorders(),
      numFmt: ACCOUNTING_FMT,
    },
  });

  // Row T+3: Note line (if enabled)
  const noteRow = totalRow + 3;
  setHeight(noteRow, 14.5);
  if (settings.showCofNote) {
    merges.push({ startRow: noteRow, startCol: 1, endRow: noteRow, endCol: 9 });
    cells.push({
      r: noteRow,
      c: 1,
      value: buildCofNoteText(settings),
      style: {
        fontName: 'Times New Roman',
        fontSize: 10,
        italic: true,
        hAlign: 'left',
        vAlign: 'middle',
        wrapText: true,
      },
    });
  }

  // Row T+5: Notes:
  const notesTitleRow = totalRow + 5;
  setHeight(notesTitleRow, 14.5);
  cells.push({
    r: notesTitleRow,
    c: 1,
    value: 'Notes:',
    style: {
      fontName: 'Times New Roman',
      fontSize: 11,
      bold: true,
      hAlign: 'left',
      vAlign: 'middle',
    },
  });

  // Row T+6: Cost of Fund
  const notesRow1 = totalRow + 6;
  setHeight(notesRow1, 14.5);
  merges.push({ startRow: notesRow1, startCol: 2, endRow: notesRow1, endCol: 6 });
  cells.push({
    r: notesRow1,
    c: 2,
    value: 'Cost of Fund',
    style: {
      fontName: 'Times New Roman',
      fontSize: 11,
      hAlign: 'left',
      vAlign: 'middle',
    },
  });
  cells.push({
    r: notesRow1,
    c: 9,
    formula: `I${totalRow}`,
    cachedValue: cof.totalCof,
    style: {
      fontName: 'Times New Roman',
      fontSize: 11,
      hAlign: 'right',
      vAlign: 'middle',
      numFmt: ACCOUNTING_FMT,
    },
  });

  // Row T+7: Total already realized (Profit + Compensation)
  const notesRow2 = totalRow + 7;
  setHeight(notesRow2, 14.5);
  merges.push({ startRow: notesRow2, startCol: 2, endRow: notesRow2, endCol: 6 });
  cells.push({
    r: notesRow2,
    c: 2,
    value: 'Total already realized (Profit + Compensation)',
    style: {
      fontName: 'Times New Roman',
      fontSize: 11,
      hAlign: 'left',
      vAlign: 'middle',
    },
  });
  cells.push({
    r: notesRow2,
    c: 9,
    formula: `${cof.realizedProfit}+${cof.realizedCompensation}`,
    cachedValue: cof.totalAlreadyRealized,
    style: {
      fontName: 'Times New Roman',
      fontSize: 11,
      hAlign: 'right',
      vAlign: 'middle',
      numFmt: ACCOUNTING_FMT,
    },
  });

  // Row T+8: Surpluse/Deficit of realization over cost of fund (exact spelling kept)
  const notesRow3 = totalRow + 8;
  setHeight(notesRow3, 14.5);
  merges.push({ startRow: notesRow3, startCol: 2, endRow: notesRow3, endCol: 6 });
  cells.push({
    r: notesRow3,
    c: 2,
    value: 'Surpluse/Deficit of realization over cost of fund',
    style: {
      fontName: 'Times New Roman',
      fontSize: 11,
      bold: true,
      hAlign: 'left',
      vAlign: 'middle',
    },
  });
  cells.push({
    r: notesRow3,
    c: 9,
    formula: `I${notesRow1}-I${notesRow2}`,
    cachedValue: cof.surplusDeficit,
    style: {
      fontName: 'Times New Roman',
      fontSize: 11,
      bold: true,
      hAlign: 'right',
      vAlign: 'middle',
      numFmt: ACCOUNTING_FMT,
    },
  });

  const maxRow = Math.max(notesRow3, rateEndRow);
  const rows: SheetRow[] = [];
  for (let r = 1; r <= maxRow; r++) {
    rows.push({ heightPt: rowHeights.get(r) ?? 14.5 });
  }

  return {
    name: 'Calculation of COF (2)',
    columns,
    rows,
    cells,
    merges,
    page: {
      paper: 'A4',
      orientation: 'landscape',
      margins: {
        left: 0.7,
        right: 0.7,
        top: 0.75,
        bottom: 0.75,
        header: 0.3,
        footer: 0.3,
      },
      fitToPage: true,
      fitWidth: 1,
      fitHeight: 0,
      hCenter: false,
      vCenter: false,
      showGridLines: false,
    },
  };
}
