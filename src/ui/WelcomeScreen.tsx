import { useState } from 'react';
import {
  ArrowRight,
  FileSpreadsheet,
  FlaskConical,
  FolderOpen,
  Layers,
  Zap,
} from 'lucide-react';

const DEVELOPER_NAME = 'Mohammad Towhidul Akbar Tuhin';

interface WelcomeScreenProps {
  onStart: () => void;
  onLoadSample: () => Promise<void>;
  onOpenSelfTest: () => void;
  loadingSample: boolean;
  sampleError: string | null;
}

export function WelcomeScreen({
  onStart,
  onLoadSample,
  onOpenSelfTest,
  loadingSample,
  sampleError,
}: WelcomeScreenProps) {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <div className="app-backdrop text-slate-900 flex flex-col justify-between">
      {/* Strict 3-Zone Top Bar */}
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/85 backdrop-blur-xl">
        <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <span className="font-display text-lg font-bold tracking-tight text-[#0f2557] whitespace-nowrap shrink-0">
            Cost of Fund by Tuhin
          </span>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600">
            <a
              href="#overview"
              className="hover:text-[#0f2557] transition-colors whitespace-nowrap shrink-0"
            >
              Overview
            </a>
            <button
              type="button"
              onClick={onStart}
              className="hover:text-[#0f2557] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Workspace
            </button>
            <button
              type="button"
              onClick={onOpenSelfTest}
              className="hover:text-[#0f2557] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Self-Test
            </button>
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={onStart}
              className="btn-primary px-4 py-2 text-xs rounded-lg shrink-0"
            >
              Open Workspace
            </button>
          </div>
        </div>
      </header>

      <main id="overview" className="flex-1 flex flex-col justify-center">
        <div className="max-w-6xl mx-auto w-full px-6 py-10 md:py-16 space-y-8">
          {/* Executive Hero Showcase Panel */}
          <section className="relative overflow-hidden surface-card hero-mesh rounded-3xl p-7 sm:p-11 lg:p-14 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
            {/* Left Column: Brand Display, Value Prop & Actions */}
            <div className="lg:col-span-7 flex flex-col justify-between gap-8">
              <div className="space-y-5">
                <p className="text-xs font-medium tracking-wide text-slate-500 animate-fade-slide-up">
                  Special Asset Management Division
                  <span className="mx-2 text-slate-300" aria-hidden="true">·</span>
                  Sammilito Islami Bank PLC
                </p>

                <h1 className="font-display text-4xl sm:text-5xl lg:text-[3.5rem] font-extrabold tracking-tight leading-[1.06] [text-wrap:balance] animate-fade-slide-up animate-delay-1 animate-title-gradient">
                  Cost of Fund by Tuhin
                </h1>

                <p className="text-base sm:text-[1.0625rem] text-slate-600 leading-relaxed max-w-2xl animate-fade-slide-up animate-delay-2">
                  Precision Cost of Fund schedules and Settlement Summary generation for SAMD —
                  built with parallel bulk document extraction, audited financial formulas, exact
                  bank print formatting, and instant multi-format exports.
                </p>
              </div>

              <div className="space-y-5 animate-fade-slide-up animate-delay-3">
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={onStart}
                    className="btn-primary px-6 py-3 text-sm rounded-xl"
                  >
                    Open Workspace
                    <ArrowRight className="w-4 h-4" />
                  </button>

                  <button
                    type="button"
                    onClick={onLoadSample}
                    disabled={loadingSample}
                    className="btn-secondary px-5 py-3 text-sm rounded-xl"
                  >
                    <FolderOpen className="w-4 h-4 text-[#1d4ed8]" />
                    {loadingSample ? 'Loading sample...' : 'Load sample case'}
                  </button>

                  <button
                    type="button"
                    onClick={onOpenSelfTest}
                    className="inline-flex items-center gap-2 px-3.5 py-3 text-sm font-medium text-slate-600 hover:text-[#0f2557] transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <FlaskConical className="w-4 h-4" />
                    Run self-test
                  </button>
                </div>

                <div className="pt-5 border-t border-slate-200/80 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-slate-500">
                  <span>PDF, DOCX, XLSX &amp; XLS input</span>
                  <span className="text-slate-300" aria-hidden="true">·</span>
                  <span>Live Excel/Word/PDF preview</span>
                  <span className="text-slate-300" aria-hidden="true">·</span>
                  <span>One-click ZIP archive</span>
                </div>

                {sampleError && (
                  <p className="text-sm text-rose-800 bg-rose-50 border border-rose-200 rounded-xl px-4 py-2.5">
                    {sampleError}
                  </p>
                )}
              </div>
            </div>

            {/* Right Column: Developer Portrait & Credentials */}
            <div className="lg:col-span-5 flex flex-col justify-center items-center lg:border-l lg:border-slate-200/80 lg:pl-10 animate-fade-scale">
              <div className="flex flex-col sm:flex-row lg:flex-col items-center sm:items-center lg:items-center gap-6 w-full">
                <div className="w-48 sm:w-44 lg:w-52 shrink-0 p-[3px] rounded-2xl bg-gradient-to-br from-[#0f2557] via-[#1d4ed8] to-[#4338ca] shadow-[0_18px_40px_-14px_rgba(15,37,87,0.3)] transition-transform duration-300 ease-out hover:-translate-y-1">
                  <div className="bg-white rounded-[13px] overflow-hidden">
                    {!imgFailed ? (
                      <img
                        src="/assets/aistudio/Tuhin_Pic_6c5894de.jpeg"
                        alt={DEVELOPER_NAME}
                        referrerPolicy="no-referrer"
                        onError={() => setImgFailed(true)}
                        className="w-full aspect-[4/5] object-contain bg-white block"
                      />
                    ) : (
                      <div className="w-full aspect-[4/5] flex items-center justify-center bg-slate-100">
                        <span className="text-3xl font-display font-bold text-[#0f2557] tracking-tight">
                          MT
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                <div className="text-center sm:text-left lg:text-center space-y-2">
                  <p className="text-xs font-medium text-[#1d4ed8] tracking-wide">
                    Creator &amp; Developer
                  </p>
                  <h2 className="font-display text-xl font-bold text-slate-900 tracking-tight">
                    {DEVELOPER_NAME}
                  </h2>
                  <p className="text-sm text-slate-600 leading-snug max-w-xs mx-auto sm:mx-0 lg:mx-auto">
                    Officer, Sammilito Islami Bank PLC (Transferee of Assets &amp; Liabilities of
                    Union Bank PLC)
                  </p>
                  <div className="pt-1.5 space-y-0.5 text-xs text-slate-500">
                    <p>BBA, Heriot Watt University, UK</p>
                    <p>MBA, University of Chittagong</p>
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* 3-Column Capability Row */}
          <section className="grid grid-cols-1 md:grid-cols-3 gap-5">
            <div className="surface-card surface-card-hover rounded-2xl p-6 space-y-3">
              <div className="w-10 h-10 rounded-xl bg-blue-50 text-[#1d4ed8] border border-blue-100 flex items-center justify-center">
                <Zap className="w-5 h-5" />
              </div>
              <h3 className="font-display text-[15px] font-bold text-slate-900">
                Parallel Bulk Extraction
              </h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                Drop Investment Ledgers, Outstanding, and Party Performance files (PDF, Word, and
                Excel) together for automatic classification and rapid extraction.
              </p>
            </div>

            <div className="surface-card surface-card-hover rounded-2xl p-6 space-y-3">
              <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-700 border border-indigo-100 flex items-center justify-center">
                <FileSpreadsheet className="w-5 h-5" />
              </div>
              <h3 className="font-display text-[15px] font-bold text-slate-900">
                Exact SAMD Exports
              </h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                Preserves every interest-segment formula, editable annual rate, live preview, and
                exact A4 Landscape/Portrait Excel, Word, PDF, and ZIP output layout.
              </p>
            </div>

            <div className="surface-card surface-card-hover rounded-2xl p-6 space-y-3">
              <div className="w-10 h-10 rounded-xl bg-teal-50 text-teal-700 border border-teal-100 flex items-center justify-center">
                <Layers className="w-5 h-5" />
              </div>
              <h3 className="font-display text-[15px] font-bold text-slate-900">
                Cross-Report Verification
              </h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                Validates ledger, outstanding, and party performance figures side-by-side with live
                editable overrides, built-in golden self-tests, and ZIP packaging.
              </p>
            </div>
          </section>
        </div>
      </main>

      <footer className="border-t border-slate-200/80 bg-white/80 backdrop-blur-md">
        <div className="max-w-6xl mx-auto px-6 py-4 text-xs text-slate-500 flex flex-wrap items-center justify-between gap-3">
          <span>Developed by {DEVELOPER_NAME}</span>
          <span>Sammilito Islami Bank PLC · Special Asset Management Division</span>
        </div>
      </footer>
    </div>
  );
}
