import ExcelJS from 'exceljs';
import JSZip from 'jszip';
import * as XLSX from 'xlsx';
import {
  LedgerReport,
  LedgerTransaction,
  OutstandingAccountRow,
  OutstandingReport,
  PartyPerformanceReport,
} from '../types';
import { parseBankDateToISO } from '../utils/date';
import { ExtractedPdf, PdfLine, PdfPageText, PdfTextItem, parseNumber } from './pdfText';

export interface OfficeExtractionResult {
  extracted: ExtractedPdf;
  tables: string[][][]; // Array of sheets/tables -> rows -> cell strings
  sourceType: 'docx' | 'xlsx' | 'xls';
}

function cellValueToString(val: unknown): string {
  if (val === null || val === undefined) return '';
  if (val instanceof Date) {
    const dd = String(val.getDate()).padStart(2, '0');
    const mm = String(val.getMonth() + 1).padStart(2, '0');
    const yyyy = val.getFullYear();
    return `${dd}/${mm}/${yyyy}`;
  }
  if (typeof val === 'object') {
    const obj = val as Record<string, unknown>;
    if ('result' in obj && obj.result !== undefined) return cellValueToString(obj.result);
    if ('richText' in obj && Array.isArray(obj.richText)) {
      return obj.richText.map((r: { text?: string }) => r.text ?? '').join('');
    }
    if ('text' in obj && typeof obj.text === 'string') return obj.text;
  }
  return String(val).replace(/\s+/g, ' ').trim();
}

function rowsToExtractedPage(rows: string[][], pageNumber: number): { page: PdfPageText; chars: number } {
  const lines: PdfLine[] = [];
  let chars = 0;
  let y = 1000;

  for (const row of rows) {
    const nonEmptyCells = row
      .map((cell, idx) => ({ cell: cell.trim(), colIdx: idx }))
      .filter((c) => c.cell.length > 0);
    if (nonEmptyCells.length === 0) continue;

    const items: PdfTextItem[] = nonEmptyCells.map((c) => {
      chars += c.cell.length;
      return {
        x: 40 + c.colIdx * 75,
        y,
        str: c.cell,
      };
    });

    lines.push({
      y,
      items,
      text: items.map((i) => i.str).join(' ').replace(/\s+/g, ' ').trim(),
    });
    y -= 14;
  }

  return {
    page: {
      pageNumber,
      lines,
      rawText: lines.map((l) => l.text).join('\n'),
    },
    chars,
  };
}

export async function extractDocxContent(buffer: ArrayBuffer): Promise<OfficeExtractionResult> {
  const zip = await JSZip.loadAsync(buffer);
  const docXmlFile = zip.file('word/document.xml');
  if (!docXmlFile) {
    throw new Error('Invalid Word (.docx) file: missing word/document.xml');
  }

  const xmlText = await docXmlFile.async('string');
  const parser = new DOMParser();
  const xmlDoc = parser.parseFromString(xmlText, 'application/xml');
  const body = xmlDoc.getElementsByTagName('w:body')[0] || xmlDoc.documentElement;

  const rows: string[][] = [];
  const extractedTables: string[][][] = [];

  const extractParagraphText = (pEl: Element): string => {
    const tNodes = pEl.getElementsByTagName('w:t');
    let out = '';
    for (let i = 0; i < tNodes.length; i++) {
      out += tNodes[i].textContent ?? '';
    }
    return out.replace(/\s+/g, ' ').trim();
  };

  for (let i = 0; i < body.childNodes.length; i++) {
    const node = body.childNodes[i];
    if (node.nodeType !== 1) continue;
    const el = node as Element;
    const tag = el.tagName || el.localName;

    if (tag === 'w:p' || tag === 'p') {
      const txt = extractParagraphText(el);
      if (txt) rows.push([txt]);
    } else if (tag === 'w:tbl' || tag === 'tbl') {
      const tableRows: string[][] = [];
      const trs = el.getElementsByTagName('w:tr');
      for (let r = 0; r < trs.length; r++) {
        const tr = trs[r];
        const tcs = tr.getElementsByTagName('w:tc');
        const cellTexts: string[] = [];
        for (let c = 0; c < tcs.length; c++) {
          const ps = tcs[c].getElementsByTagName('w:p');
          const pTexts: string[] = [];
          for (let p = 0; p < ps.length; p++) {
            const pt = extractParagraphText(ps[p]);
            if (pt) pTexts.push(pt);
          }
          cellTexts.push(pTexts.join(' ').trim());
        }
        if (cellTexts.some((t) => t.length > 0)) {
          tableRows.push(cellTexts);
          rows.push(cellTexts);
        }
      }
      if (tableRows.length > 0) extractedTables.push(tableRows);
    }
  }

  const { page, chars } = rowsToExtractedPage(rows, 1);

  return {
    extracted: {
      pages: [page],
      hasTextLayer: chars >= 15,
      totalChars: chars,
    },
    tables: extractedTables.length > 0 ? extractedTables : [rows],
    sourceType: 'docx',
  };
}

