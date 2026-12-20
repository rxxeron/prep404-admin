import React from 'react';
import type { LoadState } from '../lib/load-state';

interface StatCardProps {
  title: string;
  value: string | number;
  subtitle?: string;
  trend?: string;
  icon?: 'book' | 'exam' | 'chart' | 'clock';
  badgeColor?: string;
  /** Whether the figure loaded. Loading shows a placeholder; failed shows "—" and says so, never a 0. */
  state?: LoadState;
  onRetry?: () => void;
}

export const StatCard: React.FC<StatCardProps> = ({
  title,
  value,
  subtitle,
  trend,
  icon = 'chart',
  badgeColor = 'bg-[#FF7A36]/10 text-[#FF7A36] border-[#FF7A36]/20',
  state = 'ready',
  onRetry,
}) => {
  if (state === 'loading') {
    return (
      <div aria-busy="true" aria-label={`${title}: loading`} className="flex flex-col justify-between rounded-xl border border-slate-200/80 bg-white/75 p-4 shadow-sm dark:border-white/[0.08] dark:bg-slate-900/70">
        <span className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-400">{title}</span>
        <div className="h-7 w-20 animate-pulse rounded bg-slate-200 dark:bg-white/[0.08]" />
        <div className="mt-2 h-3 w-32 animate-pulse rounded bg-slate-100 dark:bg-white/[0.05]" />
      </div>
    );
  }
  if (state === 'failed') {
    return (
      <div role="alert" className="flex flex-col justify-between rounded-xl border border-rose-300/60 bg-rose-50/70 p-4 shadow-sm dark:border-rose-400/25 dark:bg-rose-400/10">
        <span className="mb-3 text-xs font-semibold uppercase tracking-wider text-rose-700 dark:text-rose-200">{title}</span>
        <div className="font-mono text-2xl font-bold text-rose-700 dark:text-rose-200" aria-label="Not loaded">—</div>
        <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-rose-800 dark:text-rose-200">
          <span>Couldn’t load. This is not a 0.</span>
          {onRetry && (
            <button type="button" onClick={onRetry} className="min-h-11 rounded-md border border-rose-300 px-3 font-semibold hover:bg-rose-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36] dark:hover:bg-rose-400/20">
              Try again
            </button>
          )}
        </div>
      </div>
    );
  }
  return (
    <div className="card-interactive flex flex-col justify-between rounded-xl border border-slate-200/80 bg-white/75 p-4 shadow-sm backdrop-blur-xl dark:border-white/[0.08] dark:bg-slate-900/70">
      <div className="mb-3 flex items-center justify-between">
        <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">{title}</span>
        <span className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200/60 bg-slate-100/80 text-slate-300 dark:border-white/[0.08] dark:bg-white/[0.05] dark:text-slate-300">
          <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            {icon === 'book' && <><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v16H6.5A2.5 2.5 0 0 0 4 21V5.5Z"/><path d="M4 17a2.5 2.5 0 0 1 2.5-2.5H20M8 7h8"/></>}
            {icon === 'exam' && <><rect x="5" y="3" width="14" height="18" rx="2"/><path d="M9 3.5h6M8.5 9h7M8.5 13h7M8.5 17h4"/></>}
            {icon === 'chart' && <><path d="M4 19V5M4 19h17"/><path d="m7 15 4-4 3 2 6-7"/></>}
            {icon === 'clock' && <><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></>}
          </svg>
        </span>
      </div>
      <div>
        <div className="font-mono text-2xl font-bold tracking-tight text-slate-900 tabular-nums dark:text-white">{value}</div>
        {(subtitle || trend || state === 'stale') && (
          <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs">
            {trend && (
              <span className={`rounded-md border px-2 py-0.5 font-semibold text-[11px] ${badgeColor}`}>
                {trend}
              </span>
            )}
            {subtitle && <span className="text-slate-400">{subtitle}</span>}
            {state === 'stale' && <span className="font-semibold text-amber-600">Last loaded figure; refresh failed</span>}
          </div>
        )}
      </div>
    </div>
  );
};
