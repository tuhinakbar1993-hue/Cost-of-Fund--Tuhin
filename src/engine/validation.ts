import {
  CofResult,
  LedgerReport,
  OutstandingReport,
  PartyPerformanceReport,
  ValidationMessage,
} from '../types';
import { compareISO, formatDDMMYYYY } from '../utils/date';

const TOLERANCE = 0.02;

function approxEqual(a: number, b: number): boolean {
  return Math.abs(a - b) <= TOLERANCE;
}

export function validateAll(
  ledgers: LedgerReport[],
  outstanding: OutstandingReport | null,
  partyPerformance: PartyPerformanceReport | null,
  cof: CofResult,
  cofDate: string,
  settlementDate: string
): ValidationMessage[] {
  const messages: ValidationMessage[] = [];

  if (ledgers.length === 0) {
    messages.push({
      id: 'no-ledgers',
      severity: 'error',
      title: 'No Investment Ledger Report loaded',
      detail: 'Upload at least one Investment Ledger Report PDF or load the sample case.',
    });
    return messages;
  }

  if (!outstanding) {
    messages.push({
      id: 'no-outstanding',
      severity: 'error',
      title: 'No Customer Outstanding Report loaded',
      detail: 'Upload the Customer Outstanding Report PDF to compute Liability Position.',
    });
  }

  if (!partyPerformance) {
    messages.push({
      id: 'no-pp',
      severity: 'error',
      title: 'No Party Performance Report loaded',
      detail: 'Upload the Party Performance PDF for branch, disbursement, and recovery totals.',
    });
  }

  // Missing rate years (4.6 rule 6 & 5.2) -> RED
  if (cof.missingRateYears.length > 0) {
    messages.push({
      id: 'missing-rates',
      severity: 'error',
      title: `Missing annual COF rate for year(s): ${cof.missingRateYears.join(', ')}`,
      detail: 'Enter the missing rate(s) in Settings before exporting.',
    });
  }

  // Check as-on date vs first disbursement and ledger To date (5.1 & 4.6 rule 5)
  for (const ledger of ledgers) {
    const firstNonZero = ledger.transactions.find((t) => t.balancePrincipal > 0);
    if (firstNonZero && compareISO(cofDate, firstNonZero.date) < 0) {
      messages.push({
        id: `date-before-disb-${ledger.accountNo}`,
        severity: 'error',
        title: `As-on date (${formatDDMMYYYY(cofDate)}) is before first disbursement`,
        detail: `Account ${ledger.accountNo} first disbursed on ${formatDDMMYYYY(firstNonZero.date)}.`,
      });
    }

    const reportToDate = ledger.toDate || ledger.printDate;
    if (reportToDate && compareISO(cofDate, reportToDate) > 0) {
      messages.push({
        id: `date-after-report-${ledger.accountNo}`,
        severity: 'warning',
        title: `Reports are dated ${formatDDMMYYYY(reportToDate)}`,
        detail: `Reports are dated ${formatDDMMYYYY(reportToDate)}. Principal is assumed unchanged after that date. Upload fresh reports for an exact position.`,
      });
    }

    if (
      ledger.lastTransactionDate &&
      compareISO(cofDate, ledger.lastTransactionDate) < 0
    ) {
      messages.push({
        id: `date-before-last-tx-${ledger.accountNo}`,
        severity: 'warning',
        title: `As-on date precedes last transaction on ${ledger.accountNo}`,
        detail: `Transactions after ${formatDDMMYYYY(cofDate)} are excluded from COF calculation.`,
      });
    }
  }

  // 4.6 Rule 1 & 2: Per-account ledger cross-checks
  let ledgerSumDebitPrinc = 0;
  let ledgerSumCreditPrinc = 0;
  let ledgerSumCreditProfit = 0;
  let ledgerSumCreditCharge = 0;

  for (const ledger of ledgers) {
    const sumDebitPrinc = ledger.transactions.reduce((s, t) => s + t.debitPrincipal, 0);
    const sumCreditPrinc = ledger.transactions.reduce((s, t) => s + t.creditPrincipal, 0);
    const sumCreditProfit = ledger.transactions.reduce((s, t) => s + t.creditProfit, 0);
    const sumCreditCharge = ledger.transactions.reduce((s, t) => s + t.creditCharge, 0);

    ledgerSumDebitPrinc += ledger.bfBalances.principal + sumDebitPrinc;
    ledgerSumCreditPrinc += sumCreditPrinc;
    ledgerSumCreditProfit += sumCreditProfit;
    ledgerSumCreditCharge += sumCreditCharge;

    const lastTx = ledger.transactions[ledger.transactions.length - 1];
    const lastBalPrinc = lastTx ? lastTx.balancePrincipal : ledger.bfBalances.principal;
    const calcBal = ledger.bfBalances.principal + sumDebitPrinc - sumCreditPrinc;

    const outAcc = outstanding?.accounts.find((a) => a.accountNo === ledger.accountNo);
    const ppAcc = partyPerformance?.accounts.find((a) => a.accountNo === ledger.accountNo);

    const balMatches =
      approxEqual(calcBal, lastBalPrinc) &&
      approxEqual(lastBalPrinc, ledger.currentBalance) &&
      (!outAcc || approxEqual(lastBalPrinc, outAcc.princOut)) &&
      (!ppAcc || approxEqual(lastBalPrinc, ppAcc.principal.outstanding));

    if (balMatches) {
      messages.push({
        id: `bal-ok-${ledger.accountNo}`,
        severity: 'success',
        title: `Account ${ledger.accountNo} principal reconciled (${lastBalPrinc.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })})`,
        detail: 'Ledger debit/credit balance matches Current Balance, Outstanding, and Party Performance.',
      });
    } else {
      messages.push({
        id: `bal-mismatch-${ledger.accountNo}`,
        severity: 'warning',
        title: `Principal balance mismatch on ${ledger.accountNo}`,
        detail: `Calculated ${calcBal.toFixed(2)}, Ledger Current Balance ${ledger.currentBalance.toFixed(2)}, Outstanding ${outAcc?.princOut.toFixed(2) ?? 'N/A'}, Party Perf ${ppAcc?.principal.outstanding.toFixed(2) ?? 'N/A'}.`,
      });
    }
  }

  // 4.6 Rule 2: Totals vs Party Performance Customer Total
  if (partyPerformance) {
    const ct = partyPerformance.customerTotal;
    const matchDisb = approxEqual(ledgerSumDebitPrinc, ct.principal.disbursement);
    const matchRecPrinc = approxEqual(ledgerSumCreditPrinc, ct.principal.recovery);
    const matchRecProfit = approxEqual(ledgerSumCreditProfit, ct.profit.recovery);
    const matchRecCharge = approxEqual(ledgerSumCreditCharge, ct.others.recovery);

    if (matchDisb && matchRecPrinc && matchRecProfit && matchRecCharge) {
      messages.push({
        id: 'pp-reconciled',
        severity: 'success',
        title: 'Ledger totals match Party Performance Customer Total',
        detail: `Disbursed ${ct.principal.disbursement.toLocaleString('en-US', { minimumFractionDigits: 2 })}, Recovery Principal ${ct.principal.recovery.toLocaleString('en-US', { minimumFractionDigits: 2 })}, Profit ${ct.profit.recovery.toLocaleString('en-US', { minimumFractionDigits: 2 })}, Others ${ct.others.recovery.toLocaleString('en-US', { minimumFractionDigits: 2 })}.`,
      });
    } else {
      messages.push({
        id: 'pp-mismatch',
        severity: 'warning',
        title: 'Ledger vs Party Performance totals differ',
        detail: `Ledger Disb=${ledgerSumDebitPrinc.toFixed(2)} vs PP=${ct.principal.disbursement.toFixed(2)}; Rec Princ=${ledgerSumCreditPrinc.toFixed(2)} vs PP=${ct.principal.recovery.toFixed(2)}; Profit=${ledgerSumCreditProfit.toFixed(2)} vs PP=${ct.profit.recovery.toFixed(2)}; Others=${ledgerSumCreditCharge.toFixed(2)} vs PP=${ct.others.recovery.toFixed(2)}.`,
      });
    }

    if (partyPerformance.uncertainFields.length > 0) {
      messages.push({
        id: 'pp-uncertain',
        severity: 'warning',
        title: 'Party Performance fields need visual confirmation',
        detail: `Check highlighted fields: ${partyPerformance.uncertainFields.join(', ')}.`,
      });
    }
  }

  // 4.6 Rule 3: Account matching across all 3 reports
  if (outstanding && partyPerformance) {
    const ledgerAccs = new Set(ledgers.map((l) => l.accountNo));
    const outAccs = new Set(outstanding.accounts.map((a) => a.accountNo));
    const ppAccs = new Set(partyPerformance.accounts.map((a) => a.accountNo));
    const allAccs = new Set([...ledgerAccs, ...outAccs, ...ppAccs]);

    const missing: string[] = [];
    for (const acc of allAccs) {
      const inWhich = [
        ledgerAccs.has(acc) ? 'Ledger' : null,
        outAccs.has(acc) ? 'Outstanding' : null,
        ppAccs.has(acc) ? 'Party Performance' : null,
      ].filter(Boolean);
      if (inWhich.length < 3) {
        missing.push(`${acc} (present in: ${inWhich.join(', ')})`);
      }
    }

    if (missing.length === 0 && allAccs.size > 0) {
      messages.push({
        id: 'accounts-matched',
        severity: 'success',
        title: `All ${allAccs.size} account(s) matched across all three reports`,
        detail: Array.from(allAccs).join(', '),
      });
    } else if (missing.length > 0) {
      messages.push({
        id: 'accounts-unmatched',
        severity: 'warning',
        title: 'Account number mismatch across reports',
        detail: missing.join('; '),
      });
    }
  }

  // 4.6 Rule 4: Outstanding NET Out formula check
  if (outstanding) {
    for (const acc of outstanding.accounts) {
      const calcNet =
        acc.princOut +
        acc.profitOut +
        acc.compensation +
        acc.unappliedPro +
        acc.charge -
        acc.rebate;
      if (!approxEqual(calcNet, acc.netOut)) {
        messages.push({
          id: `net-out-${acc.accountNo}`,
          severity: 'warning',
          title: `NET Out check differed on ${acc.accountNo}`,
          detail: `Sum = ${calcNet.toFixed(2)} vs NET Out = ${acc.netOut.toFixed(2)}.`,
        });
      }
    }

    if (outstanding.grandTotal.rebate > 0) {
      messages.push({
        id: 'rebate-nonzero',
        severity: 'warning',
        title: 'Non-zero Rebate detected in Outstanding Report',
        detail: `Rebate = ${outstanding.grandTotal.rebate.toFixed(2)}. The Settlement Summary layout has no separate rebate row.`,
      });
    }
  }

  // Settlement date check
  if (settlementDate && cofDate && settlementDate !== cofDate) {
    messages.push({
      id: 'dates-differ',
      severity: 'warning',
      title: 'COF date and Settlement date differ',
      detail: `COF as-on: ${formatDDMMYYYY(cofDate)}, Settlement: ${formatDDMMYYYY(settlementDate)}.`,
    });
  }

  return messages;
}
