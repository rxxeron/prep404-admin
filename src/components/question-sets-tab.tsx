'use client';

import { emptyMessage, type LoadState } from '../lib/load-state';
import React, { useCallback, useEffect, useState } from 'react';
import { AdminApiClient } from '../lib/api-client';
import type { PassageKind, QuestionSetInput, QuestionSetSummary, QuestionSourceKind } from '../types/admin';

// Model tests and past papers for private universities (BRACU, NSU, IUB ...): build a set exactly as printed,
// section by section, mark it ready once every question is approved, then turn it into a draft exam in one step.
// Daily tests still come from schedule rules + blueprints (Exam operations).

const SOURCE_LABEL: Record<QuestionSourceKind, string> = {
  model_test: 'Model test', past_paper: 'Past paper', book: 'Book', original: 'Original',
};
const STATUS_STYLE: Record<QuestionSetSummary['status'], string> = {
  draft: 'border-amber-400/30 bg-amber-400/10 text-amber-200',
  ready: 'border-emerald-400/30 bg-emerald-400/10 text-emerald-200',
  retired: 'border-white/10 bg-white/[0.04] text-slate-300',
};
const input = 'h-10 w-full rounded-lg border border-white/[0.09] bg-[#111827] px-3 text-sm text-slate-200 placeholder:text-slate-400';
const label = 'mb-1 block text-[11px] font-semibold uppercase tracking-wide text-slate-400';
const UUID_RE = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;

interface SectionDraft { code: string; title: string; subjectCode: string; questionIds: string }
interface SetDraft {
  code: string; title: string; institutionCode: string; sourceKind: QuestionSourceKind; examYear: string;
  session: '' | 'spring' | 'summer' | 'fall'; edition: string; blueprintCode: string; status: QuestionSetSummary['status'];
  sections: SectionDraft[];
}
const emptySet = (): SetDraft => ({
  code: '', title: '', institutionCode: 'BRACU', sourceKind: 'model_test', examYear: '', session: '', edition: '',
  blueprintCode: '', status: 'draft', sections: [{ code: 'english_language', title: 'Section A : English Language', subjectCode: 'english', questionIds: '' }],
});