export async function extractExcelContent(
  buffer: ArrayBuffer,
  extension: 'xlsx' | 'xls'
): Promise<OfficeExtractionResult> {
  const tables: string[][][] = [];

  if (extension === 'xlsx') {
    try {
      const wb = new ExcelJS.Workbook();
      await wb.xlsx.load(buffer);
      wb.eachSheet((ws) => {
        const sheetRows: string[][] = [];
        ws.eachRow({ includeEmpty: false }, (row) => {
          const vals: string[] = [];
          const colCount = Math.max(row.cellCount, row.actualCellCount);
          for (let c = 1; c <= colCount; c++) {
            vals.push(cellValueToString(row.getCell(c).value));
          }
          if (vals.some((v) => v.length > 0)) {
            sheetRows.push(vals);
          }
        });
        if (sheetRows.length > 0) tables.push(sheetRows);
      });
    } catch {
      // Fallback to SheetJS if ExcelJS encounters unusual OOXML formatting
      tables.length = 0;
    }
  }

  if (tables.length === 0) {
    const wb = XLSX.read(buffer, { type: 'array', cellDates: true });
    for (const sheetName of wb.SheetNames) {
      const ws = wb.Sheets[sheetName];
      const rawRows = XLSX.utils.sheet_to_json<unknown[]>(ws, {
        header: 1,
        raw: true,
        defval: '',
      });
      const sheetRows = rawRows
        .map((r) => (Array.isArray(r) ? r.map(cellValueToString) : []))
        .filter((r) => r.some((c) => c.length > 0));
      if (sheetRows.length > 0) tables.push(sheetRows);
    }
  }

  const pages: PdfPageText[] = [];
  let totalChars = 0;
  tables.forEach((sheetRows, idx) => {
    const { page, chars } = rowsToExtractedPage(sheetRows, idx + 1);
    pages.push(page);
    totalChars += chars;
  });

  return {
    extracted: {
      pages,
      hasTextLayer: totalChars >= 15,
      totalChars,
    },
    tables,
    sourceType: extension,
  };
}

/**
 * Direct structured table parser for Excel/Word Investment Ledgers where columns may be
 * arranged with explicit header names rather than 16 space-separated PDF columns.
 */
