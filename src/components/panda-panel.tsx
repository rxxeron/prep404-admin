'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AdminApiClient } from '../lib/api-client';
import {
  COUNTS, PANDA_HOST, addDays, dayWords, dhakaDay, eventProblem, fetchThings, newEventId, stateOf, taskWords,
  type EventState, type PandaCount, type PandaEvent, type PandaEventInput, type PandaGiftInput, type PandaThing,
} from '../lib/panda';
import { ConfirmDialog, ConsoleBadge, ConsoleButton, EmptyState, ErrorState, LoadingRows, type BadgeTone } from './console-ui';

const input = 'h-11 rounded-xl border border-[#E2DED8] bg-white px-3 text-sm text-[#1A1715] focus:border-[#FF7A36] focus:outline-none dark:border-white/[0.1] dark:bg-[#111827] dark:text-white';
const field = `mt-1 w-full ${input}`;
const card = 'rounded-2xl border border-[#E2DED8] bg-white dark:border-white/[0.08] dark:bg-[#1F2937]';
const label = 'block text-xs font-medium text-[#5C5650] dark:text-slate-300';
const strong = 'text-[#1A1715] dark:text-white';
const quiet = 'text-xs leading-relaxed text-[#5C5650] dark:text-slate-400';
const STATES: Record<EventState, { words: string; tone: BadgeTone }> = {
  running: { words: 'Running', tone: 'success' }, coming: { words: 'Coming', tone: 'info' },
  over: { words: 'Over', tone: 'neutral' }, off: { words: 'Stopped', tone: 'warning' },
};
const message = (e: unknown, fallback: string) => (e instanceof Error && e.message ? e.message : fallback);

/** A message that is never missed: it comes into view, below the panel's top bar. */
function Say({ tone, children }: { tone: 'problem' | 'done'; children: string }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => { box.current?.scrollIntoView?.({ behavior: 'smooth', block: 'nearest' }); }, [children]);
  return (
    <div ref={box} role={tone === 'problem' ? 'alert' : 'status'} className={`scroll-mb-24 scroll-mt-24 rounded-xl border p-3.5 text-xs ${tone === 'problem'
      ? 'border-rose-300 bg-rose-50 text-rose-800 dark:border-rose-400/30 dark:bg-rose-400/10 dark:text-rose-200'
      : 'border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-400/30 dark:bg-emerald-400/10 dark:text-emerald-200'}`}>{children}</div>
  );
}

function Picture({ thing, size }: { thing: Pick<PandaThing, 'id' | 'kind'>; size: string }) {
  const [missing, setMissing] = useState(false);
  useEffect(() => setMissing(false), [thing.id]);
  if (thing.kind === 'move' || missing) {
    return <span aria-hidden="true" className={`flex shrink-0 items-center justify-center rounded-xl bg-[#FFF4ED] text-xl dark:bg-white/[0.06] ${size}`}>🐼</span>;
  }
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={`${PANDA_HOST}/thumb/${thing.id}.webp`} alt="" onError={() => setMissing(true)} className={`shrink-0 object-contain ${size}`} />;
}

function ThingPicker({ name, things, value, onChange }: { name: string; things: PandaThing[]; value: string; onChange: (id: string) => void }) {
  return (
    <div role="radiogroup" aria-label={name} className="mt-1 grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-6">
      {things.map((t) => (
        <button
          key={t.id} type="button" role="radio" aria-checked={value === t.id} onClick={() => onChange(t.id)}
          className={`flex min-h-11 flex-col items-center gap-1 rounded-xl border p-2 text-center transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36] ${value === t.id
            ? 'border-[#FF7A36] bg-[#FFF4ED] dark:bg-[#FF7A36]/15' : 'border-[#E2DED8] hover:border-[#FF7A36]/60 dark:border-white/[0.1]'}`}
        >
          <Picture thing={t} size="h-16 w-16" />
          <span className={`text-xs font-semibold ${strong}`}>{t.name}</span>
          <span className="text-[11px] text-[#5C5650] dark:text-slate-400">{t.from === 'streak' ? `Also for a ${t.days}-day streak` : t.kind === 'move' ? 'Move' : t.kind === 'room' ? 'Room' : 'Only as a prize or gift'}</span>
        </button>
      ))}
    </div>
  );
}

