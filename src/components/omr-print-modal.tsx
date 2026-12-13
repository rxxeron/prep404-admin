'use client';

import React, { useEffect, useState } from 'react';
import { DeployedExamMetadata } from '../types/admin';
import { KaTeXPreview } from './katex-preview';
import { AdminApiClient } from '../lib/api-client';

interface OMRPrintModalProps {
  exam: DeployedExamMetadata | null;
  onClose: () => void;
}

interface QuestionItem {
  id: string;
  questionText: string;
  hasMath?: boolean;
  options: Array<{ id: string; text: string }>;
}

export const OMRPrintModal: React.FC<OMRPrintModalProps> = ({ exam, onClose }) => {
  const [mode, setMode] = useState<'both' | 'omr' | 'booklet'>('both');
  const [setCode, setSetCode] = useState<'A' | 'B' | 'C' | 'D'>('A');
  const [totalQuestions, setTotalQuestions] = useState(exam?.questionCount || 50);
  const [questions, setQuestions] = useState<QuestionItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!exam) return;
    setLoading(true);
    setError(null);

    // Try fetching the live questions for this exam (v2 management detail first, then public endpoint)
    const BASE_URL = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4140').replace(/\/+$/, '');
    AdminApiClient.fetchExamQuestions(exam.id || exam.slug)
      .then((loaded) => {
        if (loaded.length) {
          setQuestions(loaded.map((q: any) => ({
            id: q.id || '',
            questionText: q.questionText || '',
            hasMath: q.hasMath,
            options: (q.options || []).map((o: any) => ({ id: o.id, text: o.text || '' })),
          })));
          setTotalQuestions(loaded.length);
          return;
        }
        throw new Error('No linked exam questions');
      })
      .catch(async () => {
        const res = await fetch(`${BASE_URL}/api/v2/public/exams/${encodeURIComponent(exam.slug)}`);
        if (!res.ok) throw new Error('Could not load online exam questions');
        const data = await res.json();
        const loaded = (data.exam?.questions || []).map((q: any) => ({
          id: q.id,
          questionText: q.questionText || q.stem || '',
          hasMath: q.hasMath,
          options: (q.options || []).map((o: any, idx: number) => ({ id: o.id || String.fromCharCode(65 + idx), text: o.text || o.body || '' })),
        }));
        if (loaded.length) {
          setQuestions(loaded);
          setTotalQuestions(loaded.length);
        } else {
          throw new Error('No public questions linked');
        }
      })
      .catch(async () => {
        try {
          const bank = await AdminApiClient.fetchQuestionBank({ limit: exam.questionCount || 50 });
          setQuestions(bank.questions.map((q) => ({
            id: q.id || '',
            questionText: q.questionText,
            hasMath: q.hasMath,
            options: q.options,
          })));
          setTotalQuestions(bank.questions.length || 50);
        } catch {
          // Fallback placeholders
          const dummy = Array.from({ length: totalQuestions }, (_, i) => ({
            id: `q-${i + 1}`,
            questionText: `Question ${i + 1} sample stem. Identify the correct answer option.`,
            options: [
              { id: 'A', text: 'Option A' },
              { id: 'B', text: 'Option B' },
              { id: 'C', text: 'Option C' },
              { id: 'D', text: 'Option D' },
            ],
          }));
          setQuestions(dummy);
        }
      })
      .finally(() => setLoading(false));
  }, [exam, totalQuestions]);

  const handlePrint = () => {
    window.print();
  };

  if (!exam) return null;

  const bubbleCount = totalQuestions || 50;
  const columns = bubbleCount <= 50 ? 2 : 4;
  const perColumn = Math.ceil(bubbleCount / columns);

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/85 p-2 backdrop-blur-md print:static print:p-0 print:bg-white print:backdrop-blur-none sm:p-5">
      {/* On-screen modal card */}
      <div className="relative my-4 w-full max-w-5xl rounded-3xl border border-white/[0.1] bg-[#1F2937] p-5 shadow-2xl shadow-black/60 print:my-0 print:max-w-none print:rounded-none print:border-none print:bg-white print:p-0 print:shadow-none sm:p-7">
        
        {/* Screen Controls Header (Hidden in Print) */}
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4 border-b border-white/[0.08] pb-5 print:hidden">
          <div>
            <div className="flex items-center gap-2">
              <span className="rounded-md border border-[#FF7A36]/30 bg-[#FF7A36]/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#FF7A36]">
                Physical Exam Fidelity
              </span>
              <span className="text-xs text-slate-400">Authentic 4-Bubble OMR Simulator</span>
            </div>
            <h2 className="mt-1 text-xl font-bold tracking-tight text-white">{exam.title}</h2>
            <p className="mt-0.5 text-xs text-slate-400">
              Print standard A4 physical admission answer scripts and question booklets.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label className="text-xs text-slate-300">
              Set Code:
              <select
                value={setCode}
                onChange={(e) => setSetCode(e.target.value as any)}
                className="ml-1.5 h-10 rounded-lg border border-white/[0.1] bg-[#111827] px-2.5 text-xs font-semibold text-white outline-none focus:border-[#FF7A36]"
              >
                <option value="A">Set A</option>
                <option value="B">Set B</option>
                <option value="C">Set C</option>
                <option value="D">Set D</option>
              </select>
            </label>

            <label className="text-xs text-slate-300">
              Mode:
              <select
                value={mode}
                onChange={(e) => setMode(e.target.value as any)}
                className="ml-1.5 h-10 rounded-lg border border-white/[0.1] bg-[#111827] px-2.5 text-xs font-semibold text-white outline-none focus:border-[#FF7A36]"
              >
                <option value="both">OMR Sheet + Question Booklet</option>
                <option value="omr">OMR Answer Sheet Only</option>
                <option value="booklet">Question Booklet Only</option>
              </select>
            </label>

            <button
              onClick={handlePrint}
              disabled={loading}
              className="inline-flex h-11 items-center gap-2 rounded-xl bg-[#FF7A36] px-4 text-xs font-bold text-white shadow-md shadow-[#FF7A36]/25 transition-all hover:bg-[#e66c2d] disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]"
            >
              <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M6 9V2h12v7M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2" />
                <path d="M6 14h12v8H6z" />
              </svg>
              Print / Save PDF
            </button>

            <button
              onClick={onClose}
              className="inline-flex h-11 items-center justify-center rounded-xl border border-white/[0.12] px-3 text-xs font-semibold text-slate-300 hover:bg-white/[0.06] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]"
            >
              Close
            </button>
          </div>
        </div>

        {loading ? (
          <div className="py-16 text-center text-sm text-slate-400 print:hidden">
            <span aria-hidden="true" className="mx-auto mb-3 block h-7 w-7 animate-spin rounded-full border-2 border-[#FF7A36]/30 border-t-[#FF7A36]" />
            Loading exam questions and compiling OMR grid…
          </div>
        ) : (
          <div className="space-y-8">

            {/* ========================================================= */}
            {/* 1. AUTHENTIC 4-BUBBLE OMR ANSWER SHEET                    */}
            {/* ========================================================= */}
            {(mode === 'both' || mode === 'omr') && (
              <div className="omr-page mx-auto max-w-[800px] rounded-2xl border-2 border-slate-900 bg-white p-6 font-sans text-slate-900 shadow-md print:m-0 print:max-w-none print:rounded-none print:border-none print:p-0 print:shadow-none">
                
                {/* Optical Timing Track (Top) */}
                <div className="mb-2 flex justify-between gap-1 border-b-2 border-slate-900 pb-1">
                  {Array.from({ length: 32 }, (_, i) => (
                    <span key={i} className="h-2 w-3.5 bg-black" />
                  ))}
                </div>

                {/* Header */}
                <div className="border-b-2 border-slate-900 pb-3 text-center">
                  <div className="flex items-center justify-between">
                    <div className="text-left">
                      <span className="font-mono text-[9px] font-bold uppercase text-neutral-600">SLUG: {exam.slug.slice(0, 13)}</span>
                      <div className="text-xs font-extrabold tracking-wider text-slate-900">PREP404 ADMISSION PLATFORM</div>
                    </div>
                    <div className="rounded border-2 border-slate-900 px-3 py-1 font-mono text-sm font-black text-slate-900">
                      SET: {setCode}
                    </div>
                    <div className="text-right">
                      <span className="text-[10px] font-bold text-neutral-600">DURATION: {exam.durationMinutes} MIN</span>
                      <div className="text-xs font-bold text-slate-900">MARKS: {exam.totalMarks} (-{exam.negativeMark})</div>
                    </div>
                  </div>
                  <h1 className="mt-2 text-base font-black uppercase tracking-tight text-slate-950 sm:text-lg">
                    {exam.title}
                  </h1>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-neutral-700">
                    Official Optical Mark Reader (OMR) Answer Script • Standard 4-Bubble Edition
                  </p>
                </div>

                {/* Candidate Information & Roll Matrix */}
                <div className="my-3 grid grid-cols-1 gap-3 rounded border-2 border-slate-900 p-3 sm:grid-cols-12">
                  <div className="space-y-2 text-xs sm:col-span-8">
                    <div>
                      <span className="font-bold text-neutral-700">CANDIDATE NAME: </span>
                      <span className="inline-block w-48 border-b border-dotted border-slate-800" />
                    </div>
                    <div>
                      <span className="font-bold text-neutral-700">INSTITUTION / COLLEGE: </span>
                      <span className="inline-block w-44 border-b border-dotted border-slate-800" />
                    </div>
                    <div>
                      <span className="font-bold text-neutral-700">EXAM DATE: </span>
                      <span className="inline-block w-32 border-b border-dotted border-slate-800" />
                      <span className="ml-3 font-bold text-neutral-700">TRACK: </span>
                      <span className="font-mono font-bold">{exam.track || 'Engineering / General'}</span>
                    </div>
                    <div className="rounded bg-slate-100 p-2 text-[10px] leading-tight text-slate-800">
                      <p className="font-bold uppercase">Important Instructions:</p>
                      <ul className="mt-0.5 list-disc pl-4 space-y-0.5">
                        <li>Use <strong>Black Ballpoint Pen</strong> only. Darken the circle completely: <span className="inline-block h-3 w-3 rounded-full bg-slate-950 align-middle" />.</li>
                        <li>Do not make any stray marks or fold this sheet.</li>
                        <li>Each wrong answer incurs a penalty of <strong>-{exam.negativeMark} marks</strong>.</li>
                      </ul>
                    </div>
                  </div>

                  {/* Roll Number Bubble Matrix (6 Columns, 0-9) */}
                  <div className="border-t border-slate-300 pt-2 text-center sm:col-span-4 sm:border-l-2 sm:border-t-0 sm:border-slate-900 sm:pl-3 sm:pt-0">
                    <span className="block text-[10px] font-extrabold uppercase text-slate-900">Roll Number Grid</span>
                    <div className="mt-1 flex justify-center gap-1">
                      {Array.from({ length: 6 }, (_, colIdx) => (
                        <div key={colIdx} className="flex flex-col items-center">
                          <span className="mb-0.5 h-4 w-4 border border-slate-800 text-[9px] font-bold leading-4" />
                          <div className="flex flex-col gap-0.5">
                            {Array.from({ length: 10 }, (_, rowIdx) => (
                              <span
                                key={rowIdx}
                                className="flex h-3.5 w-3.5 items-center justify-center rounded-full border border-slate-700 text-[8px] font-mono text-slate-800"
                              >
                                {rowIdx}
                              </span>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                {/* 4-Bubble OMR Answer Grid */}
                <div className="my-3">
                  <div className="mb-1 text-center font-mono text-[10px] font-extrabold uppercase tracking-wider text-neutral-700">
                    Mark Your Answers Below (A, B, C, D)
                  </div>
                  <div className={`grid grid-cols-1 gap-2 sm:grid-cols-${columns} sm:divide-x-2 sm:divide-slate-900`}>
                    {Array.from({ length: columns }, (_, col) => {
                      const start = col * perColumn;
                      const end = Math.min(start + perColumn, bubbleCount);
                      return (
                        <div key={col} className="space-y-1 px-2">
                          <div className="flex items-center justify-between border-b border-slate-400 pb-0.5 font-mono text-[9px] font-bold text-neutral-600">
                            <span>Q#</span>
                            <div className="flex gap-2">
                              <span>A</span>
                              <span>B</span>
                              <span>C</span>
                              <span>D</span>
                            </div>
                          </div>
                          {Array.from({ length: end - start }, (_, row) => {
                            const qNum = start + row + 1;
                            const isGroupSep = qNum % 5 === 0 && qNum !== end;
                            return (
                              <div
                                key={qNum}
                                className={`flex items-center justify-between py-0.5 text-xs ${isGroupSep ? 'border-b border-slate-300 pb-1' : ''}`}
                              >
                                <span className="w-5 font-mono text-[10px] font-bold text-slate-800">
                                  {qNum < 10 ? `0${qNum}` : qNum}
                                </span>
                                <div className="flex gap-1.5">
                                  {['A', 'B', 'C', 'D'].map((bubble) => (
                                    <span
                                      key={bubble}
                                      className="flex h-4 w-4 items-center justify-center rounded-full border border-slate-900 text-[9px] font-bold text-slate-800 hover:bg-slate-200"
                                    >
                                      {bubble}
                                    </span>
                                  ))}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Bottom Signature Blocks & Timing Track */}
                <div className="mt-4 border-t-2 border-slate-900 pt-3">
                  <div className="grid grid-cols-2 gap-8 text-center text-xs">
                    <div className="pt-4 border-t border-dotted border-slate-800">
                      <span className="font-semibold text-neutral-700">Candidate Signature</span>
                    </div>
                    <div className="pt-4 border-t border-dotted border-slate-800">
                      <span className="font-semibold text-neutral-700">Invigilator Signature</span>
                    </div>
                  </div>
                </div>

                {/* Optical Timing Track (Bottom) */}
                <div className="mt-3 flex justify-between gap-1 border-t-2 border-slate-900 pt-1">
                  {Array.from({ length: 32 }, (_, i) => (
                    <span key={i} className="h-2 w-3.5 bg-black" />
                  ))}
                </div>
              </div>
            )}

            {/* ========================================================= */}
            {/* 2. OFFICIAL QUESTION PAPER BOOKLET                        */}
            {/* ========================================================= */}
            {(mode === 'both' || mode === 'booklet') && (
              <div className="booklet-page mx-auto max-w-[800px] break-before-page rounded-2xl border border-slate-300 bg-white p-8 font-serif text-slate-950 shadow-md print:m-0 print:max-w-none print:rounded-none print:border-none print:p-0 print:shadow-none">
                
                {/* Booklet Header */}
                <div className="border-b-2 border-slate-955 pb-4 text-center">
                  <div className="text-[10px] font-sans font-bold uppercase tracking-[0.2em] text-neutral-600">
                    Prep404 Admission Simulation • Faculty Question Booklet
                  </div>
                  <h2 className="mt-1 text-xl font-bold uppercase tracking-tight text-slate-950">
                    {exam.title}
                  </h2>
                  <div className="mt-2 flex flex-wrap justify-center gap-4 text-xs font-sans font-semibold text-neutral-700">
                    <span>Track: {exam.track || 'General Admission'}</span>
                    <span>•</span>
                    <span>Set Code: {setCode}</span>
                    <span>•</span>
                    <span>Time Allowed: {exam.durationMinutes} Minutes</span>
                    <span>•</span>
                    <span>Total Marks: {exam.totalMarks}</span>
                  </div>
                  <p className="mt-1 text-[11px] font-sans italic text-neutral-600">
                    There are {questions.length} questions. Each correct answer carries equal marks. Negative mark for wrong answer is -{exam.negativeMark}.
                  </p>
                </div>

                {/* 2-Column Question Grid */}
                <div className="mt-6 grid grid-cols-1 gap-6 sm:grid-cols-2">
                  {questions.map((q, idx) => (
                    <div key={q.id || idx} className="space-y-2 border-b border-slate-200 pb-4 text-sm leading-relaxed">
                      <div className="flex gap-2">
                        <span className="font-sans font-bold text-slate-900">{idx + 1}.</span>
                        <div className="flex-1 font-medium text-slate-900">
                          <KaTeXPreview content={q.questionText} className="text-slate-950 font-serif leading-relaxed" />
                        </div>
                      </div>

                      {/* Options A, B, C, D */}
                      <div className="grid grid-cols-1 gap-1 pl-5 sm:grid-cols-2 font-sans text-xs">
                        {q.options.map((opt) => (
                          <div key={opt.id} className="flex items-start gap-1.5">
                            <span className="font-bold text-neutral-700">({opt.id})</span>
                            <KaTeXPreview content={opt.text} className="text-slate-800" />
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>

                {/* Footer */}
                <div className="mt-8 border-t border-slate-300 pt-3 text-center font-sans text-[10px] text-neutral-500">
                  © 2026 Prep404 Competitive Engine • End of Question Paper
                </div>
              </div>
            )}

          </div>
        )}

      </div>
    </div>
  );
};
