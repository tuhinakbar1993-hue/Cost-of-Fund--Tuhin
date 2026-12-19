import { useState } from 'react';

const DEVELOPER_NAME = 'Mohammad Towhidul Akbar Tuhin';
const APP_NAME = 'Cost of Fund by Tuhin';

export function FloatingDevBadge() {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <aside
      aria-label={`${APP_NAME} developer badge`}
      className="fixed right-3 sm:right-4 bottom-14 z-40 print:hidden w-24 sm:w-[7.5rem] glass-panel-strong border border-blue-200/90 rounded-2xl p-2 shadow-lg shadow-blue-950/10 flex flex-col items-center gap-2 transition-shadow duration-200 hover:shadow-xl hover:shadow-purple-900/15"
    >
      <div className="w-full p-0.5 rounded-xl bg-gradient-to-br from-blue-700 via-purple-700 to-red-600 shadow-sm">
        <div className="bg-white rounded-[10px] overflow-hidden border border-white">
          {!imgFailed ? (
            <img
              src="/assets/aistudio/Tuhin_Pic_6c5894de.jpeg"
              alt={DEVELOPER_NAME}
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
              className="w-full aspect-[4/5] object-contain bg-white block"
            />
          ) : (
            <div className="w-full aspect-[4/5] flex items-center justify-center bg-blue-50">
              <span className="text-lg font-bold text-blue-900 tracking-tight">MT</span>
            </div>
          )}
        </div>
      </div>

      <p className="text-[10px] sm:text-[11px] font-bold leading-tight text-center text-blue-950 tracking-tight px-0.5">
        {APP_NAME}
      </p>
    </aside>
  );
}
