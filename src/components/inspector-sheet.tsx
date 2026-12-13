'use client';

import React, { useEffect, type ReactNode } from 'react';

interface InspectorSheetProps {
  isOpen: boolean;
  title: string;
  subtitle?: string;
  badge?: {
    label: string;
    variant?: 'neutral' | 'amber' | 'emerald' | 'rose' | 'brand';
  };
  onClose: () => void;
  children: ReactNode;
  footerActions?: ReactNode;
}

export const InspectorSheet: React.FC<InspectorSheetProps> = ({
  isOpen,
  title,
  subtitle,
  badge,
  onClose,
  children,
  footerActions,
}) => {
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && isOpen) {
        onClose();
      }
    };
    if (isOpen) {
      document.body.style.overflow = 'hidden';
      window.addEventListener('keydown', handleKeyDown);
    }
    return () => {
      document.body.style.overflow = '';
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const badgeStyles: Record<string, string> = {
    neutral: 'bg-slate-200/60 dark:bg-white/[0.08] text-slate-300 border-slate-300 dark:border-white/[0.1]',
    amber: 'bg-amber-400/10 text-amber-600 dark:text-amber-200 border-amber-400/20',
    emerald: 'bg-emerald-400/10 text-emerald-600 dark:text-emerald-200 border-emerald-400/20',
    rose: 'bg-rose-400/10 text-rose-600 dark:text-rose-200 border-rose-400/20',
    brand: 'bg-[#FF7A36]/10 text-[#FF7A36] border-[#FF7A36]/25',
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-labelledby="inspector-sheet-title">
      {/* Frosted dimming backdrop */}
      <div
        className="fixed inset-0 bg-black/40 backdrop-blur-sm transition-opacity duration-200"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Slide-over panel with smooth cubic-bezier entrance */}
      <div className="animate-slide-in-right sheet-drawer-transition relative flex w-full max-w-xl flex-col border-l border-slate-200/80 bg-white/95 shadow-2xl backdrop-blur-2xl dark:border-white/[0.08] dark:bg-slate-900/95 dark:text-slate-100 sm:max-w-2xl">
        {/* Sheet Header */}
        <div className="flex min-h-[72px] items-center justify-between border-b border-slate-200/80 px-6 py-4 dark:border-white/[0.08]">
          <div className="min-w-0 pr-4">
            <div className="flex items-center gap-2">
              <h2 id="inspector-sheet-title" className="truncate text-base font-bold tracking-tight text-slate-900 dark:text-white">
                {title}
              </h2>
              {badge && (
                <span className={`rounded-md border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${badgeStyles[badge.variant || 'neutral']}`}>
                  {badge.label}
                </span>
              )}
            </div>
            {subtitle && (
              <p className="mt-0.5 truncate text-xs text-slate-400">
                {subtitle}
              </p>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            className="btn-interactive flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-[#542747] hover:bg-slate-100 hover:text-[#2A1225] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36] dark:text-slate-300 dark:hover:bg-white/[0.08] dark:hover:text-white"
            aria-label="Close inspector drawer"
          >
            <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M18 6 6 18M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Sheet Scroll Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5 text-sm">
          {children}
        </div>

        {/* Sheet Action Footer */}
        {footerActions && (
          <div className="flex flex-wrap items-center justify-end gap-3 border-t border-slate-200/80 bg-slate-50/80 px-6 py-4 dark:border-white/[0.08] dark:bg-slate-950/60">
            {footerActions}
          </div>
        )}
      </div>
    </div>
  );
};
