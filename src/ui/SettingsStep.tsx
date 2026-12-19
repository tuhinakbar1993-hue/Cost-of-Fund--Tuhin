import React, { useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  Plus,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import { buildCofNoteText, DEFAULT_RATES, STANDARD_REMARKS } from '../data/defaults';
import { AnnualCofRate, AppSettings, UnappliedProMode } from '../types';
import { formatDDMMYYYY, getTodayISO } from '../utils/date';

interface SettingsStepProps {
  settings: AppSettings;
  missingRateYears: number[];
  detectedCustomerName: string;
  detectedBranchName: string;
  detectedClStatus: string;
  onChange: (next: AppSettings) => void;
  onContinue: () => void;
}

export function SettingsStep({
  settings,
  missingRateYears,
  detectedCustomerName,
  detectedBranchName,
  detectedClStatus,
  onChange,
  onContinue,
}: SettingsStepProps) {
  const [newYear, setNewYear] = useState<string>('');
  const [newRate, setNewRate] = useState<string>('');
  const [newStandardRemark, setNewStandardRemark] = useState<string>('');
  const [customRemark, setCustomRemark] = useState<string>('');

  const update = (patch: Partial<AppSettings>) => {
    onChange({ ...settings, ...patch });
  };

  const resetMasterToToday = () => {
    const today = getTodayISO();
    update({
      masterDate: today,
      masterDateEdited: false,
      provisionalYear: Number(today.slice(0, 4)) - 1,
    });
  };

  const updateRateRow = (idx: number, patch: Partial<AnnualCofRate>) => {
    const nextRates = settings.rates.map((r, i) => (i === idx ? { ...r, ...patch } : r));
    update({ rates: nextRates });
  };

  const deleteRateRow = (idx: number) => {
    update({ rates: settings.rates.filter((_, i) => i !== idx) });
  };

  const addRateRow = () => {
    const y = Number(newYear);
    if (!Number.isInteger(y) || y < 1990 || y > 2100) return;
    if (settings.rates.some((r) => r.year === y)) return;
    const rateNum = newRate.trim() === '' ? null : Number(newRate);
    const next = [...settings.rates, { year: y, rate: rateNum, provisional: true }].sort(
      (a, b) => a.year - b.year
    );
    update({ rates: next });
    setNewYear('');
    setNewRate('');
  };

  const copyPrevYearRateForMissing = () => {
    let nextRates = [...settings.rates];
    for (const yr of missingRateYears) {
      const prev = nextRates.find((r) => r.year === yr - 1 && r.rate !== null);
      const fallbackRate = prev?.rate ?? null;
      if (fallbackRate === null) continue;
      const existingIdx = nextRates.findIndex((r) => r.year === yr);
      if (existingIdx >= 0) {
        nextRates[existingIdx] = { ...nextRates[existingIdx], rate: fallbackRate, provisional: true };
      } else {
        nextRates.push({ year: yr, rate: fallbackRate, provisional: true });
      }
    }
    nextRates.sort((a, b) => a.year - b.year);
    update({ rates: nextRates });
  };

  const standardRemarksList = settings.standardRemarks ?? STANDARD_REMARKS;

  const toggleStandardRemark = (text: string) => {
    const exists = settings.remarks.includes(text);
    if (exists) {
      update({ remarks: settings.remarks.filter((r) => r !== text) });
    } else {
      update({ remarks: [...settings.remarks, text] });
    }
  };

  const updateStandardRemark = (idx: number, nextValue: string) => {
    const oldValue = standardRemarksList[idx];
    const nextStandard = standardRemarksList.map((item, i) => (i === idx ? nextValue : item));
    let nextSelected = settings.remarks;
    if (oldValue && oldValue !== nextValue && settings.remarks.includes(oldValue)) {
      const selectedIdx = settings.remarks.indexOf(oldValue);
      nextSelected = settings.remarks.map((r, i) => (i === selectedIdx ? nextValue : r));
    }
    update({ standardRemarks: nextStandard, remarks: nextSelected });
  };

  const addStandardRemarkItem = () => {
    const trimmed = newStandardRemark.trim();
    if (!trimmed) return;
    update({ standardRemarks: [...standardRemarksList, trimmed] });
    setNewStandardRemark('');
  };

  const deleteStandardRemarkItem = (idx: number) => {
    const removed = standardRemarksList[idx];
    const nextStandard = standardRemarksList.filter((_, i) => i !== idx);
    const nextSelected =
      removed !== undefined ? settings.remarks.filter((r) => r !== removed) : settings.remarks;
    update({ standardRemarks: nextStandard, remarks: nextSelected });
  };

  const resetStandardRemarks = () => {
    update({ standardRemarks: [...STANDARD_REMARKS] });
  };

  const addCustomRemark = () => {
    const trimmed = customRemark.trim();
    if (!trimmed) return;
    update({ remarks: [...settings.remarks, trimmed] });
    setCustomRemark('');
  };

  const moveRemark = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= settings.remarks.length) return;
    const next = [...settings.remarks];
    [next[idx], next[target]] = [next[target], next[idx]];
    update({ remarks: next });
  };

  const inputClass = 'ui-input';
  const numClass = 'ui-input font-mono tabular-nums text-right';

  const cofDate = settings.cofDateOverride ?? settings.masterDate;
  const settDate = settings.settlementDateOverride ?? settings.masterDate;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-bold text-slate-900 tracking-tight">
            3. Calculation &amp; Report Settings
          </h2>
          <p className="text-sm text-slate-600 mt-1">
            Adjust dates, annual Cost of Fund rates, header texts, and Settlement Summary fields.
          </p>
        </div>
        <button
          type="button"
          onClick={onContinue}
          className="btn-primary px-5 py-2.5 text-sm rounded-xl"
        >
          View Outputs
        </button>
      </div>

      {/* Section 1: Dates */}
      <div className="surface-card rounded-2xl p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-display text-base font-bold text-slate-900">As-On Dates</h3>
          <button
            type="button"
            onClick={resetMasterToToday}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#1d4ed8] hover:text-[#0f2557] cursor-pointer transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset to today ({formatDDMMYYYY(getTodayISO())})
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1.5">
              Master As-On Date ({formatDDMMYYYY(settings.masterDate)})
            </label>
            <input
              type="date"
              value={settings.masterDate}
              onChange={(e) => {
                if (!e.target.value) return;
                update({
                  masterDate: e.target.value,
                  masterDateEdited: true,
                  provisionalYear: Number(e.target.value.slice(0, 4)) - 1,
                });
              }}
              className={inputClass}
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-medium text-slate-600">
                Cost of Fund Date ({formatDDMMYYYY(cofDate)})
              </label>
              <label className="inline-flex items-center gap-1.5 text-xs text-slate-500 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={settings.cofDateOverride !== null}
                  onChange={(e) =>
                    update({ cofDateOverride: e.target.checked ? settings.masterDate : null })
                  }
                  className="accent-[#1d4ed8] cursor-pointer"
                />
                Override
              </label>
            </div>
            <input
              type="date"
              disabled={settings.cofDateOverride === null}
              value={cofDate}
              onChange={(e) => update({ cofDateOverride: e.target.value || null })}
              className={inputClass}
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-medium text-slate-600">
                Settlement Summary Date ({formatDDMMYYYY(settDate)})
              </label>
              <label className="inline-flex items-center gap-1.5 text-xs text-slate-500 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={settings.settlementDateOverride !== null}
                  onChange={(e) =>
                    update({
                      settlementDateOverride: e.target.checked ? settings.masterDate : null,
                    })
                  }
                  className="accent-[#1d4ed8] cursor-pointer"
                />
                Override
              </label>
            </div>
            <input
              type="date"
              disabled={settings.settlementDateOverride === null}
              value={settDate}
              onChange={(e) => update({ settlementDateOverride: e.target.value || null })}
              className={inputClass}
            />
          </div>
        </div>
      </div>

      {/* Section 2: Annual COF Rates + Note */}
      <div className="surface-card rounded-2xl p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-base font-bold text-slate-900">
              Annual Cost of Fund Rates (%)
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Any edit recalculates all period rows and Settlement Summary immediately.
            </p>
          </div>
          <button
            type="button"
            onClick={() => update({ rates: DEFAULT_RATES.map((r) => ({ ...r })) })}
            className="btn-secondary px-3 py-1.5 text-xs rounded-lg"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset to defaults
          </button>
        </div>

        {missingRateYears.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 bg-rose-50 border border-rose-200 rounded-xl px-4 py-3 text-sm text-rose-900">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>
                Missing COF rate for year(s):{' '}
                <strong className="font-mono">{missingRateYears.join(', ')}</strong>. Export is
                blocked until entered.
              </span>
            </div>
            <button
              type="button"
              onClick={copyPrevYearRateForMissing}
              className="px-3.5 py-1.5 text-xs font-semibold text-white bg-rose-700 hover:bg-rose-800 rounded-lg cursor-pointer transition-colors"
            >
              Copy previous year&apos;s rate (mark provisional)
            </button>
          </div>
        )}

        <div className="overflow-x-auto border border-slate-200/80 rounded-xl">
          <table className="w-full text-xs border-collapse">
            <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
              <tr>
                <th className="px-4 py-2.5 text-left font-semibold">Year</th>
                <th className="px-4 py-2.5 text-right font-semibold">Rate (% p.a.)</th>
                <th className="px-4 py-2.5 text-center font-semibold">Provisional?</th>
                <th className="px-4 py-2.5 text-center font-semibold w-20">Delete</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {settings.rates.map((r, idx) => (
                <tr key={r.year} className="hover:bg-slate-50/90 transition-colors">
                  <td className="px-4 py-2 font-mono font-semibold text-slate-900 tabular-nums">
                    {r.year}
                  </td>
                  <td className="px-4 py-2 w-44">
                    <input
                      type="number"
                      step="0.01"
                      value={r.rate ?? ''}
                      onChange={(e) =>
                        updateRateRow(idx, {
                          rate: e.target.value === '' ? null : Number(e.target.value),
                        })
                      }
                      className="ui-input-sm font-mono tabular-nums text-right"
                    />
                  </td>
                  <td className="px-4 py-2 text-center">
                    <input
                      type="checkbox"
                      checked={r.provisional}
                      onChange={(e) => updateRateRow(idx, { provisional: e.target.checked })}
                      className="accent-[#1d4ed8] cursor-pointer"
                    />
                  </td>
                  <td className="px-4 py-2 text-center">
                    <button
                      type="button"
                      onClick={() => deleteRateRow(idx)}
                      className="text-slate-400 hover:text-rose-600 p-1.5 rounded-lg hover:bg-rose-50 cursor-pointer transition-colors"
                      aria-label={`Delete ${r.year}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <input
            type="number"
            placeholder="Year (e.g. 2027)"
            value={newYear}
            onChange={(e) => setNewYear(e.target.value)}
            className="ui-input-sm w-40 font-mono"
          />
          <input
            type="number"
            step="0.01"
            placeholder="Rate % (e.g. 8.50)"
            value={newRate}
            onChange={(e) => setNewRate(e.target.value)}
            className="ui-input-sm w-40 font-mono"
          />
          <button
            type="button"
            onClick={addRateRow}
            className="btn-primary px-3.5 py-1.5 text-xs rounded-lg"
          >
            <Plus className="w-3.5 h-3.5" />
            Add year
          </button>
        </div>

        {/* COF Note settings */}
        <div className="pt-5 border-t border-slate-200/80 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-800 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={settings.showCofNote}
                onChange={(e) => update({ showCofNote: e.target.checked })}
                className="accent-[#1d4ed8] cursor-pointer"
              />
              Show italic Note under Cost of Fund table
            </label>
            {settings.customCofNoteText !== null && (
              <button
                type="button"
                onClick={() => update({ customCofNoteText: null })}
                className="text-xs font-medium text-[#1d4ed8] hover:text-[#0f2557] cursor-pointer transition-colors"
              >
                Reset note to template
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-[11px] font-medium text-slate-500 mb-1">
                Provisional Year
              </label>
              <input
                type="number"
                value={settings.provisionalYear}
                onChange={(e) => update({ provisionalYear: Number(e.target.value) || 2025 })}
                className={numClass}
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-500 mb-1">
                Last Available Month
              </label>
              <input
                type="text"
                value={settings.lastAvailableMonthLabel}
                onChange={(e) => update({ lastAvailableMonthLabel: e.target.value })}
                className={inputClass}
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-500 mb-1">
                Last Month Rate (%)
              </label>
              <input
                type="number"
                step="0.01"
                value={settings.lastAvailableMonthRate}
                onChange={(e) =>
                  update({ lastAvailableMonthRate: Number(e.target.value) || 0 })
                }
                className={numClass}
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-slate-500 mb-1">
              Full Note Text (directly editable)
            </label>
            <textarea
              rows={2}
              value={buildCofNoteText(settings)}
              onChange={(e) => update({ customCofNoteText: e.target.value })}
              className="ui-input text-xs leading-relaxed"
            />
          </div>
        </div>
      </div>

      {/* Section 3: Headers & Customer Overrides */}
      <div className="surface-card rounded-2xl p-6 space-y-5">
        <h3 className="font-display text-base font-bold text-slate-900">
          Report Header Texts &amp; Overrides
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              COF Title Line 1
            </label>
            <input
              type="text"
              value={settings.cofTitleLine1}
              onChange={(e) => update({ cofTitleLine1: e.target.value })}
              className={inputClass}
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Settlement Header 1
            </label>
            <input
              type="text"
              value={settings.settlementHeader1}
              onChange={(e) => update({ settlementHeader1: e.target.value })}
              className={inputClass}
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Settlement Header 2
            </label>
            <input
              type="text"
              value={settings.settlementHeader2}
              onChange={(e) => update({ settlementHeader2: e.target.value })}
              className={inputClass}
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Settlement Header 3
            </label>
            <input
              type="text"
              value={settings.settlementHeader3}
              onChange={(e) => update({ settlementHeader3: e.target.value })}
              className={inputClass}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Customer Name (auto: {detectedCustomerName || '—'})
            </label>
            <input
              type="text"
              placeholder={detectedCustomerName || 'Auto from reports'}
              value={settings.customerNameOverride ?? ''}
              onChange={(e) =>
                update({ customerNameOverride: e.target.value.trim() ? e.target.value : null })
              }
              className={inputClass}
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Branch Name (auto: {detectedBranchName || '—'})
            </label>
            <input
              type="text"
              placeholder={detectedBranchName || 'Auto from Party Performance'}
              value={settings.branchNameOverride ?? ''}
              onChange={(e) =>
                update({ branchNameOverride: e.target.value.trim() ? e.target.value : null })
              }
              className={inputClass}
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              CL Status in COF Header (auto: {detectedClStatus || '—'})
            </label>
            <input
              type="text"
              placeholder={detectedClStatus || 'Auto from Outstanding'}
              value={settings.clStatusOverride ?? ''}
              onChange={(e) =>
                update({ clStatusOverride: e.target.value.trim() ? e.target.value : null })
              }
              className={inputClass}
            />
          </div>
        </div>
      </div>

      {/* Section 4: Settlement Summary Manual Fields */}
      <div className="surface-card rounded-2xl p-6 space-y-5">
        <h3 className="font-display text-base font-bold text-slate-900">
          Settlement Summary Fields
        </h3>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Proprietor / Directors
            </label>
            <input
              type="text"
              value={settings.proprietorDirectors}
              onChange={(e) => update({ proprietorDirectors: e.target.value })}
              className={inputClass}
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              1st Sanction Date
            </label>
            <input
              type="text"
              value={settings.firstSanctionDate}
              onChange={(e) => update({ firstSanctionDate: e.target.value })}
              className={inputClass}
            />
          </div>
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs font-medium text-slate-600">
                Last Sanction Date &amp; CL Status
              </label>
              {detectedClStatus && (
                <button
                  type="button"
                  onClick={() =>
                    update({
                      lastSanctionDateAndCl: settings.lastSanctionDateAndCl
                        ? `${settings.lastSanctionDateAndCl} (${detectedClStatus})`
                        : detectedClStatus,
                    })
                  }
                  className="text-[11px] font-medium text-[#1d4ed8] hover:text-[#0f2557] transition-colors cursor-pointer"
                >
                  Insert &quot;{detectedClStatus}&quot;
                </button>
              )}
            </div>
            <input
              type="text"
              value={settings.lastSanctionDateAndCl}
              onChange={(e) => update({ lastSanctionDateAndCl: e.target.value })}
              className={inputClass}
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Charges (Legal &amp; Others) in Section B (BDT Million)
            </label>
            <input
              type="number"
              step="0.0001"
              value={settings.chargesLegalOthersB}
              onChange={(e) => update({ chargesLegalOthersB: Number(e.target.value) || 0 })}
              className={numClass}
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Unapplied-Profit Treatment
            </label>
            <select
              value={settings.unappliedProMode}
              onChange={(e) =>
                update({ unappliedProMode: e.target.value as UnappliedProMode })
              }
              className={inputClass}
            >
              <option value="auto">Auto (Expired -&gt; Uncharged Compensation)</option>
              <option value="uncharged_compensation">Force Uncharged Compensation</option>
              <option value="uncharged_profit">Force Uncharged Profit</option>
            </select>
          </div>
        </div>

        {/* Security Valuation & Legal */}
        <div className="pt-4 border-t border-slate-200/80 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Valuer Name</label>
            <input
              type="text"
              placeholder="e.g. XYZ Surveyors"
              value={settings.valuerName}
              onChange={(e) => update({ valuerName: e.target.value })}
              className={inputClass}
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Valuation Date
            </label>
            <input
              type="text"
              placeholder="dd.mm.yyyy"
              value={settings.valuationDate}
              onChange={(e) => update({ valuationDate: e.target.value })}
              className={inputClass}
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Market Value (MV, BDT Mn)
            </label>
            <input
              type="number"
              step="0.0001"
              placeholder="-"
              value={settings.marketValueMillion ?? ''}
              onChange={(e) =>
                update({
                  marketValueMillion:
                    e.target.value === '' ? null : Number(e.target.value),
                })
              }
              className={numClass}
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Forced Sale Value (FSV, Mn)
            </label>
            <input
              type="number"
              step="0.0001"
              placeholder="-"
              value={settings.forcedSaleValueMillion ?? ''}
              onChange={(e) =>
                update({
                  forcedSaleValueMillion:
                    e.target.value === '' ? null : Number(e.target.value),
                })
              }
              className={numClass}
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              FSV Coverage (%) Override
            </label>
            <input
              type="number"
              step="0.01"
              placeholder="Auto (FSV / A)"
              value={settings.fsvCoverageOverridePct ?? ''}
              onChange={(e) =>
                update({
                  fsvCoverageOverridePct:
                    e.target.value === '' ? null : Number(e.target.value),
                })
              }
              className={numClass}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Legal Position: NI ACT
            </label>
            <input
              type="text"
              placeholder="-"
              value={settings.niActText}
              onChange={(e) => update({ niActText: e.target.value })}
              className={inputClass}
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Legal Position: Artharin &amp; Other
            </label>
            <input
              type="text"
              placeholder="-"
              value={settings.artharinText}
              onChange={(e) => update({ artharinText: e.target.value })}
              className={inputClass}
            />
          </div>
        </div>

        {/* Remarks */}
        <div className="pt-5 border-t border-slate-200/80 grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-bold text-slate-900">
                Standard Remarks Pick-List ({standardRemarksList.length})
              </p>
              <button
                type="button"
                onClick={resetStandardRemarks}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-[#1d4ed8] hover:text-[#0f2557] cursor-pointer transition-colors"
              >
                <RotateCcw className="w-3 h-3" />
                Reset defaults
              </button>
            </div>
            <div className="space-y-1.5">
              {standardRemarksList.map((txt, idx) => {
                const checked = settings.remarks.includes(txt);
                return (
                  <div key={idx} className="flex items-center gap-2 group">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleStandardRemark(txt)}
                      aria-label={`Select remark ${idx + 1}`}
                      className="accent-[#1d4ed8] shrink-0 cursor-pointer"
                    />
                    <input
                      type="text"
                      value={txt}
                      onChange={(e) => updateStandardRemark(idx, e.target.value)}
                      placeholder="Enter remark text..."
                      aria-label={`Standard remark ${idx + 1}`}
                      className="ui-input-sm flex-1"
                    />
                    <button
                      type="button"
                      onClick={() => deleteStandardRemarkItem(idx)}
                      aria-label={`Delete standard remark ${idx + 1}`}
                      className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg hover:bg-rose-50 shrink-0 cursor-pointer transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
            <div className="flex gap-2 pt-2">
              <input
                type="text"
                placeholder="Add new item to pick-list..."
                value={newStandardRemark}
                onChange={(e) => setNewStandardRemark(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    addStandardRemarkItem();
                  }
                }}
                className={inputClass}
              />
              <button
                type="button"
                onClick={addStandardRemarkItem}
                disabled={!newStandardRemark.trim()}
                className="btn-primary px-3.5 py-2 text-xs rounded-lg shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                Add to list
              </button>
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                placeholder="Add custom remark..."
                value={customRemark}
                onChange={(e) => setCustomRemark(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    addCustomRemark();
                  }
                }}
                className={inputClass}
              />
              <button
                type="button"
                onClick={addCustomRemark}
                disabled={!customRemark.trim()}
                className="btn-secondary px-4 py-2 text-xs rounded-lg shrink-0"
              >
                Add
              </button>
            </div>
          </div>

          <div className="space-y-2.5">
            <p className="text-xs font-bold text-slate-900">
              Selected Remarks ({settings.remarks.length}) — printed order
            </p>
            {settings.remarks.length === 0 ? (
              <p className="text-xs text-slate-500 border border-dashed border-slate-300 rounded-xl p-5 bg-slate-50/60">
                No remarks selected. Rows 1–5 will remain blank in the Settlement Summary.
              </p>
            ) : (
              <div className="space-y-2">
                {settings.remarks.map((r, idx) => (
                  <div
                    key={idx}
                    className="flex items-center gap-2 bg-slate-50/80 border border-slate-200 rounded-xl p-2 transition-colors hover:border-slate-300"
                  >
                    <span className="text-xs font-mono font-semibold text-slate-500 tabular-nums w-6 text-center shrink-0">
                      {idx + 1}.
                    </span>
                    <input
                      type="text"
                      value={r}
                      onChange={(e) => {
                        const next = settings.remarks.map((x, i) =>
                          i === idx ? e.target.value : x
                        );
                        update({ remarks: next });
                      }}
                      className="ui-input-sm flex-1"
                    />
                    <button
                      type="button"
                      onClick={() => moveRemark(idx, -1)}
                      disabled={idx === 0}
                      className="p-1.5 text-slate-400 hover:text-slate-900 hover:bg-slate-200/60 rounded-lg disabled:opacity-30 cursor-pointer transition-colors"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => moveRemark(idx, 1)}
                      disabled={idx === settings.remarks.length - 1}
                      className="p-1.5 text-slate-400 hover:text-slate-900 hover:bg-slate-200/60 rounded-lg disabled:opacity-30 cursor-pointer transition-colors"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        update({ remarks: settings.remarks.filter((_, i) => i !== idx) })
                      }
                      className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
