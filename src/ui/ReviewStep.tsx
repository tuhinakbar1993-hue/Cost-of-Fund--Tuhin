import React, { useState } from 'react';
import { AlertCircle, AlertTriangle, CheckCircle2, ChevronDown, ChevronRight, Plus, Trash2 } from 'lucide-react';
import {
  LedgerReport,
  LedgerTransaction,
  OutstandingReport,
  PartyPerformanceReport,
  ValidationMessage,
} from '../types';

interface ReviewStepProps {
  ledgers: LedgerReport[];
  outstanding: OutstandingReport | null;
  partyPerformance: PartyPerformanceReport | null;
  validations: ValidationMessage[];
  onUpdateLedger: (index: number, updated: LedgerReport) => void;
  onUpdateOutstanding: (updated: OutstandingReport) => void;
  onUpdatePartyPerformance: (updated: PartyPerformanceReport) => void;
  onContinue: () => void;
}

export function ReviewStep({
  ledgers,
  outstanding,
  partyPerformance,
  validations,
  onUpdateLedger,
  onUpdateOutstanding,
  onUpdatePartyPerformance,
  onContinue,
}: ReviewStepProps) {
  const [expandedLedgers, setExpandedLedgers] = useState<Record<string, boolean>>({});

  const toggleExpand = (id: string) => {
    setExpandedLedgers((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const updateTx = (ledgerIdx: number, txIdx: number, patch: Partial<LedgerTransaction>) => {
    const ledger = ledgers[ledgerIdx];
    const nextTxs = ledger.transactions.map((t, i) => (i === txIdx ? { ...t, ...patch } : t));
    onUpdateLedger(ledgerIdx, { ...ledger, transactions: nextTxs });
  };

  const addTxRow = (ledgerIdx: number) => {
    const ledger = ledgers[ledgerIdx];
    const last = ledger.transactions[ledger.transactions.length - 1];
    const newTx: LedgerTransaction = {
      id: `tx-manual-${Date.now()}`,
      date: last?.date || ledger.dateOfOpening || '2026-01-01',
      debitPrincipal: 0,
      debitGestation: 0,
      debitProfit: 0,
      debitCompensation: 0,
      debitCharge: 0,
      creditPrincipal: 0,
      creditGestation: 0,
      creditProfit: 0,
      creditCompensation: 0,
      creditCharge: 0,
      balancePrincipal: last?.balancePrincipal ?? ledger.currentBalance,
      balanceGestation: 0,
      balanceProfit: 0,
      balanceCompensation: 0,
      balanceCharge: 0,
      balanceTotal: last?.balanceTotal ?? ledger.currentBalance,
    };
    onUpdateLedger(ledgerIdx, { ...ledger, transactions: [...ledger.transactions, newTx] });
  };

  const deleteTxRow = (ledgerIdx: number, txIdx: number) => {
    const ledger = ledgers[ledgerIdx];
    onUpdateLedger(ledgerIdx, {
      ...ledger,
      transactions: ledger.transactions.filter((_, i) => i !== txIdx),
    });
  };

  const isUncertain = (field: string) =>
    Boolean(partyPerformance?.uncertainFields.includes(field));

  const numInputClass =
    'ui-input-sm font-mono tabular-nums text-right';
  const textInputClass =
    'ui-input-sm';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-bold text-slate-900 tracking-tight">
            2. Review &amp; Edit Extracted Data
          </h2>
          <p className="text-sm text-slate-600 mt-1">
            Verify numbers across all three reports. Every edit recalculates the outputs
            immediately.
          </p>
        </div>
        <button
          type="button"
          onClick={onContinue}
          className="btn-primary px-5 py-2.5 text-sm rounded-xl"
        >
          Continue to Settings
        </button>
      </div>

      {/* Validation checks */}
      <div className="surface-card rounded-2xl p-5 space-y-3">
        <h3 className="font-display text-sm font-bold text-slate-900">Cross-Report Validation</h3>
        <div className="space-y-2">
          {validations.map((v) => (
            <div
              key={v.id}
              className={`flex items-start gap-2.5 text-xs px-3.5 py-2.5 rounded-xl border ${
                v.severity === 'error'
                  ? 'bg-rose-50 border-rose-200/90 text-rose-950'
                  : v.severity === 'warning'
                    ? 'bg-amber-50/80 border-amber-200/90 text-amber-950'
                    : 'bg-teal-50/60 border-teal-200/80 text-slate-900'
              }`}
            >
              {v.severity === 'error' ? (
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              ) : v.severity === 'warning' ? (
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              ) : (
                <CheckCircle2 className="w-4 h-4 text-teal-600 shrink-0 mt-0.5" />
              )}
              <div className="leading-relaxed">
                <span className="font-semibold">{v.title}:</span>{' '}
                <span className="text-slate-700">{v.detail}</span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Investment Ledgers */}
      <div className="space-y-4">
        <h3 className="font-display text-base font-bold text-slate-900">
          Investment Ledger Reports ({ledgers.length})
        </h3>

        {ledgers.length === 0 ? (
          <div className="surface-card rounded-2xl p-6 text-sm text-slate-600">
            No ledger uploaded yet. Go back to Upload or load the sample case.
          </div>
        ) : (
          ledgers.map((ledger, lIdx) => {
            const expanded = Boolean(expandedLedgers[ledger.id]);
            return (
              <div
                key={ledger.id}
                className="surface-card rounded-2xl overflow-hidden"
              >
                <div className="p-5 border-b border-slate-200/80 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3.5 items-end">
                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 mb-1">
                      Account No (Text)
                    </label>
                    <input
                      type="text"
                      value={ledger.accountNo}
                      onChange={(e) =>
                        onUpdateLedger(lIdx, { ...ledger, accountNo: e.target.value })
                      }
                      className={`${textInputClass} font-mono`}
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">
                      A/C Name
                    </label>
                    <input
                      type="text"
                      value={ledger.accountName}
                      onChange={(e) =>
                        onUpdateLedger(lIdx, { ...ledger, accountName: e.target.value })
                      }
                      className={textInputClass}
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">
                      Opening Date
                    </label>
                    <input
                      type="date"
                      value={ledger.dateOfOpening}
                      onChange={(e) =>
                        onUpdateLedger(lIdx, { ...ledger, dateOfOpening: e.target.value })
                      }
                      className={textInputClass}
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">
                      To Date
                    </label>
                    <input
                      type="date"
                      value={ledger.toDate}
                      onChange={(e) => onUpdateLedger(lIdx, { ...ledger, toDate: e.target.value })}
                      className={textInputClass}
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">
                      B/F Principal
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      value={ledger.bfBalances.principal}
                      onChange={(e) =>
                        onUpdateLedger(lIdx, {
                          ...ledger,
                          bfBalances: {
                            ...ledger.bfBalances,
                            principal: Number(e.target.value) || 0,
                          },
                        })
                      }
                      className={numInputClass}
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">
                      Current Balance
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      value={ledger.currentBalance}
                      onChange={(e) =>
                        onUpdateLedger(lIdx, {
                          ...ledger,
                          currentBalance: Number(e.target.value) || 0,
                        })
                      }
                      className={numInputClass}
                    />
                  </div>
                </div>

                <div className="px-5 py-3 bg-slate-50/80 flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => toggleExpand(ledger.id)}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-800 hover:text-[#1d4ed8] cursor-pointer transition-colors"
                  >
                    {expanded ? (
                      <ChevronDown className="w-4 h-4" />
                    ) : (
                      <ChevronRight className="w-4 h-4" />
                    )}
                    Transactions ({ledger.transactions.length} rows)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (!expanded) toggleExpand(ledger.id);
                      addTxRow(lIdx);
                    }}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#1d4ed8] hover:text-[#0f2557] cursor-pointer transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add transaction
                  </button>
                </div>

                {expanded && (
                  <div className="overflow-x-auto max-h-96 border-t border-slate-200/80">
                    <table className="w-full text-xs border-collapse">
                      <thead className="bg-slate-50 sticky top-0 z-10 text-slate-600 border-b border-slate-200">
                        <tr>
                          <th className="px-2.5 py-2.5 text-left font-semibold">#</th>
                          <th className="px-2.5 py-2.5 text-left font-semibold">Date</th>
                          <th className="px-2.5 py-2.5 text-right font-semibold">Debit Princ.</th>
                          <th className="px-2.5 py-2.5 text-right font-semibold">Credit Princ.</th>
                          <th className="px-2.5 py-2.5 text-right font-semibold">Credit Profit</th>
                          <th className="px-2.5 py-2.5 text-right font-semibold">Credit Charge</th>
                          <th className="px-2.5 py-2.5 text-right font-semibold">Bal. Principal</th>
                          <th className="px-2.5 py-2.5 text-right font-semibold">Bal. Gestation</th>
                          <th className="px-2.5 py-2.5 text-center font-semibold">Del</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {ledger.transactions.map((tx, tIdx) => (
                          <tr key={tx.id} className="hover:bg-slate-50/90 transition-colors">
                            <td className="px-2.5 py-1.5 text-slate-500 tabular-nums">{tIdx + 1}</td>
                            <td className="px-2 py-1">
                              <input
                                type="date"
                                value={tx.date}
                                onChange={(e) => updateTx(lIdx, tIdx, { date: e.target.value })}
                                className={textInputClass}
                              />
                            </td>
                            <td className="px-2 py-1">
                              <input
                                type="number"
                                step="0.01"
                                value={tx.debitPrincipal}
                                onChange={(e) =>
                                  updateTx(lIdx, tIdx, {
                                    debitPrincipal: Number(e.target.value) || 0,
                                  })
                                }
                                className={numInputClass}
                              />
                            </td>
                            <td className="px-2 py-1">
                              <input
                                type="number"
                                step="0.01"
                                value={tx.creditPrincipal}
                                onChange={(e) =>
                                  updateTx(lIdx, tIdx, {
                                    creditPrincipal: Number(e.target.value) || 0,
                                  })
                                }
                                className={numInputClass}
                              />
                            </td>
                            <td className="px-2 py-1">
                              <input
                                type="number"
                                step="0.01"
                                value={tx.creditProfit}
                                onChange={(e) =>
                                  updateTx(lIdx, tIdx, {
                                    creditProfit: Number(e.target.value) || 0,
                                  })
                                }
                                className={numInputClass}
                              />
                            </td>
                            <td className="px-2 py-1">
                              <input
                                type="number"
                                step="0.01"
                                value={tx.creditCharge}
                                onChange={(e) =>
                                  updateTx(lIdx, tIdx, {
                                    creditCharge: Number(e.target.value) || 0,
                                  })
                                }
                                className={numInputClass}
                              />
                            </td>
                            <td className="px-2 py-1">
                              <input
                                type="number"
                                step="0.01"
                                value={tx.balancePrincipal}
                                onChange={(e) =>
                                  updateTx(lIdx, tIdx, {
                                    balancePrincipal: Number(e.target.value) || 0,
                                  })
                                }
                                className={numInputClass}
                              />
                            </td>
                            <td className="px-2 py-1">
                              <input
                                type="number"
                                step="0.01"
                                value={tx.balanceGestation}
                                onChange={(e) =>
                                  updateTx(lIdx, tIdx, {
                                    balanceGestation: Number(e.target.value) || 0,
                                  })
                                }
                                className={numInputClass}
                              />
                            </td>
                            <td className="px-2 py-1 text-center">
                              <button
                                type="button"
                                onClick={() => deleteTxRow(lIdx, tIdx)}
                                className="text-slate-400 hover:text-rose-600 p-1 rounded-md hover:bg-rose-50 cursor-pointer transition-colors"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Customer Outstanding Report */}
      {outstanding && (
        <div className="surface-card rounded-2xl overflow-hidden">
          <div className="p-5 border-b border-slate-200/80 flex flex-wrap items-end justify-between gap-4">
            <div>
              <h3 className="font-display text-base font-bold text-slate-900">
                Customer Outstanding Report
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Edit account balances or Grand Total values directly if needed.
              </p>
            </div>
            <div className="flex gap-3">
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">CIS ID</label>
                <input
                  type="text"
                  value={outstanding.cisId}
                  onChange={(e) =>
                    onUpdateOutstanding({ ...outstanding, cisId: e.target.value })
                  }
                  className={textInputClass}
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">
                  Customer Name
                </label>
                <input
                  type="text"
                  value={outstanding.customerName}
                  onChange={(e) =>
                    onUpdateOutstanding({ ...outstanding, customerName: e.target.value })
                  }
                  className={textInputClass}
                />
              </div>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="px-2.5 py-2.5 text-left font-semibold">Account No</th>
                  <th className="px-2.5 py-2.5 text-left font-semibold">CL Status</th>
                  <th className="px-2.5 py-2.5 text-left font-semibold">Expire Date</th>
                  <th className="px-2.5 py-2.5 text-right font-semibold">Princ Out</th>
                  <th className="px-2.5 py-2.5 text-right font-semibold">Profit Out</th>
                  <th className="px-2.5 py-2.5 text-right font-semibold">Comp.</th>
                  <th className="px-2.5 py-2.5 text-right font-semibold">Unapplied Pro</th>
                  <th className="px-2.5 py-2.5 text-right font-semibold">Charge</th>
                  <th className="px-2.5 py-2.5 text-right font-semibold">Rebate</th>
                  <th className="px-2.5 py-2.5 text-right font-semibold">NET Out</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {outstanding.accounts.map((acc, idx) => {
                  const updateRow = (patch: Partial<typeof acc>) => {
                    const nextAccs = outstanding.accounts.map((a, i) =>
                      i === idx ? { ...a, ...patch } : a
                    );
                    const nextGT = nextAccs.reduce(
                      (g, r) => ({
                        disburse: g.disburse + r.disburse,
                        princOut: g.princOut + r.princOut,
                        profitOut: g.profitOut + r.profitOut,
                        compensation: g.compensation + r.compensation,
                        unappliedPro: g.unappliedPro + r.unappliedPro,
                        charge: g.charge + r.charge,
                        rebate: g.rebate + r.rebate,
                        netOut: g.netOut + r.netOut,
                      }),
                      {
                        disburse: 0,
                        princOut: 0,
                        profitOut: 0,
                        compensation: 0,
                        unappliedPro: 0,
                        charge: 0,
                        rebate: 0,
                        netOut: 0,
                      }
                    );
                    onUpdateOutstanding({
                      ...outstanding,
                      accounts: nextAccs,
                      grandTotal: nextGT,
                    });
                  };

                  return (
                    <tr key={acc.id}>
                      <td className="px-2 py-1.5">
                        <input
                          type="text"
                          value={acc.accountNo}
                          onChange={(e) => updateRow({ accountNo: e.target.value })}
                          className={`${textInputClass} font-mono`}
                        />
                      </td>
                      <td className="px-2 py-1.5 w-20">
                        <input
                          type="text"
                          value={acc.status}
                          onChange={(e) => updateRow({ status: e.target.value })}
                          className={textInputClass}
                        />
                      </td>
                      <td className="px-2 py-1.5">
                        <input
                          type="date"
                          value={acc.expireDate}
                          onChange={(e) => updateRow({ expireDate: e.target.value })}
                          className={textInputClass}
                        />
                      </td>
                      <td className="px-2 py-1.5">
                        <input
                          type="number"
                          step="0.01"
                          value={acc.princOut}
                          onChange={(e) => updateRow({ princOut: Number(e.target.value) || 0 })}
                          className={numInputClass}
                        />
                      </td>
                      <td className="px-2 py-1.5">
                        <input
                          type="number"
                          step="0.01"
                          value={acc.profitOut}
                          onChange={(e) => updateRow({ profitOut: Number(e.target.value) || 0 })}
                          className={numInputClass}
                        />
                      </td>
                      <td className="px-2 py-1.5">
                        <input
                          type="number"
                          step="0.01"
                          value={acc.compensation}
                          onChange={(e) =>
                            updateRow({ compensation: Number(e.target.value) || 0 })
                          }
                          className={numInputClass}
                        />
                      </td>
                      <td className="px-2 py-1.5">
                        <input
                          type="number"
                          step="0.01"
                          value={acc.unappliedPro}
                          onChange={(e) =>
                            updateRow({ unappliedPro: Number(e.target.value) || 0 })
                          }
                          className={numInputClass}
                        />
                      </td>
                      <td className="px-2 py-1.5">
                        <input
                          type="number"
                          step="0.01"
                          value={acc.charge}
                          onChange={(e) => updateRow({ charge: Number(e.target.value) || 0 })}
                          className={numInputClass}
                        />
                      </td>
                      <td className="px-2 py-1.5">
                        <input
                          type="number"
                          step="0.01"
                          value={acc.rebate}
                          onChange={(e) => updateRow({ rebate: Number(e.target.value) || 0 })}
                          className={numInputClass}
                        />
                      </td>
                      <td className="px-2 py-1.5">
                        <input
                          type="number"
                          step="0.01"
                          value={acc.netOut}
                          onChange={(e) => updateRow({ netOut: Number(e.target.value) || 0 })}
                          className={numInputClass}
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Party Performance Report */}
      {partyPerformance && (
        <div className="surface-card rounded-2xl p-5 space-y-5">
          <div>
            <h3 className="font-display text-base font-bold text-slate-900">
              Party Performance Report
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Fields highlighted in amber had low layout confidence and should be verified.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            <div>
              <label className="block text-[11px] font-medium text-slate-500 mb-1">
                Branch Name (used in outputs)
              </label>
              <input
                type="text"
                value={partyPerformance.branchName}
                onChange={(e) =>
                  onUpdatePartyPerformance({ ...partyPerformance, branchName: e.target.value })
                }
                className={`${textInputClass} ${
                  isUncertain('branchName') ? 'border-amber-400 bg-amber-50/60' : ''
                }`}
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-500 mb-1">
                Customer Name
              </label>
              <input
                type="text"
                value={partyPerformance.customerName}
                onChange={(e) =>
                  onUpdatePartyPerformance({ ...partyPerformance, customerName: e.target.value })
                }
                className={`${textInputClass} ${
                  isUncertain('customerName') ? 'border-amber-400 bg-amber-50/60' : ''
                }`}
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-500 mb-1">
                Product Name
              </label>
              <input
                type="text"
                value={partyPerformance.productName}
                onChange={(e) =>
                  onUpdatePartyPerformance({ ...partyPerformance, productName: e.target.value })
                }
                className={textInputClass}
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-500 mb-1">
                Sanction Amount
              </label>
              <input
                type="number"
                step="0.01"
                value={partyPerformance.sanctionAmount}
                onChange={(e) =>
                  onUpdatePartyPerformance({
                    ...partyPerformance,
                    sanctionAmount: Number(e.target.value) || 0,
                  })
                }
                className={`${numInputClass} ${
                  isUncertain('sanctionAmount') ? 'border-amber-400 bg-amber-50/60' : ''
                }`}
              />
            </div>
          </div>

          <div
            className={`grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3 p-4 rounded-xl border ${
              isUncertain('customerTotal')
                ? 'border-amber-300 bg-amber-50/60'
                : 'border-slate-200/80 bg-slate-50/70'
            }`}
          >
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                Disb. Principal
              </label>
              <input
                type="number"
                step="0.01"
                value={partyPerformance.customerTotal.principal.disbursement}
                onChange={(e) =>
                  onUpdatePartyPerformance({
                    ...partyPerformance,
                    customerTotal: {
                      ...partyPerformance.customerTotal,
                      principal: {
                        ...partyPerformance.customerTotal.principal,
                        disbursement: Number(e.target.value) || 0,
                      },
                    },
                  })
                }
                className={numInputClass}
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                Rec. Principal
              </label>
              <input
                type="number"
                step="0.01"
                value={partyPerformance.customerTotal.principal.recovery}
                onChange={(e) =>
                  onUpdatePartyPerformance({
                    ...partyPerformance,
                    customerTotal: {
                      ...partyPerformance.customerTotal,
                      principal: {
                        ...partyPerformance.customerTotal.principal,
                        recovery: Number(e.target.value) || 0,
                      },
                    },
                  })
                }
                className={numInputClass}
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                Rec. Profit
              </label>
              <input
                type="number"
                step="0.01"
                value={partyPerformance.customerTotal.profit.recovery}
                onChange={(e) =>
                  onUpdatePartyPerformance({
                    ...partyPerformance,
                    customerTotal: {
                      ...partyPerformance.customerTotal,
                      profit: {
                        ...partyPerformance.customerTotal.profit,
                        recovery: Number(e.target.value) || 0,
                      },
                    },
                  })
                }
                className={numInputClass}
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                Rec. Others
              </label>
              <input
                type="number"
                step="0.01"
                value={partyPerformance.customerTotal.others.recovery}
                onChange={(e) =>
                  onUpdatePartyPerformance({
                    ...partyPerformance,
                    customerTotal: {
                      ...partyPerformance.customerTotal,
                      others: {
                        ...partyPerformance.customerTotal.others,
                        recovery: Number(e.target.value) || 0,
                      },
                    },
                  })
                }
                className={numInputClass}
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                Rec. Compensation
              </label>
              <input
                type="number"
                step="0.01"
                value={partyPerformance.customerTotal.compensation.recovery}
                onChange={(e) =>
                  onUpdatePartyPerformance({
                    ...partyPerformance,
                    customerTotal: {
                      ...partyPerformance.customerTotal,
                      compensation: {
                        ...partyPerformance.customerTotal.compensation,
                        recovery: Number(e.target.value) || 0,
                      },
                    },
                  })
                }
                className={numInputClass}
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                Total Recovery
              </label>
              <input
                type="number"
                step="0.01"
                value={partyPerformance.customerTotal.total.recovery}
                onChange={(e) =>
                  onUpdatePartyPerformance({
                    ...partyPerformance,
                    customerTotal: {
                      ...partyPerformance.customerTotal,
                      total: {
                        ...partyPerformance.customerTotal.total,
                        recovery: Number(e.target.value) || 0,
                      },
                    },
                  })
                }
                className={numInputClass}
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                Out. Principal
              </label>
              <input
                type="number"
                step="0.01"
                value={partyPerformance.customerTotal.principal.outstanding}
                onChange={(e) =>
                  onUpdatePartyPerformance({
                    ...partyPerformance,
                    customerTotal: {
                      ...partyPerformance.customerTotal,
                      principal: {
                        ...partyPerformance.customerTotal.principal,
                        outstanding: Number(e.target.value) || 0,
                      },
                    },
                  })
                }
                className={numInputClass}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
