import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Archive, Check, Lock, LogIn, LogOut, ShieldCheck } from 'lucide-react';
import { saveAs } from 'file-saver';
import { loadSavedSettings, saveSettings } from './data/defaults';
import { loadSampleCaseBundle, SAMPLE_AS_ON_DATE } from './data/sampleCase';
import { calculateCof } from './engine/cof';
import { calculateSettlement } from './engine/settlement';
import { validateAll } from './engine/validation';
import { buildAllExportsZip } from './exporters/zip';
import { useAuth } from './firebase/authContext';
import { buildCofSheet } from './layout/cofSheet';
import { buildSettlementSheet } from './layout/settlementSheet';
import {
  AppSettings,
  LedgerReport,
  OutstandingReport,
  PartyPerformanceReport,
} from './types';
import { getTodayISO } from './utils/date';
import { AccessGateView } from './ui/AccessGateView';
import { AdminLoginModal } from './ui/AdminLoginModal';
import { AdminPanel } from './ui/AdminPanel';
import { OutputsStep } from './ui/OutputsStep';
import { ReviewStep } from './ui/ReviewStep';
import { SelfTestModal } from './ui/SelfTestModal';
import { SettingsStep } from './ui/SettingsStep';
import { SignInModal, SignInModalTab } from './ui/SignInModal';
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
  const {
    authReady,
    firebaseUser,
    isSignedIn,
    profile,
    isSuperAdmin,
    canAccessWorkspace,
    allUsers,
    signOutUser,
  } = useAuth();

  const [screen, setScreen] = useState<'welcome' | 'workflow' | 'admin'>('welcome');
  const [step, setStep] = useState<WorkflowStep>(1);
  const [showSelfTest, setShowSelfTest] = useState(false);
  const [showAdminLogin, setShowAdminLogin] = useState(false);
  const [signInModalTab, setSignInModalTab] = useState<SignInModalTab | null>(null);
  const wasAuthorizedRef = useRef(false);

  const [ledgers, setLedgers] = useState<LedgerReport[]>([]);
  const [outstanding, setOutstanding] = useState<OutstandingReport | null>(null);
  const [partyPerformance, setPartyPerformance] = useState<PartyPerformanceReport | null>(null);

  const [settings, setSettings] = useState<AppSettings>(() => loadSavedSettings());
  const [loadingSample, setLoadingSample] = useState(false);
  const [sampleError, setSampleError] = useState<string | null>(null);
  const [zipBusy, setZipBusy] = useState(false);

  const pendingCount = useMemo(
    () => allUsers.filter((u) => u.role !== 'super_admin' && u.status === 'pending').length,
    [allUsers]
  );

  // Redirect newly authorized users to their permitted dashboard
  useEffect(() => {
    const prev = wasAuthorizedRef.current;
    wasAuthorizedRef.current = canAccessWorkspace;

    if (!prev && canAccessWorkspace) {
      setSignInModalTab(null);
      setShowAdminLogin(false);
      setScreen((curr) => (curr === 'welcome' ? (isSuperAdmin ? 'admin' : 'workflow') : curr));
    }
  }, [canAccessWorkspace, isSuperAdmin]);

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
    if (!canAccessWorkspace) {
      setSampleError('Access approval is required before loading workspace data.');
      setScreen('workflow');
      return;
    }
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
    if (!canAccessWorkspace || hasBlockingErrors || zipBusy) return;
    setZipBusy(true);
    try {
      const blob = await buildAllExportsZip(cofSheet, settlementSheet);
      saveAs(blob, 'Cost_of_Fund_and_Settlement_Summary.zip');
    } finally {
      setZipBusy(false);
    }
  };

  const adminModal = showAdminLogin && (
    <AdminLoginModal
      onClose={() => setShowAdminLogin(false)}
      onSuccess={() => {
        setShowAdminLogin(false);
        setScreen('admin');
      }}
    />
  );

  const signInModal = signInModalTab && (
    <SignInModal
      initialTab={signInModalTab}
      onClose={() => setSignInModalTab(null)}
      onAuthorized={(role) => {
        setSignInModalTab(null);
        setScreen(role === 'super_admin' ? 'admin' : 'workflow');
      }}
    />
  );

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
          onOpenAdmin={() => setScreen('admin')}
          onOpenAdminLogin={() => setShowAdminLogin(true)}
          onOpenSignIn={(initialTab = 'signin') => setSignInModalTab(initialTab)}
          loadingSample={loadingSample}
          sampleError={sampleError}
        />
        {showSelfTest && <SelfTestModal onClose={() => setShowSelfTest(false)} />}
        {adminModal}
        {signInModal}
      </>
    );
  }

  return (
    <div className="app-backdrop text-blue-950 flex flex-col justify-between">
      {/* Top Bar (3-zone contract) */}
      <header className="border-b border-blue-200/80 glass-panel-strong sticky top-0 z-30">
        <div className="max-w-6xl mx-auto px-6 py-3.5 flex items-center justify-between gap-6">
          <button
            type="button"
            onClick={() => setScreen('welcome')}
            className="text-base font-bold tracking-tight text-blue-950 hover:text-purple-800 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
          >
            Cost of Fund by Tuhin
          </button>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium">
            {screen === 'workflow' &&
              canAccessWorkspace &&
              STEPS.map((s) => {
                const active = step === s.id;
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setStep(s.id)}
                    className={`inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors pb-0.5 border-b-2 ${
                      active
                        ? 'text-purple-800 border-purple-700 font-semibold'
                        : 'text-blue-900/75 border-transparent hover:text-blue-950'
                    }`}
                  >
                    <span className="font-mono text-xs">{s.id}.</span>
                    <span>{s.label}</span>
                  </button>
                );
              })}

            {screen === 'admin' && canAccessWorkspace && (
              <button
                type="button"
                onClick={() => setScreen('workflow')}
                className="text-blue-900/80 hover:text-purple-800 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
              >
                Workspace
              </button>
            )}

            {isSuperAdmin && (
              <button
                type="button"
                onClick={() => setScreen('admin')}
                className={`inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors pb-0.5 border-b-2 ${
                  screen === 'admin'
                    ? 'text-purple-800 border-purple-700 font-semibold'
                    : 'text-purple-800/80 border-transparent hover:text-purple-950'
                }`}
              >
                <ShieldCheck className="w-4 h-4" />
                <span>Admin Panel</span>
                {pendingCount > 0 && (
                  <span className="ml-0.5 px-1.5 py-0.5 text-[10px] font-bold rounded bg-red-600 text-white">
                    {pendingCount}
                  </span>
                )}
              </button>
            )}

            <button
              type="button"
              onClick={() => setScreen('welcome')}
              className="text-blue-800/70 hover:text-blue-950 whitespace-nowrap shrink-0 cursor-pointer"
            >
              About
            </button>
          </nav>

          <div className="flex items-center gap-2.5 shrink-0">
            {screen === 'workflow' && canAccessWorkspace && (
              <button
                type="button"
                disabled={hasBlockingErrors || zipBusy}
                onClick={handleHeaderDownloadZip}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-gradient-to-r from-blue-800 to-purple-800 hover:from-blue-900 hover:to-purple-900 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed shadow-sm"
              >
                <Archive className="w-3.5 h-3.5" />
                {zipBusy ? 'Preparing...' : 'Download all (ZIP)'}
              </button>
            )}

            {isSignedIn ? (
              <div className="flex items-center gap-2">
                <span className="hidden lg:inline-block text-xs font-medium text-blue-900/80 max-w-[160px] truncate">
                  {profile?.displayName ||
                    firebaseUser?.displayName ||
                    profile?.email ||
                    firebaseUser?.email}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    void signOutUser();
                    setScreen('welcome');
                  }}
                  title="Sign out"
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-red-700 bg-white border border-red-200 hover:bg-red-50 rounded-lg cursor-pointer transition-colors"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Sign Out</span>
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setSignInModalTab('signin')}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-gradient-to-r from-blue-700 to-purple-700 hover:from-blue-800 hover:to-purple-800 rounded-lg shadow-xs cursor-pointer transition-colors whitespace-nowrap"
              >
                <LogIn className="w-3.5 h-3.5" />
                Sign in
              </button>
            )}
          </div>
        </div>

        {/* Mobile navigation */}
        <div className="md:hidden border-t border-blue-200/80 px-4 py-2 flex items-center justify-between gap-2 overflow-x-auto">
          {screen === 'workflow' &&
            canAccessWorkspace &&
            STEPS.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => setStep(s.id)}
                className={`px-3 py-1 text-xs font-medium rounded-md whitespace-nowrap ${
                  step === s.id
                    ? 'bg-purple-800 text-white'
                    : 'text-blue-900 bg-white/80 border border-blue-200'
                }`}
              >
                {s.id}. {s.label}
              </button>
            ))}

          {isSuperAdmin && (
            <button
              type="button"
              onClick={() => setScreen(screen === 'admin' ? 'workflow' : 'admin')}
              className={`px-3 py-1 text-xs font-semibold rounded-md whitespace-nowrap ${
                screen === 'admin'
                  ? 'bg-purple-800 text-white'
                  : 'text-purple-800 bg-purple-50 border border-purple-200'
              }`}
            >
              {screen === 'admin'
                ? 'Workspace'
                : `Admin${pendingCount > 0 ? ` (${pendingCount})` : ''}`}
            </button>
          )}

          <button
            type="button"
            onClick={() => setScreen('welcome')}
            className="px-2.5 py-1 text-xs font-medium text-blue-900 whitespace-nowrap"
          >
            About
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-6 py-8">
        {screen === 'admin' ? (
          <AdminPanel />
        ) : !authReady ? (
          <div className="max-w-lg mx-auto glass-panel-strong rounded-2xl border border-blue-200 p-8 text-center text-sm font-medium text-blue-900">
            Verifying authentication and authorization status...
          </div>
        ) : !canAccessWorkspace ? (
          <AccessGateView />
        ) : (
          <>
            {/* Stepper progress strip */}
            <div className="mb-6 flex items-center gap-2 text-xs text-blue-900/70 glass-panel px-4 py-2.5 rounded-xl border border-blue-200/80 w-fit">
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
                          ? 'font-bold text-purple-800'
                          : done
                            ? 'font-medium text-blue-900'
                            : 'text-blue-700/60'
                      }`}
                    >
                      {done ? (
                        <Check className="w-3.5 h-3.5 text-blue-700" />
                      ) : (
                        <span className="font-mono">{s.id}.</span>
                      )}
                      <span>{s.label}</span>
                    </button>
                    {i < STEPS.length - 1 && <span className="text-blue-300">/</span>}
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
          </>
        )}
      </main>

      {/* Slim Footer */}
      <footer className="border-t border-blue-200/80 glass-panel-strong">
        <div className="max-w-6xl mx-auto px-6 py-3 text-xs text-blue-900/75 flex flex-wrap items-center justify-between gap-2">
          <span>Developed by Mohammad Towhidul Akbar Tuhin</span>
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => setShowSelfTest(true)}
              className="hover:text-purple-800 font-medium cursor-pointer"
            >
              Run self-test
            </button>
            {!isSuperAdmin && (
              <button
                type="button"
                onClick={() => setShowAdminLogin(true)}
                className="inline-flex items-center gap-1 hover:text-purple-800 font-medium cursor-pointer"
              >
                <Lock className="w-3 h-3" />
                Administrator
              </button>
            )}
          </div>
        </div>
      </footer>

      {showSelfTest && <SelfTestModal onClose={() => setShowSelfTest(false)} />}
      {adminModal}
      {signInModal}
    </div>
  );
}
