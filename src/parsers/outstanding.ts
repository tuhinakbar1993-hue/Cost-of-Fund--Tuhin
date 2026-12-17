import { OutstandingAccountRow, OutstandingReport } from '../types';
import { parseBankDateToISO } from '../utils/date';
import { ExtractedPdf, parseNumber } from './pdfText';

const OUTSTANDING_ROW_REGEX =
  /^\s*(\d+)\s+([0-9A-Za-z-]+)\s+([A-Z]{1,8})\s+(.+?)\s+(\d{2}-[A-Za-z]{3}-\d{2,4}|\d{2}\/\d{2}\/\d{2,4})\s+(\d{2}-[A-Za-z]{3}-\d{2,4}|\d{2}\/\d{2}\/\d{2,4})((?:\s+-?[\d,]+(?:\.\d+)?){9})\s*$/;

export function parseOutstandingPdf(extracted: ExtractedPdf, fileName: string): OutstandingReport {
  const fullText = extracted.pages.map((p) => p.rawText).join('\n');
  const allLines = extracted.pages.flatMap((p) => p.lines);

  const cisMatch = fullText.match(/CIS\s*ID\s*:\s*([0-9A-Za-z-]+)/i);
  const custLine = allLines.find((l) => /Customer\s*Name\s*:/i.test(l.text))?.text ?? '';
  const custMatch = custLine.match(/Customer\s*Name\s*:\s*(.+)$/i);

  const accounts: OutstandingAccountRow[] = [];
  let grandTotal = {
    disburse: 0,
    princOut: 0,
    profitOut: 0,
    compensation: 0,
    unappliedPro: 0,
    charge: 0,
    rebate: 0,
    netOut: 0,
  };
  let foundGrandTotal = false;

  for (const line of allLines) {
    const txt = line.text;
    const rowMatch = txt.match(OUTSTANDING_ROW_REGEX);
    if (rowMatch) {
      const nums = rowMatch[7].trim().split(/\s+/).map(parseNumber);
      if (nums.length === 9) {
        accounts.push({
          id: `out-${rowMatch[2]}`,
          no: Number(rowMatch[1]),
          accountNo: rowMatch[2].trim(),
          status: rowMatch[3].trim(),
          type: rowMatch[4].trim(),
          openDate: parseBankDateToISO(rowMatch[5]),
          expireDate: parseBankDateToISO(rowMatch[6]),
          disburse: nums[0],
          rate: nums[1],
          princOut: nums[2],
          profitOut: nums[3],
          compensation: nums[4],
          unappliedPro: nums[5],
          charge: nums[6],
          rebate: nums[7],
          netOut: nums[8],
        });
      }
      continue;
    }

    if (/Grand\s*Total\s*:/i.test(txt)) {
      const afterColon = txt.split(/Grand\s*Total\s*:/i)[1] ?? '';
      const nums = afterColon.match(/-?[\d,]+(?:\.\d+)?/g)?.map(parseNumber) ?? [];
      if (nums.length >= 8) {
        foundGrandTotal = true;
        grandTotal = {
          disburse: nums[0],
          princOut: nums[1],
          profitOut: nums[2],
          compensation: nums[3],
          unappliedPro: nums[4],
          charge: nums[5],
          rebate: nums[6],
          netOut: nums[7],
        };
      }
    }
  }

  if (!foundGrandTotal && accounts.length > 0) {
    grandTotal = accounts.reduce(
      (acc, r) => ({
        disburse: acc.disburse + r.disburse,
        princOut: acc.princOut + r.princOut,
        profitOut: acc.profitOut + r.profitOut,
        compensation: acc.compensation + r.compensation,
        unappliedPro: acc.unappliedPro + r.unappliedPro,
        charge: acc.charge + r.charge,
        rebate: acc.rebate + r.rebate,
        netOut: acc.netOut + r.netOut,
      }),
      grandTotal
    );
  }

  const warnings: string[] = [];
  if (accounts.length === 0) {
    warnings.push('No account rows matched in Customer Outstanding Report.');
  }

  return {
    fileName,
    cisId: cisMatch ? cisMatch[1].trim() : '',
    customerName: custMatch ? custMatch[1].trim() : '',
    accounts,
    grandTotal,
    parseSource: 'local',
    warnings,
  };
}
