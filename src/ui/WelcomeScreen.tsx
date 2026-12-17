import { useState } from 'react';
import { ArrowRight, FlaskConical, FolderOpen, ShieldCheck } from 'lucide-react';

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
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col justify-between">
      <header className="border-b border-slate-200 bg-white">
        <div className="max-w-5xl mx-auto px-6 py-4 flex items-center justify-between gap-8">
          <span className="text-base font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
            Cost of Fund by Tuhin
          </span>
          <div className="flex items-center gap-6 text-sm text-slate-600">
            <button
              type="button"
              onClick={onOpenSelfTest}
              className="inline-flex items-center gap-1.5 font-medium text-slate-700 hover:text-emerald-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FlaskConical className="w-4 h-4" />
              Run self-test
            </button>
          </div>
          <button
            type="button"
            onClick={onStart}
            className="px-4 py-2 text-sm font-medium text-white bg-emerald-900 hover:bg-emerald-950 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Start
          </button>
        </div>
      </header>

      <main className="flex-1 flex items-center">
        <div className="max-w-5xl mx-auto w-full px-6 py-12">
          <div className="bg-white border border-slate-200 rounded-xl p-8 md:p-12 grid grid-cols-1 md:grid-cols-12 gap-10 items-center">
            {/* Left column: App Title + Actions */}
            <div className="md:col-span-7 space-y-6">
              <div className="space-y-3">
                <p className="text-xs font-medium text-emerald-900 tracking-wide">
                  Special Asset Management Division
                </p>
                <h1 className="text-3xl md:text-4xl font-bold tracking-tight text-slate-900 [text-wrap:balance]">
                  Cost of Fund by Tuhin
                </h1>
                <p className="text-base text-slate-600 leading-relaxed max-w-xl">
                  Cost of Fund &amp; Settlement Summary generator for SAMD
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={onStart}
                  className="inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold text-white bg-emerald-900 hover:bg-emerald-950 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                >
                  Start
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={onLoadSample}
                  disabled={loadingSample}
                  className="inline-flex items-center gap-2 px-5 py-3 text-sm font-medium text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors cursor-pointer whitespace-nowrap disabled:opacity-60"
                >
                  <FolderOpen className="w-4 h-4 text-emerald-900" />
                  {loadingSample ? 'Loading sample...' : 'Load sample case'}
                </button>
              </div>

              {sampleError && (
                <p className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-4 py-2.5">
                  {sampleError}
                </p>
              )}

              <div className="pt-4 border-t border-slate-200 flex items-start gap-2.5 text-xs text-slate-500 leading-relaxed">
                <ShieldCheck className="w-4 h-4 text-emerald-800 shrink-0 mt-0.5" />
                <span>
                  All PDF parsing, Cost of Fund schedules, and Excel, Word, and PDF generation run
                  locally inside your browser. Customer records are never uploaded unless you
                  explicitly turn on the optional OCR fallback.
                </span>
              </div>
            </div>

            {/* Right column: Developer portrait and exact credentials */}
            <div className="md:col-span-5 flex flex-col items-center md:items-start text-center md:text-left md:border-l md:border-slate-200 md:pl-10 space-y-5">
              <div className="w-36 h-36 rounded-full overflow-hidden border-2 border-slate-200 shadow-sm bg-slate-100 flex items-center justify-center shrink-0">
                {!imgFailed ? (
                  <img
                    src="/assets/aistudio/Tuhin_Pic_6c5894de.jpeg"
                    alt="Mohammad Towhidul Akbar Tuhin"
                    referrerPolicy="no-referrer"
                    onError={() => setImgFailed(true)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <span className="text-3xl font-bold text-emerald-900 tracking-tight">MT</span>
                )}
              </div>

              <div className="space-y-1.5">
                <p className="text-lg font-bold text-slate-900">
                  Mohammad Towhidul Akbar Tuhin
                </p>
                <p className="text-sm text-slate-700 leading-snug">
                  Officer, Sammilito Islami Bank PLC (Transferee of Assets &amp; Liabilities of Union Bank PLC)
                </p>
                <p className="text-sm text-slate-600">BBA, Heriot Watt University, UK</p>
                <p className="text-sm text-slate-600">MBA, University of Chittagong</p>
              </div>
            </div>
          </div>
        </div>
      </main>

      <footer className="border-t border-slate-200 bg-white">
        <div className="max-w-5xl mx-auto px-6 py-3 text-xs text-slate-500 flex items-center justify-between">
          <span>Developed by Mohammad Towhidul Akbar Tuhin</span>
          <span>Sammilito Islami Bank PLC</span>
        </div>
      </footer>
    </div>
  );
}
