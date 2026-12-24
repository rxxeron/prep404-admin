import { useState } from 'react';
import { AdminApiClient } from '../lib/api-client';

/** The two answers of a note like "The book prints A as the answer, the bank marks D. Which one is right?", or null. */
export function doubtfulKey(note?: string | null): { book: string; bank: string } | null {
  const m = /^The book prints ([A-E]) as the answer, the bank marks ([A-F])\./.exec(note ?? '');
  return m && m[1] !== m[2] ? { book: m[1]!, bank: m[2]! } : null;
}

/** One tap settles a key that is in doubt: it is set, and the question goes back to learners. */
export function KeyChoice({ question, onDone }: { question: { id?: string; reviewNotes?: string; version?: number }; onDone: (id: string) => void }) {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const doubt = doubtfulKey(question.reviewNotes);
  if (!doubt || !question.id) return null;
  const id = question.id;
  const settle = async (letter: string) => {
    setBusy(true); setProblem(null);
    try { await AdminApiClient.settleKey(id, letter, question.version); onDone(id); }
    catch (e) { setProblem(e instanceof Error ? e.message : 'That did not work. Try again.'); setBusy(false); }
  };
  return (
    <div className="mt-3 flex flex-wrap items-center gap-2" role="group" aria-label="Which answer is right?">
      <button type="button" disabled={busy} onClick={() => void settle(doubt.book)} className="min-h-11 rounded-xl border border-emerald-300/40 bg-emerald-300/[0.08] px-3.5 py-2 text-xs font-bold text-emerald-100 hover:bg-emerald-300/[0.16] disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]">{doubt.book} is right (book)</button>
      <button type="button" disabled={busy} onClick={() => void settle(doubt.bank)} className="min-h-11 rounded-xl border border-emerald-300/40 bg-emerald-300/[0.08] px-3.5 py-2 text-xs font-bold text-emerald-100 hover:bg-emerald-300/[0.16] disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]">{doubt.bank} is right (bank)</button>
      {problem && <p role="alert" className="text-xs font-semibold text-rose-200">{problem}</p>}
    </div>
  );
}
