import {
  AppSettings,
  CofResult,
  LedgerReport,
  OutstandingReport,
  PartyPerformanceReport,
  SettlementResult,
} from '../types';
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
  _ledgers: LedgerReport[],
  outstanding: OutstandingReport | null,
  partyPerformance: PartyPerformanceReport | null,
  cof: CofResult,
  settings: AppSettings,
  _settlementDate: string
): SettlementResult {
  // Section A sources from Outstanding Grand Total
  const gt = outstanding?.grandTotal;
  const aPrincipal = toMillionTrunc6(gt?.princOut ?? 0);
  const aCharges = toMillionTrunc6(gt?.charge ?? 0);
  const aChargedProfit = toMillionTrunc6(gt?.profitOut ?? 0);

  // Gestation Rent and Uncharged Profit must always remain blank (0 in totals)
  const aGestationRent = 0;
  const aCompensation = toMillionTrunc6(gt?.compensation ?? 0);

  // Uncharged Compensation comes directly from Grand Total "Unapplied Pro" in Customer Outstanding Report
  const aUnchargedCompensation = toMillionTrunc6(gt?.unappliedPro ?? 0);
  const aUnchargedProfit = 0;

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
