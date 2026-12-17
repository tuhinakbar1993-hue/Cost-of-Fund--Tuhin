import {
  PartyPerformanceAccount,
  PartyPerformanceMetric,
  PartyPerformanceReport,
} from '../types';
import { parseBankDateToISO } from '../utils/date';
import { ExtractedPdf, PdfLine, PdfTextItem, parseNumber } from './pdfText';

function emptyMetric(): PartyPerformanceMetric {
  return { disbursement: 0, recovery: 0, outstanding: 0 };
}

function parseNumericToken(str: string): number | null {
  const cleaned = str.replace(/,/g, '').trim();
  if (!/^-?\d+(?:\.\d+)?$/.test(cleaned)) return null;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
}

interface ColBounds {
  disbX: number;
  recX: number;
  outX: number;
  incomeX: number;
  rebateX: number;
}

function detectColumnBounds(lines: PdfLine[]): ColBounds {
  let disbX = 250;
  let recX = 328;
  let outX = 405;
  let incomeX = 465;
  let rebateX = 535;

  // Prefer the 3 "Principal" subheaders if present (they align closely with the numbers)
  const principalXs: number[] = [];
  for (const l of lines) {
    for (const item of l.items) {
      const s = item.str.toLowerCase();
      if (s === 'principal') principalXs.push(item.x);
      else if (s === 'income') incomeX = item.x;
      else if (s.includes('rebate')) rebateX = item.x + 15;
    }
  }

  if (principalXs.length >= 3) {
    principalXs.sort((a, b) => a - b);
    disbX = principalXs[0];
    recX = principalXs[1];
    outX = principalXs[2];
  } else {
    for (const l of lines) {
      for (const item of l.items) {
        const s = item.str.toLowerCase();
        if (s.includes('disbursement amt')) disbX = item.x + 42;
        else if (s.includes('recovery amt')) recX = item.x + 30;
        else if (s.includes('outstanding amt')) outX = item.x + 36;
      }
    }
  }

  return { disbX, recX, outX, incomeX, rebateX };
}

function assignColumn(
  x: number,
  bounds: ColBounds
): 'disb' | 'rec' | 'out' | 'income' | 'rebate' | 'other' {
  const candidates: Array<{ key: 'disb' | 'rec' | 'out' | 'income' | 'rebate'; dist: number }> = [
    { key: 'disb', dist: Math.abs(x - bounds.disbX) },
    { key: 'rec', dist: Math.abs(x - bounds.recX) },
    { key: 'out', dist: Math.abs(x - bounds.outX) },
    { key: 'income', dist: Math.abs(x - bounds.incomeX) },
    { key: 'rebate', dist: Math.abs(x - bounds.rebateX) },
  ];
  candidates.sort((a, b) => a.dist - b.dist);
  if (candidates[0].dist > 55) return 'other';
  return candidates[0].key;
}

/**
 * Extracts a 5-row block (Principal, Profit, Others, Compensation, Total)
 * sorted top-to-bottom (highest Y first).
 */
function parseBlockByColumns(
  blockLines: PdfLine[],
  bounds: ColBounds
): {
  principal: PartyPerformanceMetric;
  profit: PartyPerformanceMetric;
  others: PartyPerformanceMetric;
  compensation: PartyPerformanceMetric;
  total: PartyPerformanceMetric;
  income: number;
  rebateAllowed: number;
  confident: boolean;
} {
  const sortedLines = [...blockLines].sort((a, b) => b.y - a.y);

  const disbItems: Array<{ y: number; val: number }> = [];
  const recItems: Array<{ y: number; val: number }> = [];
  const outItems: Array<{ y: number; val: number }> = [];
  const incomeVals: number[] = [];
  const rebateVals: number[] = [];

  for (const line of sortedLines) {
    const sorted = [...line.items].sort((a, b) => a.x - b.x);
    for (const item of sorted) {
      if (/^\d{2}\/\d{2}\/\d{2,4}$/.test(item.str)) continue;
      if (/^\d{10,}$/.test(item.str)) continue;
      if (item.x < bounds.disbX - 45) continue;

      const val = parseNumericToken(item.str);
      if (val === null) continue;

      const col = assignColumn(item.x, bounds);
      if (col === 'disb') disbItems.push({ y: item.y, val });
      else if (col === 'rec') recItems.push({ y: item.y, val });
      else if (col === 'out') outItems.push({ y: item.y, val });
      else if (col === 'income') incomeVals.push(val);
      else if (col === 'rebate') rebateVals.push(val);
    }
  }

  // Sort each column descending by Y (top row = index 0 = Principal, index 4 = Total)
  disbItems.sort((a, b) => b.y - a.y);
  recItems.sort((a, b) => b.y - a.y);
  outItems.sort((a, b) => b.y - a.y);

  const get5 = (arr: Array<{ val: number }>, idx: number) => (idx < arr.length ? arr[idx].val : 0);
  const confident = disbItems.length >= 5 && recItems.length >= 5 && outItems.length >= 5;

  return {
    principal: {
      disbursement: get5(disbItems, 0),
      recovery: get5(recItems, 0),
      outstanding: get5(outItems, 0),
    },
    profit: {
      disbursement: get5(disbItems, 1),
      recovery: get5(recItems, 1),
      outstanding: get5(outItems, 1),
    },
    others: {
      disbursement: get5(disbItems, 2),
      recovery: get5(recItems, 2),
      outstanding: get5(outItems, 2),
    },
    compensation: {
      disbursement: get5(disbItems, 3),
      recovery: get5(recItems, 3),
      outstanding: get5(outItems, 3),
    },
    total: {
      disbursement: get5(disbItems, 4),
      recovery: get5(recItems, 4),
      outstanding: get5(outItems, 4),
    },
    income: incomeVals[0] ?? 0,
    rebateAllowed: rebateVals[0] ?? 0,
    confident,
  };
}

