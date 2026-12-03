import React, { useState } from 'react';
import { ArrowLeft, ShieldCheck } from 'lucide-react';

interface MobileShellProps {
  children: React.ReactNode;
  title?: string;
  onBack?: () => void;
  rightAction?: React.ReactNode;
  hideHeader?: boolean;
}

export function MobileShell({
  children,
  title,
  onBack,
  rightAction,
  hideHeader = false,
}: MobileShellProps) {
  return (
    <div className="min-h-dvh w-full bg-slate-100 flex justify-center">
      <div className="w-full max-w-[430px] min-h-dvh bg-white text-slate-950 flex flex-col sm:border-x sm:border-slate-200 sm:shadow-sm relative">
        {!hideHeader && (
          <header className="sticky top-0 z-30 h-14 px-4 bg-white/95 backdrop-blur-md border-b border-slate-200 flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              {onBack ? (
                <button
                  type="button"
                  onClick={onBack}
                  aria-label="Go back"
                  className="min-h-[44px] min-w-[44px] -ml-2 flex items-center justify-center rounded-xl text-slate-800 hover:bg-slate-100 active:scale-95 transition-all cursor-pointer"
                >
                  <ArrowLeft className="w-5 h-5" />
                </button>
              ) : (
                <div className="w-8 h-8 rounded-lg bg-emerald-700 text-white flex items-center justify-center shrink-0">
                  <ShieldCheck className="w-4 h-4" />
                </div>
              )}
              <h1 className="font-display text-base font-bold tracking-wide text-slate-950 uppercase truncate">
                {title || 'DHARTI CRICKET CLUB'}
              </h1>
            </div>
            {rightAction ? <div className="shrink-0">{rightAction}</div> : null}
          </header>
        )}
        <main className="flex-1 flex flex-col">{children}</main>
      </div>
    </div>
  );
}

interface SafeImageProps {
  src?: string;
  alt: string;
  className?: string;
  fallbackText?: string;
  fallbackIcon?: React.ReactNode;
}

export function SafeImage({ src, alt, className = '', fallbackText, fallbackIcon }: SafeImageProps) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-slate-100 text-slate-500 border border-slate-200 ${className}`}
        aria-label={alt}
      >
        {fallbackIcon}
        {fallbackText ? (
          <span className="text-[11px] font-semibold uppercase tracking-wider mt-1 text-slate-600 px-1 text-center truncate max-w-full">
            {fallbackText}
          </span>
        ) : null}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}
