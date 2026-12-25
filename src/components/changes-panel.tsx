'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AdminApiClient } from '../lib/api-client';
import { auditActionLabel, auditWords } from '../lib/audit-labels';
import { actorOf, changesOf, onlyLooked, pageWithChanges, searchText, targetName, whereOf, type AuditRow } from '../lib/audit-changes';
import { ConsoleButton, EmptyState, ErrorState, LoadingRows } from './console-ui';

const card = 'rounded-2xl border border-[#E2DED8] bg-white dark:border-white/[0.08] dark:bg-[#1F2937]';
const strong = 'text-[#1A1715] dark:text-white';
const quiet = 'text-[#5C5650] dark:text-slate-300';
const field = 'mt-1 h-11 w-full rounded-xl border border-[#E2DED8] bg-white px-3 text-sm text-[#1A1715] focus:border-[#FF7A36] focus:outline-none dark:border-white/[0.1] dark:bg-[#111827] dark:text-slate-100';
const when = (v: string) => { const d = new Date(v); return Number.isNaN(d.getTime()) ? '' : new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(d); };

/** Who changed what, where, and what it was before. */
export function ChangesPanel() {
  const [rows, setRows] = useState<AuditRow[]>([]);
  const [next, setNext] = useState<string | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [error, setError] = useState('');
  const [more, setMore] = useState(false);
  const [person, setPerson] = useState('');
  const [place, setPlace] = useState('');
  const [text, setText] = useState('');
  const [looks, setLooks] = useState(false);
  const turn = useRef(0);
  // a person can be picked from everybody seen so far, also after the list was narrowed to one
  const [people, setPeople] = useState<Map<string, string>>(new Map());

  const load = useCallback(async (before?: string) => {
    const mine = ++turn.current; if (before) setMore(true); else setState('loading');
    try {
      const got = await pageWithChanges((from) => AdminApiClient.fetchChanges({ before: from, actorId: person || undefined }), before);
      if (mine !== turn.current) return;
      setRows((r) => (before ? [...r, ...got.items] : got.items)); setNext(got.next); setState('ready'); setError('');
      setPeople((p) => { const m = new Map(p); for (const r of got.items) if (r.actor_id) m.set(r.actor_id, actorOf(r)); return m; });
    } catch (e) {
      if (mine !== turn.current) return;
      setError(e instanceof Error ? e.message : 'The changes could not be read.'); if (!before) setState('failed');
    } finally { if (mine === turn.current) setMore(false); }
  }, [person]);
  useEffect(() => { void load(); }, [load]);

  const places = useMemo(() => [...new Set(rows.map((r) => whereOf(r.action)))].sort(), [rows]);
  const words = text.trim().toLowerCase();
  const shown = rows.filter((r) => (looks || !onlyLooked(r.action)) && (!place || whereOf(r.action) === place) && (!words || searchText(r).includes(words)));

  return (
    <div className="space-y-6">
      <section className={`${card} p-5 sm:p-6`}>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <h2 className={`text-base font-bold ${strong}`}>Who changed what</h2>
            <p className={`mt-1.5 max-w-2xl text-sm leading-relaxed ${quiet}`}>Every change staff made in admin, the staff portal and the mentor portal, newest first, with the value before and after. Nobody can edit or delete this list here.</p>
          </div>
          <ConsoleButton onClick={() => void load()}>Refresh</ConsoleButton>
        </div>
        <div className="mt-5 grid gap-4 sm:grid-cols-3">
          <label className={`text-xs font-medium ${quiet}`}>Who
            <select value={person} onChange={(e) => setPerson(e.target.value)} className={field}><option value="">Everybody</option>{[...people].sort((a, b) => a[1].localeCompare(b[1])).map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select>
          </label>
          <label className={`text-xs font-medium ${quiet}`}>Where
            <select value={place} onChange={(e) => setPlace(e.target.value)} className={field}><option value="">Everywhere</option>{(place && !places.includes(place) ? [place, ...places] : places).map((p) => <option key={p} value={p}>{p}</option>)}</select>
          </label>
          <label className={`text-xs font-medium ${quiet}`}>Search in the changes shown
            <input type="search" value={text} onChange={(e) => setText(e.target.value)} placeholder="A name, an exam, a value" className={field} />
          </label>
        </div>
        <label className={`mt-4 inline-flex min-h-11 cursor-pointer items-center gap-3 text-sm ${quiet}`}><input type="checkbox" checked={looks} onChange={(e) => setLooks(e.target.checked)} className="h-5 w-5 accent-[#FF7A36]" />Also show when somebody only looked, like a search in the logs</label>
      </section>

      {error && state === 'ready' && <p role="alert" className="rounded-xl border border-amber-300/40 bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:border-amber-400/25 dark:bg-amber-400/10 dark:text-amber-200">{error}</p>}
      {state === 'loading' ? <LoadingRows count={6} />
        : state === 'failed' ? <ErrorState title="The changes could not be read" description={error} onRetry={() => void load()} />
          : shown.length === 0 ? <EmptyState title={rows.length ? 'No change matches' : 'No changes yet'} description={rows.length ? 'Choose other filters, or show older changes.' : 'The first change that staff make will stand here.'} />
            : <ol className={`${card} divide-y divide-[#E2DED8] dark:divide-white/[0.06]`}>{shown.map((r) => <Row key={r.id} row={r} />)}</ol>}
      {state === 'ready' && next && <ConsoleButton variant="secondary" loading={more} loadingLabel="Loading…" onClick={() => void load(next)}>Show older changes</ConsoleButton>}
    </div>
  );
}

function Row({ row }: { row: AuditRow }) {
  const changes = changesOf(row); const name = targetName(row);
  return (
    <li className="p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <p className={`min-w-0 text-sm font-bold ${strong}`}>{auditActionLabel(row.action)}</p>
        <time dateTime={row.at} className={`text-xs ${quiet}`}>{when(row.at)}</time>
      </div>
      <p className={`mt-1 break-words text-sm ${quiet}`}>
        <span className={`font-semibold ${strong}`}>{actorOf(row)}</span>{row.actor_role && ` (${row.actor_role.replaceAll('_', ' ')})`} in {whereOf(row.action)}
        {row.target_type && <>, {auditWords(row.target_type).toLowerCase()} <span title={row.target_id ?? undefined} className={`font-semibold ${strong}`}>{name}</span></>}
        {row.ip && <>, from {row.ip}</>}
      </p>
      {changes.length > 0 && (
        <details className="mt-3" open={changes.length <= 3}>
          <summary className="inline-flex min-h-11 cursor-pointer items-center text-sm font-semibold text-[#7C2D12] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36] dark:text-[#FDBA74]">{changes.length === 1 ? '1 value' : `${changes.length} values`}</summary>
          <dl className="space-y-2">
            {changes.map((c) => (
              <div key={c.field} className="grid gap-1 text-sm sm:grid-cols-[12rem_minmax(0,1fr)]">
                <dt className={quiet}>{c.field}</dt>
                <dd className={`min-w-0 break-words ${strong}`}>{c.before != null && <><del className="text-[#5C5650] dark:text-slate-400">{c.before}</del> <span aria-hidden="true">→</span><span className="sr-only">became</span> </>}{c.after}</dd>
              </div>
            ))}
          </dl>
        </details>
      )}
    </li>
  );
}