export const QuestionSetsTab: React.FC = () => {
  const [sets, setSets] = useState<QuestionSetSummary[]>([]);
  const [instFilter, setInstFilter] = useState('');
  const [kindFilter, setKindFilter] = useState<'' | QuestionSourceKind>('');
  const [draft, setDraft] = useState<SetDraft | null>(null);
  const [examFor, setExamFor] = useState<QuestionSetSummary | null>(null);
  const [exam, setExam] = useState({ slug: '', categorySlug: 'private_uni_mock', durationMin: '60' });
  const [passageOpen, setPassageOpen] = useState(false);
  const [passage, setPassage] = useState({ kind: 'cloze' as PassageKind, title: '', instructions: '', body: '', wordBox: '', subjectCode: 'english' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [listState, setListState] = useState<LoadState>('loading');
  const listReqRef = React.useRef(0);
  // a save can finish after the filter changed, so it reloads through the latest callback
  const loadRef = React.useRef<() => Promise<void>>(async () => {});

  const load = useCallback(async () => {
    const reqId = ++listReqRef.current;
    setError(null);
    try {
      const items = await AdminApiClient.fetchQuestionSets({ institutionCode: instFilter || undefined, sourceKind: kindFilter || undefined });
      if (listReqRef.current !== reqId) return;
      setSets(items);
      setListState('ready');
    } catch (err: any) {
      if (listReqRef.current !== reqId) return;
      setSets([]);
      setListState('failed');
      setError(err?.message || 'Unable to load question sets');
    }
  }, [instFilter, kindFilter]);
  useEffect(() => { loadRef.current = load; void load(); }, [load]);

  const run = async (fn: () => Promise<string>) => {
    setBusy(true); setError(null); setNotice(null);
    try { setNotice(await fn()); } catch (err: any) { setError(err?.message || 'Something went wrong'); } finally { setBusy(false); }
  };

  const saveSet = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft) return;
    const body: QuestionSetInput = {
      title: draft.title.trim(), institutionCode: draft.institutionCode.trim().toUpperCase(), sourceKind: draft.sourceKind,
      examYear: draft.examYear ? Number(draft.examYear) : null, session: draft.session || null,
      edition: draft.edition.trim() || null, blueprintCode: draft.blueprintCode.trim() || null, status: draft.status,
      sections: draft.sections.map((s) => ({
        code: s.code.trim(), title: s.title.trim(), subjectCode: s.subjectCode.trim() || null,
        questionIds: s.questionIds.match(UUID_RE) ?? [],          // paste ids in any layout: one per line, commas, a copied column
      })),
    };
    const empty = body.sections.find((s) => s.questionIds.length === 0);
    if (empty) { setError(`Section "${empty.title}" has no question ids`); return; }
    void run(async () => {
      const r = await AdminApiClient.saveQuestionSet(draft.code.trim(), body);
      setDraft(null); await loadRef.current();
      return `Saved ${r.code}: ${r.questionCount} questions.`;
    });
  };

  const makeExam = (e: React.FormEvent) => {
    e.preventDefault();
    if (!examFor) return;
    void run(async () => {
      await AdminApiClient.createExamFromSet(examFor.code, {
        slug: exam.slug.trim(), categorySlug: exam.categorySlug.trim(), durationSec: Math.round(Number(exam.durationMin) * 60),
      });
      setExamFor(null);
      return `Draft exam "${exam.slug}" created. Set its window and publish it from Exam operations.`;
    });
  };

  const savePassage = (e: React.FormEvent) => {
    e.preventDefault();
    void run(async () => {
      const r = await AdminApiClient.createPassage({
        kind: passage.kind, title: passage.title || undefined, instructions: passage.instructions || undefined, body: passage.body,
        wordBox: passage.wordBox.split(/[,\n]/).map((w) => w.trim()).filter(Boolean), subjectCode: passage.subjectCode || undefined,
      });
      setPassageOpen(false);
      return `Passage saved. Use this id as the passage of each blank's question: ${r.id}`;
    });
  };

  const editSection = (i: number, patch: Partial<SectionDraft>) =>
    setDraft((d) => d && { ...d, sections: d.sections.map((s, j) => (j === i ? { ...s, ...patch } : s)) });

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-white">Model tests & past papers</h2>
          <p className="text-sm text-slate-400">Private-university papers as printed. A ready set becomes a draft exam in one step.</p>
        </div>
        <div className="flex gap-2">
          <button className="min-h-11 rounded-lg px-4 text-xs font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36] disabled:opacity-50 border border-white/10 text-slate-200 hover:bg-white/5" onClick={() => setPassageOpen(true)}>New passage</button>
          <button className="min-h-11 rounded-lg px-4 text-xs font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36] disabled:opacity-50 bg-[#FF7A36] text-white hover:bg-[#e66c2d]" onClick={() => setDraft(emptySet())}>New set</button>
        </div>
      </div>

      {error && <div role="alert" className="rounded-xl border border-rose-300/20 bg-rose-300/[0.06] p-3 text-sm text-rose-100">{error}</div>}
      {notice && <div role="status" className="rounded-xl border border-emerald-300/20 bg-emerald-300/[0.06] p-3 text-sm text-emerald-100 break-all">{notice}</div>}

      <div className="flex flex-wrap gap-3">
        <input aria-label="Institution code" placeholder="Institution (e.g. BRACU)" value={instFilter} onChange={(e) => setInstFilter(e.target.value.toUpperCase())} className={`${input} max-w-[220px]`} />
        <select aria-label="Source" value={kindFilter} onChange={(e) => setKindFilter(e.target.value as any)} className={`${input} max-w-[200px]`}>
          <option value="">All sources</option>
          {Object.entries(SOURCE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
      </div>

      <div className="overflow-hidden rounded-2xl border border-white/[0.07] bg-[#1F2937]">
        <table className="w-full text-left text-sm">
          <thead className="bg-white/[0.03] text-[11px] uppercase tracking-wide text-slate-400">
            <tr><th className="px-4 py-3">Set</th><th className="px-4 py-3">Source</th><th className="px-4 py-3">Questions</th><th className="px-4 py-3">Status</th><th className="px-4 py-3" /></tr>
          </thead>
          <tbody>
            {sets.length === 0 && <tr><td colSpan={5} className="px-4 py-8 text-center text-slate-400">{emptyMessage(listState, 'question sets', 'No sets yet.')}</td></tr>}
            {sets.map((s) => {
              const allApproved = s.questionCount > 0 && s.approvedCount === s.questionCount;
              return (
                <tr key={s.code} className="border-t border-white/[0.05]">
                  <td className="px-4 py-3"><div className="font-semibold text-white">{s.title}</div><div className="text-xs text-slate-400">{s.code} · {s.institutionCode}</div></td>
                  <td className="px-4 py-3 text-slate-300">{SOURCE_LABEL[s.sourceKind]}{s.examYear ? ` · ${s.examYear}` : ''}{s.session ? ` ${s.session}` : ''}{s.edition ? <div className="text-xs text-slate-400">{s.edition}</div> : null}</td>
                  <td className="px-4 py-3"><span className={allApproved ? 'text-emerald-300' : 'text-amber-300'}>{s.approvedCount}/{s.questionCount}</span> <span className="text-xs text-slate-400">approved</span></td>
                  <td className="px-4 py-3"><span className={`rounded-full border px-2 py-0.5 text-xs ${STATUS_STYLE[s.status]}`}>{s.status}</span></td>
                  <td className="px-4 py-3 text-right">
                    <button
                      disabled={s.status !== 'ready' || !allApproved}
                      title={s.status !== 'ready' ? 'Mark the set ready first' : !allApproved ? 'Every question must be approved first' : undefined}
                      onClick={() => { setExamFor(s); setExam({ slug: s.code, categorySlug: 'private_uni_mock', durationMin: '60' }); }}
                      className="min-h-11 rounded-lg px-4 text-xs font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36] disabled:opacity-50 bg-[#FF7A36]/10 text-[#FF7A36] hover:bg-[#FF7A36]/20">Make exam</button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {draft && (
        <form onSubmit={saveSet} className="space-y-4 rounded-2xl border border-white/[0.07] bg-[#1F2937] p-5">
          <h3 className="font-bold text-white">Question set</h3>
          <div className="grid gap-3 sm:grid-cols-3">
            <div><label className={label}>Code</label><input required pattern="[a-z0-9][a-z0-9_\-]{1,62}" placeholder="bracu-mt-01" value={draft.code} onChange={(e) => setDraft({ ...draft, code: e.target.value })} className={input} /></div>
            <div className="sm:col-span-2"><label className={label}>Title</label><input required value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} placeholder="BRAC University Admission Model Test 01" className={input} /></div>
            <div><label className={label}>Institution</label><input required value={draft.institutionCode} onChange={(e) => setDraft({ ...draft, institutionCode: e.target.value.toUpperCase() })} className={input} /></div>
            <div><label className={label}>Source</label><select value={draft.sourceKind} onChange={(e) => setDraft({ ...draft, sourceKind: e.target.value as QuestionSourceKind })} className={input}>{Object.entries(SOURCE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
            <div><label className={label}>Status</label><select value={draft.status} onChange={(e) => setDraft({ ...draft, status: e.target.value as any })} className={input}><option value="draft">Draft</option><option value="ready">Ready</option><option value="retired">Retired</option></select></div>
            <div><label className={label}>Year</label><input type="number" min={1970} max={2100} value={draft.examYear} onChange={(e) => setDraft({ ...draft, examYear: e.target.value })} className={input} /></div>
            <div><label className={label}>Semester</label><select value={draft.session} onChange={(e) => setDraft({ ...draft, session: e.target.value as any })} className={input}><option value="">—</option><option value="spring">Spring</option><option value="summer">Summer</option><option value="fall">Fall</option></select></div>
            <div><label className={label}>Edition</label><input value={draft.edition} onChange={(e) => setDraft({ ...draft, edition: e.target.value })} placeholder="7th Edition, June 2025" className={input} /></div>
            <div className="sm:col-span-3"><label className={label}>Exam format (blueprint code, optional)</label><input value={draft.blueprintCode} onChange={(e) => setDraft({ ...draft, blueprintCode: e.target.value })} placeholder="bracu-gen: gives each section its marks, negative mark and time" className={input} /></div>
          </div>

          <div className="space-y-3">
            {draft.sections.map((s, i) => (
              <div key={i} className="rounded-xl border border-white/[0.07] bg-[#111827]/60 p-3">
                <div className="grid gap-3 sm:grid-cols-3">
                  <div><label className={label}>Section code</label><input required pattern="[a-z0-9_]{1,40}" value={s.code} onChange={(e) => editSection(i, { code: e.target.value })} className={input} /></div>
                  <div><label className={label}>Title</label><input required value={s.title} onChange={(e) => editSection(i, { title: e.target.value })} className={input} /></div>
                  <div><label className={label}>Subject code</label><input value={s.subjectCode} onChange={(e) => editSection(i, { subjectCode: e.target.value })} placeholder="english, math, physics…" className={input} /></div>
                </div>
                <label className={`${label} mt-3`}>Question ids, in printed order ({(s.questionIds.match(UUID_RE) ?? []).length} found)</label>
                <textarea rows={3} value={s.questionIds} onChange={(e) => editSection(i, { questionIds: e.target.value })} placeholder="Paste ids from the question bank, one per line" className={`${input} h-auto py-2 font-mono text-xs`} />
                {draft.sections.length > 1 && <button type="button" onClick={() => setDraft({ ...draft, sections: draft.sections.filter((_, j) => j !== i) })} className="mt-2 text-xs text-rose-300 hover:underline min-h-11 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]">Remove section</button>}
              </div>
            ))}
            {draft.sections.length < 12 && <button type="button" onClick={() => setDraft({ ...draft, sections: [...draft.sections, { code: '', title: '', subjectCode: '', questionIds: '' }] })} className="text-xs font-semibold text-[#FF7A36] hover:underline min-h-11 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]">+ Add section</button>}
          </div>

          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setDraft(null)} className="min-h-11 rounded-lg px-4 text-xs font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36] disabled:opacity-50 text-slate-300 hover:bg-white/5">Cancel</button>
            <button disabled={busy} className="min-h-11 rounded-lg px-4 text-xs font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36] disabled:opacity-50 bg-[#FF7A36] text-white hover:bg-[#e66c2d]">{busy ? 'Saving…' : 'Save set'}</button>
          </div>
        </form>
      )}

      {examFor && (
        <form onSubmit={makeExam} className="space-y-4 rounded-2xl border border-white/[0.07] bg-[#1F2937] p-5">
          <h3 className="font-bold text-white">Make an exam from {examFor.title}</h3>
          <div className="grid gap-3 sm:grid-cols-3">
            <div><label className={label}>Exam slug</label><input required pattern="[a-z0-9\-]{3,80}" value={exam.slug} onChange={(e) => setExam({ ...exam, slug: e.target.value })} className={input} /></div>
            <div><label className={label}>Category</label><input required value={exam.categorySlug} onChange={(e) => setExam({ ...exam, categorySlug: e.target.value })} className={input} /></div>
            <div><label className={label}>Duration (minutes)</label><input required type="number" min={1} max={300} value={exam.durationMin} onChange={(e) => setExam({ ...exam, durationMin: e.target.value })} className={input} /></div>
          </div>
          <p className="text-xs text-slate-400">Creates a draft with the set&apos;s sections and section rules. Questions are pinned to their approved versions.</p>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setExamFor(null)} className="min-h-11 rounded-lg px-4 text-xs font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36] disabled:opacity-50 text-slate-300 hover:bg-white/5">Cancel</button>
            <button disabled={busy} className="min-h-11 rounded-lg px-4 text-xs font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36] disabled:opacity-50 bg-[#FF7A36] text-white hover:bg-[#e66c2d]">{busy ? 'Creating…' : 'Create draft exam'}</button>
          </div>
        </form>
      )}

      {passageOpen && (
        <form onSubmit={savePassage} className="space-y-4 rounded-2xl border border-white/[0.07] bg-[#1F2937] p-5">
          <h3 className="font-bold text-white">New passage</h3>
          <div className="grid gap-3 sm:grid-cols-3">
            <div><label className={label}>Kind</label><select value={passage.kind} onChange={(e) => setPassage({ ...passage, kind: e.target.value as PassageKind })} className={input}><option value="cloze">Cloze test</option><option value="reading">Reading comprehension</option><option value="word_box">Word box</option><option value="data_table">Data table</option><option value="figure">Figure</option></select></div>
            <div><label className={label}>Subject code</label><input value={passage.subjectCode} onChange={(e) => setPassage({ ...passage, subjectCode: e.target.value })} className={input} /></div>
            <div><label className={label}>Title</label><input value={passage.title} onChange={(e) => setPassage({ ...passage, title: e.target.value })} className={input} /></div>
          </div>
          <div><label className={label}>Instructions</label><input value={passage.instructions} onChange={(e) => setPassage({ ...passage, instructions: e.target.value })} placeholder="Fill in the blanks with the most suitable word from the box" className={input} /></div>
          <div><label className={label}>Text (write blanks as (1) ____ )</label><textarea required rows={6} value={passage.body} onChange={(e) => setPassage({ ...passage, body: e.target.value })} className={`${input} h-auto py-2`} /></div>
          {(passage.kind === 'cloze' || passage.kind === 'word_box') && <div><label className={label}>Word box (comma or one per line)</label><textarea rows={2} value={passage.wordBox} onChange={(e) => setPassage({ ...passage, wordBox: e.target.value })} className={`${input} h-auto py-2`} /></div>}
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setPassageOpen(false)} className="min-h-11 rounded-lg px-4 text-xs font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36] disabled:opacity-50 text-slate-300 hover:bg-white/5">Cancel</button>
            <button disabled={busy} className="min-h-11 rounded-lg px-4 text-xs font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36] disabled:opacity-50 bg-[#FF7A36] text-white hover:bg-[#e66c2d]">{busy ? 'Saving…' : 'Save passage'}</button>
          </div>
        </form>
      )}
    </section>
  );
};
