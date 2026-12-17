import {
  AppSettings,
  CofResult,
  LedgerReport,
  OutstandingReport,
  PartyPerformanceReport,
  SettlementResult,
} from '../types';
import { compareISO } from '../utils/date';

/**
 * Truncates (ROUNDDOWN) a Taka figure converted to BDT Million to 6 decimal places.
 * Equivalent to Excel ROUNDDOWN(taka / 1_000_000, 6).
 */
export function toMillionTrunc6(taka: number): number {
  if (!Number.isFinite(taka) || taka === 0) return 0;
  // Clean tiny IEEE float noise at 9 decimals before truncating to integer Taka
  const cleanTaka = Number(taka.toFixed(9));
  return Math.trunc(cleanTaka) / 1_000_000;
}

function clean6(val: number): number {
  return Number(val.toFixed(6));
}

export function calculateSettlement(
  ledgers: LedgerReport[],
  outstanding: OutstandingReport | null,
  partyPerformance: PartyPerformanceReport | null,
  cof: CofResult,
  settings: AppSettings,
  settlementDate: string
): SettlementResult {
  // Section A sources from Outstanding Grand Total
  const gt = outstanding?.grandTotal;
  const aPrincipal = toMillionTrunc6(gt?.princOut ?? 0);
  const aCharges = toMillionTrunc6(gt?.charge ?? 0);
  const aChargedProfit = toMillionTrunc6(gt?.profitOut ?? 0);

  // Gestation rent: sum of last balance gestation across ledgers
  const lastGestationTaka = ledgers.reduce((sum, l) => {
    const filtered = l.transactions.filter((tx) => compareISO(tx.date, settlementDate) <= 0);
    const lastTx = filtered[filtered.length - 1];
    return sum + (lastTx ? lastTx.balanceGestation : l.bfBalances.gestation);
  }, 0);
  const aGestationRent = toMillionTrunc6(lastGestationTaka);
  const aCompensation = toMillionTrunc6(gt?.compensation ?? 0);

  // Classify Unapplied Pro per account (7.3)
  let unchargedCompTaka = 0;
  let unchargedProfitTaka = 0;
  if (outstanding && outstanding.accounts.length > 0) {
    for (const acc of outstanding.accounts) {
      if (acc.unappliedPro === 0) continue;
      if (settings.unappliedProMode === 'uncharged_compensation') {
        unchargedCompTaka += acc.unappliedPro;
      } else if (settings.unappliedProMode === 'uncharged_profit') {
        unchargedProfitTaka += acc.unappliedPro;
      } else {
        // Auto: if Expire Date < Settlement Date => Uncharged Compensation, else Uncharged Profit
        if (acc.expireDate && compareISO(acc.expireDate, settlementDate) < 0) {
          unchargedCompTaka += acc.unappliedPro;
        } else {
          unchargedProfitTaka += acc.unappliedPro;
        }
      }
    }
  } else if (gt && gt.unappliedPro > 0) {
    if (settings.unappliedProMode === 'uncharged_profit') {
      unchargedProfitTaka = gt.unappliedPro;
    } else {
      unchargedCompTaka = gt.unappliedPro;
    }
  }

  const aUnchargedCompensation = toMillionTrunc6(unchargedCompTaka);
  const aUnchargedProfit = toMillionTrunc6(unchargedProfitTaka);

  const totalLiabilityA = clean6(
    aPrincipal +
      aCharges +
      aChargedProfit +
      aGestationRent +
      aCompensation +
      aUnchargedCompensation +
      aUnchargedProfit
  );

  // Section B
  const bActualPrincipal = toMillionTrunc6(
    partyPerformance?.customerTotal.principal.disbursement ?? gt?.disburse ?? 0
  );
  const bCharges = clean6(settings.chargesLegalOthersB || 0);
  const bCostOfFund = toMillionTrunc6(cof.totalCof);
  const bActualTotalRepayment = toMillionTrunc6(
    partyPerformance?.customerTotal.total.recovery ?? 0
  );

  const totalSettlementB = clean6(
    bActualPrincipal + bCharges + bCostOfFund - bActualTotalRepayment
  );

  // Section C
  const proposedWaiverC = clean6(totalLiabilityA - totalSettlementB);

  // Second table mirrors A
  const currentPrincipal1to4 = clean6(
    aPrincipal + aCharges + aChargedProfit + aGestationRent
  );
  const secondTableTotal = clean6(
    currentPrincipal1to4 + aCompensation + aUnchargedCompensation + aUnchargedProfit
  );

  // Security valuation
  const mv = settings.marketValueMillion;
  const fsv = settings.forcedSaleValueMillion;
  let fsvCoverageRatio: number | null = null;
  if (settings.fsvCoverageOverridePct !== null && Number.isFinite(settings.fsvCoverageOverridePct)) {
    fsvCoverageRatio = settings.fsvCoverageOverridePct / 100;
  } else if (fsv !== null && Number.isFinite(fsv) && totalLiabilityA > 0) {
    fsvCoverageRatio = fsv / totalLiabilityA;
  }

  const rebateWarning = (gt?.rebate ?? 0) > 0;

  return {
    aPrincipal,
    aCharges,
    aChargedProfit,
    aGestationRent,
    aCompensation,
    aUnchargedCompensation,
    aUnchargedProfit,
    totalLiabilityA,
    bActualPrincipal,
    bCharges,
    bCostOfFund,
    bActualTotalRepayment,
    totalSettlementB,
    proposedWaiverC,
    currentPrincipal1to4,
    secondTableTotal,
    mv,
    fsv,
    fsvCoverageRatio,
    rebateWarning,
  };
}
