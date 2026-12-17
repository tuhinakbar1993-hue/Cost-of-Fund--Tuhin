import { LedgerReport, LedgerTransaction } from '../types';
import { parseBankDateToISO } from '../utils/date';
import { ExtractedPdf, parseNumber } from './pdfText';

const TX_ROW_REGEX = /^(\d{2}\/\d{2}\/\d{4})((?:\s+-?[\d,]+\.\d{2}){16})$/;
const TOTALS_ROW_REGEX = /^((?:-?[\d,]+\.\d{2}\s+){9}-?[\d,]+\.\d{2})$/;
const BF_ROW_REGEX = /^(?:B\/F\s+)?((?:-?[\d,]+\.\d{2}\s+){4}-?[\d,]+\.\d{2})(?:\s+B\/F)?$/i;

function extractHeaderField(text: string, regex: RegExp): string {
  const m = text.match(regex);
  return m ? m[1].trim() : '';
}

export function parseLedgerPdf(extracted: ExtractedPdf, fileName: string): LedgerReport[] {
  const reportsMap = new Map<string, LedgerReport>();
  const orderedAccounts: string[] = [];
  let currentAccNo = '';

  for (const page of extracted.pages) {
    const pageText = page.rawText;

    // Detect account number on this page
    const acNoMatch = pageText.match(/A\/C\s*No\s*:\s*([0-9A-Za-z-]+)/i);
    if (acNoMatch) {
      currentAccNo = acNoMatch[1].trim();
    }
    const key = currentAccNo || `UNKNOWN-${orderedAccounts.length + 1}`;

    if (!reportsMap.has(key)) {
      orderedAccounts.push(key);

      const acNameLine = page.lines.find((l) => /A\/C\s*Name\s*:/i.test(l.text))?.text ?? '';
      const acNameMatch = acNameLine.match(/A\/C\s*Name\s*:\s*(.+?)(?:\s+Type\s+of\s+Account|$)/i);

      const typeLine = page.lines.find((l) => /Type\s+of\s+Account\s*:/i.test(l.text))?.text ?? pageText;
      const typeOfAccount = extractHeaderField(
        typeLine,
        /Type\s+of\s+Account\s*:\s*(.+?)(?:\s+Date\s+of\s+Opening|$)/i
      );

      const openRaw = extractHeaderField(pageText, /Date\s+of\s+Opening\s*:\s*([0-9A-Za-z/-]+)/i);
      const expRaw = extractHeaderField(pageText, /Date\s+of\s+Expiry\s*:\s*([0-9A-Za-z/-]+)/i);
      const lastTxRaw = extractHeaderField(pageText, /Last\s+Transaction\s+Date\s*:\s*([0-9A-Za-z/-]+)/i);
      const curBalRaw = extractHeaderField(pageText, /Current\s+Balance\s*:\s*(-?[\d,]+\.\d{2})/i);
      const printDateRaw = extractHeaderField(pageText, /Print\s+Date\s*:\s*([0-9A-Za-z/-]+)/i);
      const fromToMatch = pageText.match(/From\s+Date\s*:\s*(\d{2}\/\d{2}\/\d{4})\s+To\s+(\d{2}\/\d{2}\/\d{4})/i);

      const addressMatch = pageText.match(/Address\s*:\s*(.+)/i);
      const warnings: string[] = [];
      if (!currentAccNo) {
        warnings.push('Could not detect A/C No on ledger page.');
      }

      reportsMap.set(key, {
        id: `ledger-${key}`,
        fileName,
        accountNo: currentAccNo,
        accountName: acNameMatch ? acNameMatch[1].trim() : '',
        address: addressMatch ? addressMatch[1].trim() : '',
        accountType: typeOfAccount,
        dateOfOpening: parseBankDateToISO(openRaw),
        dateOfExpiry: parseBankDateToISO(expRaw),
        lastTransactionDate: parseBankDateToISO(lastTxRaw),
        currentBalance: parseNumber(curBalRaw),
        fromDate: fromToMatch ? parseBankDateToISO(fromToMatch[1]) : '',
        toDate: fromToMatch ? parseBankDateToISO(fromToMatch[2]) : '',
        printDate: parseBankDateToISO(printDateRaw),
        bfBalances: {
          principal: 0,
          gestation: 0,
          profit: 0,
          compensation: 0,
          charge: 0,
        },
        totals: {
          debitPrincipal: 0,
          debitGestation: 0,
          debitProfit: 0,
          debitCompensation: 0,
          debitCharge: 0,
          creditPrincipal: 0,
          creditGestation: 0,
          creditProfit: 0,
          creditCompensation: 0,
          creditCharge: 0,
        },
        transactions: [],
        parseSource: 'local',
        warnings,
      });
    }

    const report = reportsMap.get(key)!;

    for (const line of page.lines) {
      const txt = line.text;

      // Skip known headers / footers
      if (
        /Union Bank PLC|HEAD OFFICE BRANCH|Investment Ledger Report|Authorized Signatu|Page\s+\d+\s+of/i.test(
          txt
        )
      ) {
        continue;
      }

      // Check transaction row
      const txMatch = txt.match(TX_ROW_REGEX);
      if (txMatch) {
        const dateISO = parseBankDateToISO(txMatch[1]);
        const nums = txMatch[2]
          .trim()
          .split(/\s+/)
          .map((n) => parseNumber(n));

        if (nums.length === 16 && dateISO) {
          const tx: LedgerTransaction = {
            id: `tx-${report.transactions.length + 1}`,
            date: dateISO,
            debitPrincipal: nums[0],
            debitGestation: nums[1],
            debitProfit: nums[2],
            debitCompensation: nums[3],
            debitCharge: nums[4],
            creditPrincipal: nums[5],
            creditGestation: nums[6],
            creditProfit: nums[7],
            creditCompensation: nums[8],
            creditCharge: nums[9],
            balancePrincipal: nums[10],
            balanceGestation: nums[11],
            balanceProfit: nums[12],
            balanceCompensation: nums[13],
            balanceCharge: nums[14],
            balanceTotal: nums[15],
          };
          report.transactions.push(tx);
        }
        continue;
      }

      // Check B/F line (5 numbers)
      if (/B\/F/i.test(txt)) {
        const nums = txt.match(/-?[\d,]+\.\d{2}/g);
        if (nums && nums.length === 5) {
          report.bfBalances = {
            principal: parseNumber(nums[0]),
            gestation: parseNumber(nums[1]),
            profit: parseNumber(nums[2]),
            compensation: parseNumber(nums[3]),
            charge: parseNumber(nums[4]),
          };
        }
        continue;
      }

      const bfMatch = txt.match(BF_ROW_REGEX);
      if (bfMatch && report.transactions.length === 0) {
        const nums = bfMatch[1].trim().split(/\s+/).map(parseNumber);
        if (nums.length === 5) {
          report.bfBalances = {
            principal: nums[0],
            gestation: nums[1],
            profit: nums[2],
            compensation: nums[3],
            charge: nums[4],
          };
        }
        continue;
      }

      // Check totals line (10 numbers)
      const totMatch = txt.match(TOTALS_ROW_REGEX);
      if (totMatch) {
        const nums = totMatch[1].trim().split(/\s+/).map(parseNumber);
        if (nums.length === 10) {
          report.totals = {
            debitPrincipal: nums[0],
            debitGestation: nums[1],
            debitProfit: nums[2],
            debitCompensation: nums[3],
            debitCharge: nums[4],
            creditPrincipal: nums[5],
            creditGestation: nums[6],
            creditProfit: nums[7],
            creditCompensation: nums[8],
            creditCharge: nums[9],
          };
        }
      }
    }
  }

  return orderedAccounts.map((k) => {
    const r = reportsMap.get(k)!;
    if (r.transactions.length === 0) {
      r.warnings.push('No transaction rows matched the standard 16-column ledger format.');
    }
    return r;
  });
}
