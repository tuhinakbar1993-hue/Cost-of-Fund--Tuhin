import { useRef, useState } from 'react';
import {
  ArrowRight,
  FileSpreadsheet,
  FlaskConical,
  FolderOpen,
  Layers,
  Lock,
  LogIn,
  LogOut,
  ShieldCheck,
  Zap,
} from 'lucide-react';
import { SUPER_ADMIN_NAME, useAuth } from '../firebase/authContext';
import { AccessGateView } from './AccessGateView';

interface WelcomeScreenProps {
  onStart: () => void;
  onLoadSample: () => Promise<void>;
  onOpenSelfTest: () => void;
  onOpenAdmin: () => void;
  onOpenAdminLogin: () => void;
  loadingSample: boolean;
  sampleError: string | null;
}

export function WelcomeScreen({
  onStart,
  onLoadSample,
  onOpenSelfTest,
  onOpenAdmin,
  onOpenAdminLogin,
  loadingSample,
  sampleError,
}: WelcomeScreenProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const accessSectionRef = useRef<HTMLDivElement>(null);

  const {
    authReady,
    firebaseUser,
    isSignedIn,
    profile,
    isSuperAdmin,
    canAccessWorkspace,
    authBusy,
    signOutUser,
  } = useAuth();

  const scrollToAccess = () => {
    accessSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  return (
    <div className="app-backdrop text-blue-950 flex flex-col justify-between">
      {/* Clean 3-Zone Top Bar */}
      <header className="border-b border-blue-200/80 glass-panel-strong sticky top-0 z-30">
        <div className="max-w-6xl mx-auto px-6 py-3.5 flex items-center justify-between gap-8">
          <span className="text-base font-bold tracking-tight text-blue-950 whitespace-nowrap shrink-0">
            Cost of Fund by Tuhin
          </span>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-blue-900/80">
            <a
              href="#overview"
              className="hover:text-purple-700 transition-colors whitespace-nowrap shrink-0"
            >
              Overview
            </a>
            <button
              type="button"
              onClick={canAccessWorkspace ? onStart : scrollToAccess}
              className="hover:text-purple-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Workspace
            </button>
            <button
              type="button"
              onClick={onOpenSelfTest}
              className="hover:text-purple-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Self-Test
            </button>
            {isSuperAdmin && (
              <button
                type="button"
                onClick={onOpenAdmin}
                className="text-purple-800 font-semibold hover:text-red-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Admin Panel
              </button>
            )}
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            {canAccessWorkspace ? (
              <button
                type="button"
                onClick={onStart}
                className="px-4 py-2 text-xs font-semibold text-white bg-gradient-to-r from-blue-700 to-purple-700 hover:from-blue-800 hover:to-purple-800 rounded-lg shadow-sm transition-all whitespace-nowrap shrink-0 cursor-pointer"
              >
                Open Workspace
              </button>
            ) : isSignedIn ? (
              <button
                type="button"
                onClick={scrollToAccess}
                className="px-4 py-2 text-xs font-semibold text-white bg-gradient-to-r from-purple-700 to-red-600 hover:from-purple-800 hover:to-red-700 rounded-lg shadow-sm transition-all whitespace-nowrap shrink-0 cursor-pointer"
              >
                Access Status
              </button>
            ) : (
              <button
                type="button"
                onClick={scrollToAccess}
                disabled={authBusy || !authReady}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-gradient-to-r from-blue-700 to-purple-700 hover:from-blue-800 hover:to-purple-800 rounded-lg shadow-sm transition-all whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
              >
                <LogIn className="w-3.5 h-3.5" />
                Sign in
              </button>
            )}
          </div>
        </div>
      </header>

      <main id="overview" className="flex-1 flex flex-col justify-center">
        <div className="max-w-6xl mx-auto w-full px-6 py-10 md:py-14 space-y-8">
          {/* Hero Showcase Panel */}
          <section className="glass-panel-strong border border-blue-200/90 rounded-2xl p-6 sm:p-10 lg:p-12 shadow-lg shadow-blue-950/5 grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
            {/* Left Column: Animated Application Identity & Actions */}
            <div className="lg:col-span-7 flex flex-col justify-between space-y-7">
              <div className="space-y-4">
                <p className="text-xs font-semibold tracking-wide text-purple-800 animate-fade-slide-up">
                  Special Asset Management Division · Sammilito Islami Bank PLC
                </p>

                <h1 className="text-4xl sm:text-5xl font-extrabold tracking-tight leading-[1.1] [text-wrap:balance] animate-fade-slide-up animate-delay-1 animate-title-gradient">
                  Cost of Fund by Tuhin
                </h1>

                <p className="text-base sm:text-lg text-blue-950/80 leading-relaxed max-w-2xl animate-fade-slide-up animate-delay-2">
                  Precision Cost of Fund schedules and Settlement Summary generation for SAMD —
                  engineered with parallel bulk document extraction, audited financial formulas,
                  exact bank print formatting, and role-enforced security.
                </p>
              </div>

              {/* Action Controls */}
              <div className="space-y-4 animate-fade-slide-up animate-delay-3">
                {canAccessWorkspace ? (
                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={onStart}
                      className="inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold text-white bg-gradient-to-r from-blue-700 via-purple-700 to-blue-800 hover:from-blue-800 hover:to-purple-800 rounded-xl shadow-md shadow-blue-900/15 transition-all duration-200 hover:-translate-y-0.5 cursor-pointer whitespace-nowrap"
                    >
                      Open Workspace
                      <ArrowRight className="w-4 h-4" />
                    </button>

                    <button
                      type="button"
                      onClick={onLoadSample}
                      disabled={loadingSample}
                      className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold text-blue-900 bg-white border border-blue-200 hover:border-purple-400 hover:bg-blue-50/70 rounded-xl transition-all duration-200 hover:-translate-y-0.5 cursor-pointer whitespace-nowrap disabled:opacity-60"
                    >
                      <FolderOpen className="w-4 h-4 text-purple-700" />
                      {loadingSample ? 'Loading sample...' : 'Load sample case'}
                    </button>

                    {isSuperAdmin && (
                      <button
                        type="button"
                        onClick={onOpenAdmin}
                        className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold text-purple-900 bg-purple-50 border border-purple-200 hover:bg-purple-100 rounded-xl transition-all duration-200 hover:-translate-y-0.5 cursor-pointer whitespace-nowrap"
                      >
                        <ShieldCheck className="w-4 h-4 text-purple-700" />
                        Admin Panel
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={onOpenSelfTest}
                      className="inline-flex items-center gap-2 px-4 py-3 text-sm font-medium text-blue-900/80 hover:text-red-700 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <FlaskConical className="w-4 h-4" />
                      Run self-test
                    </button>
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center gap-3">
                    {!isSignedIn ? (
                      <button
                        type="button"
                        onClick={scrollToAccess}
                        disabled={authBusy || !authReady}
                        className="inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold text-white bg-gradient-to-r from-blue-700 via-purple-700 to-blue-800 hover:from-blue-800 hover:to-purple-800 rounded-xl shadow-md shadow-blue-900/15 transition-all duration-200 hover:-translate-y-0.5 cursor-pointer whitespace-nowrap disabled:opacity-60"
                      >
                        <LogIn className="w-4 h-4" />
                        Sign In or Request Access
                        <ArrowRight className="w-4 h-4" />
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={scrollToAccess}
                        className="inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold text-white bg-gradient-to-r from-purple-700 to-red-600 hover:from-purple-800 hover:to-red-700 rounded-xl shadow-md transition-all duration-200 cursor-pointer whitespace-nowrap"
                      >
                        View Access Status
                        <ArrowRight className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                )}

                {sampleError && (
                  <p className="text-sm text-red-800 bg-red-50 border border-red-200 rounded-xl px-4 py-2.5">
                    {sampleError}
                  </p>
                )}

                {isSignedIn && (
                  <div className="pt-3 border-t border-blue-100 flex flex-wrap items-center justify-between gap-3 text-xs text-blue-900/75">
                    <span>
                      Signed in as{' '}
                      <strong className="text-blue-950">
                        {profile?.email || firebaseUser?.email}
                      </strong>
                      {' · '}
                      Role:{' '}
                      <strong className={isSuperAdmin ? 'text-purple-800' : 'text-blue-800'}>
                        {isSuperAdmin
                          ? 'Super Administrator'
                          : profile?.status
                            ? `User (${profile.status})`
                            : 'Registration Pending'}
                      </strong>
                    </span>
                    <button
                      type="button"
                      onClick={signOutUser}
                      className="inline-flex items-center gap-1 text-red-700 hover:text-red-800 font-semibold cursor-pointer"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      Sign out
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* Right Column: Prominent Rectangular Developer Photograph & Introduction */}
            <div className="lg:col-span-5 flex flex-col justify-between bg-gradient-to-br from-white via-blue-50/70 to-purple-50/70 border border-blue-200/90 rounded-2xl p-6 shadow-md shadow-blue-900/5 animate-fade-scale">
              <div className="flex flex-col sm:flex-row lg:flex-col items-center sm:items-start lg:items-center gap-6">
                {/* Strictly Rectangular Portrait Frame preserving natural proportions */}
                <div className="w-52 sm:w-44 lg:w-56 shrink-0 p-1.5 rounded-2xl bg-gradient-to-br from-blue-700 via-purple-700 to-red-600 shadow-lg shadow-purple-900/15 transition-transform duration-300 hover:-translate-y-1">
                  <div className="bg-white rounded-xl overflow-hidden border border-white">
                    {!imgFailed ? (
                      <img
                        src="/assets/aistudio/Tuhin_Pic_6c5894de.jpeg"
                        alt={SUPER_ADMIN_NAME}
                        referrerPolicy="no-referrer"
                        onError={() => setImgFailed(true)}
                        className="w-full aspect-[4/5] object-contain bg-white block"
                      />
                    ) : (
                      <div className="w-full aspect-[4/5] flex items-center justify-center bg-blue-50">
                        <span className="text-3xl font-bold text-blue-900 tracking-tight">MT</span>
                      </div>
                    )}
                  </div>
                </div>

                {/* Exact Developer Credentials */}
                <div className="text-center sm:text-left lg:text-center space-y-2">
                  <p className="text-xs font-semibold text-purple-800 tracking-wide">
                    Creator &amp; Super Administrator
                  </p>
                  <h2 className="text-xl font-bold text-blue-950 tracking-tight">
                    Mohammad Towhidul Akbar Tuhin
                  </h2>
                  <p className="text-sm font-medium text-blue-900/90 leading-snug">
                    Officer, Sammilito Islami Bank PLC (Transferee of Assets &amp; Liabilities of
                    Union Bank PLC)
                  </p>
                  <div className="pt-1 space-y-0.5 text-sm text-blue-900/75">
                    <p>BBA, Heriot Watt University, UK</p>
                    <p>MBA, University of Chittagong</p>
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* 3-Column Capability Highlight Strip */}
          <section className="grid grid-cols-1 md:grid-cols-3 gap-5">
            <div className="glass-panel border border-blue-200 rounded-2xl p-5 space-y-2 transition-all duration-200 hover:-translate-y-0.5 hover:border-blue-400">
              <div className="w-9 h-9 rounded-xl bg-blue-100 text-blue-800 flex items-center justify-center">
                <Zap className="w-4 h-4" />
              </div>
              <h3 className="text-sm font-bold text-blue-950">
                Parallel Bulk PDF, Word &amp; Excel Extraction
              </h3>
              <p className="text-xs text-blue-900/75 leading-relaxed">
                Drop all Investment Ledgers, Outstanding, and Party Performance files (`.pdf`,
                `.docx`, `.xlsx`, `.xls`) together for automatic classification and fast extraction.
              </p>
            </div>

            <div className="glass-panel border border-purple-200 rounded-2xl p-5 space-y-2 transition-all duration-200 hover:-translate-y-0.5 hover:border-purple-400">
              <div className="w-9 h-9 rounded-xl bg-purple-100 text-purple-800 flex items-center justify-center">
                <FileSpreadsheet className="w-4 h-4" />
              </div>
              <h3 className="text-sm font-bold text-blue-950">
                Exact SAMD Calculation &amp; Multi-Format Exports
              </h3>
              <p className="text-xs text-blue-900/75 leading-relaxed">
                Preserves every interest-segment formula, editable annual rate, live preview, and
                exact A4 Landscape/Portrait Excel, Word, PDF, and ZIP export specification.
              </p>
            </div>

            <div className="glass-panel border border-red-200 rounded-2xl p-5 space-y-2 transition-all duration-200 hover:-translate-y-0.5 hover:border-red-400">
              <div className="w-9 h-9 rounded-xl bg-red-100 text-red-700 flex items-center justify-center">
                <Layers className="w-4 h-4" />
              </div>
              <h3 className="text-sm font-bold text-blue-950">
                Exclusive Super Admin Access Governance
              </h3>
              <p className="text-xs text-blue-900/75 leading-relaxed">
                User registration requests require explicit approval by Mohammad Towhidul Akbar
                Tuhin, with real-time revocation and backend-enforced authorization.
              </p>
            </div>
          </section>

          {/* Access Registration / Status Gate when not yet authorized */}
          {!canAccessWorkspace && (
            <section ref={accessSectionRef} className="pt-2">
              <AccessGateView />
            </section>
          )}
        </div>
      </main>

      <footer className="border-t border-blue-200/80 glass-panel-strong">
        <div className="max-w-6xl mx-auto px-6 py-3.5 text-xs text-blue-900/75 flex flex-wrap items-center justify-between gap-3">
          <span>Developed by Mohammad Towhidul Akbar Tuhin</span>
          <div className="flex items-center gap-4">
            <span>Sammilito Islami Bank PLC · Special Asset Management Division</span>
            {!isSuperAdmin && (
              <button
                type="button"
                onClick={onOpenAdminLogin}
                className="inline-flex items-center gap-1 text-blue-900/70 hover:text-purple-800 font-medium cursor-pointer"
              >
                <Lock className="w-3 h-3" />
                Administrator
              </button>
            )}
          </div>
        </div>
      </footer>
    </div>
  );
}
