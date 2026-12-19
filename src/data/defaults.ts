import { AnnualCofRate, AppSettings } from '../types';
import { getTodayISO } from '../utils/date';

export const DEFAULT_RATES: AnnualCofRate[] = [
  { year: 2014, rate: 12.33, provisional: false },
  { year: 2015, rate: 11.82, provisional: false },
  { year: 2016, rate: 9.53, provisional: false },
  { year: 2017, rate: 9.35, provisional: false },
  { year: 2018, rate: 10.31, provisional: false },
  { year: 2019, rate: 10.77, provisional: false },
  { year: 2020, rate: 10.55, provisional: false },
  { year: 2021, rate: 8.90, provisional: false },
  { year: 2022, rate: 8.48, provisional: false },
  { year: 2023, rate: 9.23, provisional: false },
  { year: 2024, rate: 10.85, provisional: false },
  { year: 2025, rate: 15.88, provisional: true },
  { year: 2026, rate: 8.63, provisional: true },
];

export const STANDARD_REMARKS: string[] = [
  'Down payment received Tk. 5.00 Million',
  'Deceased account',
  'Business Closed',
  'Worse financial condition',
  'The client is facing political harassement & unable to remain in his locality',
  'No collateral',
  'Guarantor will pay the due',
  'Pursuing legal action will not be worthwhile because the disputed amount is too small',
  'If any other',
];

export function createDefaultSettings(): AppSettings {
  const today = getTodayISO();
  const currentYear = Number(today.slice(0, 4));
  return {
    masterDate: today,
    masterDateEdited: false,
    cofDateOverride: null,
    settlementDateOverride: null,
    rates: DEFAULT_RATES.map((r) => ({ ...r })),
    showCofNote: true,
    provisionalYear: currentYear - 1,
    lastAvailableMonthLabel: 'July 2026',
    lastAvailableMonthRate: 8.89,
    customCofNoteText: null,
    cofTitleLine1: 'SAMMILITO ISLAMI BANK PLC.',
    settlementHeader1: 'Sammilito Islami Bank PLC. ',
    settlementHeader2: 'Union Bank Unit',
    settlementHeader3: 'Special Asset Management Division ',
    customerNameOverride: null,
    branchNameOverride: null,
    clStatusOverride: null,
    proprietorDirectors: '',
    firstSanctionDate: '',
    lastSanctionDateAndCl: '',
    chargesLegalOthersB: 0,
    unappliedProMode: 'auto',
    valuerName: '',
    valuationDate: '',
    marketValueMillion: null,
    forcedSaleValueMillion: null,
    fsvCoverageOverridePct: null,
    niActText: '',
    artharinText: '',
    standardRemarks: [...STANDARD_REMARKS],
    remarks: [],
  };
}

export function buildCofNoteText(settings: AppSettings): string {
  if (settings.customCofNoteText !== null) {
    return settings.customCofNoteText;
  }
  const found = settings.rates.find((r) => r.year === settings.provisionalYear);
  const provRateStr =
    found && found.rate !== null ? `${found.rate.toFixed(2)}%` : 'N/A';
  const lastRateStr = `${settings.lastAvailableMonthRate.toFixed(2)}%`;
  return `Note: Provisional Cost of Fund for the year of ${settings.provisionalYear}@ ${provRateStr} & Last available month i.e ${settings.lastAvailableMonthLabel}@ ${lastRateStr} has been considered for this calculation.`;
}

const STORAGE_KEY = 'cof_by_tuhin_settings_v1';

export function loadSavedSettings(): AppSettings {
  const defaults = createDefaultSettings();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw);
    const merged: AppSettings = {
      ...defaults,
      ...parsed,
      rates: Array.isArray(parsed.rates) && parsed.rates.length > 0 ? parsed.rates : defaults.rates,
      standardRemarks: Array.isArray(parsed.standardRemarks)
        ? parsed.standardRemarks.filter((item: unknown): item is string => typeof item === 'string')
        : defaults.standardRemarks,
      remarks: Array.isArray(parsed.remarks)
        ? parsed.remarks.filter((item: unknown): item is string => typeof item === 'string')
        : defaults.remarks,
    };
    // Keep masterDate synced to device today unless user manually edited it
    if (!merged.masterDateEdited) {
      const today = getTodayISO();
      merged.masterDate = today;
      merged.provisionalYear = Number(today.slice(0, 4)) - 1;
    }
    return merged;
  } catch {
    return defaults;
  }
}

export function saveSettings(settings: AppSettings): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota or private mode errors
  }
}
