import React, { useEffect, useMemo, useState } from 'react';
import { Archive, Check } from 'lucide-react';
import { saveAs } from 'file-saver';
import { loadSavedSettings, saveSettings } from './data/defaults';
import { loadSampleCaseBundle, SAMPLE_AS_ON_DATE } from './data/sampleCase';
import { calculateCof } from './engine/cof';
import { calculateSettlement } from './engine/settlement';
import { validateAll } from './engine/validation';
import { buildAllExportsZip } from './exporters/zip';
import { buildCofSheet } from './layout/cofSheet';
import { buildSettlementSheet } from './layout/settlementSheet';
import {
  AppSettings,
  LedgerReport,
  OutstandingReport,
  PartyPerformanceReport,
} from './types';
import { getTodayISO } from './utils/date';
import { OutputsStep } from './ui/OutputsStep';
import { ReviewStep } from './ui/ReviewStep';
import { SelfTestModal } from './ui/SelfTestModal';
import { SettingsStep } from './ui/SettingsStep';
import { UploadStep } from './ui/UploadStep';
import { WelcomeScreen } from './ui/WelcomeScreen';

type WorkflowStep = 1 | 2 | 3 | 4;

const STEPS: Array<{ id: WorkflowStep; label: string }> = [
  { id: 1, label: 'Upload' },
  { id: 2, label: 'Review' },
  { id: 3, label: 'Settings' },
  { id: 4, label: 'Outputs' },
];

