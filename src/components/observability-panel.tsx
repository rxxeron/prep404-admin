'use client';

import { afterFailure, emptyMessage, shown, type LoadState } from '../lib/load-state';
import { OwnErrors } from './own-errors';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AdminApiClient } from '../lib/api-client';

type ObsTab = 'compiled' | 'grafana' | 'prometheus' | 'sentry' | 'posthog';

interface ParsedMetric {
  name: string;
  labels: string;
  value: number;
}

function parsePrometheusText(raw: string): ParsedMetric[] {
  const out: ParsedMetric[] = [];
  for (const line of raw.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const match = trimmed.match(/^([a-zA-Z_:][a-zA-Z0-9_:]*)(\{[^}]*\})?\s+([+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?|NaN|\+Inf|-Inf)$/);
    if (!match) continue;
    const val = Number(match[3]);
    out.push({ name: match[1], labels: match[2] || '', value: Number.isFinite(val) ? val : 0 });
  }
  return out;
}

function sumMetric(metrics: ParsedMetric[], name: string, labelFilter?: string): number {
  return metrics
    .filter((m) => m.name === name && (!labelFilter || m.labels.includes(labelFilter)))
    .reduce((acc, m) => acc + m.value, 0);
}

const formatDate = (value?: string | null) => {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '—' : new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(date);
};

const formatSec = (ms?: number | null) => {
  if (ms == null || !Number.isFinite(ms)) return '—';
  return ms >= 1000 ? `${(ms / 1000).toFixed(1)}s` : `${Math.round(ms)}ms`;
};

