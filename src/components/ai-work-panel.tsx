'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AdminApiClient } from '../lib/api-client';
import { CAUSES, outcome, stepWords, type AiCheck, type AiWork, type Doer } from '../lib/ai-work';
import { afterFailure, type LoadState } from '../lib/load-state';
import { ConsoleBadge, ConsoleButton, ConsoleStatCard, EmptyState, ErrorState, LoadingRows } from './console-ui';
import { KaTeXPreview } from './katex-preview';

const card = 'rounded-2xl border border-[#E2DED8] bg-white dark:border-white/[0.08] dark:bg-[#1F2937]';
const quiet = 'text-sm text-[#5C5650] dark:text-slate-300';
const strong = 'text-[#1A1715] dark:text-white';
const DOER: Record<Doer, string> = {
  AI: 'bg-[#FFEDE2] text-[#7C2D12] dark:bg-[#FF7A36]/20 dark:text-[#FDBA74]',
  Calculated: 'bg-[#EDEAE5] text-[#3F3A36] dark:bg-white/[0.08] dark:text-slate-200',
  Student: 'bg-[#DCFCE7] text-[#14532D] dark:bg-emerald-400/15 dark:text-emerald-200',
};
const clock = (at: string) => { const d = new Date(at); return Number.isNaN(d.getTime()) ? '' : new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'medium' }).format(d); };
const letter = (n: number) => 'ABCDEF'[n - 1] ?? '?';

const Formulas = ({ content }: { content: string }) => <KaTeXPreview content={content} formula="text-inherit" />;

export function AiWorkPanel() {
  const [work, setWork] = useState<AiWork | null>(null);
  const [topics, setTopics] = useState<Map<number, string>>(new Map());
  const [state, setState] = useState<LoadState>('loading');
  const [error, setError] = useState('');
  const [live, setLive] = useState(true);
  const busy = useRef(false);

  const load = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    try { setWork(await AdminApiClient.fetchAiWork()); setState('ready'); setError(''); }
    catch (e) { setState(afterFailure); setError(e instanceof Error ? e.message : 'The AI’s work could not be read.'); }
    finally { busy.current = false; }
  }, []);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => { if (!live) return; const t = setInterval(() => void load(), 5_000); return () => clearInterval(t); }, [live, load]);
  // names only: without them the page still works
  useEffect(() => {
    AdminApiClient.fetchCurriculum()
      .then((tree) => setTopics(new Map(tree.flatMap((s) => s.topics.map((t) => [Number(t.id), t.name] as const)))))
      .catch(() => {});
  }, []);

  const t = work?.totals;
  return (
    <div className="space-y-6 pb-16">
      <section className={`${card} flex flex-wrap items-start justify-between gap-4 p-5 sm:p-6`}>
        <div className="min-w-0">
          <h2 className={`text-base font-bold ${strong}`}>Why students get it wrong</h2>
          <p className={`mt-1.5 max-w-2xl leading-relaxed ${quiet}`}>
            After three wrong answers in a topic, the AI looks for the one cause behind them. Every step it took is here, with its time. No student is named.
          </p>
        </div>
        <div className="flex flex-wrap gap-2.5">
          <ConsoleButton variant="secondary" aria-pressed={live} onClick={() => setLive((v) => !v)}>{live ? 'Live: on' : 'Live: off'}</ConsoleButton>
          <ConsoleButton onClick={() => void load()}>Refresh</ConsoleButton>
        </div>
      </section>

      {error && state === 'stale' && <p role="alert" className="rounded-xl border border-amber-300/40 bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:border-amber-400/25 dark:bg-amber-400/10 dark:text-amber-200">{error} What you see is from before.</p>}
      {state === 'loading' ? <LoadingRows count={4} />
        : state === 'failed' || !work || !t ? <ErrorState title="The AI’s work could not be read" description={error} onRetry={() => { setState('loading'); void load(); }} />
          : (
            <>
              <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
                <ConsoleStatCard label="Topics checked" value={String(t.checks)} caption={t.waiting ? `${t.waiting} waiting now` : 'Nothing is waiting'} />
                <ConsoleStatCard label="Cause found" value={String(t.found)} caption="Passed the prediction test" />
                <ConsoleStatCard label="Nothing claimed" value={String(t.unsure)} caption="No clear cause" />
                <ConsoleStatCard label="Fixed by students" value={String(t.fixed)} caption="Proved with new questions" />
              </div>
              {work.items.length === 0
                ? <EmptyState title="The AI has not checked any mistakes yet" description="It starts when a student has three wrong answers in one topic." />
                : <ol className="space-y-4">{work.items.map((c, i) => <li key={c.id}><Check check={c} topic={topics.get(c.topicId)} open={i === 0} /></li>)}</ol>}
            </>
          )}
    </div>
  );
}