export function tryParseLedgerFromTables(
  tables: string[][][],
  fileName: string
): LedgerReport[] {
  const reports: LedgerReport[] = [];

  for (let sIdx = 0; sIdx < tables.length; sIdx++) {
    const rows = tables[sIdx];
    const flatText = rows.map((r) => r.join(' ')).join('\n');
    const acMatch = flatText.match(/A\/C\s*No\s*[:\-]?\s*([0-9A-Za-z-]+)/i);
    const nameMatch = flatText.match(/A\/C\s*Name\s*[:\-]?\s*([^\n]+)/i);
    const openMatch = flatText.match(/Date\s+of\s+Opening\s*[:\-]?\s*([0-9A-Za-z/-]+)/i);
    const expMatch = flatText.match(/Date\s+of\s+Expiry\s*[:\-]?\s*([0-9A-Za-z/-]+)/i);
    const curBalMatch = flatText.match(/Current\s+Balance\s*[:\-]?\s*(-?[\d,]+\.\d{2})/i);

    let headerRowIdx = -1;
    let dateCol = -1;
    let debitPrincCol = -1;
    let creditPrincCol = -1;
    let creditProfitCol = -1;
    let creditCompCol = -1;
    let creditChargeCol = -1;
    let balPrincCol = -1;
    let balGestCol = -1;
    let balTotalCol = -1;

    for (let r = 0; r < Math.min(rows.length, 40); r++) {
      const lower = rows[r].map((c) => c.toLowerCase());
      const dIdx = lower.findIndex((c) => c === 'date' || c.includes('tx date') || c.includes('trans date'));
      const bpIdx = lower.findIndex(
        (c) => c.includes('bal') && (c.includes('princ') || c.includes('principal'))
      );
      const dpIdx = lower.findIndex(
        (c) => c.includes('debit') && (c.includes('princ') || c.includes('principal'))
      );
      const cpIdx = lower.findIndex(
        (c) => c.includes('credit') && (c.includes('princ') || c.includes('principal'))
      );

      if (dIdx >= 0 && (bpIdx >= 0 || dpIdx >= 0 || cpIdx >= 0)) {
        headerRowIdx = r;
        dateCol = dIdx;
        debitPrincCol = dpIdx;
        creditPrincCol = cpIdx;
        balPrincCol = bpIdx;
        creditProfitCol = lower.findIndex((c) => c.includes('credit') && c.includes('profit'));
        creditCompCol = lower.findIndex((c) => c.includes('credit') && c.includes('comp'));
        creditChargeCol = lower.findIndex((c) => c.includes('credit') && c.includes('charge'));
        balGestCol = lower.findIndex((c) => c.includes('bal') && c.includes('gest'));
        balTotalCol = lower.findIndex((c) => c.includes('bal') && c.includes('total'));
        break;
      }
    }

    if (headerRowIdx < 0 || dateCol < 0) continue;

    const transactions: LedgerTransaction[] = [];
    for (let r = headerRowIdx + 1; r < rows.length; r++) {
      const row = rows[r];
      const iso = parseBankDateToISO(row[dateCol] || '');
      if (!iso) continue;

      const balPrinc = balPrincCol >= 0 ? parseNumber(row[balPrincCol]) : 0;
      const balGest = balGestCol >= 0 ? parseNumber(row[balGestCol]) : 0;
      const balTotal = balTotalCol >= 0 ? parseNumber(row[balTotalCol]) : balPrinc + balGest;

      transactions.push({
        id: `tx-tbl-${transactions.length + 1}`,
        date: iso,
        debitPrincipal: debitPrincCol >= 0 ? parseNumber(row[debitPrincCol]) : 0,
        debitGestation: 0,
        debitProfit: 0,
        debitCompensation: 0,
        debitCharge: 0,
        creditPrincipal: creditPrincCol >= 0 ? parseNumber(row[creditPrincCol]) : 0,
        creditGestation: 0,
        creditProfit: creditProfitCol >= 0 ? parseNumber(row[creditProfitCol]) : 0,
        creditCompensation: creditCompCol >= 0 ? parseNumber(row[creditCompCol]) : 0,
        creditCharge: creditChargeCol >= 0 ? parseNumber(row[creditChargeCol]) : 0,
        balancePrincipal: balPrinc,
        balanceGestation: balGest,
        balanceProfit: 0,
        balanceCompensation: 0,
        balanceCharge: 0,
        balanceTotal: balTotal,
      });
    }

    if (transactions.length > 0) {
      const accNo = acMatch ? acMatch[1].trim() : `SHEET-${sIdx + 1}`;
      reports.push({
        id: `ledger-${accNo}-${Date.now()}-${sIdx}`,
        fileName,
        accountNo: accNo,
        accountName: nameMatch ? nameMatch[1].trim() : '',
        address: '',
        accountType: '',
        dateOfOpening: openMatch ? parseBankDateToISO(openMatch[1]) : transactions[0].date,
        dateOfExpiry: expMatch ? parseBankDateToISO(expMatch[1]) : '',
        lastTransactionDate: transactions[transactions.length - 1].date,
        currentBalance: curBalMatch
          ? parseNumber(curBalMatch[1])
          : transactions[transactions.length - 1].balancePrincipal,
        fromDate: transactions[0].date,
        toDate: transactions[transactions.length - 1].date,
        printDate: transactions[transactions.length - 1].date,
        bfBalances: { principal: 0, gestation: 0, profit: 0, compensation: 0, charge: 0 },
        totals: {
          debitPrincipal: transactions.reduce((s, t) => s + t.debitPrincipal, 0),
          debitGestation: 0,
          debitProfit: 0,
          debitCompensation: 0,
          debitCharge: 0,
          creditPrincipal: transactions.reduce((s, t) => s + t.creditPrincipal, 0),
          creditGestation: 0,
          creditProfit: transactions.reduce((s, t) => s + t.creditProfit, 0),
          creditCompensation: transactions.reduce((s, t) => s + t.creditCompensation, 0),
          creditCharge: transactions.reduce((s, t) => s + t.creditCharge, 0),
        },
        transactions,
        parseSource: 'local',
        warnings: [],
      });
    }
  }

  return reports;
}

