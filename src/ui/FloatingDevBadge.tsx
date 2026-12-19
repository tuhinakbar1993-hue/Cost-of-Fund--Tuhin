import { useState } from 'react';

const DEVELOPER_NAME = 'Mohammad Towhidul Akbar Tuhin';
const APP_NAME = 'Cost of Fund by Tuhin';

export function FloatingDevBadge() {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <aside
      aria-label={`${APP_NAME} developer badge`}
      className="fixed right-3 sm:right-4 bottom-14 z-40 print:hidden w-24 sm:w-[7.5rem] bg-white/95 backdrop-blur-xl border border-slate-200/90 rounded-2xl p-2 shadow-[0_10px_30px_-10px_rgba(15,37,87,0.18),0_2px_6px_rgba(15,23,42,0.06)] flex flex-col items-center gap-2 transition-transform duration-200 ease-out hover:-translate-y-0.5 hover:shadow-[0_16px_36px_-10px_rgba(15,37,87,0.24)]"
    >
      <div className="w-full p-[2px] rounded-xl bg-gradient-to-br from-[#0f2557] via-[#1d4ed8] to-[#4338ca] shadow-xs">
        <div className="bg-white rounded-[10px] overflow-hidden">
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
              <span className="text-lg font-display font-bold text-[#0f2557] tracking-tight">
                MT
              </span>
            </div>
          )}
        </div>
      </div>

      <p className="text-[10px] sm:text-[11px] font-display font-semibold leading-tight text-center text-[#0f2557] tracking-tight px-0.5">
        {APP_NAME}
      </p>
    </aside>
  );
}