export function parsePartyPerformancePdf(
  extracted: ExtractedPdf,
  fileName: string
): PartyPerformanceReport {
  const allLines = extracted.pages.flatMap((p) => p.lines);
  const fullText = extracted.pages.map((p) => p.rawText).join('\n');
  const uncertainFields: string[] = [];
  const warnings: string[] = [];

  // Branch name: line immediately below "Union Bank PLC" (excluding Print Date on right)
  let branchName = '';
  const bankIdx = allLines.findIndex((l) => /Union\s+Bank\s+PLC/i.test(l.text));
  if (bankIdx >= 0 && bankIdx + 1 < allLines.length) {
    const branchLine = allLines[bankIdx + 1];
    const leftItems: PdfTextItem[] = branchLine.items.filter(
      (i) => !/Print\s*Date/i.test(i.str) && !/\d{2}\/\d{2}\/\d{4}/.test(i.str)
    );
    branchName = leftItems.map((i) => i.str).join(' ').replace(/\s+/g, ' ').trim();
    if (/Print\s*Date/i.test(branchName)) {
      branchName = branchName.split(/Print\s*Date/i)[0].trim();
    }
  }
  if (!branchName) uncertainFields.push('branchName');

  const printMatch = fullText.match(/Print\s*Date\s*:\s*(\d{2}\/\d{2}\/\d{2,4}|\d{2}-[A-Za-z]{3}-\d{2,4})/i);
  const printDate = printMatch ? parseBankDateToISO(printMatch[1]) : '';

  const perfMatch = fullText.match(/Perform[ae]nce\s+Report\s+of\s+(.+)/i);
  const customerName = perfMatch ? perfMatch[1].trim() : '';
  if (!customerName) uncertainFields.push('customerName');

  const prodMatch = fullText.match(/Product\s+Name\s+(.+)/i);
  const productName = prodMatch ? prodMatch[1].trim() : '';
  const sancMatch = fullText.match(/Sanction\s+Amount\s+([\d,]+(?:\.\d+)?)/i);
  const sanctionAmount = sancMatch ? parseNumber(sancMatch[1]) : 0;
  if (!sancMatch) uncertainFields.push('sanctionAmount');

  const bounds = detectColumnBounds(allLines);

  // Locate Customer Total block (use Y-window +-38pt around "Customer Total" anchor)
  const custTotalLine = allLines.find((l) => /Customer\s+Total/i.test(l.text));
  let customerTotal = {
    principal: emptyMetric(),
    profit: emptyMetric(),
    others: emptyMetric(),
    compensation: emptyMetric(),
    total: emptyMetric(),
    income: 0,
    rebateAllowed: 0,
  };

  if (custTotalLine) {
    const anchorY = custTotalLine.y;
    const blockLines = allLines.filter(
      (l) =>
        Math.abs(l.y - anchorY) <= 38 &&
        !/Prepared\s+by|Product\s+Total/i.test(l.text)
    );
    const parsedTotal = parseBlockByColumns(blockLines, bounds);
    customerTotal = {
      principal: parsedTotal.principal,
      profit: parsedTotal.profit,
      others: parsedTotal.others,
      compensation: parsedTotal.compensation,
      total: parsedTotal.total,
      income: parsedTotal.income,
      rebateAllowed: parsedTotal.rebateAllowed,
    };
    if (!parsedTotal.confident) {
      uncertainFields.push('customerTotal');
      warnings.push(
        'Customer Total layout could not be read with full confidence; please verify in Review.'
      );
    }
  } else {
    uncertainFields.push('customerTotal');
    warnings.push('Customer Total block was not found in Party Performance report.');
  }

  // Locate per-account rows: lines containing an account number (>=8 digits) + 2 dates
  const accounts: PartyPerformanceAccount[] = [];
  for (const page of extracted.pages) {
    for (const line of page.lines) {
      const acMatch = line.text.match(
        /^\s*(?:(\d+)\s+)?(0\d{7,}|[1-9]\d{8,})\s+(\d{2}\/\d{2}\/\d{2,4})\s+(\d{2}\/\d{2}\/\d{2,4})/
      );
      if (acMatch) {
        const slNo = acMatch[1] ? Number(acMatch[1]) : accounts.length + 1;
        const accountNo = acMatch[2].trim();
        const disbursementDate = parseBankDateToISO(acMatch[3]);
        const expiryDate = parseBankDateToISO(acMatch[4]);
        const anchorY = line.y;

        const blockLines = page.lines.filter(
          (l) =>
            Math.abs(l.y - anchorY) <= 38 &&
            !/Product\s+Total|Customer\s+Total|Disbursement\s+Amt/i.test(l.text)
        );
        const block = parseBlockByColumns(blockLines, bounds);
        accounts.push({
          id: `pp-${accountNo}`,
          slNo,
          accountNo,
          disbursementDate,
          expiryDate,
          adjustDate: '',
          productName,
          sanctionAmount,
          principal: block.principal,
          profit: block.profit,
          others: block.others,
          compensation: block.compensation,
          total: block.total,
          income: block.income,
          rebateAllowed: block.rebateAllowed,
        });
        if (!block.confident) {
          uncertainFields.push(`account-${accountNo}`);
        }
      }
    }
  }

  if (accounts.length === 0) {
    uncertainFields.push('accounts');
    warnings.push('No individual account blocks matched in Party Performance report.');
  }

  return {
    fileName,
    branchName,
    customerName,
    printDate,
    productName,
    sanctionAmount,
    accounts,
    customerTotal,
    uncertainFields,
    parseSource: 'local',
    warnings,
  };
}
