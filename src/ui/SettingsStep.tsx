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

  const inputClass =
    'w-full px-3 py-1.5 text-sm border border-blue-200 rounded-lg bg-white text-blue-950 focus:outline-none focus:border-purple-600';
  const numClass =
    'w-full px-3 py-1.5 text-sm font-mono tabular-nums text-right border border-blue-200 rounded-lg bg-white text-blue-950 focus:outline-none focus:border-purple-600';

  const cofDate = settings.cofDateOverride ?? settings.masterDate;
  const settDate = settings.settlementDateOverride ?? settings.masterDate;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-blue-950">3. Calculation &amp; Report Settings</h2>
          <p className="text-sm text-blue-900/75 mt-0.5">
            Adjust dates, annual Cost of Fund rates, header texts, and Settlement Summary fields.
          </p>
        </div>
        <button
          type="button"
          onClick={onContinue}
          className="px-5 py-2 text-sm font-semibold text-white bg-gradient-to-r from-blue-700 to-purple-700 hover:from-blue-800 hover:to-purple-800 rounded-lg cursor-pointer whitespace-nowrap"
        >
          View Outputs
        </button>
      </div>

      {/* Section 1: Dates */}
      <div className="glass-panel-strong border border-blue-200 rounded-xl p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-base font-bold text-blue-950">As-On Dates</h3>
          <button
            type="button"
            onClick={resetMasterToToday}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-purple-800 hover:underline cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset to today ({formatDDMMYYYY(getTodayISO())})
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          <div>
            <label className="block text-xs font-medium text-blue-900/75 mb-1">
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
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs font-medium text-blue-900/75">
                Cost of Fund Date ({formatDDMMYYYY(cofDate)})
              </label>
              <label className="inline-flex items-center gap-1.5 text-xs text-blue-900/75 cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.cofDateOverride !== null}
                  onChange={(e) =>
                    update({ cofDateOverride: e.target.checked ? settings.masterDate : null })
                  }
                  className="accent-purple-700"
                />
                Override
              </label>
            </div>
            <input
              type="date"
              disabled={settings.cofDateOverride === null}
              value={cofDate}
              onChange={(e) => update({ cofDateOverride: e.target.value || null })}
              className={`${inputClass} disabled:bg-blue-50/90 disabled:text-blue-900/65`}
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs font-medium text-blue-900/75">
                Settlement Summary Date ({formatDDMMYYYY(settDate)})
              </label>
              <label className="inline-flex items-center gap-1.5 text-xs text-blue-900/75 cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.settlementDateOverride !== null}
                  onChange={(e) =>
                    update({
                      settlementDateOverride: e.target.checked ? settings.masterDate : null,
                    })
                  }
                  className="accent-purple-700"
                />
                Override
              </label>
            </div>
            <input
              type="date"
              disabled={settings.settlementDateOverride === null}
              value={settDate}
              onChange={(e) => update({ settlementDateOverride: e.target.value || null })}
              className={`${inputClass} disabled:bg-blue-50/90 disabled:text-blue-900/65`}
            />
          </div>
        </div>
      </div>

      {/* Section 2: Annual COF Rates + Note */}
      <div className="glass-panel-strong border border-blue-200 rounded-xl p-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-blue-950">Annual Cost of Fund Rates (%)</h3>
            <p className="text-xs text-blue-900/65">
              Any edit recalculates all period rows and Settlement Summary immediately.
            </p>
          </div>
          <button
            type="button"
            onClick={() => update({ rates: DEFAULT_RATES.map((r) => ({ ...r })) })}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-blue-900/80 border border-blue-200 rounded-lg hover:bg-blue-50/70 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset to defaults
          </button>
        </div>

        {missingRateYears.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 bg-red-50 border border-red-200 rounded-lg px-4 py-3 text-sm text-red-900">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-red-700 shrink-0" />
              <span>
                Missing COF rate for year(s):{' '}
                <strong className="font-mono">{missingRateYears.join(', ')}</strong>. Export is
                blocked until entered.
              </span>
            </div>
            <button
              type="button"
              onClick={copyPrevYearRateForMissing}
              className="px-3 py-1.5 text-xs font-semibold text-white bg-red-700 hover:bg-red-800 rounded-md cursor-pointer"
            >
              Copy previous year&apos;s rate (mark provisional)
            </button>
          </div>
        )}

        <div className="overflow-x-auto border border-blue-200 rounded-lg">
          <table className="w-full text-xs border-collapse">
            <thead className="bg-blue-50/90 text-blue-900/80">
              <tr>
                <th className="px-3 py-2 text-left font-semibold">Year</th>
                <th className="px-3 py-2 text-right font-semibold">Rate (% p.a.)</th>
                <th className="px-3 py-2 text-center font-semibold">Provisional?</th>
                <th className="px-3 py-2 text-center font-semibold w-16">Delete</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-blue-100">
              {settings.rates.map((r, idx) => (
                <tr key={r.year} className="hover:bg-blue-50/70">
                  <td className="px-3 py-1.5 font-mono font-semibold text-blue-900">{r.year}</td>
                  <td className="px-3 py-1.5 w-40">
                    <input
                      type="number"
                      step="0.01"
                      value={r.rate ?? ''}
                      onChange={(e) =>
                        updateRateRow(idx, {
                          rate: e.target.value === '' ? null : Number(e.target.value),
                        })
                      }
                      className="w-full px-2 py-1 text-xs font-mono tabular-nums text-right border border-blue-200 rounded bg-white"
                    />
                  </td>
                  <td className="px-3 py-1.5 text-center">
                    <input
                      type="checkbox"
                      checked={r.provisional}
                      onChange={(e) => updateRateRow(idx, { provisional: e.target.checked })}
                      className="accent-purple-700 cursor-pointer"
                    />
                  </td>
                  <td className="px-3 py-1.5 text-center">
                    <button
                      type="button"
                      onClick={() => deleteRateRow(idx)}
                      className="text-blue-700/60 hover:text-red-700 p-1 cursor-pointer"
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

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="number"
            placeholder="Year (e.g. 2027)"
            value={newYear}
            onChange={(e) => setNewYear(e.target.value)}
            className="w-36 px-3 py-1.5 text-xs font-mono border border-blue-200 rounded-lg"
          />
          <input
            type="number"
            step="0.01"
            placeholder="Rate % (e.g. 8.50)"
            value={newRate}
            onChange={(e) => setNewRate(e.target.value)}
            className="w-36 px-3 py-1.5 text-xs font-mono border border-blue-200 rounded-lg"
          />
          <button
            type="button"
            onClick={addRateRow}
            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-blue-800 hover:bg-blue-900 rounded-lg cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Add year
          </button>
        </div>

        {/* COF Note settings */}
        <div className="pt-4 border-t border-blue-200 space-y-3">
          <div className="flex items-center justify-between">
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-blue-900 cursor-pointer">
              <input
                type="checkbox"
                checked={settings.showCofNote}
                onChange={(e) => update({ showCofNote: e.target.checked })}
                className="accent-purple-700"
              />
              Show italic Note under Cost of Fund table
            </label>
            {settings.customCofNoteText !== null && (
              <button
                type="button"
                onClick={() => update({ customCofNoteText: null })}
                className="text-xs text-purple-800 hover:underline cursor-pointer"
              >
                Reset note to template
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] font-medium text-blue-900/65 mb-1">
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
              <label className="block text-[11px] font-medium text-blue-900/65 mb-1">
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
              <label className="block text-[11px] font-medium text-blue-900/65 mb-1">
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
            <label className="block text-[11px] font-medium text-blue-900/65 mb-1">
              Full Note Text (directly editable)
            </label>
            <textarea
              rows={2}
              value={buildCofNoteText(settings)}
              onChange={(e) => update({ customCofNoteText: e.target.value })}
              className="w-full px-3 py-2 text-xs border border-blue-200 rounded-lg bg-white text-blue-950 focus:outline-none focus:border-purple-600"
            />
          </div>
        </div>
      </div>

      {/* Section 3: Headers & Customer Overrides */}
      <div className="glass-panel-strong border border-blue-200 rounded-xl p-5 space-y-4">
        <h3 className="text-base font-bold text-blue-950">Report Header Texts &amp; Overrides</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <label className="block text-xs font-medium text-blue-900/75 mb-1">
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
            <label className="block text-xs font-medium text-blue-900/75 mb-1">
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
            <label className="block text-xs font-medium text-blue-900/75 mb-1">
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
            <label className="block text-xs font-medium text-blue-900/75 mb-1">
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
            <label className="block text-xs font-medium text-blue-900/75 mb-1">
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
            <label className="block text-xs font-medium text-blue-900/75 mb-1">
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
            <label className="block text-xs font-medium text-blue-900/75 mb-1">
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
      <div className="glass-panel-strong border border-blue-200 rounded-xl p-5 space-y-5">
        <h3 className="text-base font-bold text-blue-950">Settlement Summary Fields</h3>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-medium text-blue-900/75 mb-1">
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
            <label className="block text-xs font-medium text-blue-900/75 mb-1">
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
              <label className="text-xs font-medium text-blue-900/75">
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
                  className="text-[11px] font-medium text-purple-800 hover:underline cursor-pointer"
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
            <label className="block text-xs font-medium text-blue-900/75 mb-1">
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
            <label className="block text-xs font-medium text-blue-900/75 mb-1">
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
        <div className="pt-4 border-t border-blue-200 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          <div>
            <label className="block text-xs font-medium text-blue-900/75 mb-1">Valuer Name</label>
            <input
              type="text"
              placeholder="e.g. XYZ Surveyors"
              value={settings.valuerName}
              onChange={(e) => update({ valuerName: e.target.value })}
              className={inputClass}
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-blue-900/75 mb-1">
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
            <label className="block text-xs font-medium text-blue-900/75 mb-1">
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
            <label className="block text-xs font-medium text-blue-900/75 mb-1">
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
            <label className="block text-xs font-medium text-blue-900/75 mb-1">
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
            <label className="block text-xs font-medium text-blue-900/75 mb-1">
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
            <label className="block text-xs font-medium text-blue-900/75 mb-1">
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
        <div className="pt-4 border-t border-blue-200 grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-bold text-blue-900">
                Standard Remarks Pick-List ({standardRemarksList.length})
              </p>
              <button
                type="button"
                onClick={resetStandardRemarks}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-purple-800 hover:underline cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                Reset defaults
              </button>
            </div>
            <div className="space-y-1.5">
              {standardRemarksList.map((txt, idx) => {
                const checked = settings.remarks.includes(txt);
                return (
                  <div key={idx} className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleStandardRemark(txt)}
                      aria-label={`Select remark ${idx + 1}`}
                      className="accent-purple-700 shrink-0 cursor-pointer"
                    />
                    <input
                      type="text"
                      value={txt}
                      onChange={(e) => updateStandardRemark(idx, e.target.value)}
                      placeholder="Enter remark text..."
                      aria-label={`Standard remark ${idx + 1}`}
                      className="flex-1 px-2.5 py-1 text-xs border border-blue-200 rounded-lg bg-white text-blue-950 focus:outline-none focus:border-purple-600"
                    />
                    <button
                      type="button"
                      onClick={() => deleteStandardRemarkItem(idx)}
                      aria-label={`Delete standard remark ${idx + 1}`}
                      className="p-1 text-blue-700/60 hover:text-red-700 shrink-0 cursor-pointer"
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
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-blue-800 hover:bg-blue-900 rounded-lg cursor-pointer disabled:opacity-40 whitespace-nowrap"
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
                className="px-3 py-1.5 text-xs font-semibold text-white bg-blue-800 hover:bg-blue-900 rounded-lg cursor-pointer disabled:opacity-40 whitespace-nowrap"
              >
                Add
              </button>
            </div>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-bold text-blue-900">
              Selected Remarks ({settings.remarks.length}) — printed order
            </p>
            {settings.remarks.length === 0 ? (
              <p className="text-xs text-blue-900/65 border border-dashed border-blue-200 rounded-lg p-4">
                No remarks selected. Rows 1–5 will remain blank in the Settlement Summary.
              </p>
            ) : (
              <div className="space-y-2">
                {settings.remarks.map((r, idx) => (
                  <div
                    key={idx}
                    className="flex items-center gap-2 bg-blue-50/70 border border-blue-200 rounded-lg p-2"
                  >
                    <span className="text-xs font-mono font-semibold text-blue-900/65 w-5 text-center">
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
                      className="flex-1 px-2 py-1 text-xs border border-blue-200 rounded bg-white"
                    />
                    <button
                      type="button"
                      onClick={() => moveRemark(idx, -1)}
                      disabled={idx === 0}
                      className="p-1 text-blue-900/65 hover:text-blue-950 disabled:opacity-30 cursor-pointer"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => moveRemark(idx, 1)}
                      disabled={idx === settings.remarks.length - 1}
                      className="p-1 text-blue-900/65 hover:text-blue-950 disabled:opacity-30 cursor-pointer"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        update({ remarks: settings.remarks.filter((_, i) => i !== idx) })
                      }
                      className="p-1 text-blue-700/60 hover:text-red-700 cursor-pointer"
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
