export interface LedgerTransaction {
  id: string;
  date: string; // YYYY-MM-DD
  debitPrincipal: number;
  debitGestation: number;
  debitProfit: number;
  debitCompensation: number;
  debitCharge: number;
  creditPrincipal: number;
  creditGestation: number;
  creditProfit: number;
  creditCompensation: number;
  creditCharge: number;
  balancePrincipal: number;
  balanceGestation: number;
  balanceProfit: number;
  balanceCompensation: number;
  balanceCharge: number;
  balanceTotal: number;
}

export interface LedgerReport {
  id: string;
  fileName: string;
  accountNo: string; // Keep as text (leading zeros matter)
  accountName: string;
  address: string;
  accountType: string;
  dateOfOpening: string; // YYYY-MM-DD
  dateOfExpiry: string; // YYYY-MM-DD
  lastTransactionDate: string; // YYYY-MM-DD
  currentBalance: number;
  fromDate: string; // YYYY-MM-DD
  toDate: string; // YYYY-MM-DD
  printDate: string; // YYYY-MM-DD
  bfBalances: {
    principal: number;
    gestation: number;
    profit: number;
    compensation: number;
    charge: number;
  };
  totals: {
    debitPrincipal: number;
    debitGestation: number;
    debitProfit: number;
    debitCompensation: number;
    debitCharge: number;
    creditPrincipal: number;
    creditGestation: number;
    creditProfit: number;
    creditCompensation: number;
    creditCharge: number;
  };
  transactions: LedgerTransaction[];
  parseSource: 'local' | 'gemini-ocr' | 'sample';
  warnings: string[];
}

export interface OutstandingAccountRow {
  id: string;
  no: number;
  accountNo: string;
  status: string; // CL status e.g. BL
  type: string;
  openDate: string; // YYYY-MM-DD
  expireDate: string; // YYYY-MM-DD
  disburse: number;
  rate: number;
  princOut: number;
  profitOut: number;
  compensation: number;
  unappliedPro: number;
  charge: number;
  rebate: number;
  netOut: number;
}

export interface OutstandingReport {
  fileName: string;
  cisId: string;
  customerName: string;
  accounts: OutstandingAccountRow[];
  grandTotal: {
    disburse: number;
    princOut: number;
    profitOut: number;
    compensation: number;
    unappliedPro: number;
    charge: number;
    rebate: number;
    netOut: number;
  };
  parseSource: 'local' | 'gemini-ocr' | 'sample';
  warnings: string[];
}

export interface PartyPerformanceMetric {
  disbursement: number;
  recovery: number;
  outstanding: number;
}

export interface PartyPerformanceAccount {
  id: string;
  slNo: number;
  accountNo: string;
  disbursementDate: string; // YYYY-MM-DD
  expiryDate: string; // YYYY-MM-DD
  adjustDate: string;
  productName: string;
  sanctionAmount: number;
  principal: PartyPerformanceMetric;
  profit: PartyPerformanceMetric;
  others: PartyPerformanceMetric;
  compensation: PartyPerformanceMetric;
  total: PartyPerformanceMetric;
  income: number;
  rebateAllowed: number;
}

export interface PartyPerformanceReport {
  fileName: string;
  branchName: string;
  customerName: string;
  printDate: string; // YYYY-MM-DD
  productName: string;
  sanctionAmount: number;
  accounts: PartyPerformanceAccount[];
  customerTotal: {
    principal: PartyPerformanceMetric;
    profit: PartyPerformanceMetric;
    others: PartyPerformanceMetric;
    compensation: PartyPerformanceMetric;
    total: PartyPerformanceMetric;
    income: number;
    rebateAllowed: number;
  };
  uncertainFields: string[];
  parseSource: 'local' | 'gemini-ocr' | 'sample';
  warnings: string[];
}

export interface AnnualCofRate {
  year: number;
  rate: number | null; // percentage e.g. 12.33
  provisional: boolean;
}

export type UnappliedProMode = 'auto' | 'uncharged_compensation' | 'uncharged_profit';

export interface AppSettings {
  masterDate: string; // YYYY-MM-DD
  masterDateEdited: boolean;
  cofDateOverride: string | null; // YYYY-MM-DD or null to follow masterDate
  settlementDateOverride: string | null; // YYYY-MM-DD or null to follow masterDate

  rates: AnnualCofRate[];

  // Note under COF table
  showCofNote: boolean;
  provisionalYear: number;
  lastAvailableMonthLabel: string;
  lastAvailableMonthRate: number;
  customCofNoteText: string | null; // null = auto from template

  // Header texts
  cofTitleLine1: string;
  settlementHeader1: string;
  settlementHeader2: string;
  settlementHeader3: string;

  // Editable customer overrides (auto-populated from reports if null/empty)
  customerNameOverride: string | null;
  branchNameOverride: string | null;
  clStatusOverride: string | null;

  // Settlement Summary manual fields
  proprietorDirectors: string;
  firstSanctionDate: string;
  lastSanctionDateAndCl: string;
  chargesLegalOthersB: number;
  unappliedProMode: UnappliedProMode;

  valuerName: string;
  valuationDate: string;
  marketValueMillion: number | null;
  forcedSaleValueMillion: number | null;
  fsvCoverageOverridePct: number | null; // percent e.g. 125.5

  niActText: string;
  artharinText: string;

  standardRemarks: string[];
  remarks: string[];
}

export interface CofPeriodRow {
  accountNo: string;
  serialNo: number;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  effectiveDays: number;
  principal: number;
  year: number;
  rate: number | null;
  timePeriodYears: number;
  costOfFund: number;
}

export interface CofAccountBlock {
  serialNo: number;
  accountNo: string;
  rows: CofPeriodRow[];
  subTotalCof: number;
  warnings: string[];
}

export interface CofResult {
  accounts: CofAccountBlock[];
  allRows: CofPeriodRow[];
  totalCof: number;
  realizedProfit: number;
  realizedCompensation: number;
  totalAlreadyRealized: number;
  surplusDeficit: number;
  missingRateYears: number[];
  warnings: string[];
}

export interface SettlementResult {
  // Section A (BDT Million, truncated to 6 decimals)
  aPrincipal: number;
  aCharges: number;
  aChargedProfit: number;
  aGestationRent: number;
  aCompensation: number;
  aUnchargedCompensation: number;
  aUnchargedProfit: number;
  totalLiabilityA: number;

  // Section B (BDT Million, truncated to 6 decimals)
  bActualPrincipal: number;
  bCharges: number;
  bCostOfFund: number;
  bActualTotalRepayment: number;
  totalSettlementB: number;

  // Section C
  proposedWaiverC: number;

  // Second table
  currentPrincipal1to4: number;
  secondTableTotal: number;

  // Valuation
  mv: number | null;
  fsv: number | null;
  fsvCoverageRatio: number | null; // e.g. 0.85 -> 85.00%

  rebateWarning: boolean;
}

export type ValidationSeverity = 'success' | 'warning' | 'error';

export interface ValidationMessage {
  id: string;
  severity: ValidationSeverity;
  title: string;
  detail: string;
}

export interface ParsedDataBundle {
  ledgers: LedgerReport[];
  outstanding: OutstandingReport | null;
  partyPerformance: PartyPerformanceReport | null;
}