/**
 * Direct structured table parser for Excel/Word Customer Outstanding reports.
 */
export function tryParseOutstandingFromTables(
  tables: string[][][],
  fileName: string
): OutstandingReport | null {
  for (const rows of tables) {
    const flatText = rows.map((r) => r.join(' ')).join('\n');
    const cisMatch = flatText.match(/CIS\s*ID\s*[:\-]?\s*([0-9A-Za-z-]+)/i);
    const custMatch = flatText.match(/Customer\s*Name\s*[:\-]?\s*([^\n]+)/i);

    let headerIdx = -1;
    let acCol = -1;
    let statusCol = -1;
    let typeCol = -1;
    let openCol = -1;
    let expCol = -1;
    let disbCol = -1;
    let rateCol = -1;
    let princCol = -1;
    let profCol = -1;
    let compCol = -1;
    let unappCol = -1;
    let chargeCol = -1;
    let rebateCol = -1;
    let netCol = -1;

    for (let r = 0; r < Math.min(rows.length, 30); r++) {
      const lower = rows[r].map((c) => c.toLowerCase());
      const aIdx = lower.findIndex((c) => c.includes('account') || c.includes('a/c'));
      const pIdx = lower.findIndex((c) => c.includes('princ'));
      const nIdx = lower.findIndex((c) => c.includes('net'));
      if (aIdx >= 0 && (pIdx >= 0 || nIdx >= 0)) {
        headerIdx = r;
        acCol = aIdx;
        statusCol = lower.findIndex((c) => c.includes('status') || c === 'cl');
        typeCol = lower.findIndex((c) => c.includes('type'));
        openCol = lower.findIndex((c) => c.includes('open'));
        expCol = lower.findIndex((c) => c.includes('expir'));
        disbCol = lower.findIndex((c) => c.includes('disb'));
        rateCol = lower.findIndex((c) => c.includes('rate'));
        princCol = pIdx;
        profCol = lower.findIndex((c) => c.includes('profit out') || c === 'profit');
        compCol = lower.findIndex((c) => c.includes('comp'));
        unappCol = lower.findIndex((c) => c.includes('unapplied'));
        chargeCol = lower.findIndex((c) => c.includes('charge'));
        rebateCol = lower.findIndex((c) => c.includes('rebate'));
        netCol = nIdx;
        break;
      }
    }

    if (headerIdx < 0 || acCol < 0) continue;

    const accounts: OutstandingAccountRow[] = [];
    for (let r = headerIdx + 1; r < rows.length; r++) {
      const row = rows[r];
      const acNo = (row[acCol] || '').trim();
      if (!acNo || /total/i.test(acNo) || !/[0-9]{4,}/.test(acNo)) continue;

      accounts.push({
        id: `out-${acNo}`,
        no: accounts.length + 1,
        accountNo: acNo,
        status: statusCol >= 0 ? (row[statusCol] || '').trim() : '',
        type: typeCol >= 0 ? (row[typeCol] || '').trim() : '',
        openDate: openCol >= 0 ? parseBankDateToISO(row[openCol] || '') : '',
        expireDate: expCol >= 0 ? parseBankDateToISO(row[expCol] || '') : '',
        disburse: disbCol >= 0 ? parseNumber(row[disbCol]) : 0,
        rate: rateCol >= 0 ? parseNumber(row[rateCol]) : 0,
        princOut: princCol >= 0 ? parseNumber(row[princCol]) : 0,
        profitOut: profCol >= 0 ? parseNumber(row[profCol]) : 0,
        compensation: compCol >= 0 ? parseNumber(row[compCol]) : 0,
        unappliedPro: unappCol >= 0 ? parseNumber(row[unappCol]) : 0,
        charge: chargeCol >= 0 ? parseNumber(row[chargeCol]) : 0,
        rebate: rebateCol >= 0 ? parseNumber(row[rebateCol]) : 0,
        netOut: netCol >= 0 ? parseNumber(row[netCol]) : 0,
      });
    }

    if (accounts.length > 0) {
      const grandTotal = accounts.reduce(
        (g, row) => ({
          disburse: g.disburse + row.disburse,
          princOut: g.princOut + row.princOut,
          profitOut: g.profitOut + row.profitOut,
          compensation: g.compensation + row.compensation,
          unappliedPro: g.unappliedPro + row.unappliedPro,
          charge: g.charge + row.charge,
          rebate: g.rebate + row.rebate,
          netOut: g.netOut + row.netOut,
        }),
        {
          disburse: 0,
          princOut: 0,
          profitOut: 0,
          compensation: 0,
          unappliedPro: 0,
          charge: 0,
          rebate: 0,
          netOut: 0,
        }
      );

      return {
        fileName,
        cisId: cisMatch ? cisMatch[1].trim() : '',
        customerName: custMatch ? custMatch[1].trim() : '',
        accounts,
        grandTotal,
        parseSource: 'local',
        warnings: [],
      };
    }
  }

  return null;
}

