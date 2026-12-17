import {
  AnnualCofRate,
  CofAccountBlock,
  CofPeriodRow,
  CofResult,
  LedgerReport,
  PartyPerformanceReport,
} from '../types';
import { buildPrincipalSegments } from './segments';

export function calculateCof(
  ledgers: LedgerReport[],
  rates: AnnualCofRate[],
  asOnDate: string,
  partyPerformance?: PartyPerformanceReport | null
): CofResult {
  const rateMap = new Map<number, number | null>();
  for (const r of rates) {
    rateMap.set(r.year, r.rate);
  }

  const accounts: CofAccountBlock[] = [];
  const allRows: CofPeriodRow[] = [];
  const missingYearsSet = new Set<number>();
  const warnings: string[] = [];
  let totalCof = 0;

  ledgers.forEach((ledger, idx) => {
    const serialNo = idx + 1;
    const segResult = buildPrincipalSegments(ledger, asOnDate, partyPerformance);
    warnings.push(...segResult.warnings);

    const rows: CofPeriodRow[] = [];
    let subTotalCof = 0;

    for (const seg of segResult.segments) {
      const rate = rateMap.has(seg.year) ? rateMap.get(seg.year)! : null;
      if (rate === null || !Number.isFinite(rate)) {
        missingYearsSet.add(seg.year);
      }
      const timePeriodYears = seg.effectiveDays / 365;
      const costOfFund =
        rate !== null && Number.isFinite(rate)
          ? (seg.principal * rate * timePeriodYears) / 100
          : 0;

      const row: CofPeriodRow = {
        accountNo: ledger.accountNo,
        serialNo,
        startDate: seg.startDate,
        endDate: seg.endDate,
        effectiveDays: seg.effectiveDays,
        principal: seg.principal,
        year: seg.year,
        rate,
        timePeriodYears,
        costOfFund,
      };
      rows.push(row);
      allRows.push(row);
      subTotalCof += costOfFund;
    }

    accounts.push({
      serialNo,
      accountNo: ledger.accountNo,
      rows,
      subTotalCof,
      warnings: segResult.warnings,
    });
    totalCof += subTotalCof;
  });

  // Realized profit & compensation come from Party Performance Customer Total (fallback: sum of ledger credit profit/comp)
  let realizedProfit = 0;
  let realizedCompensation = 0;
  if (partyPerformance) {
    realizedProfit = partyPerformance.customerTotal.profit.recovery;
    realizedCompensation = partyPerformance.customerTotal.compensation.recovery;
  } else {
    for (const l of ledgers) {
      realizedProfit += l.transactions.reduce((s, t) => s + t.creditProfit, 0);
      realizedCompensation += l.transactions.reduce((s, t) => s + t.creditCompensation, 0);
    }
  }

  const totalAlreadyRealized = realizedProfit + realizedCompensation;
  const surplusDeficit = totalCof - totalAlreadyRealized;

  return {
    accounts,
    allRows,
    totalCof,
    realizedProfit,
    realizedCompensation,
    totalAlreadyRealized,
    surplusDeficit,
    missingRateYears: Array.from(missingYearsSet).sort((a, b) => a - b),
    warnings,
  };
}
