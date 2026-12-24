'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AdminApiClient } from '../lib/api-client';
import { afterFailure, emptyMessage, shown, type LoadState } from '../lib/load-state';
import { APPS, PLACES, addOlder, aiSummary, kindWords, lineDetails, lineFacts, lineTitle, personOf, placeLabel, reasonWords, requestOf, seconds, type LogLine, type LogQuery } from '../lib/log-lines';
import { ConsoleBadge, ConsoleButton, ConsoleStatCard, EmptyState, ErrorState, LoadingRows } from './console-ui';

type View = 'errors' | 'refused' | 'apps' | 'staff' | 'all' | 'ai';
const VIEWS: ReadonlyArray<{ id: View; label: string; hint: string; query: LogQuery }> = [
  { id: 'errors', label: 'Errors', hint: 'What broke, on the server and on people’s phones.', query: { levels: ['error'] } },
  { id: 'ai', label: 'AI tutor', hint: 'Every question to the AI: how long it took and why some got no answer.', query: { events: ['ai.request'], limit: 500 } },
  { id: 'apps', label: 'On phones and browsers', hint: 'What the app and the portals reported themselves.', query: { sources: APPS } },
  { id: 'refused', label: 'Refused requests', hint: 'Requests the server said no to: not signed in, not allowed, not found.', query: { levels: ['warn'] } },
  { id: 'staff', label: 'Staff actions', hint: 'What staff did. The full record with the old and new values is in the audit history.', query: { events: ['audit'] } },
  { id: 'all', label: 'Everything', hint: 'Every line of every service and app.', query: {} },
];
const TIMES = [[15, 'Last 15 minutes'], [60, 'Last hour'], [1440, 'Last 24 hours'], [10_080, 'Last 7 days'], [43_200, 'Last 30 days']] as const;
const TONES = { error: 'error', warn: 'warning', info: 'neutral' } as const;
const LEVELS = { error: 'Error', warn: 'Warning', info: '' } as const;
const field = 'mt-1 h-11 w-full rounded-xl border border-[#E2DED8] bg-white px-3 text-sm text-[#1A1715] focus:border-[#FF7A36] focus:outline-none dark:border-white/[0.1] dark:bg-[#111827] dark:text-slate-100';
const card = 'rounded-2xl border border-[#E2DED8] bg-white dark:border-white/[0.08] dark:bg-[#1F2937]';

const when = (value: string) => {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '—' : new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'medium' }).format(date);
};