type Draft = { id: string | null; nameEn: string; nameBn: string; startsOn: string; endsOn: string; goals: Partial<Record<PandaCount, string>>; prize: string; active: boolean; winners: number };
const blank = (): Draft => ({ id: null, nameEn: '', nameBn: '', startsOn: dhakaDay(), endsOn: addDays(dhakaDay(), 6), goals: { questions: '50' }, prize: '', active: true, winners: 0 });
const draftOf = (e: PandaEvent): Draft => ({ id: e.id, nameEn: e.name.en, nameBn: e.name.bn, startsOn: e.startsOn, endsOn: e.endsOn,
  goals: Object.fromEntries(e.tasks.map((t) => [t.count, String(t.goal)])), prize: e.prize, active: e.active, winners: e.winners });
const inputOf = (d: Draft): PandaEventInput => ({ nameEn: d.nameEn.trim(), nameBn: d.nameBn.trim(), startsOn: d.startsOn, endsOn: d.endsOn,
  tasks: COUNTS.filter((c) => d.goals[c.id] !== undefined).map((c) => ({ count: c.id, goal: Number(d.goals[c.id] || NaN) })), prize: d.prize, active: d.active });

export function PandaPanel() {
  const [events, setEvents] = useState<PandaEvent[] | null>(null);
  const [things, setThings] = useState<PandaThing[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [saving, setSaving] = useState(false);
  const [switching, setSwitching] = useState<PandaEvent | null>(null);
  const form = useRef<HTMLFormElement>(null);

  const load = useCallback(async () => {
    setLoadError(null);
    try {
      const [list, offered] = await Promise.all([AdminApiClient.fetchPandaEvents(), fetchThings()]);
      setEvents(list); setThings(offered);
    } catch (e) { setLoadError(message(e, 'Unable to load the panda’s events')); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const thingOf = (id: string) => things?.find((t) => t.id === id);
  const edit = (d: Draft | null) => {
    setDraft(d); setProblem(null); setNotice(null);
    if (d) setTimeout(() => form.current?.scrollIntoView?.({ behavior: 'smooth', block: 'start' }), 0);
  };

  const store = async (id: string, input: PandaEventInput, done: string) => {
    setSaving(true); setProblem(null); setNotice(null);
    try {
      await AdminApiClient.savePandaEvent(id, input);
      setDraft(null); setNotice(done);
      await load();
    } catch (e) { setProblem(message(e, 'The event was not saved.')); } finally { setSaving(false); setSwitching(null); }
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft || saving) return;
    const input = inputOf(draft); const wrong = eventProblem(input);
    if (wrong) { setProblem(wrong); return; }
    if (draft.id) return store(draft.id, input, `Saved ${input.nameEn}.`);
    setSaving(true);
    let used: string[];
    // somebody else may have made one with this name since the page was opened
    try { used = (await AdminApiClient.fetchPandaEvents()).map((x) => x.id); } catch (err) { setProblem(message(err, 'The event was not saved.')); setSaving(false); return; }
    await store(newEventId(input.nameEn, input.startsOn, used), input, `${input.nameEn} is made. ${stateOf(input) === 'running' ? 'Students see it now.' : stateOf(input) === 'coming' ? `Students see it from ${dayWords(input.startsOn)}.` : 'It is already over, so students do not see it.'}`);
  };

  const toggle = () => {
    if (!switching) return;
    const { active: _old, ...rest } = inputOf(draftOf(switching));
    void store(switching.id, { ...rest, active: !switching.active }, switching.active ? `${switching.name.en} is stopped.` : `${switching.name.en} is on again.`);
  };

  if (loadError && !events) return <ErrorState title="The panda’s events didn’t load" description={loadError} onRetry={() => void load()} />;
  if (!events || !things) return <LoadingRows count={3} />;

  return (
    <div className="space-y-6">
      <ConfirmDialog
        open={switching !== null}
        title={switching?.active ? `Stop ${switching.name.en}?` : `Turn ${switching?.name.en ?? ''} on again?`}
        description={switching?.active
          ? 'Students no longer see it and cannot win its prize. Everybody who won keeps the prize. You can turn it on again.'
          : 'Students see it again on its days, and their study on those days counts, also from while it was stopped.'}
        confirmLabel={switching?.active ? 'Stop event' : 'Turn on'}
        danger={switching?.active} busy={saving} onConfirm={toggle} onCancel={() => setSwitching(null)}
      />
      {problem && !draft && <Say tone="problem">{problem}</Say>}
      {loadError && <div role="alert" className="rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-800 dark:border-amber-400/30 dark:bg-amber-400/10 dark:text-amber-200">The list may be old: {loadError}</div>}
      {notice && <Say tone="done">{notice}</Say>}

      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className={`text-base font-extrabold ${strong}`}>Panda events</h2>
            <p className={quiet}>Students study for a few days and win something for their panda. Days are counted in Bangladesh time.</p>
          </div>
          {!draft && <ConsoleButton onClick={() => edit(blank())}>New event</ConsoleButton>}
        </div>

        {draft && (
          <form ref={form} onSubmit={save} noValidate className={`scroll-mt-24 space-y-4 p-5 ${card}`}>
            <h3 className={`text-sm font-bold ${strong}`}>{draft.id ? `Change ${draft.nameEn || 'event'}` : 'New event'}</h3>
            {draft.winners > 0 && <p className={quiet}>{draft.winners} student{draft.winners === 1 ? ' has' : 's have'} won this already and keep{draft.winners === 1 ? 's' : ''} the prize whatever you change.</p>}
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <label className={label}>Name in English<input value={draft.nameEn} maxLength={60} onChange={(e) => setDraft({ ...draft, nameEn: e.target.value })} placeholder="Language week" className={field} /></label>
              <label className={label}>Name in Bangla<input value={draft.nameBn} maxLength={60} lang="bn" onChange={(e) => setDraft({ ...draft, nameBn: e.target.value })} placeholder="ভাষা সপ্তাহ" className={field} /></label>
              <label className={label}>First day<input type="date" value={draft.startsOn} onChange={(e) => setDraft({ ...draft, startsOn: e.target.value })} className={field} /></label>
              <label className={label}>Last day<input type="date" value={draft.endsOn} min={draft.startsOn} onChange={(e) => setDraft({ ...draft, endsOn: e.target.value })} className={field} /></label>
            </div>
            <fieldset>
              <legend className={label}>What students do (all of them)</legend>
              <div className="mt-1 grid gap-3 sm:grid-cols-3">
                {COUNTS.map((c) => {
                  const on = draft.goals[c.id] !== undefined;
                  return (
                    <div key={c.id} className="flex items-center gap-2">
                      <label className={`flex min-h-11 flex-1 items-center gap-2 text-xs ${strong}`}>
                        <input type="checkbox" checked={on} className="h-4 w-4 accent-[#FF7A36]"
                          onChange={(e) => { const goals = { ...draft.goals }; if (e.target.checked) goals[c.id] = String(c.usual); else delete goals[c.id]; setDraft({ ...draft, goals }); }} />
                        {c.label}
                      </label>
                      {on && <input type="number" min={1} max={5000} aria-label={`${c.label}: how many`} value={draft.goals[c.id]}
                        onChange={(e) => setDraft({ ...draft, goals: { ...draft.goals, [c.id]: e.target.value } })} className={`w-24 shrink-0 ${input}`} />}
                    </div>
                  );
                })}
              </div>
            </fieldset>
            <div>
              <span className={label}>Prize</span>
              <ThingPicker name="Prize" things={things} value={draft.prize} onChange={(prize) => setDraft({ ...draft, prize })} />
            </div>
            {problem && <Say tone="problem">{problem}</Say>}
            <div className="flex flex-wrap justify-end gap-2">
              <ConsoleButton variant="ghost" disabled={saving} onClick={() => edit(null)}>Cancel</ConsoleButton>
              <ConsoleButton type="submit" loading={saving}>{draft.id ? 'Save changes' : 'Make event'}</ConsoleButton>
            </div>
          </form>
        )}

        {events.length === 0 ? <EmptyState title="No events yet" description="Make one, and students see it in their panda’s room and on Home." /> : (
          <ul className={`divide-y divide-[#E2DED8] dark:divide-white/[0.06] ${card}`}>
            {events.map((e) => {
              const state = STATES[stateOf(e)]; const prize = thingOf(e.prize);
              return (
                <li key={e.id} className="flex flex-wrap items-center gap-x-4 gap-y-3 p-4 sm:flex-nowrap">
                  <Picture thing={prize ?? { id: e.prize, kind: 'outfit' }} size="h-14 w-14" />
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2"><span className={`text-sm font-bold ${strong}`}>{e.name.en}</span><span className="text-xs text-[#5C5650] dark:text-slate-300" lang="bn">{e.name.bn}</span><ConsoleBadge tone={state.tone}>{state.words}</ConsoleBadge></div>
                    <p className={quiet}>{dayWords(e.startsOn)} to {dayWords(e.endsOn)} · {e.tasks.map(taskWords).join(', and ')}</p>
                    <p className={quiet}>Prize: {prize?.name ?? `${e.prize} (not in the panda’s content, so students do not see this event)`} · {e.winners} winner{e.winners === 1 ? '' : 's'}</p>
                  </div>
                  <div className="flex w-full justify-end gap-2 sm:w-auto">
                    <ConsoleButton variant="secondary" aria-label={`Change ${e.name.en}`} onClick={() => edit(draftOf(e))}>Change</ConsoleButton>
                    {stateOf(e) !== 'over' && <ConsoleButton variant={e.active ? 'danger' : 'secondary'} aria-label={`${e.active ? 'Stop' : 'Turn on'} ${e.name.en}`} onClick={() => setSwitching(e)}>{e.active ? 'Stop' : 'Turn on'}</ConsoleButton>}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <GiftForm things={things} />
    </div>
  );
}

function GiftForm({ things }: { things: PandaThing[] }) {
  const [thing, setThing] = useState('');
  const [audience, setAudience] = useState<PandaGiftInput['audience']>('users');
  const [days, setDays] = useState('7');
  const [search, setSearch] = useState('');
  const [found, setFound] = useState<any[] | null>(null);
  const [learner, setLearner] = useState<{ id: string; name: string } | null>(null);
  const [note, setNote] = useState('');
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [searching, setSearching] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const picked = things.find((t) => t.id === thing);
  const who = audience === 'all' ? 'every student' : audience === 'active' ? `students who studied in the last ${days} days` : learner?.name ?? '';

  const find = async () => {
    if (search.trim().length < 2) { setProblem('Type at least two letters or digits to search.'); return; }
    setSearching(true); setProblem(null);
    try { setFound((await AdminApiClient.fetchLearners({ search: search.trim(), limit: 8 })).learners); } catch (e) { setProblem(message(e, 'Unable to search students')); } finally { setSearching(false); }
  };
  const review = (e: React.FormEvent) => {
    e.preventDefault(); setNotice(null);
    const n = Number(days);
    if (!picked) return setProblem('Choose what to give.');
    if (audience === 'users' && !learner) return setProblem('Choose the student first.');
    if (audience === 'active' && !(Number.isInteger(n) && n >= 1 && n <= 90)) return setProblem('Choose 1 to 90 days.');
    setProblem(null); setAsking(true);
  };
  const give = async () => {
    if (!picked) return;
    setBusy(true);
    try {
      const n = await AdminApiClient.givePandaGift({ thingId: picked.id, audience, ...(audience === 'active' ? { activeDays: Number(days) } : {}),
        ...(audience === 'users' ? { userIds: [learner!.id] } : {}), ...(note.trim() ? { body: note.trim() } : {}) });
      setNotice(n === 0 ? `Nobody got it: ${audience === 'users' ? `${who} has` : 'they all have'} the ${picked.name} already.` : `${picked.name} given to ${n} student${n === 1 ? '' : 's'}.`);
      setThing(''); setNote(''); setLearner(null); setFound(null); setSearch('');
    } catch (e) { setProblem(message(e, 'The gift was not given.')); } finally { setBusy(false); setAsking(false); }
  };

  return (
    <section className="space-y-3">
      <ConfirmDialog
        open={asking} title={`Give the ${picked?.name ?? 'gift'}?`}
        description={<><p>It goes to <strong>{who}</strong> with a message in their inbox. It cannot be taken back.</p><p>Students who have it already get nothing.</p></>}
        typeToConfirm={audience === 'users' ? undefined : 'GIVE'} confirmLabel="Give it" busy={busy}
        onConfirm={() => void give()} onCancel={() => setAsking(false)}
      />
      <div>
        <h2 className={`text-base font-extrabold ${strong}`}>Give a gift</h2>
        <p className={quiet}>Something for the panda without an event, for example after a competition or a problem on our side.</p>
      </div>
      <form onSubmit={review} noValidate aria-label="Give a gift" className={`space-y-4 p-5 ${card}`}>
        <div><span className={label}>Gift</span><ThingPicker name="Gift" things={things} value={thing} onChange={setThing} /></div>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className={label}>Who gets it
            <select value={audience} onChange={(e) => setAudience(e.target.value as PandaGiftInput['audience'])} className={field}>
              <option value="users">One student</option><option value="active">Students who studied lately</option><option value="all">Every student</option>
            </select>
          </label>
          {audience === 'active' && <label className={label}>Studied in the last … days<input type="number" min={1} max={90} value={days} onChange={(e) => setDays(e.target.value)} className={field} /></label>}
          {audience === 'users' && (learner
            ? <div className={label}>Student<div className={`mt-1 flex min-h-11 items-center justify-between gap-2 text-sm ${strong}`}>{learner.name}<ConsoleButton variant="ghost" onClick={() => setLearner(null)}>Choose another</ConsoleButton></div></div>
            : <div className="flex items-end gap-2">
                <label className={`${label} flex-1`}>Find a student<input value={search} onChange={(e) => setSearch(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); void find(); } }} placeholder="Name or phone" className={field} /></label>
                <ConsoleButton variant="secondary" loading={searching} loadingLabel="Searching…" onClick={() => void find()}>Search</ConsoleButton>
              </div>)}
        </div>
        {audience === 'users' && !learner && found && (found.length === 0 ? <p className={quiet}>No student found.</p> : (
          <ul className="grid gap-2 sm:grid-cols-2">
            {found.map((l) => (
              <li key={l.id}><ConsoleButton variant="secondary" className="w-full" onClick={() => setLearner({ id: l.id, name: l.fullName })}>
                {[l.fullName, l.phone, l.academicBatch].filter(Boolean).join(' · ')}
              </ConsoleButton></li>
            ))}
          </ul>
        ))}
        <label className={label}>Message (empty: the usual one in Bangla)<input value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} placeholder="পান্ডার ঘরে গিয়ে নতুন জিনিসটা পরিয়ে দেখো।" className={field} /></label>
        {problem && <Say tone="problem">{problem}</Say>}
        {notice && <Say tone="done">{notice}</Say>}
        <div className="flex justify-end"><ConsoleButton type="submit">Give gift…</ConsoleButton></div>
      </form>
    </section>
  );
}
