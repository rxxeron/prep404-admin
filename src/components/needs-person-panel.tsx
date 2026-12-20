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

  // Master telemetry & "What's Left" backlog
  const [configLoaded, setConfigLoaded] = useState<boolean | null>(null);
  const [maintenanceActive, setMaintenanceActive] = useState(false);
  const [disabledFeatureCount, setDisabledFeatureCount] = useState(0);
  const [sentryUnresolved, setSentryUnresolved] = useState<number | null>(null);
  const [promTargetsDown, setPromTargetsDown] = useState<number | null>(null);
  const [unisWithoutExams, setUnisWithoutExams] = useState<number | null>(null);
  const [activeLearners24h, setActiveLearners24h] = useState<number | null>(null);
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

      // Master platform status & "What's Left" checks (non-fatal)
      tasks.push(
        AdminApiClient.fetchAppConfig()
          .then((items) => {
            const maint = items.find((c: any) => c.key === 'maintenance')?.value;
            setMaintenanceActive(Boolean(maint && typeof maint === 'object' && maint.enabled));
            const feats = items.find((c: any) => c.key === 'features')?.value;
            if (feats && typeof feats === 'object') {
              setDisabledFeatureCount(Object.values(feats).filter((v) => v === false).length);
            } else {
              setDisabledFeatureCount(0);
            }
            setConfigLoaded(true);
          })
          .catch(() => setConfigLoaded(false)),
      );
      tasks.push(
        AdminApiClient.fetchObservabilitySentry()
          .then((s) => setSentryUnresolved(s.apiConnected ? s.unresolvedCount : null))
          .catch(() => setSentryUnresolved(null)),
      );
      tasks.push(
        AdminApiClient.fetchObservabilityPrometheus()
          .then((p) => setPromTargetsDown(p.reachable ? p.summary.targetsTotal - p.summary.targetsUp : null))
          .catch(() => setPromTargetsDown(null)),
      );
      tasks.push(
        AdminApiClient.fetchObservabilityPosthog()
          .then((ph) => setActiveLearners24h(ph.summary?.active_learners_24h ?? 0))
          .catch(() => setActiveLearners24h(null)),
      );
      tasks.push(
        AdminApiClient.fetchUniversitiesFull()
          .then((unis) => setUnisWithoutExams(unis.filter((u) => (u.examCount || 0) === 0).length))
          .catch(() => setUnisWithoutExams(null)),
      );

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
      accent: 'border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-200',
    },
    {
      id: 'applications',
      label: 'Teacher & mentor applications',
      count: pendingAppsCount,
      hint: 'Pending educator approvals',
      tab: 'applications',
      visible: canViewApplications,
      accent: 'border-[#FF7A36]/30 bg-[#FF7A36]/10 text-[#C85012] dark:text-[#FF7A36]',
    },
    {
      id: 'support',
      label: 'Open learner support tickets',
      count: openSupportCount,
      hint: 'Unresolved student help requests',
      tab: 'support',
      visible: canViewSupport,
      accent: 'border-sky-500/30 bg-sky-500/10 text-sky-800 dark:text-sky-200',
    },
    {
      id: 'reports',
      label: 'Flagged question reports',
      count: typeof openReportsCount === 'number' ? openReportsCount : null,
      hint: 'Learner error & quality flags',
      tab: 'reports',
      visible: canViewReports,
      accent: 'border-rose-500/30 bg-rose-500/10 text-rose-800 dark:text-rose-200',
    },
  ];
  const cards = allCards.filter((c) => c.visible);

  const backlogItems: Array<{ label: string; value: string; status: 'ok' | 'warn'; tab: AdminTab }> = [
    {
      label: 'App Maintenance & Kill-Switches',
      value: configLoaded === false
        ? 'Unavailable'
        : configLoaded === null
          ? 'Checking…'
          : maintenanceActive
            ? 'Maintenance ON'
            : disabledFeatureCount > 0
              ? `${disabledFeatureCount} feature(s) OFF`
              : 'All features live',
      status: configLoaded === false || maintenanceActive || disabledFeatureCount > 0 ? 'warn' : 'ok',
      tab: 'settings',
    },
    {
      label: 'Sentry Unresolved Crashes',
      value: sentryUnresolved === null ? 'Open Sentry tab' : sentryUnresolved === 0 ? '0 errors' : `${sentryUnresolved} open`,
      status: sentryUnresolved && sentryUnresolved > 0 ? 'warn' : 'ok',
      tab: 'health',
    },
    {
      label: 'Prometheus Scrape Targets',
      value: promTargetsDown === null ? 'Check Observability' : promTargetsDown === 0 ? 'All UP' : `${promTargetsDown} DOWN`,
      status: promTargetsDown && promTargetsDown > 0 ? 'warn' : 'ok',
      tab: 'health',
    },
    {
      label: 'Universities Missing Active Exams',
      value: unisWithoutExams === null ? '—' : unisWithoutExams === 0 ? 'All covered' : `${unisWithoutExams} universities`,
      status: unisWithoutExams && unisWithoutExams > 0 ? 'warn' : 'ok',
      tab: 'universities',
    },
    {
      label: 'PostHog Active Learners (24h)',
      value: activeLearners24h === null ? '—' : `${activeLearners24h} learners`,
      status: 'ok',
      tab: 'health',
    },
  ];

  return (
    <div className="space-y-4">
      {(maintenanceActive || disabledFeatureCount > 0) && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-500/35 bg-rose-500/10 px-5 py-3.5 text-xs text-rose-900 dark:text-rose-100"
        >
          <span className="font-semibold">
            {maintenanceActive
              ? 'Global Maintenance Mode is ACTIVE — students are currently seeing the Maintenance Screen.'
              : `${disabledFeatureCount} application feature kill-switch(es) are currently turned OFF.`}
          </span>
          <button
            type="button"
            onClick={() => onNavigate('settings')}
            className="min-h-11 rounded-lg bg-[#2E1426] px-3.5 text-xs font-bold text-white hover:bg-[#3E1D34] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]"
          >
            Manage Controls →
          </button>
        </div>
      )}

      <section
        aria-label="Needs a person now"
        className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-white/[0.08] dark:bg-[#1F2937]"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/70 pb-4 dark:border-white/[0.07]">
          <div>
            <h2 className="text-sm font-bold text-[#2A1225] dark:text-white">Master Control: Required Actions &amp; What&apos;s Left</h2>
            <p className="mt-0.5 text-xs text-slate-400 dark:text-slate-400">
              Human approval queues, live system health, feature kill-switches, and remaining platform tasks in one view.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onNavigate('settings')}
              className="min-h-11 rounded-xl border border-slate-200/80 px-3.5 text-xs font-semibold text-[#2A1225] transition-colors hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36] dark:border-white/[0.1] dark:text-slate-200 dark:hover:bg-white/[0.05]"
            >
              Kill-Switches &amp; Maintenance
            </button>
            <button
              type="button"
              onClick={() => void loadCounts()}
              disabled={loading}
              className="min-h-11 rounded-xl border border-slate-200/80 px-3.5 text-xs font-semibold text-[#2A1225] transition-colors hover:bg-slate-100 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36] dark:border-white/[0.1] dark:text-slate-200 dark:hover:bg-white/[0.05]"
            >
              {loading ? 'Checking…' : 'Refresh'}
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
                <span className="text-xs font-semibold text-[#2A1225] dark:text-slate-200">{card.label}</span>
                <span className={`rounded-full border px-2.5 py-0.5 text-xs font-bold ${card.accent}`}>
                  {card.count === null ? '—' : card.count}
                </span>
              </div>
              <div className="mt-3 flex items-center justify-between text-[11px] text-slate-400 dark:text-slate-400">
                <span>{card.hint}</span>
                <span className="font-semibold text-[#FF7A36]">Open →</span>
              </div>
            </button>
          ))}
        </div>

        {/* What's Left / Platform Status Strip */}
        <div className="mt-4 grid grid-cols-1 gap-2.5 border-t border-slate-200/70 pt-4 sm:grid-cols-2 lg:grid-cols-5 dark:border-white/[0.07]">
          {backlogItems.map((item) => (
            <button
              key={item.label}
              type="button"
              onClick={() => onNavigate(item.tab)}
              className="flex min-h-11 items-center justify-between rounded-xl border border-slate-200/70 bg-slate-50/60 px-3 py-2.5 text-left transition hover:border-[#FF7A36]/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36] dark:border-white/[0.06] dark:bg-[#111827]/60"
            >
              <div className="min-w-0">
                <p className="truncate text-[11px] font-medium text-slate-400 dark:text-slate-400">{item.label}</p>
                <p
                  className={`mt-0.5 text-xs font-bold ${
                    item.status === 'warn'
                      ? 'text-amber-700 dark:text-amber-300'
                      : 'text-emerald-700 dark:text-emerald-300'
                  }`}
                >
                  {item.value}
                </p>
              </div>
              <span className="ml-2 text-xs text-[#FF7A36]">→</span>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
};
