'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { AdminApiClient } from '../lib/api-client';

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

const formatDate = (value?: string) => {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '—' : new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(date);
};

export function ObservabilityPanel({ opsData }: { opsData: any }) {
  const apiBase = (process.env.NEXT_PUBLIC_API_URL || 'https://api.prep404.app').replace(/\/$/, '');
  const grafanaEmbedUrl =
    process.env.NEXT_PUBLIC_GRAFANA_URL ||
    `${apiBase}/grafana/d/prep404-ai-gateway-overview?orgId=1&kiosk&theme=dark&refresh=15s`;
  const grafanaFullUrl =
    process.env.NEXT_PUBLIC_GRAFANA_URL ||
    `${apiBase}/grafana/d/prep404-ai-gateway-overview?orgId=1&theme=dark&refresh=15s`;

  const [promRaw, setPromRaw] = useState<string>('');
  const [promError, setPromError] = useState<string | null>(null);
  const [promLoading, setPromLoading] = useState<boolean>(false);
  const [promFilter, setPromFilter] = useState<string>('');
  const [showRawProm, setShowRawProm] = useState<boolean>(false);
  const [autoRefresh, setAutoRefresh] = useState<boolean>(true);
  const [tallGrafana, setTallGrafana] = useState<boolean>(false);
  const [lastRefreshed, setLastRefreshed] = useState<string | null>(null);
  const [fleetStatus, setFleetStatus] = useState<any>(null);
  const [iframeKey, setIframeKey] = useState<number>(0);

  const loadMetrics = useCallback(async () => {
    setPromLoading(true);
    setPromError(null);
    try {
      const [promRes, fleetRes] = await Promise.allSettled([
        AdminApiClient.fetchPrometheusMetrics(),
        AdminApiClient.fetchAiFleetStatus(),
      ]);
      if (promRes.status === 'fulfilled') {
        setPromRaw(promRes.value);
      } else {
        setPromError(promRes.reason instanceof Error ? promRes.reason.message : 'Unable to fetch Prometheus metrics');
      }
      if (fleetRes.status === 'fulfilled') {
        setFleetStatus(fleetRes.value);
      }
      setLastRefreshed(new Date().toISOString());
    } finally {
      setPromLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadMetrics();
  }, [loadMetrics]);

  useEffect(() => {
    if (!autoRefresh) return;
    const id = setInterval(() => {
      void loadMetrics();
    }, 15000);
    return () => clearInterval(id);
  }, [autoRefresh, loadMetrics]);

  const parsedMetrics = useMemo(() => parsePrometheusText(promRaw), [promRaw]);

  const kpis = useMemo(() => {
    const totalReq = sumMetric(parsedMetrics, 'prep404_ai_requests_total');
    const errorReq = sumMetric(parsedMetrics, 'prep404_ai_errors_total');
    const failureReq = sumMetric(parsedMetrics, 'prep404_ai_failures_total');
    const handovers = sumMetric(parsedMetrics, 'prep404_ai_handovers_total');
    const p50 = sumMetric(parsedMetrics, 'prep404_ai_latency_ms_p50');
    const p95 = sumMetric(parsedMetrics, 'prep404_ai_latency_ms_p95');
    const errorRate = totalReq > 0 ? (errorReq / totalReq) * 100 : 0;
    const failureRate = totalReq > 0 ? (failureReq / totalReq) * 100 : 0;
    const handoverRate = totalReq > 0 ? (handovers / totalReq) * 100 : 0;
    return { totalReq, errorReq, failureReq, handovers, p50, p95, errorRate, failureRate, handoverRate };
  }, [parsedMetrics]);

  const filteredPromLines = useMemo(() => {
    if (!promRaw) return '';
    const q = promFilter.trim().toLowerCase();
    if (!q) return promRaw;
    return promRaw
      .split('\n')
      .filter((line) => line.toLowerCase().includes(q))
      .join('\n');
  }, [promRaw, promFilter]);

  return (
    <div className="space-y-6">
      {/* Header + Controls */}
      <section className="rounded-2xl border border-emerald-400/20 bg-gradient-to-br from-[#1B2538] via-[#1F2937] to-[#172030] p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2.5">
              <span className="inline-flex h-2.5 w-2.5 rounded-full bg-emerald-400 shadow-[0_0_10px_rgba(52,211,153,0.8)]" />
              <h2 className="text-base font-bold text-white">Grafana &amp; Prometheus Live Observability</h2>
              <span className="rounded-full border border-emerald-400/25 bg-emerald-400/10 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-emerald-200">
                {fleetStatus?.available ? 'AI Fleet Live' : 'Monitoring Active'}
              </span>
            </div>
            <p className="mt-1.5 text-xs text-slate-300">
              Real-time Prometheus scrape metrics (error rate, failure rate, human handover rate, latency) and embedded Grafana dashboards for Prep404 AI &amp; API Gateway.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setAutoRefresh((v) => !v)}
              className={`min-h-11 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36] ${
                autoRefresh
                  ? 'border-emerald-400/30 bg-emerald-400/10 text-emerald-200'
                  : 'border-white/[0.12] bg-white/[0.03] text-slate-300'
              }`}
            >
              Auto-refresh 15s: {autoRefresh ? 'ON' : 'OFF'}
            </button>
            <button
              type="button"
              onClick={() => {
                void loadMetrics();
                setIframeKey((k) => k + 1);
              }}
              disabled={promLoading}
              className="min-h-11 rounded-lg bg-[#FF7A36] px-3.5 py-1.5 text-xs font-bold text-white hover:bg-[#e66c2d] disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]"
            >
              {promLoading ? 'Scraping…' : 'Refresh Now'}
            </button>
            <a
              href={grafanaFullUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-11 items-center rounded-lg border border-white/[0.14] bg-white/[0.04] px-3.5 py-1.5 text-xs font-semibold text-slate-100 hover:bg-white/[0.08] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]"
            >
              Grafana ↗
            </a>
            <a
              href="https://prep404.sentry.io/issues/"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-11 items-center rounded-lg border border-violet-400/30 bg-violet-400/10 px-3.5 py-1.5 text-xs font-semibold text-violet-200 hover:bg-violet-400/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]"
            >
              Sentry Errors ↗
            </a>
            <a
              href="https://us.posthog.com/"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-11 items-center rounded-lg border border-sky-400/30 bg-sky-400/10 px-3.5 py-1.5 text-xs font-semibold text-sky-200 hover:bg-sky-400/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]"
            >
              PostHog Behavior ↗
            </a>
          </div>
        </div>

        {/* Live Prometheus KPI Strip */}
        <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
          <div className="rounded-xl border border-white/[0.08] bg-[#111827]/80 p-3.5">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">AI Requests</div>
            <div className="mt-1.5 text-xl font-bold text-white">{kpis.totalReq.toLocaleString()}</div>
            <div className="mt-0.5 text-[10px] text-slate-400">Prometheus counter</div>
          </div>
          <div className="rounded-xl border border-white/[0.08] bg-[#111827]/80 p-3.5">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">Error Rate</div>
            <div className={`mt-1.5 text-xl font-bold ${kpis.errorRate > 5 ? 'text-rose-300' : 'text-emerald-300'}`}>
              {kpis.errorRate.toFixed(2)}%
            </div>
            <div className="mt-0.5 text-[10px] text-slate-400">{kpis.errorReq.toLocaleString()} errors</div>
          </div>
          <div className="rounded-xl border border-white/[0.08] bg-[#111827]/80 p-3.5">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">Failure Rate</div>
            <div className={`mt-1.5 text-xl font-bold ${kpis.failureRate > 5 ? 'text-amber-300' : 'text-emerald-300'}`}>
              {kpis.failureRate.toFixed(2)}%
            </div>
            <div className="mt-0.5 text-[10px] text-slate-400">{kpis.failureReq.toLocaleString()} failures</div>
          </div>
          <div className="rounded-xl border border-white/[0.08] bg-[#111827]/80 p-3.5">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">Human Handover</div>
            <div className="mt-1.5 text-xl font-bold text-sky-300">{kpis.handoverRate.toFixed(2)}%</div>
            <div className="mt-0.5 text-[10px] text-slate-400">{kpis.handovers.toLocaleString()} escalations</div>
          </div>
          <div className="rounded-xl border border-white/[0.08] bg-[#111827]/80 p-3.5">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">Latency P50 / P95</div>
            <div className="mt-1.5 text-xl font-bold text-white">
              {Math.round(kpis.p50)} / {Math.round(kpis.p95)} <span className="text-xs font-normal text-slate-400">ms</span>
            </div>
            <div className="mt-0.5 text-[10px] text-slate-400">Gateway AI stream</div>
          </div>
          <div className="rounded-xl border border-white/[0.08] bg-[#111827]/80 p-3.5">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">Model Fleet</div>
            <div className={`mt-1.5 text-xl font-bold ${fleetStatus?.available ? 'text-emerald-300' : 'text-amber-300'}`}>
              {fleetStatus?.available ? 'Online' : 'Standby'}
            </div>
            <div className="mt-0.5 truncate text-[10px] text-slate-400">
              {fleetStatus?.primary || 'Modal Multi-LoRA'}
            </div>
          </div>
        </div>
        {lastRefreshed && (
          <div className="mt-3 text-[11px] text-slate-400">
            Last Prometheus scrape: {formatDate(lastRefreshed)} · {parsedMetrics.length} active metric series
          </div>
        )}
      </section>

      {/* Embedded Grafana Dashboard */}
      <section className="overflow-hidden rounded-2xl border border-white/[0.08] bg-[#1F2937]">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.06] px-5 py-3.5">
          <div>
            <h3 className="text-sm font-semibold text-white">Grafana Live Dashboard</h3>
            <p className="text-xs text-slate-400">Embedded from {apiBase}/grafana (anonymous dark viewer enabled)</p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setTallGrafana((v) => !v)}
              className="min-h-11 rounded-lg border border-white/[0.12] px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-white/[0.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]"
            >
              {tallGrafana ? 'Compact Height' : 'Expand Height'}
            </button>
          </div>
        </div>
        <div className="bg-[#111827]">
          <iframe
            key={iframeKey}
            title="Prep404 Grafana Observability Dashboard"
            src={grafanaEmbedUrl}
            className={`${tallGrafana ? 'h-[780px]' : 'h-[560px]'} w-full border-0 transition-all`}
          />
        </div>
      </section>

      {/* Authenticated Prometheus Metrics Explorer */}
      <section className="rounded-2xl border border-white/[0.08] bg-[#1F2937] p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-white">Prometheus Live Metrics Feed</h3>
            <p className="mt-0.5 text-xs text-slate-400">
              Authenticated live scrape from <code className="text-slate-300">/api/v2/management/ai/prometheus</code>
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="search"
              value={promFilter}
              onChange={(e) => {
                setPromFilter(e.target.value);
                if (!showRawProm) setShowRawProm(true);
              }}
              placeholder="Filter metrics (e.g. latency, handover)…"
              className="h-11 rounded-lg border border-white/[0.1] bg-[#111827] px-3 text-xs text-slate-200 placeholder:text-slate-400 focus:border-[#FF7A36] focus:outline-none"
            />
            <button
              type="button"
              onClick={() => setShowRawProm((v) => !v)}
              className="h-11 min-h-11 rounded-lg border border-white/[0.12] px-3 text-xs font-semibold text-slate-200 hover:bg-white/[0.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]"
            >
              {showRawProm ? 'Hide Raw Feed' : 'Inspect Raw Prometheus'}
            </button>
          </div>
        </div>

        {promError && (
          <p className="mt-3 rounded-lg border border-rose-400/20 bg-rose-400/10 px-3 py-2 text-xs text-rose-200">
            {promError}
          </p>
        )}

        {showRawProm && (
          <pre className="mt-4 max-h-80 overflow-auto rounded-xl border border-white/[0.08] bg-[#0B101B] p-4 font-mono text-[11px] leading-relaxed text-emerald-200/90">
            {filteredPromLines || (promLoading ? 'Loading Prometheus metrics…' : 'No matching metric lines.')}
          </pre>
        )}
      </section>

      {/* Service Readiness & Infrastructure Probes */}
      {opsData && (
        <section className="space-y-4">
          <div className="rounded-2xl border border-white/[0.07] bg-[#1F2937] p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-white">Service Readiness &amp; Infrastructure Probes</h3>
                <p className="mt-1 text-xs text-slate-400">Read-only dependency checks · {formatDate(opsData.checkedAt)}</p>
              </div>
              <span
                className={`rounded-full px-3 py-1 text-xs font-bold uppercase ${
                  opsData.status === 'operational'
                    ? 'bg-emerald-300/10 text-emerald-200'
                    : 'bg-amber-300/10 text-amber-100'
                }`}
              >
                {opsData.status || 'unknown'}
              </span>
            </div>
            <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {Object.entries(opsData.services || {}).map(([name, status]) => {
                const value = String(status);
                const tone = ['healthy', 'reachable', 'ready'].includes(value)
                  ? 'text-emerald-200'
                  : value.includes('degraded') || value === 'not_configured'
                    ? 'text-amber-100'
                    : 'text-rose-200';
                return (
                  <div
                    key={name}
                    className="flex min-w-0 items-center justify-between gap-3 rounded-xl border border-white/[0.07] bg-[#111827] p-4"
                  >
                    <span className="text-sm capitalize text-slate-300">{name.replaceAll('_', ' ')}</span>
                    <span className={`text-right text-xs font-semibold uppercase ${tone}`}>{value.replaceAll('_', ' ')}</span>
                  </div>
                );
              })}
            </div>
            <div className="mt-4 rounded-xl border border-white/[0.07] bg-white/[0.02] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-300">Exam submission dependency probe</h4>
                <span
                  className={`text-xs font-bold uppercase ${
                    opsData.submissionReadiness?.status === 'ready'
                      ? 'text-emerald-200'
                      : opsData.submissionReadiness?.status === 'degraded'
                        ? 'text-amber-100'
                        : 'text-rose-200'
                  }`}
                >
                  {opsData.submissionReadiness?.status || 'unknown'}
                </span>
              </div>
              <p className="mt-2 text-xs leading-relaxed text-slate-400">
                {opsData.submissionReadiness?.note || 'Submission dependency details are unavailable.'}
              </p>
              <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-[11px] text-slate-400">
                <span>
                  Database response:{' '}
                  {opsData.submissionReadiness?.databaseLatencyMs == null
                    ? 'unavailable'
                    : `${opsData.submissionReadiness.databaseLatencyMs} ms`}
                </span>
                <span>
                  Redis response:{' '}
                  {opsData.submissionReadiness?.redisLatencyMs == null
                    ? 'unavailable'
                    : `${opsData.submissionReadiness.redisLatencyMs} ms`}
                </span>
                <span>Idempotency index: {opsData.submissionReadiness?.idempotencyIndex || 'unknown'}</span>
                <span>
                  DB pool: {opsData.databasePool?.idle ?? '—'} idle / {opsData.databasePool?.total ?? '—'} total ·{' '}
                  {opsData.databasePool?.waiting ?? '—'} waiting
                </span>
              </div>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