export function ObservabilityPanel() {
  const apiBase = (process.env.NEXT_PUBLIC_API_URL || 'https://api.prep404.app').replace(/\/$/, '');
  const grafanaEmbedUrl =
    process.env.NEXT_PUBLIC_GRAFANA_URL ||
    `${apiBase}/grafana/d/prep404-ai-gateway-overview?orgId=1&kiosk&theme=dark&refresh=15s`;
  const grafanaFullUrl =
    process.env.NEXT_PUBLIC_GRAFANA_URL ||
    `${apiBase}/grafana/d/prep404-ai-gateway-overview?orgId=1&theme=dark&refresh=15s`;

  const [activeTab, setActiveTab] = useState<ObsTab>('compiled');
  const [loading, setLoading] = useState(false);
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [lastRefreshed, setLastRefreshed] = useState<string | null>(null);

  // Auth-proxied Grafana session state (ZERO anonymous access)
  const [grafanaReady, setGrafanaReady] = useState(false);
  const [grafanaAuthError, setGrafanaAuthError] = useState<string | null>(null);
  const [grafanaSessionUser, setGrafanaSessionUser] = useState<string | null>(null);
  const [tallGrafana, setTallGrafana] = useState(false);
  const [iframeKey, setIframeKey] = useState(0);

  // Prometheus state
  const [promRaw, setPromRaw] = useState<string | null>(null);
  const [promError, setPromError] = useState<string | null>(null);
  const [promFilter, setPromFilter] = useState('');
  const [showRawProm, setShowRawProm] = useState(false);
  const [promStatus, setPromStatus] = useState<Awaited<ReturnType<typeof AdminApiClient.fetchObservabilityPrometheus>> | null>(null);

  // Fleet / Sentry / PostHog state
  const [fleetStatus, setFleetStatus] = useState<any>(null);
  const [sentryData, setSentryData] = useState<Awaited<ReturnType<typeof AdminApiClient.fetchObservabilitySentry>> | null>(null);
  const [posthogData, setPosthogData] = useState<Awaited<ReturnType<typeof AdminApiClient.fetchObservabilityPosthog>> | null>(null);

  // The services that were checked, with their own load state: this check can take longer than the rest of the page
  const [probes, setProbes] = useState<any[]>([]);
  const [probesState, setProbesState] = useState<LoadState>('loading');
  const probing = useRef(false);
  const loadProbes = useCallback(async () => {
    if (probing.current) return; // one at a time, or a check slower than the timer would never count
    probing.current = true;
    try {
      const health: any = await AdminApiClient.fetchOpsTab('health', {});
      setProbes(health.probes); setProbesState('ready');
    } catch { setProbesState(afterFailure); } finally { probing.current = false; }
  }, []);

  const ensureGrafanaSession = useCallback(async () => {
    try {
      const sess = await AdminApiClient.createObservabilitySession();
      setGrafanaReady(true);
      setGrafanaSessionUser(`${sess.user} (${sess.role})`);
      setGrafanaAuthError(null);
    } catch (err: any) {
      setGrafanaReady(false);
      setGrafanaAuthError(err?.message || 'Unable to establish authenticated Grafana session');
    }
  }, []);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setPromError(null);
    void loadProbes();
    try {
      const [promTextRes, promApiRes, fleetRes, sentryRes, posthogRes] = await Promise.allSettled([
        AdminApiClient.fetchPrometheusMetrics(),
        AdminApiClient.fetchObservabilityPrometheus(),
        AdminApiClient.fetchAiFleetStatus(),
        AdminApiClient.fetchObservabilitySentry(),
        AdminApiClient.fetchObservabilityPosthog(),
      ]);
      if (promTextRes.status === 'fulfilled') setPromRaw(promTextRes.value);
      else setPromError(promTextRes.reason instanceof Error ? promTextRes.reason.message : 'Unable to fetch Prometheus metrics');

      if (promApiRes.status === 'fulfilled') setPromStatus(promApiRes.value);
      if (fleetRes.status === 'fulfilled') setFleetStatus(fleetRes.value);
      if (sentryRes.status === 'fulfilled') setSentryData(sentryRes.value);
      if (posthogRes.status === 'fulfilled') setPosthogData(posthogRes.value);

      setLastRefreshed(new Date().toISOString());
    } finally {
      setLoading(false);
    }
  }, [loadProbes]);

  useEffect(() => {
    void ensureGrafanaSession();
    void loadAll();
  }, [ensureGrafanaSession, loadAll]);

  useEffect(() => {
    if (!autoRefresh) return;
    const id = setInterval(() => {
      void loadAll();
    }, 15000);
    return () => clearInterval(id);
  }, [autoRefresh, loadAll]);

  // a source that never answered is unknown, not zero
  const stateOf = (data: unknown): LoadState => (data != null ? 'ready' : lastRefreshed ? 'failed' : 'loading');
  const metricsState = stateOf(promRaw);
  const posthogState = stateOf(posthogData);
  const parsedMetrics = useMemo(() => parsePrometheusText(promRaw ?? ''), [promRaw]);
  const kpis = useMemo(() => {
    const totalReq = sumMetric(parsedMetrics, 'prep404_ai_requests_total');
    const errorReq = sumMetric(parsedMetrics, 'prep404_ai_errors_total');
    const failureReq = sumMetric(parsedMetrics, 'prep404_ai_failures_total');
    const handovers = sumMetric(parsedMetrics, 'prep404_ai_handovers_total');
    const p50 = sumMetric(parsedMetrics, 'prep404_ai_latency_p50_ms');
    const p95 = sumMetric(parsedMetrics, 'prep404_ai_latency_p95_ms');
    return {
      totalReq,
      errorReq,
      failureReq,
      handovers,
      p50,
      p95,
      errorRate: totalReq > 0 ? (errorReq / totalReq) * 100 : 0,
      failureRate: totalReq > 0 ? (failureReq / totalReq) * 100 : 0,
      handoverRate: totalReq > 0 ? (handovers / totalReq) * 100 : 0,
    };
  }, [parsedMetrics]);

  const filteredPromLines = useMemo(() => {
    if (!promRaw) return '';
    const q = promFilter.trim().toLowerCase();
    if (!q) return promRaw;
    return promRaw.split('\n').filter((line) => line.toLowerCase().includes(q)).join('\n');
  }, [promRaw, promFilter]);

  const tabs: Array<{ id: ObsTab; label: string; badge?: string }> = [
    { id: 'compiled', label: 'Compiled All-in-One' },
    { id: 'grafana', label: 'Grafana', badge: grafanaReady ? 'AUTH' : 'LOCKED' },
    {
      id: 'prometheus',
      label: 'Prometheus',
      badge: promStatus?.reachable ? `${promStatus.summary.targetsUp}/${promStatus.summary.targetsTotal} UP` : undefined,
    },
    {
      id: 'sentry',
      label: 'Sentry',
      badge: sentryData?.apiConnected ? `${sentryData.unresolvedCount}` : undefined,
    },
    {
      id: 'posthog',
      label: 'PostHog & Behavior',
      badge: posthogData?.summary?.active_learners_24h != null ? `${posthogData.summary.active_learners_24h} / 24h` : undefined,
    },
  ];

  return (
    <div className="space-y-6 pb-16">
      {/* Header + Controls (Light & Dark Contrast Safe) */}
      <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-emerald-400/20 dark:bg-[#1F2937] sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="inline-flex h-2.5 w-2.5 rounded-full bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.7)]" />
              <h2 className="text-base font-bold text-[#2A1225] dark:text-white">Unified Observability Hub</h2>
              <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-200">
                {fleetStatus?.available ? 'AI Fleet Live' : 'Monitoring Active'}
              </span>
              {lastRefreshed && (
                <span className="text-[11px] text-slate-400 dark:text-slate-400">Updated {formatDate(lastRefreshed)}</span>
              )}
            </div>
            <p className="mt-1.5 text-xs text-slate-400 dark:text-slate-300">
              Compiled master view plus dedicated tabs for auth-proxied Grafana (no anonymous access), Prometheus targets &amp; metrics, Sentry errors, and PostHog learner behavior.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setAutoRefresh((v) => !v)}
              className={`min-h-11 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36] ${
                autoRefresh
                  ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-200'
                  : 'border-slate-300 bg-slate-100 text-slate-300 dark:border-white/[0.12] dark:bg-white/[0.03] dark:text-slate-300'
              }`}
            >
              Auto-refresh 15s: {autoRefresh ? 'ON' : 'OFF'}
            </button>
            <button
              type="button"
              onClick={() => {
                void ensureGrafanaSession();
                void loadAll();
                setIframeKey((k) => k + 1);
              }}
              disabled={loading}
              className="min-h-11 rounded-lg bg-[#FF7A36] px-3.5 py-1.5 text-xs font-bold text-white hover:bg-[#e66c2d] disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]"
            >
              {loading ? 'Syncing…' : 'Refresh All'}
            </button>
          </div>
        </div>

        {/* 5-Tab Bar */}
        <div role="tablist" aria-label="Observability sections" className="mt-5 flex flex-wrap gap-2 border-t border-slate-200/80 pt-4 dark:border-white/[0.08]">
          {tabs.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                role="tab"
                aria-selected={active}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex min-h-11 items-center gap-2 rounded-xl px-4 text-xs font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36] ${
                  active
                    ? 'bg-[#FF7A36] text-white shadow-sm'
                    : 'border border-slate-200 bg-slate-50 text-[#2A1225] hover:bg-slate-100 dark:border-white/[0.1] dark:bg-[#111827] dark:text-slate-200 dark:hover:bg-white/[0.06]'
                }`}
              >
                <span>{tab.label}</span>
                {tab.badge && (
                  <span
                    className={`rounded-md px-1.5 py-0.5 text-[10px] font-mono ${
                      active ? 'bg-black/20 text-white' : 'bg-black/10 text-slate-300 dark:bg-white/10 dark:text-slate-300'
                    }`}
                  >
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </section>

      {/* TAB 1: COMPILED ALL-IN-ONE */}
      {activeTab === 'compiled' && (
        <div className="space-y-6">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <button
              type="button"
              onClick={() => setActiveTab('prometheus')}
              className="min-h-11 rounded-2xl border border-slate-200/80 bg-white p-4 text-left transition hover:border-[#FF7A36]/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36] dark:border-white/[0.08] dark:bg-[#1F2937]"
            >
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-400">Prometheus Targets</p>
              <p className="mt-2 text-2xl font-extrabold text-[#2A1225] dark:text-white">
                {promStatus?.reachable ? `${promStatus.summary.targetsUp} / ${promStatus.summary.targetsTotal}` : '—'}
              </p>
              <p className="mt-1 text-xs text-emerald-700 dark:text-emerald-300">
                {promStatus?.reachable ? 'Live scrape active' : 'Checking Prometheus…'}
              </p>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('sentry')}
              className="min-h-11 rounded-2xl border border-slate-200/80 bg-white p-4 text-left transition hover:border-[#FF7A36]/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36] dark:border-white/[0.08] dark:bg-[#1F2937]"
            >
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-400">Sentry Unresolved</p>
              <p className="mt-2 text-2xl font-extrabold text-[#2A1225] dark:text-white">
                {sentryData?.apiConnected ? sentryData.unresolvedCount : '—'}
              </p>
              <p className="mt-1 text-xs text-slate-400 dark:text-slate-400">
                {sentryData?.apiConnected ? `Connected (${sentryData.org})` : sentryData?.dsnConfigured ? 'DSN active · open Sentry tab' : 'Not configured'}
              </p>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('posthog')}
              className="min-h-11 rounded-2xl border border-slate-200/80 bg-white p-4 text-left transition hover:border-[#FF7A36]/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36] dark:border-white/[0.08] dark:bg-[#1F2937]"
            >
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-400">Learners Active (7d)</p>
              <p className="mt-2 text-2xl font-extrabold text-[#2A1225] dark:text-white">
                {posthogData?.summary?.active_learners_7d ?? '—'}
              </p>
              <p className="mt-1 text-xs text-slate-400 dark:text-slate-400">
                Avg answer: {formatSec(posthogData?.summary?.avg_answer_ms)} · {posthogData?.summary?.events_7d ?? '—'} events
              </p>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('grafana')}
              className="min-h-11 rounded-2xl border border-slate-200/80 bg-white p-4 text-left transition hover:border-[#FF7A36]/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36] dark:border-white/[0.08] dark:bg-[#1F2937]"
            >
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-400">AI Requests &amp; P95</p>
              <p className="mt-2 text-2xl font-extrabold text-[#2A1225] dark:text-white">
                {shown(metricsState, kpis.totalReq.toLocaleString())}
              </p>
              <p className="mt-1 text-xs text-slate-400 dark:text-slate-400">
                Err {shown(metricsState, `${kpis.errorRate.toFixed(1)}%`)} · Handover {shown(metricsState, `${kpis.handoverRate.toFixed(1)}%`)} · P95 {shown(metricsState, formatSec(kpis.p95))}
              </p>
            </button>
          </div>

          {/* Service Readiness Probes */}
          <section className="rounded-2xl border border-slate-200/80 bg-white p-5 dark:border-white/[0.08] dark:bg-[#1F2937]">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/80 pb-3 dark:border-white/[0.08]">
              <h3 className="text-sm font-bold text-[#2A1225] dark:text-white">Microservices &amp; Gateway Readiness</h3>
              <span className="text-xs text-slate-400 dark:text-slate-400">{shown(probesState, probes.length)} services checked{probesState === 'stale' && ' · the last check failed, these are from before'}</span>
            </div>
            {probes.length === 0 ? (
              <p className="py-4 text-xs text-slate-400 dark:text-slate-400">{emptyMessage(probesState, 'service probes', 'No service probes returned yet.')}</p>
            ) : (
              <div className="mt-3 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                {probes.map((probe: any) => {
                  const ok = probe.status === 'ok' || probe.ok === true;
                  return (
                    <div
                      key={probe.service || probe.name}
                      className="flex items-center justify-between rounded-xl border border-slate-200/80 bg-slate-50 px-3.5 py-2.5 dark:border-white/[0.06] dark:bg-[#111827]"
                    >
                      <div>
                        <p className="text-xs font-bold text-[#2A1225] dark:text-white">{probe.service || probe.name}</p>
                        <p className="text-[11px] text-slate-400 dark:text-slate-400">
                          {probe.error || (probe.latencyMs != null ? `${probe.latencyMs}ms` : 'ready')}
                        </p>
                      </div>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                          ok
                            ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-200'
                            : 'bg-rose-500/15 text-rose-700 dark:text-rose-200'
                        }`}
                      >
                        {ok ? 'UP' : 'DEGRADED'}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Compact Top Events + Recent Sentry side-by-side */}
          <div className="grid gap-6 lg:grid-cols-2">
            <section className="rounded-2xl border border-slate-200/80 bg-white p-5 dark:border-white/[0.08] dark:bg-[#1F2937]">
              <div className="flex items-center justify-between border-b border-slate-200/80 pb-3 dark:border-white/[0.08]">
                <h3 className="text-sm font-bold text-[#2A1225] dark:text-white">Top Learner Events (7d)</h3>
                <button type="button" onClick={() => setActiveTab('posthog')} className="min-h-11 px-2 text-xs font-semibold text-[#FF7A36] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]">
                  Open PostHog tab →
                </button>
              </div>
              <div className="mt-3 space-y-2">
                {(posthogData?.topEvents || []).slice(0, 6).map((ev) => (
                  <div key={ev.event_name} className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 text-xs dark:bg-[#111827]">
                    <span className="font-mono text-[#2A1225] dark:text-slate-200">{ev.event_name}</span>
                    <span className="font-semibold text-slate-400 dark:text-slate-300">
                      {ev.count.toLocaleString()} ({ev.unique_users} users)
                    </span>
                  </div>
                ))}
                {(!posthogData?.topEvents || posthogData.topEvents.length === 0) && (
                  <p className="py-3 text-xs text-slate-400 dark:text-slate-400">{emptyMessage(posthogState, 'learner events', 'No behavior events recorded in the last 7 days yet.')}</p>
                )}
              </div>
            </section>

            <section className="rounded-2xl border border-slate-200/80 bg-white p-5 dark:border-white/[0.08] dark:bg-[#1F2937]">
              <div className="flex items-center justify-between border-b border-slate-200/80 pb-3 dark:border-white/[0.08]">
                <h3 className="text-sm font-bold text-[#2A1225] dark:text-white">Sentry Error Health</h3>
                <button type="button" onClick={() => setActiveTab('sentry')} className="min-h-11 px-2 text-xs font-semibold text-[#FF7A36] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]">
                  Open Sentry tab →
                </button>
              </div>
              <div className="mt-3 space-y-2">
                {(sentryData?.issues || []).slice(0, 5).map((issue) => (
                  <a
                    key={issue.id}
                    href={issue.permalink}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="block rounded-lg bg-slate-50 px-3 py-2 text-xs hover:bg-slate-100 dark:bg-[#111827] dark:hover:bg-white/[0.06]"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-bold text-rose-600 dark:text-rose-300">{issue.shortId}</span>
                      <span className="text-[11px] text-slate-400 dark:text-slate-400">{issue.count} events</span>
                    </div>
                    <p className="mt-0.5 truncate font-medium text-[#2A1225] dark:text-slate-200">{issue.title}</p>
                  </a>
                ))}
                {(!sentryData?.issues || sentryData.issues.length === 0) && (
                  <p className="py-3 text-xs text-emerald-700 dark:text-emerald-300">
                    {sentryData?.apiConnected ? '0 unresolved issues in Sentry.' : 'Not connected to this page yet. The Sentry tab shows the errors from our own log.'}
                  </p>
                )}
              </div>
            </section>
          </div>
        </div>
      )}

      {/* TAB 2: GRAFANA (AUTH-PROXIED, ZERO ANONYMOUS) */}
      {activeTab === 'grafana' && (
        <section className="rounded-2xl border border-slate-200/80 bg-white p-5 dark:border-white/[0.08] dark:bg-[#1F2937]">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-[#2A1225] dark:text-white">Grafana Dashboards (Authenticated Staff Proxy)</h3>
              <p className="mt-0.5 text-xs text-slate-400 dark:text-slate-400">
                Anonymous access is disabled. Authenticated via Caddy forward_auth ({grafanaSessionUser || 'initializing session…'}).
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setTallGrafana((v) => !v)}
                className="min-h-11 rounded-lg border border-slate-200 px-3 text-xs font-semibold text-[#2A1225] hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36] dark:border-white/[0.12] dark:text-slate-200 dark:hover:bg-white/[0.06]"
              >
                {tallGrafana ? 'Compact height' : 'Expand height'}
              </button>
              <a
                href={grafanaFullUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-11 items-center rounded-lg bg-[#2E1426] px-3.5 text-xs font-bold text-white hover:bg-[#3E1D34]"
              >
                Open Full Grafana ↗
              </a>
            </div>
          </div>

          {grafanaAuthError && (
            <div role="alert" className="mb-4 rounded-xl border border-rose-400/30 bg-rose-500/10 p-3.5 text-xs text-rose-700 dark:text-rose-200">
              {grafanaAuthError}{' '}
              <button type="button" onClick={() => void ensureGrafanaSession()} className="ml-2 min-h-11 px-2 font-bold underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]">
                Retry auth session
              </button>
            </div>
          )}

          {grafanaReady ? (
            <div className="overflow-hidden rounded-xl border border-slate-200 dark:border-white/[0.08]">
              <iframe
                key={iframeKey}
                src={grafanaEmbedUrl}
                title="Prep404 Grafana AI & Gateway Overview"
                className={`w-full border-0 bg-[#0B1120] ${tallGrafana ? 'h-[900px]' : 'h-[620px]'}`}
              />
            </div>
          ) : (
            <div className="flex h-64 items-center justify-center rounded-xl border border-dashed border-slate-300 text-xs text-slate-400 dark:border-white/[0.12] dark:text-slate-400">
              Establishing authenticated Grafana staff session…
            </div>
          )}
        </section>
      )}

      {/* TAB 3: PROMETHEUS */}
      {activeTab === 'prometheus' && (
        <div className="space-y-5">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {[
              { label: 'Total AI Requests', val: shown(metricsState, kpis.totalReq.toLocaleString()) },
              { label: 'Error Rate', val: shown(metricsState, `${kpis.errorRate.toFixed(2)}%`) },
              { label: 'Failure Rate', val: shown(metricsState, `${kpis.failureRate.toFixed(2)}%`) },
              { label: 'Human Handover', val: shown(metricsState, `${kpis.handoverRate.toFixed(2)}%`) },
              { label: 'Latency P50 / P95', val: shown(metricsState, `${formatSec(kpis.p50)} / ${formatSec(kpis.p95)}`) },
            ].map((item) => (
              <div key={item.label} className="rounded-2xl border border-slate-200/80 bg-white p-4 dark:border-white/[0.08] dark:bg-[#1F2937]">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-400">{item.label}</p>
                <p className="mt-2 text-xl font-extrabold text-[#2A1225] dark:text-white">{item.val}</p>
              </div>
            ))}
          </div>

          <section className="rounded-2xl border border-slate-200/80 bg-white p-5 dark:border-white/[0.08] dark:bg-[#1F2937]">
            <h3 className="text-sm font-bold text-[#2A1225] dark:text-white">Active Prometheus Scrape Targets</h3>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 text-[11px] uppercase text-slate-400 dark:border-white/[0.08] dark:text-slate-400">
                  <tr>
                    <th className="py-2 pr-4">Job</th>
                    <th className="py-2 pr-4">Instance</th>
                    <th className="py-2 pr-4">Health</th>
                    <th className="py-2 pr-4">Last Scrape</th>
                    <th className="py-2">Error</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-white/[0.06]">
                  {(promStatus?.targets || []).map((t) => (
                    <tr key={`${t.job}-${t.instance}`}>
                      <td className="py-2.5 pr-4 font-mono font-semibold text-[#2A1225] dark:text-white">{t.job}</td>
                      <td className="py-2.5 pr-4 font-mono text-slate-400 dark:text-slate-300">{t.instance}</td>
                      <td className="py-2.5 pr-4">
                        <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${t.health === 'up' ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-200' : 'bg-rose-500/15 text-rose-700 dark:text-rose-200'}`}>
                          {t.health}
                        </span>
                      </td>
                      <td className="py-2.5 pr-4 text-slate-400 dark:text-slate-400">{formatDate(t.lastScrape)}</td>
                      <td className="py-2.5 text-rose-600 dark:text-rose-300">{t.lastError || '—'}</td>
                    </tr>
                  ))}
                  {(!promStatus?.targets || promStatus.targets.length === 0) && (
                    <tr>
                      <td colSpan={5} className="py-4 text-slate-400 dark:text-slate-400">{emptyMessage(stateOf(promStatus), 'scrape targets', 'No active scrape targets reported.')}</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>

          <section className="rounded-2xl border border-slate-200/80 bg-white p-5 dark:border-white/[0.08] dark:bg-[#1F2937]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-[#2A1225] dark:text-white">Raw Prometheus Metrics Feed</h3>
              <div className="flex items-center gap-2">
                <input
                  value={promFilter}
                  onChange={(e) => setPromFilter(e.target.value)}
                  placeholder="Filter metrics..."
                  className="h-9 rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs text-[#2A1225] dark:border-white/[0.1] dark:bg-[#111827] dark:text-slate-200"
                />
                <button
                  type="button"
                  onClick={() => setShowRawProm((v) => !v)}
                  className="min-h-11 rounded-lg border border-slate-200 px-3 text-xs font-semibold text-[#2A1225] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36] dark:border-white/[0.1] dark:text-slate-200"
                >
                  {showRawProm ? 'Hide raw' : 'Show raw'}
                </button>
              </div>
            </div>
            {promError && <p className="mt-2 text-xs text-rose-600 dark:text-rose-300">{promError}</p>}
            {showRawProm && (
              <pre className="mt-3 max-h-96 overflow-auto rounded-xl bg-[#0B1120] p-4 font-mono text-[11px] leading-relaxed text-emerald-200">
                {filteredPromLines || 'No metrics lines matched.'}
              </pre>
            )}
          </section>
        </div>
      )}

      {/* TAB 4: SENTRY */}
      {activeTab === 'sentry' && (
        <section className="rounded-2xl border border-slate-200/80 bg-white p-5 dark:border-white/[0.08] dark:bg-[#1F2937]">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/80 pb-4 dark:border-white/[0.08]">
            <div>
              <h3 className="text-sm font-bold text-[#2A1225] dark:text-white">Sentry Crashes &amp; Exceptions</h3>
              <p className="mt-0.5 text-xs text-slate-400 dark:text-slate-400">
                Org: <span className="font-mono">{sentryData?.org || 'prep404'}</span> · DSN: {sentryData?.dsnConfigured ? 'Configured' : 'Missing'} · List: {sentryData?.apiConnected ? 'Connected' : 'Not connected'}
              </p>
            </div>
            <a
              href={sentryData?.dashboardUrl || 'https://prep404.sentry.io/issues/'}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-11 items-center rounded-lg bg-[#2E1426] px-4 text-xs font-bold text-white hover:bg-[#3E1D34]"
            >
              Open Sentry Console ↗
            </a>
          </div>

          {sentryData?.apiError && (
            <div className="mt-4 rounded-xl border border-amber-400/30 bg-amber-500/10 p-3 text-xs text-amber-800 dark:text-amber-200">
              {sentryData.apiError}
            </div>
          )}

          {!sentryData?.apiConnected ? (
            <p className="mt-4 text-sm text-[#5C5650] dark:text-slate-300">
              {sentryData?.apiError ? 'Sentry did not accept our token, so its list cannot be shown here.' : 'Sentry receives our crashes, but its list is not connected to this page yet. It needs a token in the server settings.'} The console button opens it.
            </p>
          ) : sentryData.issues.length === 0 ? (
            <div className="mt-4 rounded-xl border border-emerald-500/25 bg-emerald-500/10 p-4 text-xs font-semibold text-emerald-700 dark:text-emerald-200">
              All clear — 0 unresolved Sentry issues across Prep404 projects.
            </div>
          ) : (
            <div className="mt-4 space-y-2.5">
              {sentryData.issues.map((issue) => (
                <a
                  key={issue.id}
                  href={issue.permalink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200/80 bg-slate-50 p-3.5 transition hover:border-[#FF7A36]/50 dark:border-white/[0.06] dark:bg-[#111827]"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="rounded bg-rose-500/15 px-1.5 py-0.5 font-mono text-[10px] font-bold text-rose-700 dark:text-rose-200">
                        {issue.shortId}
                      </span>
                      <span className="rounded bg-slate-200/80 px-1.5 py-0.5 font-mono text-[10px] text-slate-300 dark:bg-white/10 dark:text-slate-300">
                        {issue.project}
                      </span>
                      <span className="text-[11px] text-slate-400 dark:text-slate-400">Last seen {formatDate(issue.lastSeen)}</span>
                    </div>
                    <p className="mt-1 truncate text-xs font-bold text-[#2A1225] dark:text-white">{issue.title}</p>
                    <p className="truncate font-mono text-[11px] text-slate-400 dark:text-slate-400">{issue.culprit}</p>
                  </div>
                  <div className="text-right text-xs">
                    <p className="font-bold text-[#2A1225] dark:text-white">{issue.count.toLocaleString()} events</p>
                    <p className="text-[11px] text-slate-400 dark:text-slate-400">{issue.userCount} users</p>
                  </div>
                </a>
              ))}
            </div>
          )}
          {!sentryData?.apiConnected && <OwnErrors />}
        </section>
      )}

      {/* TAB 5: POSTHOG & BEHAVIOR TELEMETRY */}
      {activeTab === 'posthog' && (
        <div className="space-y-5">
          <section className="rounded-2xl border border-slate-200/80 bg-white p-5 dark:border-white/[0.08] dark:bg-[#1F2937]">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/80 pb-4 dark:border-white/[0.08]">
              <div>
                <h3 className="text-sm font-bold text-[#2A1225] dark:text-white">PostHog &amp; First-Party Learner Behavior</h3>
                <p className="mt-0.5 text-xs text-slate-400 dark:text-slate-400">
                  Tracks app open times, screen dwell time, per-question answering speed, hesitation, and funnels.
                </p>
              </div>
              <a
                href={posthogData?.dashboardUrl || 'https://us.posthog.com'}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-11 items-center rounded-lg bg-[#2E1426] px-4 text-xs font-bold text-white hover:bg-[#3E1D34]"
              >
                Open PostHog Cloud ↗
              </a>
            </div>

            <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-xl border border-slate-200/80 bg-slate-50 p-3.5 dark:border-white/[0.06] dark:bg-[#111827]">
                <p className="text-[11px] font-bold uppercase text-slate-400 dark:text-slate-400">Active Learners (24h / 7d)</p>
                <p className="mt-1.5 text-xl font-extrabold text-[#2A1225] dark:text-white">
                  {posthogData?.summary?.active_learners_24h ?? '—'} / {posthogData?.summary?.active_learners_7d ?? '—'}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200/80 bg-slate-50 p-3.5 dark:border-white/[0.06] dark:bg-[#111827]">
                <p className="text-[11px] font-bold uppercase text-slate-400 dark:text-slate-400">Events (24h / 7d)</p>
                <p className="mt-1.5 text-xl font-extrabold text-[#2A1225] dark:text-white">
                  {posthogData?.summary?.events_24h?.toLocaleString() ?? '—'} / {posthogData?.summary?.events_7d?.toLocaleString() ?? '—'}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200/80 bg-slate-50 p-3.5 dark:border-white/[0.06] dark:bg-[#111827]">
                <p className="text-[11px] font-bold uppercase text-slate-400 dark:text-slate-400">App Opens / Sessions (7d)</p>
                <p className="mt-1.5 text-xl font-extrabold text-[#2A1225] dark:text-white">
                  {posthogData?.summary?.app_opens_7d ?? '—'} / {posthogData?.summary?.sessions_7d ?? '—'}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200/80 bg-slate-50 p-3.5 dark:border-white/[0.06] dark:bg-[#111827]">
                <p className="text-[11px] font-bold uppercase text-slate-400 dark:text-slate-400">Avg / Median Answer Time</p>
                <p className="mt-1.5 text-xl font-extrabold text-[#2A1225] dark:text-white">
                  {formatSec(posthogData?.summary?.avg_answer_ms)} / {formatSec(posthogData?.summary?.median_answer_ms)}
                </p>
              </div>
            </div>
          </section>

          <div className="grid gap-5 lg:grid-cols-2">
            <section className="rounded-2xl border border-slate-200/80 bg-white p-5 dark:border-white/[0.08] dark:bg-[#1F2937]">
              <h4 className="text-sm font-bold text-[#2A1225] dark:text-white">Top Tracked Events (7d)</h4>
              <div className="mt-3 space-y-2">
                {(posthogData?.topEvents || []).map((ev) => (
                  <div key={ev.event_name} className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 text-xs dark:bg-[#111827]">
                    <span className="font-mono font-semibold text-[#2A1225] dark:text-slate-200">{ev.event_name}</span>
                    <span className="text-slate-400 dark:text-slate-300">{ev.count.toLocaleString()} · {ev.unique_users} learners</span>
                  </div>
                ))}
                {(!posthogData?.topEvents || posthogData.topEvents.length === 0) && (
                  <p className="py-3 text-xs text-slate-400 dark:text-slate-400">{emptyMessage(posthogState, 'learner events', 'No events recorded yet.')}</p>
                )}
              </div>
            </section>

            <section className="rounded-2xl border border-slate-200/80 bg-white p-5 dark:border-white/[0.08] dark:bg-[#1F2937]">
              <h4 className="text-sm font-bold text-[#2A1225] dark:text-white">Top Screens &amp; Average Dwell Time (7d)</h4>
              <div className="mt-3 space-y-2">
                {(posthogData?.topScreens || []).map((sc) => (
                  <div key={sc.screen_name} className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 text-xs dark:bg-[#111827]">
                    <span className="font-mono font-semibold text-[#2A1225] dark:text-slate-200">{sc.screen_name}</span>
                    <span className="text-slate-400 dark:text-slate-300">{sc.views} views · avg {formatSec(sc.avg_duration_ms)}</span>
                  </div>
                ))}
                {(!posthogData?.topScreens || posthogData.topScreens.length === 0) && (
                  <p className="py-3 text-xs text-slate-400 dark:text-slate-400">{emptyMessage(posthogState, 'screen times', 'No screen dwell telemetry recorded yet.')}</p>
                )}
              </div>
            </section>
          </div>
        </div>
      )}
    </div>
  );
}