/**
 * Direct structured table parser for Excel/Word Party Performance reports.
 */
export function tryParsePartyPerformanceFromTables(
  tables: string[][][],
  fileName: string
): PartyPerformanceReport | null {
  for (const rows of tables) {
    const flatText = rows.map((r) => r.join(' ')).join('\n');
    if (!/party\s*performance|customer\s*total|disbursement|recovery/i.test(flatText)) continue;

    const branchMatch = flatText.match(/Branch(?:\s*Name)?\s*[:\-]?\s*([^\n]+)/i);
    const custMatch = flatText.match(/Customer(?:\s*Name)?\s*[:\-]?\s*([^\n]+)/i);
    const prodMatch = flatText.match(/Product(?:\s*Name)?\s*[:\-]?\s*([^\n]+)/i);
    const sancMatch = flatText.match(/Sanction\s*Amount\s*[:\-]?\s*([\d,]+(?:\.\d+)?)/i);

    let principalRow: string[] | undefined;
    let profitRow: string[] | undefined;
    let othersRow: string[] | undefined;
    let compRow: string[] | undefined;
    let totalRow: string[] | undefined;

    for (const r of rows) {
      const joined = r.join(' ').toLowerCase();
      if (/\bprincipal\b/.test(joined) && r.some((c) => /[\d,]+\.\d{2}/.test(c))) principalRow = r;
      else if (/\bprofit\b/.test(joined) && r.some((c) => /[\d,]+\.\d{2}/.test(c))) profitRow = r;
      else if (/\bothers\b/.test(joined) && r.some((c) => /[\d,]+\.\d{2}/.test(c))) othersRow = r;
      else if (/\bcompensation\b/.test(joined) && r.some((c) => /[\d,]+\.\d{2}/.test(c))) compRow = r;
      else if (/\btotal\b/.test(joined) && r.some((c) => /[\d,]+\.\d{2}/.test(c))) totalRow = r;
    }

    const extractNums = (row?: string[]) =>
      (row ?? [])
        .map((c) => {
          const m = c.replace(/,/g, '').match(/^-?\d+(?:\.\d+)?$/);
          return m ? Number(m[0]) : null;
        })
        .filter((n): n is number => n !== null);

    const pNums = extractNums(principalRow);
    const prNums = extractNums(profitRow);
    const oNums = extractNums(othersRow);
    const cNums = extractNums(compRow);
    const tNums = extractNums(totalRow);

    if (pNums.length >= 2 || tNums.length >= 2) {
      return {
        fileName,
        branchName: branchMatch ? branchMatch[1].trim() : '',
        customerName: custMatch ? custMatch[1].trim() : '',
        printDate: '',
        productName: prodMatch ? prodMatch[1].trim() : '',
        sanctionAmount: sancMatch ? parseNumber(sancMatch[1]) : 0,
        accounts: [],
        customerTotal: {
          principal: {
            disbursement: pNums[0] ?? 0,
            recovery: pNums[1] ?? 0,
            outstanding: pNums[2] ?? 0,
          },
          profit: {
            disbursement: prNums[0] ?? 0,
            recovery: prNums[1] ?? 0,
            outstanding: prNums[2] ?? 0,
          },
          others: {
            disbursement: oNums[0] ?? 0,
            recovery: oNums[1] ?? 0,
            outstanding: oNums[2] ?? 0,
          },
          compensation: {
            disbursement: cNums[0] ?? 0,
            recovery: cNums[1] ?? 0,
            outstanding: cNums[2] ?? 0,
          },
          total: {
            disbursement: tNums[0] ?? 0,
            recovery: tNums[1] ?? 0,
            outstanding: tNums[2] ?? 0,
          },
          income: 0,
          rebateAllowed: 0,
        },
        uncertainFields: [],
        parseSource: 'local',
        warnings: ['Parsed from structured Office spreadsheet/document table; please verify figures in Review.'],
      };
    }
  }

  return null;
}
