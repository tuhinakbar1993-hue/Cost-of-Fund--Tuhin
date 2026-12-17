const MONTHS: Record<string, number> = {
  JAN: 1,
  FEB: 2,
  MAR: 3,
  APR: 4,
  MAY: 5,
  JUN: 6,
  JUL: 7,
  AUG: 8,
  SEP: 9,
  OCT: 10,
  NOV: 11,
  DEC: 12,
};

/**
 * Returns local calendar date (YYYY-MM-DD) using the user's device clock.
 */
export function getTodayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function isValidISO(iso: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return false;
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

/**
 * Parse dd/mm/yyyy, dd/mm/yy, dd-MMM-yy, dd-MMM-yyyy, or YYYY-MM-DD into YYYY-MM-DD.
 */
export function parseBankDateToISO(raw: string | null | undefined): string {
  if (!raw) return '';
  const s = raw.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;

  // dd/mm/yyyy or dd.mm.yyyy or dd-mm-yyyy
  let m = s.match(/^(\d{2})[/.-](\d{2})[/.-](\d{4})$/);
  if (m) {
    return `${m[3]}-${m[2]}-${m[1]}`;
  }

  // dd/mm/yy
  m = s.match(/^(\d{2})[/.-](\d{2})[/.-](\d{2})$/);
  if (m) {
    const yy = Number(m[3]);
    const yyyy = yy >= 70 ? 1900 + yy : 2000 + yy;
    return `${yyyy}-${m[2]}-${m[1]}`;
  }

  // dd-MMM-yy or dd-MMM-yyyy (case insensitive)
  m = s.match(/^(\d{1,2})[-/\s]([A-Za-z]{3})[-/\s](\d{2,4})$/);
  if (m) {
    const dd = m[1].padStart(2, '0');
    const mon = MONTHS[m[2].toUpperCase()];
    if (mon) {
      let yyyy = Number(m[3]);
      if (m[3].length === 2) {
        yyyy = yyyy >= 70 ? 1900 + yyyy : 2000 + yyyy;
      }
      return `${yyyy}-${String(mon).padStart(2, '0')}-${dd}`;
    }
  }

  return '';
}

export function formatDDMMYYYY(iso: string): string {
  if (!isValidISO(iso)) return iso || '';
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
}

export function formatDDMMYYYYDots(iso: string): string {
  if (!isValidISO(iso)) return iso || '';
  const [y, m, d] = iso.split('-');
  return `${d}.${m}.${y}`;
}

export function isoToUtcDate(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

export function utcDateToIso(dt: Date): string {
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const d = String(dt.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDaysISO(iso: string, days: number): string {
  const dt = isoToUtcDate(iso);
  dt.setUTCDate(dt.getUTCDate() + days);
  return utcDateToIso(dt);
}

export function diffDaysInclusive(startISO: string, endISO: string): number {
  const start = isoToUtcDate(startISO).getTime();
  const end = isoToUtcDate(endISO).getTime();
  return Math.round((end - start) / 86400000) + 1;
}

export function compareISO(a: string, b: string): number {
  if (a === b) return 0;
  return a < b ? -1 : 1;
}

export function yearOfISO(iso: string): number {
  return Number(iso.slice(0, 4));
}

/**
 * Excel serial date number (1900 date system, matching ExcelJS Date UTC behavior).
 */
export function isoToExcelDate(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}
