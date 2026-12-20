'use client';

import { emptyMessage, type LoadState } from '../lib/load-state';
import React, { useCallback, useEffect, useState } from 'react';
import { AdminApiClient } from '../lib/api-client';
import type { MentorMessage, MentorRequestItem, MentorStats } from '../types/admin';

const STATUS_STYLE: Record<MentorRequestItem['status'], string> = {
  open: 'border-amber-400/30 bg-amber-400/10 text-amber-200',
  claimed: 'border-sky-400/30 bg-sky-400/10 text-sky-200',
  answered: 'border-emerald-400/30 bg-emerald-400/10 text-emerald-200',
  closed: 'border-white/10 bg-white/[0.04] text-slate-300',
};

const FILTERS = ['open', 'claimed', 'answered', 'closed', 'all'] as const;

const ago = (iso: string) => {
  const mins = Math.max(1, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  return mins < 60 ? `${mins}m ago` : mins < 1440 ? `${Math.round(mins / 60)}h ago` : `${Math.round(mins / 1440)}d ago`;
};


export const MentorInboxTab: React.FC = () => {
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>('open');
  const [requests, setRequests] = useState<MentorRequestItem[]>([]);
  const [stats, setStats] = useState<MentorStats | null>(null);
  const [selected, setSelected] = useState<MentorRequestItem | null>(null);
  const [messages, setMessages] = useState<MentorMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [listState, setListState] = useState<LoadState>('loading');
  const listReqRef = React.useRef(0);
  // a save can finish after the filter changed, so it reloads through the latest callback
  const loadRef = React.useRef<() => Promise<void>>(async () => {});

  const load = useCallback(async () => {
    const reqId = ++listReqRef.current;
    setListState('loading');
    setError(null);
    try {
      const res = await AdminApiClient.fetchMentorRequests(filter);
      if (listReqRef.current !== reqId) return;
      setRequests(res.requests);
      setStats(res.stats);
      setListState('ready');
    } catch (err: any) {
      if (listReqRef.current !== reqId) return;
      setRequests([]);
      setStats(null);
      setListState('failed');
      setError(err?.message || 'Unable to load mentor requests');
    }
  }, [filter]);

  useEffect(() => {
    loadRef.current = load;
    void load();
  }, [load]);

  const open = async (r: MentorRequestItem) => {
    setSelected(r);
    setDraft('');
    setMessages([]);
    try {
      setMessages(await AdminApiClient.fetchMentorMessages(r.id));
    } catch (err: any) {
      setError(err?.message || 'Unable to load conversation');
    }
  };

  const act = async (action: 'claim' | 'reply' | 'close') => {
    if (!selected) return;
    setBusy(true);
    setError(null);
    try {
      await AdminApiClient.mentorAction(selected.id, action, action === 'reply' ? draft.trim() : undefined);
      if (action === 'reply') setDraft('');
      await loadRef.current();
      if (action === 'close') setSelected(null);
      else {
        setMessages(await AdminApiClient.fetchMentorMessages(selected.id));
        setSelected({ ...selected, status: action === 'claim' ? 'claimed' : 'answered' });
      }
    } catch (err: any) {
      setError(err?.message || 'Action failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="space-y-4">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-bold text-white">Mentor inbox</h2>
          <p className="text-xs text-slate-400">Learners who asked for a human after the AI tutor. Oldest open questions first.</p>
        </div>
        {stats && (
          <dl className="flex flex-wrap gap-2 text-xs">
            {[
              ['Waiting', stats.open],
              ['In progress', stats.claimed],
              ['Answered', stats.answered],
              ['Avg rating', stats.avgRating ?? '—'],
              ['Median reply', stats.medianHoursToAnswer != null ? `${stats.medianHoursToAnswer}h` : '—'],
            ].map(([k, v]) => (
              <div key={String(k)} className="rounded-xl border border-white/[0.08] bg-white/[0.03] px-3 py-2">
                <dt className="text-[10px] uppercase tracking-wide text-slate-400">{k}</dt>
                <dd className="font-bold text-white">{v}</dd>
              </div>
            ))}
          </dl>
        )}
      </header>

      <div role="tablist" aria-label="Filter by status" className="flex flex-wrap gap-2">
        {FILTERS.map((f) => (
          <button
            key={f}
            type="button"
            role="tab"
            aria-selected={filter === f}
            onClick={() => setFilter(f)}
            className={`min-h-11 rounded-xl px-4 text-xs font-semibold capitalize focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36] ${filter === f ? 'bg-[#FF7A36] text-white' : 'border border-white/[0.1] text-slate-300 hover:bg-white/[0.06]'}`}
          >
            {f}
          </button>
        ))}
      </div>

      {error && <p role="alert" className="rounded-xl border border-rose-400/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">{error}</p>}

      <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <ul className="divide-y divide-white/[0.06] overflow-hidden rounded-2xl border border-white/[0.07] bg-[#1F2937]">
          {requests.length === 0 && <li className="p-6 text-center text-sm text-slate-400">{emptyMessage(listState, 'mentor requests', 'Nothing here. 🎉')}</li>}
          {requests.map((r) => (
            <li key={r.id}>
              <button
                type="button"
                onClick={() => void open(r)}
                aria-current={selected?.id === r.id}
                className={`min-h-11 w-full space-y-1 p-4 text-left hover:bg-white/[0.04] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36] ${selected?.id === r.id ? 'bg-white/[0.06]' : ''}`}
              >
                <div className="flex items-center gap-2">
                  <span className={`rounded-md border px-2 py-0.5 text-[10px] font-bold uppercase ${STATUS_STYLE[r.status]}`}>{r.status}</span>
                  <span className="text-[11px] text-slate-400">{r.language === 'bn' ? 'বাংলা' : 'English'} · {ago(r.createdAt)}</span>
                </div>
                <div className="truncate text-sm font-semibold text-white">{r.subject}</div>
                <div className="text-[11px] text-slate-400">
                  {r.learnerName}
                  {r.mentorName ? ` · ${r.mentorName}` : ''} · {r.messageCount} message{r.messageCount === 1 ? '' : 's'}
                  {r.rating ? ` · ${'★'.repeat(r.rating)}` : ''}
                </div>
              </button>
            </li>
          ))}
        </ul>

        <div className="rounded-2xl border border-white/[0.07] bg-[#1F2937] p-4">
          {!selected ? (
            <p className="p-6 text-center text-sm text-slate-400">Pick a question to read it and reply.</p>
          ) : (
            <div className="space-y-4">
              <div>
                <h3 className="text-base font-bold text-white">{selected.subject}</h3>
                <p className="text-[11px] text-slate-400">
                  {selected.learnerName} · saw {selected.context?.hintsSeen ?? 0} of 3 AI hints before asking
                </p>
              </div>

              {selected.questionText && (
                <blockquote className="rounded-xl border-l-4 border-[#FF7A36] bg-black/25 p-3 text-xs text-slate-200">
                  <div className="mb-1 text-[10px] font-bold uppercase tracking-wide text-slate-400">Question {selected.questionSubject ? `· ${selected.questionSubject}` : ''}</div>
                  {selected.questionText}
                </blockquote>
              )}
              {selected.context?.myAttempt && (
                <div className="rounded-xl bg-black/25 p-3 text-xs text-slate-200">
                  <div className="mb-1 text-[10px] font-bold uppercase tracking-wide text-slate-400">What they tried</div>
                  {selected.context.myAttempt}
                </div>
              )}

              <ol className="max-h-[26rem] space-y-2 overflow-y-auto" aria-label="Conversation">
                {messages.map((m) => (
                  <li key={m.id} className={`max-w-[85%] rounded-2xl px-3 py-2 text-sm ${m.authorType === 'mentor' ? 'ml-auto bg-[#FF7A36]/15 text-white' : 'bg-white/[0.06] text-slate-100'}`}>
                    <div className="mb-0.5 text-[10px] font-semibold text-slate-400">{m.authorType === 'mentor' ? m.authorName : selected.learnerName} · {ago(m.createdAt)}</div>
                    <p className="whitespace-pre-wrap">{m.body}</p>
                  </li>
                ))}
              </ol>

              {selected.status === 'open' ? (
                <button type="button" disabled={busy} onClick={() => void act('claim')} className={`min-h-11 rounded-xl bg-[#FF7A36] px-4 text-xs font-bold text-white hover:bg-[#ff8b52] disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]`}>
                  Take this question
                </button>
              ) : selected.status !== 'closed' ? (
                <div className="space-y-2">
                  <label htmlFor="mentor-reply" className="text-[11px] font-semibold text-slate-300">
                    Reply (guide them, don&apos;t just give the answer; phone numbers and emails are removed)
                  </label>
                  <textarea
                    id="mentor-reply"
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    rows={4}
                    className="w-full rounded-xl border border-white/[0.1] bg-[#111827] p-3 text-sm text-white outline-none focus:border-[#FF7A36]"
                  />
                  <div className="flex flex-wrap gap-2">
                    <button type="button" disabled={busy || draft.trim().length === 0} onClick={() => void act('reply')} className={`min-h-11 rounded-xl bg-emerald-600 px-4 text-xs font-bold text-white hover:bg-emerald-500 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]`}>
                      Send reply
                    </button>
                    <button type="button" disabled={busy} onClick={() => void act('close')} className={`min-h-11 rounded-xl border border-white/[0.12] px-4 text-xs font-semibold text-slate-300 hover:bg-white/[0.06] disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]`}>
                      Close
                    </button>
                  </div>
                </div>
              ) : null}
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
