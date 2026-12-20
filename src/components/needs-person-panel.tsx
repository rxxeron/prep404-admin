'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { AdminApiClient } from '../lib/api-client';
import type { AdminTab } from '../lib/role-access';

interface NeedsPersonPanelProps {
  onNavigate: (tab: AdminTab) => void;
  canViewBilling: boolean;
  canViewApplications: boolean;
  canViewSupport: boolean;
  canViewReports: boolean;
}

export const NeedsPersonPanel: React.FC<NeedsPersonPanelProps> = ({
  onNavigate,
  canViewBilling,
  canViewApplications,
  canViewSupport,
  canViewReports,
}) => {
  const [billingQueueCount, setBillingQueueCount] = useState<number | null>(null);
  const [pendingAppsCount, setPendingAppsCount] = useState<number | null>(null);
  const [openSupportCount, setOpenSupportCount] = useState<number | null>(null);
  const [openReportsCount, setOpenReportsCount] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);

  const loadCounts = useCallback(async () => {
    setLoading(true);
    try {
      const tasks: Promise<void>[] = [];
      if (canViewBilling) {
        tasks.push(
          AdminApiClient.fetchBillingReviewQueue()
            .then((items) => setBillingQueueCount(items.filter((i) => Boolean(i.decisionId)).length))
            .catch(() => setBillingQueueCount(null)),
        );
      }
      if (canViewApplications) {
        tasks.push(
          AdminApiClient.fetchEducatorApplications('pending')
            .then((items) => setPendingAppsCount(items.length))
            .catch(() => setPendingAppsCount(null)),
        );
      }
      if (canViewSupport) {
        tasks.push(
          AdminApiClient.fetchOpsTab('support', { supportCaseStatus: 'open' })
            .then((res: any) => setOpenSupportCount(typeof res?.count === 'number' ? res.count : null))
            .catch(() => setOpenSupportCount(null)),
        );
      }
      if (canViewReports) {
        tasks.push(
          AdminApiClient.fetchOpsTab('reports', { reportStatus: 'open' })
            .then((res: any) =>
              setOpenReportsCount(
                Array.isArray(res?.reports)
                  ? res.reports.length
                  : typeof res?.count === 'number'
                    ? res.count
                    : null,
              ),
            )
            .catch(() => setOpenReportsCount(null)),
        );
      }
      await Promise.all(tasks);
    } finally {
      setLoading(false);
    }
  }, [canViewBilling, canViewApplications, canViewSupport, canViewReports]);

  useEffect(() => {
    void loadCounts();
  }, [loadCounts]);

  const allCards: Array<{
    id: string;
    label: string;
    count: number | null;
    hint: string;
    tab: AdminTab;
    visible: boolean;
    accent: string;
  }> = [
    {
      id: 'billing',
      label: 'Payments awaiting 2nd approver',
      count: billingQueueCount,
      hint: 'Dual-control bKash / Nagad verification',
      tab: 'billing',
      visible: canViewBilling,
      accent: 'border-amber-400/25 bg-amber-400/[0.06] text-amber-200',
    },
    {
      id: 'applications',
      label: 'Teacher & mentor applications',
      count: pendingAppsCount,
      hint: 'Pending educator approvals',
      tab: 'applications',
      visible: canViewApplications,
      accent: 'border-[#FF7A36]/25 bg-[#FF7A36]/[0.07] text-[#FF7A36]',
    },
    {
      id: 'support',
      label: 'Open learner support tickets',
      count: openSupportCount,
      hint: 'Unresolved student help requests',
      tab: 'support',
      visible: canViewSupport,
      accent: 'border-sky-400/25 bg-sky-400/[0.06] text-sky-200',
    },
    {
      id: 'reports',
      label: 'Flagged question reports',
      count: typeof openReportsCount === 'number' ? openReportsCount : null,
      hint: 'Learner error & quality flags',
      tab: 'reports',
      visible: canViewReports,
      accent: 'border-rose-400/25 bg-rose-400/[0.06] text-rose-200',
    },
  ];
  const cards = allCards.filter((c) => c.visible);

  return (
    <section
      aria-label="Needs a person now"
      className="rounded-2xl border border-slate-200/80 bg-white/80 p-5 shadow-sm dark:border-white/[0.08] dark:bg-[#1F2937]"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/70 pb-4 dark:border-white/[0.07]">
        <div>
          <h2 className="text-sm font-bold text-[#1A1715] dark:text-white">Needs a person now</h2>
          <p className="mt-0.5 text-xs text-slate-400">
            Action queues waiting for human approval or triage. Content authoring &amp; question bank now live in Staff Console.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void loadCounts()}
            disabled={loading}
            className="min-h-11 rounded-xl border border-slate-200/80 px-3.5 text-xs font-semibold text-[#3B3632] transition-colors hover:bg-slate-100 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36] dark:border-white/[0.1] dark:text-slate-200 dark:hover:bg-white/[0.05]"
          >
            {loading ? 'Checking…' : 'Refresh queues'}
          </button>
          <a
            href="https://staff.prep404.app"
            target="_blank"
            rel="noreferrer"
            className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-[#2E1426] px-4 text-xs font-bold text-white transition-colors hover:bg-[#3E1D34] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]"
          >
            Open Staff Console ↗
          </a>
        </div>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map((card) => (
          <button
            key={card.id}
            type="button"
            onClick={() => onNavigate(card.tab)}
            className="flex min-h-11 flex-col justify-between rounded-xl border border-slate-200/80 bg-slate-50/70 p-4 text-left transition-colors hover:border-[#FF7A36]/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36] dark:border-white/[0.07] dark:bg-[#111827]/70"
          >
            <div className="flex items-start justify-between gap-2">
              <span className="text-xs font-semibold text-[#3B3632] dark:text-slate-200">{card.label}</span>
              <span className={`rounded-full border px-2.5 py-0.5 text-xs font-bold ${card.accent}`}>
                {card.count === null ? '—' : card.count}
              </span>
            </div>
            <div className="mt-3 flex items-center justify-between text-[11px] text-slate-400">
              <span>{card.hint}</span>
              <span className="font-semibold text-[#FF7A36]">Open →</span>
            </div>
          </button>
        ))}
      </div>
    </section>
  );
};