export function LogsPanel() {
  const [view, setView] = useState<View>('errors');
  const [place, setPlace] = useState('');
  const [minutes, setMinutes] = useState(1440);
  const [text, setText] = useState('');
  const [words, setWords] = useState('');
  const [only, setOnly] = useState<{ requestId?: string; userId?: string }>({});
  const [live, setLive] = useState(false);
  const [lines, setLines] = useState<LogLine[]>([]);
  const [next, setNext] = useState<string | null>(null);
  const [state, setState] = useState<LoadState>('loading');
  const [error, setError] = useState('');
  const [older, setOlder] = useState(false);
  const [olderError, setOlderError] = useState('');
  const asked = useRef(0);
  /** Which list is on screen: it changes with the filters and with Refresh, not with a live update. */
  const list = useRef(0);
  /** Somebody asked for older lines, so a live update adds to the list and leaves them there. */
  const paged = useRef(false);
  /** Requests still on their way. A live update waits for them, or a slow server would never get to answer one. */
  const pending = useRef(0);
  const current = VIEWS.find((v) => v.id === view)!;
  const narrowed = Boolean(only.requestId || only.userId);

  useEffect(() => { const t = setTimeout(() => setWords(text.trim()), 400); return () => clearTimeout(t); }, [text]);

  // One request or one person: every place and level, or the cause would stay hidden behind the chosen view.
  const query = useCallback((extra: LogQuery = {}): LogQuery => {
    const base = narrowed ? {} : current.query;
    return { ...base, ...(place ? { sources: [place] } : {}), text: words, ...only, from: new Date(Date.now() - minutes * 60_000), ...extra };
  }, [current, minutes, narrowed, only, place, words]);

  const load = useCallback(async (again = false) => {
    if (again && pending.current > 0) return;
    pending.current += 1;
    const turn = ++asked.current;
    if (!again) { list.current += 1; paged.current = false; setState('loading'); setLines([]); setNext(null); setOlderError(''); }
    try {
      const got = await AdminApiClient.fetchLogs(query({ again }));
      if (turn !== asked.current) return;
      if (paged.current) setLines((l) => addOlder(got.items, l)); else { setLines(got.items); setNext(got.next); }
      setState('ready'); setError('');
    } catch (e) {
      if (turn !== asked.current) return;
      setState(afterFailure); setError(e instanceof Error ? e.message : 'The log could not be read.');
    } finally { pending.current -= 1; }
  }, [query]);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => { if (!live) return; const t = setInterval(() => void load(true), 10_000); return () => clearInterval(t); }, [live, load]);

  const loadOlder = async () => {
    if (!next) return;
    const turn = list.current; paged.current = true; setOlder(true); setOlderError('');
    try {
      const got = await AdminApiClient.fetchLogs(query({ to: new Date(new Date(next).getTime() + 1), again: true }));
      if (turn === list.current) { setLines((l) => addOlder(l, got.items)); setNext(got.next); }
    } catch (e) { if (turn === list.current) setOlderError(e instanceof Error ? e.message : 'Older lines could not be read.'); } finally { setOlder(false); }
  };

  const show = (filter: { requestId?: string; userId?: string }) => { setOnly(filter); setView('all'); setPlace(''); setText(''); setWords(''); };

  return (
    <div className="space-y-6 pb-16">
      <section className={`${card} space-y-5 p-5 sm:p-6`}>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <h2 className="text-base font-bold text-[#1A1715] dark:text-white">What happened</h2>
            <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-[#5C5650] dark:text-slate-300">
              Every request, error, staff action and AI question of the last 30 days, from every service and app. It holds no names, no emails and nothing people typed.
            </p>
          </div>
          <div className="flex flex-wrap gap-2.5">
            <ConsoleButton variant="secondary" aria-pressed={live} onClick={() => setLive((v) => !v)}>{live ? 'Live: on' : 'Live: off'}</ConsoleButton>
            <ConsoleButton loading={state === 'loading'} loadingLabel="Loading…" onClick={() => void load()}>Refresh</ConsoleButton>
          </div>
        </div>

        {narrowed ? (
          <div className="flex flex-wrap items-center gap-3 rounded-xl bg-[#FFF4ED] px-4 py-3 text-sm text-[#7C2D12] dark:bg-[#FF7A36]/10 dark:text-[#FDBA74]">
            <span className="min-w-0 break-all">{only.requestId ? <>Everything about one request <code className="font-mono text-xs">{only.requestId}</code></> : <>Everything one person did <code className="font-mono text-xs">{only.userId}</code></>}</span>
            <ConsoleButton variant="ghost" onClick={() => { setOnly({}); setView('errors'); }}>Show all again</ConsoleButton>
          </div>
        ) : (
          <div>
            <div role="group" aria-label="What to show" className="flex flex-wrap gap-2.5">
              {VIEWS.map((v) => (
                <button key={v.id} type="button" aria-pressed={view === v.id} onClick={() => { setView(v.id); setPlace(''); }}
                  className={`min-h-11 rounded-xl px-4 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36] ${view === v.id
                    ? 'bg-[#FF7A36] text-white' : 'border border-[#E2DED8] bg-white text-[#1A1715] hover:bg-[#F7F5F2] dark:border-white/[0.12] dark:bg-[#111827] dark:text-slate-200 dark:hover:bg-white/[0.06]'}`}>
                  {v.label}
                </button>
              ))}
            </div>
            <p className="mt-3 text-sm text-[#5C5650] dark:text-slate-400">{current.hint}</p>
          </div>
        )}

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,2fr)]">
          <label className="text-xs font-medium text-[#5C5650] dark:text-slate-400">When
            <select value={minutes} onChange={(e) => setMinutes(Number(e.target.value))} className={field}>
              {TIMES.map(([m, label]) => <option key={m} value={m}>{label}</option>)}
            </select>
          </label>
          {view !== 'ai' && <label className="text-xs font-medium text-[#5C5650] dark:text-slate-400">Where
            <select value={place} onChange={(e) => setPlace(e.target.value)} className={field}>
              <option value="">{view === 'apps' && !narrowed ? 'All apps' : 'Everywhere'}</option>
              {PLACES.filter((g) => view !== 'apps' || g.items[0].id === 'app').map((g) => (
                <optgroup key={g.group} label={g.group}>{g.items.map((i) => <option key={i.id} value={i.id}>{i.label}</option>)}</optgroup>
              ))}
            </select>
          </label>}
          <label className="text-xs font-medium text-[#5C5650] dark:text-slate-400 sm:col-span-2 lg:col-span-1">Search in the lines
            <input type="search" value={text} onChange={(e) => setText(e.target.value)} placeholder="An address, a word, an error" className={field} />
          </label>
        </div>
      </section>

      {error && state === 'stale' && <p role="alert" className="rounded-xl border border-amber-300/40 bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:border-amber-400/25 dark:bg-amber-400/10 dark:text-amber-200">{error}{lines.length > 0 && ' The lines below are from before.'}</p>}
      {view === 'ai' && !narrowed
        ? <AiQuestions lines={lines} state={state} more={next !== null} error={error} retry={() => void load()} onPerson={(userId) => show({ userId })} />
        : state === 'loading' ? <LoadingRows count={6} />
          : state === 'failed' ? <ErrorState title="The log could not be read" description={`${error} This does not mean that nothing happened.`} onRetry={() => void load()} />
            : lines.length === 0 ? <EmptyState title={state !== 'ready' ? 'Not known right now' : view === 'errors' && !narrowed && !words && !place ? 'No errors' : 'Nothing found'} description={state !== 'ready' ? emptyMessage(state, 'the lines', '') : words || place || narrowed ? 'Try a longer time, or fewer filters.' : 'Nothing of this kind happened in this time.'} />
              : <Lines lines={lines} onRequest={(requestId) => show({ requestId })} onPerson={(userId) => show({ userId })} />}
      {olderError && <p role="alert" className="text-center text-sm text-rose-700 dark:text-rose-300">{olderError} The older lines are not shown; try again.</p>}
      {next && view !== 'ai' && state !== 'loading' && <div className="flex justify-center"><ConsoleButton variant="secondary" loading={older} loadingLabel="Loading…" onClick={() => void loadOlder()}>Show older lines</ConsoleButton></div>}
    </div>
  );
}

