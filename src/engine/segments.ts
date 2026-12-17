import { LedgerReport, PartyPerformanceReport } from '../types';
import { addDaysISO, compareISO, diffDaysInclusive, yearOfISO } from '../utils/date';

export interface PrincipalSegment {
  accountNo: string;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  effectiveDays: number;
  principal: number;
  year: number;
}

export interface SegmentBuildResult {
  segments: PrincipalSegment[];
  warnings: string[];
  firstDisbursementDate: string | null;
}

/**
 * Splits a continuous [startDate, endDate] range at calendar year boundaries (Dec 31 / Jan 1).
 */
function splitByCalendarYear(
  accountNo: string,
  startDate: string,
  endDate: string,
  principal: number
): PrincipalSegment[] {
  if (compareISO(startDate, endDate) > 0 || principal <= 0) return [];
  const out: PrincipalSegment[] = [];
  let curStart = startDate;
  const endYear = yearOfISO(endDate);

  while (compareISO(curStart, endDate) <= 0) {
    const curYear = yearOfISO(curStart);
    const yearEnd = `${curYear}-12-31`;
    const curEnd = curYear < endYear ? yearEnd : endDate;
    const days = diffDaysInclusive(curStart, curEnd);
    out.push({
      accountNo,
      startDate: curStart,
      endDate: curEnd,
      effectiveDays: days,
      principal,
      year: curYear,
    });
    if (curEnd === endDate) break;
    curStart = `${curYear + 1}-01-01`;
  }
  return out;
}

export function buildPrincipalSegments(
  ledger: LedgerReport,
  asOnDate: string,
  partyPerformance?: PartyPerformanceReport | null
): SegmentBuildResult {
  const warnings: string[] = [];

  // Filter transactions up to asOnDate (preserving ledger order; collapse same-date rows to last row)
  const sortedTxs = [...ledger.transactions]
    .filter((tx) => tx.date && compareISO(tx.date, asOnDate) <= 0)
    .sort((a, b) => compareISO(a.date, b.date));

  const dailyEndBalances: Array<{ date: string; balancePrincipal: number }> = [];
  for (const tx of sortedTxs) {
    const last = dailyEndBalances[dailyEndBalances.length - 1];
    if (last && last.date === tx.date) {
      last.balancePrincipal = tx.balancePrincipal;
    } else {
      dailyEndBalances.push({ date: tx.date, balancePrincipal: tx.balancePrincipal });
    }
  }

  // Handle B/F principal > 0
  const rawTimeline: Array<{ date: string; principal: number }> = [];
  let prevBalance = ledger.bfBalances.principal || 0;
  let firstDisbursementDate: string | null = null;

  if (prevBalance > 0) {
    const ppAcc = partyPerformance?.accounts.find((a) => a.accountNo === ledger.accountNo);
    const startDate =
      ppAcc?.disbursementDate || ledger.dateOfOpening || dailyEndBalances[0]?.date || '';
    if (startDate && compareISO(startDate, asOnDate) <= 0) {
      firstDisbursementDate = startDate;
      rawTimeline.push({ date: startDate, principal: prevBalance });
      warnings.push(
        `Account ${ledger.accountNo}: B/F principal (${prevBalance.toLocaleString()}) > 0; started timeline from ${startDate}.`
      );
    }
  }

  for (const entry of dailyEndBalances) {
    if (rawTimeline.length === 0) {
      if (entry.balancePrincipal > 0) {
        firstDisbursementDate = entry.date;
        rawTimeline.push({ date: entry.date, principal: entry.balancePrincipal });
        prevBalance = entry.balancePrincipal;
      }
      continue;
    }

    if (Math.abs(entry.balancePrincipal - prevBalance) > 0.0001) {
      rawTimeline.push({ date: entry.date, principal: entry.balancePrincipal });
      prevBalance = entry.balancePrincipal;
    }
  }

  if (rawTimeline.length === 0) {
    return { segments: [], warnings, firstDisbursementDate };
  }

  const segments: PrincipalSegment[] = [];
  for (let i = 0; i < rawTimeline.length; i++) {
    const cur = rawTimeline[i];
    if (cur.principal <= 0) {
      // Principal reached zero -> stop at this date and create no further rows
      break;
    }

    const next = rawTimeline[i + 1];
    const periodEnd = next ? addDaysISO(next.date, -1) : asOnDate;

    if (compareISO(cur.date, periodEnd) <= 0) {
      segments.push(...splitByCalendarYear(ledger.accountNo, cur.date, periodEnd, cur.principal));
    }
  }

  return { segments, warnings, firstDisbursementDate };
}
