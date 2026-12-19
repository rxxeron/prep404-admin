'use client';

import React, { useEffect, useState } from 'react';
import { AdminApiClient as ApiClient } from '../lib/api-client';

type Mode = 'blueprint' | 'crosscheck' | 'mentor';

interface Blueprint {
  code: string;
  name: string;
  negativeMark: number;
  subjects: Array<{ subject: string; weightPercent: number; marksPerQuestion: number }>;
}

export function AiStudioPanel({ defaultMode = 'blueprint' }: { defaultMode?: Mode }) {
  const [mode, setMode] = useState<Mode>(defaultMode);
  const [blueprints, setBlueprints] = useState<Blueprint[]>([]);
  const [noRepeatDays, setNoRepeatDays] = useState(7);
  const [universityCode, setUniversityCode] = useState('BUET');
  const [totalQuestions, setTotalQuestions] = useState(5);
  const [difficulty, setDifficulty] = useState<'easy' | 'medium' | 'hard'>('medium');
  const [language, setLanguage] = useState<'bn' | 'en' | 'mixed'>('mixed');
  const [genResult, setGenResult] = useState<{ inputKey: string; data: Awaited<ReturnType<typeof ApiClient.generateBlueprintQuestions>> } | null>(null);

  const [ccStem, setCcStem] = useState('');
  const [ccOpts, setCcOpts] = useState(['', '', '', '']);
  const [ccClaimed, setCcClaimed] = useState(0);
  const [ccSubject, setCcSubject] = useState('Physics');
  const [ccResult, setCcResult] = useState<{ inputKey: string; data: Awaited<ReturnType<typeof ApiClient.crosscheckQuestion>> } | null>(null);

  const [mentorMode, setMentorMode] = useState<'draft' | 'verify'>('draft');
  const [learnerQ, setLearnerQ] = useState('');
  const [mentorDraft, setMentorDraft] = useState('');
  const [mentorResult, setMentorResult] = useState<{ inputKey: string; data: Awaited<ReturnType<typeof ApiClient.mentorAssist>> } | null>(null);

  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<Record<Mode, string | null>>({ blueprint: null, crosscheck: null, mentor: null });

  const bpInputKey = `${universityCode}|${totalQuestions}|${difficulty}|${language}`;
  const ccInputKey = `${ccSubject}|${ccClaimed}|${ccStem}|${ccOpts.join('||')}`;
  const mentorInputKey = `${mentorMode}|${learnerQ}|${mentorMode === 'verify' ? mentorDraft : ''}`;

  const activeGenResult = genResult?.inputKey === bpInputKey ? genResult.data : null;
  const activeCcResult = ccResult?.inputKey === ccInputKey ? ccResult.data : null;
  const activeMentorResult = mentorResult?.inputKey === mentorInputKey ? mentorResult.data : null;
  const activeError = errors[mode];

  useEffect(() => {
    ApiClient.fetchAiBlueprints()
      .then((res) => {
        setBlueprints(res.blueprints || []);
        setNoRepeatDays(res.noRepeatWindowDays || 7);
      })
      .catch(() => {
        /* fallback silently if offline */
      });
  }, []);

  const selectedBp = blueprints.find((b) => b.code === universityCode);

  async function runBlueprintGen(e: React.FormEvent) {
    e.preventDefault();
    const submittedKey = bpInputKey;
    setBusy(true);
    setErrors((prev) => ({ ...prev, blueprint: null }));
    setGenResult(null);
    try {
      const res = await ApiClient.generateBlueprintQuestions({
        universityCode,
        totalQuestions,
        difficulty,
        language,
      });
      setGenResult({ inputKey: submittedKey, data: res });
    } catch (err: any) {
      setErrors((prev) => ({ ...prev, blueprint: err?.message || 'Failed to generate blueprint questions' }));
    } finally {
      setBusy(false);
    }
  }

  async function runCrosscheck(e: React.FormEvent) {
    e.preventDefault();
    const submittedKey = ccInputKey;
    setBusy(true);
    setErrors((prev) => ({ ...prev, crosscheck: null }));
    setCcResult(null);
    try {
      const res = await ApiClient.crosscheckQuestion({
        stem: ccStem,
        options: ccOpts,
        claimedCorrectIndex: ccClaimed,
        subjectName: ccSubject,
      });
      setCcResult({ inputKey: submittedKey, data: res });
    } catch (err: any) {
      setErrors((prev) => ({ ...prev, crosscheck: err?.message || 'Failed to cross-check question' }));
    } finally {
      setBusy(false);
    }
  }

  async function runMentorAssist(e: React.FormEvent) {
    e.preventDefault();
    const submittedKey = mentorInputKey;
    setBusy(true);
    setErrors((prev) => ({ ...prev, mentor: null }));
    setMentorResult(null);
    try {
      const res = await ApiClient.mentorAssist({
        mode: mentorMode,
        learnerQuestion: learnerQ,
        mentorDraftReply: mentorMode === 'verify' ? mentorDraft : undefined,
      });
      setMentorResult({ inputKey: submittedKey, data: res });
    } catch (err: any) {
      setErrors((prev) => ({ ...prev, mentor: err?.message || 'Failed to run mentor AI assistant' }));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="space-y-4 rounded-2xl border border-[#FF7A36]/25 bg-[#1F2937] p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-white">Prep404 AI Studio Co-Pilot</h3>
          <p className="mt-1 text-xs text-slate-400">
            Powered by Modal Multi-LoRA · {noRepeatDays}-day no-repeat guard · human review required before publishing
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {([
            ['blueprint', 'Blueprint Generator'],
            ['crosscheck', 'Blind QA Cross-Check'],
            ['mentor', 'Mentor AI Co-Pilot'],
          ] as const).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setMode(key)}
              className={`min-h-11 rounded-lg px-3.5 py-2 text-xs font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36] ${
                mode === key
                  ? 'bg-[#FF7A36] text-white'
                  : 'border border-white/[0.1] text-slate-300 hover:bg-white/[0.05]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {activeError && (
        <div role="alert" className="rounded-xl border border-rose-300/25 bg-rose-300/10 px-4 py-3 text-xs text-rose-100">
          {activeError}
        </div>
      )}

      {mode === 'blueprint' && (
        <form onSubmit={runBlueprintGen} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <label className="text-xs text-slate-300">
              University Blueprint
              <select
                value={universityCode}
                onChange={(e) => setUniversityCode(e.target.value)}
                className="mt-1 h-11 w-full rounded-lg border border-white/[0.1] bg-[#111827] px-3 text-xs text-slate-100"
              >
                {(blueprints.length ? blueprints : [{ code: 'BUET', name: 'BUET Engineering', negativeMark: 0.25, subjects: [] }]).map((bp) => (
                  <option key={bp.code} value={bp.code}>
                    {bp.code} — {bp.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-xs text-slate-300">
              Questions (1–30)
              <input
                type="number"
                min={1}
                max={30}
                value={totalQuestions}
                onChange={(e) => setTotalQuestions(Number(e.target.value) || 5)}
                className="mt-1 h-11 w-full rounded-lg border border-white/[0.1] bg-[#111827] px-3 text-xs text-slate-100"
              />
            </label>
            <label className="text-xs text-slate-300">
              Difficulty
              <select
                value={difficulty}
                onChange={(e) => setDifficulty(e.target.value as 'easy' | 'medium' | 'hard')}
                className="mt-1 h-11 w-full rounded-lg border border-white/[0.1] bg-[#111827] px-3 text-xs text-slate-100"
              >
                <option value="easy">Easy</option>
                <option value="medium">Medium</option>
                <option value="hard">Hard</option>
              </select>
            </label>
            <label className="text-xs text-slate-300">
              Language
              <select
                value={language}
                onChange={(e) => setLanguage(e.target.value as 'bn' | 'en' | 'mixed')}
                className="mt-1 h-11 w-full rounded-lg border border-white/[0.1] bg-[#111827] px-3 text-xs text-slate-100"
              >
                <option value="mixed">Mixed (BN + EN)</option>
                <option value="bn">Bangla</option>
                <option value="en">English</option>
              </select>
            </label>
          </div>

          {selectedBp && (
            <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-300">
              <span className="rounded-md bg-white/[0.06] px-2.5 py-1 font-semibold text-amber-200">
                Neg. Mark: -{selectedBp.negativeMark.toFixed(2)}
              </span>
              {selectedBp.subjects.map((s) => (
                <span key={s.subject} className="rounded-md bg-white/[0.05] px-2.5 py-1">
                  {s.subject}: {s.weightPercent}%
                </span>
              ))}
            </div>
          )}

          <button
            type="submit"
            disabled={busy}
            className="min-h-11 rounded-lg bg-[#FF7A36] px-4 py-2 text-xs font-bold text-white hover:bg-[#e66c2d] disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]"
          >
            {busy ? 'Generating with Modal AI…' : 'Generate Blueprint Drafts'}
          </button>

          {activeGenResult && (
            <div className="space-y-3 rounded-xl border border-white/[0.08] bg-[#111827] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-emerald-300">
                  Generated {activeGenResult.questions.length} drafts for {activeGenResult.universityName}
                </span>
                <span className="text-slate-400">
                  7-day repeats blocked: {activeGenResult.skippedRepeats}
                </span>
              </div>
              <div className="space-y-2">
                {activeGenResult.questions.map((q, idx) => (
                  <article key={q.id || idx} className="rounded-lg border border-white/[0.06] bg-white/[0.02] p-3 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
                      <span className="font-semibold text-[#FF9B66]">{q.subject}{q.topic ? ` · ${q.topic}` : ''}</span>
                      <span>+{q.marksPerQuestion} / -{activeGenResult.negativeMark}</span>
                    </div>
                    <p className="mt-1.5 text-slate-100">{q.stem}</p>
                    <ul className="mt-2 grid gap-1 sm:grid-cols-2">
                      {q.options.map((opt, oi) => (
                        <li key={oi} className={opt.isCorrect ? 'font-semibold text-emerald-300' : 'text-slate-300'}>
                          {String.fromCharCode(65 + oi)}. {opt.body}
                        </li>
                      ))}
                    </ul>
                    {q.explanation && <p className="mt-2 text-[11px] text-slate-400">Explanation: {q.explanation}</p>}
                  </article>
                ))}
              </div>
            </div>
          )}
        </form>
      )}

      {mode === 'crosscheck' && (
        <form onSubmit={runCrosscheck} className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-[1fr_180px_180px]">
            <label className="text-xs text-slate-300">
              Question Stem
              <textarea
                required
                rows={2}
                value={ccStem}
                onChange={(e) => setCcStem(e.target.value)}
                placeholder="Paste draft or reported MCQ stem…"
                className="mt-1 w-full rounded-lg border border-white/[0.1] bg-[#111827] p-2.5 text-xs text-slate-100"
              />
            </label>
            <label className="text-xs text-slate-300">
              Subject
              <input
                value={ccSubject}
                onChange={(e) => setCcSubject(e.target.value)}
                className="mt-1 h-11 w-full rounded-lg border border-white/[0.1] bg-[#111827] px-3 text-xs text-slate-100"
              />
            </label>
            <label className="text-xs text-slate-300">
              Claimed Correct Option
              <select
                value={ccClaimed}
                onChange={(e) => setCcClaimed(Number(e.target.value))}
                className="mt-1 h-11 w-full rounded-lg border border-white/[0.1] bg-[#111827] px-3 text-xs text-slate-100"
              >
                {[0, 1, 2, 3].map((i) => (
                  <option key={i} value={i}>Option {String.fromCharCode(65 + i)}</option>
                ))}
              </select>
            </label>
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            {ccOpts.map((val, idx) => (
              <input
                key={idx}
                required
                value={val}
                onChange={(e) => {
                  const next = [...ccOpts];
                  next[idx] = e.target.value;
                  setCcOpts(next);
                }}
                placeholder={`Option ${String.fromCharCode(65 + idx)}`}
                className="h-11 rounded-lg border border-white/[0.1] bg-[#111827] px-3 text-xs text-slate-100"
              />
            ))}
          </div>
          <button
            type="submit"
            disabled={busy}
            className="min-h-11 rounded-lg bg-[#FF7A36] px-4 py-2 text-xs font-bold text-white hover:bg-[#e66c2d] disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]"
          >
            {busy ? 'Running Blind Cross-Check…' : 'Cross-Check with AI'}
          </button>

          {activeCcResult && (
            <div className="rounded-xl border border-white/[0.08] bg-[#111827] p-4 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <span className={`rounded-md px-2.5 py-1 font-bold uppercase ${
                  activeCcResult.status === 'pass'
                    ? 'bg-emerald-400/15 text-emerald-300'
                    : activeCcResult.status === 'conflict'
                      ? 'bg-rose-400/15 text-rose-200'
                      : 'bg-amber-400/15 text-amber-200'
                }`}>
                  {activeCcResult.status}
                </span>
                <span className="text-slate-300">
                  AI Derived: {activeCcResult.aiDerivedIndex == null ? 'Uncertain' : `Option ${String.fromCharCode(65 + activeCcResult.aiDerivedIndex)}`} · Confidence {Math.round(activeCcResult.confidence * 100)}%
                </span>
              </div>
              {activeCcResult.issues.length > 0 && (
                <ul className="mt-2 list-disc pl-5 text-amber-200">
                  {activeCcResult.issues.map((iss, i) => <li key={i}>{iss}</li>)}
                </ul>
              )}
              {activeCcResult.suggestedFix && <p className="mt-2 text-slate-300">Suggested fix: {activeCcResult.suggestedFix}</p>}
            </div>
          )}
        </form>
      )}

      {mode === 'mentor' && (
        <form onSubmit={runMentorAssist} className="space-y-3">
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setMentorMode('draft')}
              className={`min-h-11 rounded-lg px-3 py-2 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36] ${mentorMode === 'draft' ? 'bg-white/15 text-white' : 'border border-white/10 text-slate-400'}`}
            >
              Draft Socratic Reply
            </button>
            <button
              type="button"
              onClick={() => setMentorMode('verify')}
              className={`min-h-11 rounded-lg px-3 py-2 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36] ${mentorMode === 'verify' ? 'bg-white/15 text-white' : 'border border-white/10 text-slate-400'}`}
            >
              Cross-Check Mentor Reply
            </button>
          </div>
          <textarea
            required
            rows={2}
            value={learnerQ}
            onChange={(e) => setLearnerQ(e.target.value)}
            placeholder="Paste learner doubt / question…"
            className="w-full rounded-lg border border-white/[0.1] bg-[#111827] p-2.5 text-xs text-slate-100"
          />
          {mentorMode === 'verify' && (
            <textarea
              required
              rows={3}
              value={mentorDraft}
              onChange={(e) => setMentorDraft(e.target.value)}
              placeholder="Paste your draft reply to cross-check before sending…"
              className="w-full rounded-lg border border-white/[0.1] bg-[#111827] p-2.5 text-xs text-slate-100"
            />
          )}
          <button
            type="submit"
            disabled={busy}
            className="min-h-11 rounded-lg bg-[#FF7A36] px-4 py-2 text-xs font-bold text-white hover:bg-[#e66c2d] disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]"
          >
            {busy ? 'Running Mentor Co-Pilot…' : mentorMode === 'draft' ? 'Generate Socratic Draft' : 'Verify Mentor Reply'}
          </button>

          {activeMentorResult && (
            <div className="rounded-xl border border-white/[0.08] bg-[#111827] p-4 text-xs text-slate-200">
              {activeMentorResult.mode === 'draft' ? (
                <p className="whitespace-pre-wrap">{activeMentorResult.suggestedReply}</p>
              ) : (
                <div className="space-y-2">
                  <span className={`inline-block rounded-md px-2.5 py-1 font-bold uppercase ${activeMentorResult.approved ? 'bg-emerald-400/15 text-emerald-300' : 'bg-amber-400/15 text-amber-200'}`}>
                    {activeMentorResult.approved ? 'Verified OK' : 'Needs Review'}
                  </span>
                  {activeMentorResult.issues && activeMentorResult.issues.length > 0 && (
                    <ul className="list-disc pl-5 text-amber-200">
                      {activeMentorResult.issues.map((i, idx) => <li key={idx}>{i}</li>)}
                    </ul>
                  )}
                  <p className="whitespace-pre-wrap text-slate-300">{activeMentorResult.improvedReply}</p>
                </div>
              )}
            </div>
          )}
        </form>
      )}
    </section>
  );
}