export default function App() {
  const [screen, setScreen] = useState<'welcome' | 'workflow'>('welcome');
  const [step, setStep] = useState<WorkflowStep>(1);
  const [showSelfTest, setShowSelfTest] = useState(false);

  const [ledgers, setLedgers] = useState<LedgerReport[]>([]);
  const [outstanding, setOutstanding] = useState<OutstandingReport | null>(null);
  const [partyPerformance, setPartyPerformance] = useState<PartyPerformanceReport | null>(null);

  const [settings, setSettings] = useState<AppSettings>(() => loadSavedSettings());
  const [loadingSample, setLoadingSample] = useState(false);
  const [sampleError, setSampleError] = useState<string | null>(null);
  const [zipBusy, setZipBusy] = useState(false);

  // Persist settings safely
  useEffect(() => {
    saveSettings(settings);
  }, [settings]);

  // Re-read today's date from local device clock when tab regains focus (if not manually edited)
  useEffect(() => {
    const syncToday = () => {
      setSettings((prev) => {
        if (prev.masterDateEdited) return prev;
        const today = getTodayISO();
        if (prev.masterDate === today) return prev;
        return {
          ...prev,
          masterDate: today,
          provisionalYear: Number(today.slice(0, 4)) - 1,
        };
      });
    };
    window.addEventListener('focus', syncToday);
    return () => window.removeEventListener('focus', syncToday);
  }, []);

  const handleLoadSample = async () => {
    setLoadingSample(true);
    setSampleError(null);
    try {
      const bundle = await loadSampleCaseBundle();
      setLedgers(bundle.ledgers);
      setOutstanding(bundle.outstanding);
      setPartyPerformance(bundle.partyPerformance);
      // Set as-on date to sample report date 18/11/2026 so golden test figures appear immediately
      setSettings((prev) => ({
        ...prev,
        masterDate: SAMPLE_AS_ON_DATE,
        masterDateEdited: true,
        cofDateOverride: null,
        settlementDateOverride: null,
        provisionalYear: 2025,
      }));
      setScreen('workflow');
      setStep(4);
    } catch (err) {
      setSampleError(err instanceof Error ? err.message : 'Failed to load sample PDFs.');
    } finally {
      setLoadingSample(false);
    }
  };

  const cofDate = settings.cofDateOverride ?? settings.masterDate;
  const settlementDate = settings.settlementDateOverride ?? settings.masterDate;

  const detectedCustomerName =
    outstanding?.customerName ||
    partyPerformance?.customerName ||
    ledgers[0]?.accountName ||
    '';
  const detectedBranchName = partyPerformance?.branchName || '';
  const detectedClStatus = outstanding?.accounts[0]?.status || '';

  const effectiveCustomerName = settings.customerNameOverride ?? detectedCustomerName;
  const effectiveBranchName = settings.branchNameOverride ?? detectedBranchName;
  const effectiveClStatus = settings.clStatusOverride ?? detectedClStatus;

  const cofResult = useMemo(
    () => calculateCof(ledgers, settings.rates, cofDate, partyPerformance),
    [ledgers, settings.rates, cofDate, partyPerformance]
  );

  const settlementResult = useMemo(
    () =>
      calculateSettlement(
        ledgers,
        outstanding,
        partyPerformance,
        cofResult,
        settings,
        settlementDate
      ),
    [ledgers, outstanding, partyPerformance, cofResult, settings, settlementDate]
  );

  const validations = useMemo(
    () =>
      validateAll(
        ledgers,
        outstanding,
        partyPerformance,
        cofResult,
        cofDate,
        settlementDate
      ),
    [ledgers, outstanding, partyPerformance, cofResult, cofDate, settlementDate]
  );

  const cofSheet = useMemo(
    () =>
      buildCofSheet(
        cofResult,
        settings,
        effectiveCustomerName,
        effectiveClStatus,
        effectiveBranchName,
        cofDate
      ),
    [
      cofResult,
      settings,
      effectiveCustomerName,
      effectiveClStatus,
      effectiveBranchName,
      cofDate,
    ]
  );

  const settlementSheet = useMemo(
    () =>
      buildSettlementSheet(
        settlementResult,
        settings,
        effectiveCustomerName,
        effectiveBranchName,
        settlementDate
      ),
    [settlementResult, settings, effectiveCustomerName, effectiveBranchName, settlementDate]
  );

  const hasBlockingErrors = validations.some((v) => v.severity === 'error');

  const handleHeaderDownloadZip = async () => {
    if (hasBlockingErrors || zipBusy) return;
    setZipBusy(true);
    try {
      const blob = await buildAllExportsZip(cofSheet, settlementSheet);
      saveAs(blob, 'Cost_of_Fund_and_Settlement_Summary.zip');
    } finally {
      setZipBusy(false);
    }
  };

  if (screen === 'welcome') {
    return (
      <>
        <WelcomeScreen
          onStart={() => {
            setScreen('workflow');
            setStep(1);
          }}
          onLoadSample={handleLoadSample}
          onOpenSelfTest={() => setShowSelfTest(true)}
          loadingSample={loadingSample}
          sampleError={sampleError}
        />
        {showSelfTest && <SelfTestModal onClose={() => setShowSelfTest(false)} />}
      </>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col justify-between">
      {/* Top Bar (3-zone contract) */}
      <header className="border-b border-slate-200 bg-white sticky top-0 z-30">
        <div className="max-w-6xl mx-auto px-6 py-3.5 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => setScreen('welcome')}
            className="text-base font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 cursor-pointer"
          >
            Cost of Fund by Tuhin
          </button>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium">
            {STEPS.map((s) => {
              const active = step === s.id;
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setStep(s.id)}
                  className={`inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors pb-0.5 border-b-2 ${
                    active
                      ? 'text-emerald-900 border-emerald-900 font-semibold'
                      : 'text-slate-600 border-transparent hover:text-slate-900'
                  }`}
                >
                  <span className="font-mono text-xs">{s.id}.</span>
                  <span>{s.label}</span>
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => setScreen('welcome')}
              className="text-slate-500 hover:text-slate-900 whitespace-nowrap shrink-0 cursor-pointer"
            >
              About
            </button>
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              disabled={hasBlockingErrors || zipBusy}
              onClick={handleHeaderDownloadZip}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-900 hover:bg-emerald-950 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <Archive className="w-3.5 h-3.5" />
              {zipBusy ? 'Preparing...' : 'Download all (ZIP)'}
            </button>
          </div>
        </div>

        {/* Mobile stepper */}
        <div className="md:hidden border-t border-slate-200 px-4 py-2 flex items-center justify-between gap-2 overflow-x-auto">
          {STEPS.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => setStep(s.id)}
              className={`px-3 py-1 text-xs font-medium rounded-md whitespace-nowrap ${
                step === s.id
                  ? 'bg-emerald-900 text-white'
                  : 'text-slate-600 bg-slate-100'
              }`}
            >
              {s.id}. {s.label}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setScreen('welcome')}
            className="px-2.5 py-1 text-xs font-medium text-slate-600 whitespace-nowrap"
          >
            About
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-6 py-8">
        {/* Stepper progress strip */}
        <div className="mb-6 flex items-center gap-2 text-xs text-slate-500">
          {STEPS.map((s, i) => {
            const done = step > s.id;
            const current = step === s.id;
            return (
              <React.Fragment key={s.id}>
                <button
                  type="button"
                  onClick={() => setStep(s.id)}
                  className={`inline-flex items-center gap-1.5 cursor-pointer ${
                    current
                      ? 'font-bold text-emerald-900'
                      : done
                        ? 'font-medium text-slate-700'
                        : 'text-slate-400'
                  }`}
                >
                  {done ? (
                    <Check className="w-3.5 h-3.5 text-emerald-700" />
                  ) : (
                    <span className="font-mono">{s.id}.</span>
                  )}
                  <span>{s.label}</span>
                </button>
                {i < STEPS.length - 1 && <span className="text-slate-300">/</span>}
              </React.Fragment>
            );
          })}
        </div>

        {step === 1 && (
          <UploadStep
            ledgers={ledgers}
            outstanding={outstanding}
            partyPerformance={partyPerformance}
            onSetLedgers={setLedgers}
            onSetOutstanding={setOutstanding}
            onSetPartyPerformance={setPartyPerformance}
            onLoadSample={handleLoadSample}
            loadingSample={loadingSample}
            onContinue={() => setStep(2)}
          />
        )}

        {step === 2 && (
          <ReviewStep
            ledgers={ledgers}
            outstanding={outstanding}
            partyPerformance={partyPerformance}
            validations={validations}
            onUpdateLedger={(idx, updated) =>
              setLedgers((prev) => prev.map((l, i) => (i === idx ? updated : l)))
            }
            onUpdateOutstanding={setOutstanding}
            onUpdatePartyPerformance={setPartyPerformance}
            onContinue={() => setStep(3)}
          />
        )}

        {step === 3 && (
          <SettingsStep
            settings={settings}
            missingRateYears={cofResult.missingRateYears}
            detectedCustomerName={detectedCustomerName}
            detectedBranchName={detectedBranchName}
            detectedClStatus={detectedClStatus}
            onChange={setSettings}
            onContinue={() => setStep(4)}
          />
        )}

        {step === 4 && (
          <OutputsStep
            cofSheet={cofSheet}
            settlementSheet={settlementSheet}
            cofResult={cofResult}
            settlementResult={settlementResult}
            validations={validations}
            customerName={effectiveCustomerName}
            branchName={effectiveBranchName}
          />
        )}
      </main>

      {/* Slim Footer */}
      <footer className="border-t border-slate-200 bg-white">
        <div className="max-w-6xl mx-auto px-6 py-3 text-xs text-slate-500 flex items-center justify-between">
          <span>Developed by Mohammad Towhidul Akbar Tuhin</span>
          <button
            type="button"
            onClick={() => setShowSelfTest(true)}
            className="hover:text-slate-800 cursor-pointer"
          >
            Run self-test
          </button>
        </div>
      </footer>

      {showSelfTest && <SelfTestModal onClose={() => setShowSelfTest(false)} />}
    </div>
  );
}
