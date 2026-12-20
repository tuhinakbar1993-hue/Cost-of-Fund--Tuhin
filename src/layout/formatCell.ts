import { CellRawValue, SheetCell } from './types';

function formatWithCommas(num: number, decimals: number): string {
  const abs = Math.abs(num);
  const formatted = abs.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
  return num < 0 ? `(${formatted})` : formatted;
}

function formatPlain(num: number, decimals: number): string {
  return num.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

export function formatCellDisplay(cell: SheetCell): string {
  const raw: CellRawValue =
    cell.formula !== undefined ? (cell.cachedValue ?? null) : (cell.value ?? null);

  if (raw === null || raw === undefined) return '';

  const fmt = cell.style.numFmt || '';

  if (raw instanceof Date) {
    const d = String(raw.getUTCDate()).padStart(2, '0');
    const m = String(raw.getUTCMonth() + 1).padStart(2, '0');
    const y = raw.getUTCFullYear();
    return `${d}/${m}/${y}`;
  }

  if (typeof raw === 'number') {
    if (!Number.isFinite(raw)) return '';

    if (fmt === '#,##0') {
      return Math.round(raw).toLocaleString('en-US');
    }
    if (fmt === '0.00') {
      return raw.toFixed(2);
    }
    if (fmt === '0.00"%"') {
      return `${raw.toFixed(2)}%`;
    }
    if (fmt === '0.00%') {
      return `${(raw * 100).toFixed(2)}%`;
    }
    if (fmt === '0.0000') {
      return formatPlain(raw, 4);
    }
    if (fmt.includes('0.0000') && fmt.includes('"-"')) {
      if (Math.abs(raw) < 0.0000001) return '-';
      if (fmt.startsWith('_(')) {
        return formatWithCommas(raw, 4);
      }
      return raw < 0 ? `-${Math.abs(raw).toFixed(4)}` : raw.toFixed(4);
    }
    if (fmt === '0.000') {
      return formatPlain(raw, 3);
    }
    if (fmt.includes('0.000') && fmt.includes('"-"')) {
      if (Math.abs(raw) < 0.0000001) return '-';
      if (fmt.startsWith('_(')) {
        return formatWithCommas(raw, 3);
      }
      return raw < 0 ? `-${Math.abs(raw).toFixed(3)}` : raw.toFixed(3);
    }
    if (fmt.includes('#,##0.00') && fmt.includes('"-"')) {
      if (Math.abs(raw) < 0.0000001) return '-';
      return formatWithCommas(raw, 2);
    }
    return String(raw);
  }

  return String(raw);
}