function Check({ check, topic, open }: { check: AiCheck; topic?: string; open: boolean }) {
  const end = outcome(check);
  return (
    <details open={open} className={card}>
      <summary className="flex min-h-14 cursor-pointer flex-wrap items-center justify-between gap-3 rounded-2xl p-5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]">
        <span className="min-w-0">
          <span className={`block font-bold ${strong}`}>{topic ?? `Topic ${check.topicId}`}</span>
          <span className={`block ${quiet}`}>{check.questions.length} wrong answers, {clock(check.createdAt)}</span>
        </span>
        <ConsoleBadge tone={end.tone}>{end.label}</ConsoleBadge>
      </summary>
      <div className="grid gap-6 border-t border-[#E2DED8] p-5 dark:border-white/[0.08] lg:grid-cols-2">
        <div>
          <h3 className={`text-sm font-bold ${strong}`}>What happened</h3>
          <ol className="mt-3 space-y-3">
            {check.steps.map((s, i) => {
              const w = stepWords(s);
              return (
                <li key={i} className="flex items-start gap-3 text-sm">
                  <span className={`mt-0.5 w-24 shrink-0 rounded-lg px-2 py-1 text-center text-xs font-semibold ${DOER[w.who]}`}>{w.who}</span>
                  <span className={`min-w-0 leading-relaxed ${strong}`}>{w.text}{w.time && <span className="text-[#5C5650] dark:text-slate-300"> ({w.time})</span>}</span>
                </li>
              );
            })}
          </ol>
          {check.text && (
            <div className="mt-5 rounded-xl bg-[#FFF4ED] p-4 dark:bg-[#FF7A36]/10">
              <h3 className={`text-sm font-bold ${strong}`}>What the student reads</h3>
              <div className={`mt-2 space-y-2 text-sm leading-relaxed ${strong}`}><Formulas content={check.text.en} /><Formulas content={check.text.bn} /></div>
              {check.cause && <p className={`mt-2 ${quiet}`}>Kind of cause: {CAUSES[check.cause] ?? check.cause}</p>}
            </div>
          )}
          {check.model && <p className={`mt-4 ${quiet}`}>Model: {check.model}, {check.tokens} word pieces in all</p>}
        </div>
        <div>
          <h3 className={`text-sm font-bold ${strong}`}>What the AI read</h3>
          <ol className="mt-3 space-y-4">
            {check.questions.map((q) => (
              <li key={q.questionId} className={`text-sm leading-relaxed ${strong}`}>
                <Formulas content={q.stem} />
                <div className="mt-1.5 space-y-1 text-[#5C5650] dark:text-slate-300">
                  <Formulas content={`Chose ${letter(q.chosen)}: ${q.options[q.chosen - 1] ?? ''}`} />
                  <Formulas content={`Right answer ${letter(q.correct)}: ${q.options[q.correct - 1] ?? ''}`} />
                </div>
                {check.evidence.includes(q.questionId) && <p className="mt-1.5 text-xs font-semibold text-[#7C2D12] dark:text-[#FDBA74]">{check.closed.includes(q.questionId) ? 'Shows the cause, closed since' : 'Shows the cause'}</p>}
              </li>
            ))}
          </ol>
        </div>
      </div>
    </details>
  );
}