function Lines({ lines, onRequest, onPerson }: { lines: LogLine[]; onRequest: (id: string) => void; onPerson: (id: string) => void }) {
  const [open, setOpen] = useState<string | null>(null);
  return (
    <ul className={`${card} divide-y divide-[#EFECE6] overflow-hidden dark:divide-white/[0.06]`} aria-label="Lines, newest first">
      {lines.map((l, i) => {
        const id = `${l.at}-${i}`; const isOpen = open === id; const facts = lineFacts(l); const request = requestOf(l); const person = personOf(l);
        return (
          <li key={id}>
            <button type="button" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : id)}
              className="flex min-h-11 w-full flex-col gap-2 px-5 py-4 text-left transition-colors hover:bg-[#FBFAF8] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#FF7A36] dark:hover:bg-white/[0.03] lg:grid lg:grid-cols-[12rem_11rem_minmax(0,1fr)_auto] lg:items-center lg:gap-5">
              <span className="flex flex-wrap items-center justify-between gap-2 lg:contents">
                <time dateTime={l.at} className="text-xs text-[#5C5650] dark:text-slate-400">{when(l.at)}</time>
                <span className="lg:justify-self-start"><ConsoleBadge tone={TONES[l.level]}>{LEVELS[l.level] && <span className="sr-only">{LEVELS[l.level]}: </span>}{placeLabel(l.source)}</ConsoleBadge></span>
              </span>
              <span className="min-w-0 break-words text-sm font-medium leading-relaxed text-[#1A1715] dark:text-slate-100">{lineTitle(l)}</span>
              {facts.length > 0 && <span className="text-xs tabular-nums text-[#5C5650] dark:text-slate-400 lg:text-right">{facts.join(' · ')}</span>}
            </button>
            {isOpen && (
              <div className="space-y-4 bg-[#FBFAF8] px-5 pb-5 pt-1 dark:bg-black/10">
                {(request || person) && <div className="flex flex-wrap gap-2.5">
                  {request && <ConsoleButton variant="secondary" onClick={() => onRequest(request)}>Follow this request</ConsoleButton>}
                  {person && <ConsoleButton variant="secondary" onClick={() => onPerson(person)}>Everything this person did</ConsoleButton>}
                </div>}
                <dl className="grid gap-x-6 gap-y-2.5 text-xs sm:grid-cols-[9rem_minmax(0,1fr)]">
                  {l.message && l.message !== lineTitle(l) && <><dt className="font-semibold text-[#5C5650] dark:text-slate-400">line</dt><dd className="whitespace-pre-wrap break-words text-[#1A1715] dark:text-slate-200">{l.message}</dd></>}
                  {lineDetails(l).map(([key, value]) => (
                    <React.Fragment key={key}>
                      <dt className="font-semibold text-[#5C5650] dark:text-slate-400">{key}</dt>
                      <dd className="whitespace-pre-wrap break-words font-mono text-[#1A1715] dark:text-slate-200">{value}</dd>
                    </React.Fragment>
                  ))}
                </dl>
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

function AiQuestions({ lines, state, more, error, retry, onPerson }: { lines: LogLine[]; state: LoadState; more: boolean; error: string; retry: () => void; onPerson: (id: string) => void }) {
  const sum = aiSummary(lines); const lost = sum.asked - sum.answered;
  const share = sum.asked ? Math.round((sum.answered / sum.asked) * 100) : null;
  if (state === 'failed') return <ErrorState title="The log could not be read" description={`${error} This does not mean that nobody asked.`} onRetry={retry} />;
  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <ConsoleStatCard label="Questions asked" value={shown(state, sum.asked)} caption={more ? 'The newest 500 of this time' : 'In the chosen time'} />
        <ConsoleStatCard label="Got an answer" value={shown(state, share == null ? '—' : `${share}%`)} caption={shown(state, lost ? `${lost} got none` : 'None was left without') } tone={lost ? 'error' : 'default'} />
        <ConsoleStatCard label="Usual time" value={shown(state, seconds(sum.typicalMs) ?? '—')} caption={shown(state, `Slowest 1 in 20: ${seconds(sum.slowMs) ?? '—'}`)} />
        <ConsoleStatCard label="Model was asleep" value={shown(state, sum.woke)} caption="It sleeps after two quiet minutes and needs about a minute to wake" />
      </div>
      {sum.reasons.length > 0 && <section className={`${card} p-5`}>
        <h3 className="text-sm font-bold text-[#1A1715] dark:text-white">Why some got no answer</h3>
        <ul className="mt-3 space-y-2 text-sm text-[#3B3632] dark:text-slate-300">{sum.reasons.map((r) => <li key={r.words}><strong className="tabular-nums">{r.count}×</strong> {r.words}</li>)}</ul>
      </section>}
      {lines.length === 0 ? (state === 'loading' ? <LoadingRows count={5} /> : <EmptyState title="No questions" description={emptyMessage(state, 'the questions', 'Nobody asked the AI anything in this time.')} />) : (
        <ul className={`${card} divide-y divide-[#EFECE6] overflow-hidden dark:divide-white/[0.06]`} aria-label="Questions to the AI, newest first">
          {lines.map((l, i) => {
            const d = l.data; const ok = d.outcome === 'ok'; const person = personOf(l);
            const steps = [d.queueMs >= 1000 && `${seconds(d.queueMs)} in line`, d.woke && 'the model was asleep', d.tries > 1 && `${d.tries} tries`, d.outputTokens && `${d.outputTokens} word pieces`].filter(Boolean);
            return (
              <li key={`${l.at}-${i}`} className="flex flex-col gap-2 px-5 py-4 lg:grid lg:grid-cols-[12rem_12rem_minmax(0,1fr)_5rem_auto] lg:items-center lg:gap-5">
                <time dateTime={l.at} className="text-xs text-[#5C5650] dark:text-slate-400">{when(l.at)}</time>
                <span className="text-sm text-[#1A1715] dark:text-slate-200">{kindWords(d.kind)}</span>
                <span className="min-w-0">
                  <ConsoleBadge tone={ok ? 'success' : 'error'}>{ok ? 'Answered' : 'No answer'}</ConsoleBadge>
                  {!ok && <span className="ml-2 text-sm text-[#1A1715] dark:text-slate-200">{reasonWords(d.reason)}</span>}
                  {steps.length > 0 && <span className="mt-1.5 block text-xs text-[#5C5650] dark:text-slate-400">{steps.join(' · ')}</span>}
                </span>
                <span className="text-sm font-semibold tabular-nums text-[#1A1715] dark:text-white">{seconds(d.totalMs) ?? '—'}</span>
                {person ? <ConsoleButton variant="ghost" onClick={() => onPerson(person)}>This person</ConsoleButton> : <span />}
              </li>
            );
          })}
        </ul>
      )}
      <p className="text-xs text-[#5C5650] dark:text-slate-400">What people ask and what the tutor answers is not in the log. Reported answers are under Tutor response reports.</p>
    </div>
  );
}
