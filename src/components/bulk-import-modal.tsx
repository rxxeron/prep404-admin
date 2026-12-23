'use client';

import React, { useState } from 'react';
import { CurriculumSubject, QuestionDraft, QuestionTargetOption } from '../types/admin';
import { AdminApiClient } from '../lib/api-client';
import { parseCsvQuestions, parseJsonQuestions } from '../lib/bulk-import';
import { KaTeXPreview } from './katex-preview';

interface BulkImportModalProps {
  curriculum: CurriculumSubject[];
  targets: QuestionTargetOption[];
  onClose: () => void;
  onSuccess: (summary: { successful: number; failed: number }) => void;
}

export const BulkImportModal: React.FC<BulkImportModalProps> = ({
  curriculum,
  targets,
  onClose,
  onSuccess,
}) => {
  const [format, setFormat] = useState<'csv' | 'json'>('csv');
  const [rawText, setRawText] = useState('');
  const [defaultSubjectId, setDefaultSubjectId] = useState('');
  const [defaultTopicId, setDefaultTopicId] = useState('');
    const [defaultUniversityId, setDefaultUniversityId] = useState<string | null>(null);
  const [parsedDrafts, setParsedDrafts] = useState<QuestionDraft[]>([]);
  const [parseErrors, setParseErrors] = useState<string[]>([]);
  const [isImporting, setIsImporting] = useState(false);
  const [importProgress, setImportProgress] = useState<{ current: number; total: number; successful: number; failed: number } | null>(null);

  /** Any change makes the last preview out of date, so it can no longer be imported. */
  const clearPreview = () => {
    setParsedDrafts([]);
    setParseErrors([]);
    setImportProgress(null);
  };

  const handleSubjectChange = (newSubjectId: string) => {
    setDefaultSubjectId(newSubjectId);
    setDefaultTopicId('');
    clearPreview();
  };

  const handleParse = () => {
    clearPreview();
    if (!rawText.trim()) {
      setParseErrors(['Input data cannot be empty. Please paste CSV or JSON content.']);
      return;
    }
    if (!defaultSubjectId || !defaultTopicId) {
      setParseErrors(['Choose the subject and topic these questions belong to before parsing.']);
      return;
    }
    const parse = format === 'json' ? parseJsonQuestions : parseCsvQuestions;
    const { drafts, errors } = parse(rawText, {
      subjectId: defaultSubjectId,
      topicId: defaultTopicId,
      difficulty: 1.0,
      universityId: defaultUniversityId,
    });
    setParseErrors(errors);
    setParsedDrafts(drafts);
  };

  const handleStartImport = async () => {
    if (parsedDrafts.length === 0) return;
    setIsImporting(true);
    let successful = 0;
    let failed = 0;

    setImportProgress({
      current: 0,
      total: parsedDrafts.length,
      successful: 0,
      failed: 0,
    });

    for (let i = 0; i < parsedDrafts.length; i++) {
      const draft = parsedDrafts[i];
      try {
        await AdminApiClient.createQuestion(draft);
        successful++;
      } catch {
        failed++;
      }

      setImportProgress({
        current: i + 1,
        total: parsedDrafts.length,
        successful,
        failed,
      });
    }

    setIsImporting(false);
    if (successful > 0 || failed > 0) {
      onSuccess({ successful, failed });
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/80 p-3 backdrop-blur-md sm:p-6" role="dialog" aria-modal="true" aria-label="Bulk Question Ingestion Studio">
      <div className="relative my-4 w-full max-w-4xl rounded-3xl border border-white/[0.1] bg-[#1F2937] p-5 shadow-2xl sm:p-7">
        
        {/* Modal Header */}
        <div className="flex items-center justify-between border-b border-white/[0.08] pb-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="rounded-md border border-[#FF7A36]/30 bg-[#FF7A36]/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#FF7A36]">
                Content Operations
              </span>
              <span className="text-xs text-slate-400">Batch Ingestion Studio</span>
            </div>
            <h2 className="mt-1 text-lg font-bold text-white sm:text-xl">Bulk Question Ingestion & LaTeX Sanitizer</h2>
            <p className="mt-0.5 text-xs text-slate-400">
              Paste CSV or JSON questions with automated Bengali LaTeX validation and batch insertion.
            </p>
          </div>
          <button
            onClick={onClose}
            disabled={isImporting}
            className="inline-flex h-11 items-center justify-center rounded-xl border border-white/[0.12] px-3 text-xs font-semibold text-slate-300 hover:bg-white/[0.06] hover:text-white disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]"
          >
            Close
          </button>
        </div>

        {/* Configuration Toolbar */}
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-4">
          <div>
            <label className="block text-[11px] font-semibold text-slate-300">Format</label>
            <div className="mt-1 flex gap-2">
              {format === 'csv' ? (
                <button
                  type="button"
                  onClick={() => { setFormat('csv'); clearPreview(); }}
                  className="inline-flex h-11 flex-1 items-center justify-center rounded-lg border border-[#FF7A36] bg-[#FF7A36]/10 text-xs font-semibold text-[#FF7A36] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]"
                >
                  CSV / TSV
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => { setFormat('csv'); clearPreview(); }}
                  className="inline-flex h-11 flex-1 items-center justify-center rounded-lg border border-white/[0.1] bg-[#111827] text-xs font-semibold text-slate-300 hover:bg-white/[0.04] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]"
                >
                  CSV / TSV
                </button>
              )}
              {format === 'json' ? (
                <button
                  type="button"
                  onClick={() => { setFormat('json'); clearPreview(); }}
                  className="inline-flex h-11 flex-1 items-center justify-center rounded-lg border border-[#FF7A36] bg-[#FF7A36]/10 text-xs font-semibold text-[#FF7A36] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]"
                >
                  JSON Array
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => { setFormat('json'); clearPreview(); }}
                  className="inline-flex h-11 flex-1 items-center justify-center rounded-lg border border-white/[0.1] bg-[#111827] text-xs font-semibold text-slate-300 hover:bg-white/[0.04] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]"
                >
                  JSON Array
                </button>
              )}
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-300">Default Subject</label>
            <select
              value={defaultSubjectId}
              onChange={(e) => handleSubjectChange(e.target.value)}
              className="mt-1 h-11 w-full rounded-lg border border-white/[0.1] bg-[#111827] px-2.5 text-xs text-white outline-none focus:border-[#FF7A36]"
            >
              <option value="">Choose a subject</option>
              {curriculum.map((sub) => (
                <option key={sub.id} value={sub.id}>{sub.name}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-300">Default Topic</label>
            <select
              value={defaultTopicId}
              onChange={(e) => { setDefaultTopicId(e.target.value); clearPreview(); }}
              className="mt-1 h-11 w-full rounded-lg border border-white/[0.1] bg-[#111827] px-2.5 text-xs text-white outline-none focus:border-[#FF7A36]"
            >
              <option value="">Choose a topic</option>
              {(curriculum.find((s) => s.id === defaultSubjectId)?.topics || []).map((top) => (
                <option key={top.id} value={top.id}>
                  {[top.paper === 1 ? '1st Paper' : top.paper === 2 ? '2nd Paper' : null, top.chapterName, top.name].filter(Boolean).join(' · ')}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-300">Default Target University</label>
            <select
              value={defaultUniversityId || ''}
              onChange={(e) => { setDefaultUniversityId(e.target.value || null); clearPreview(); }}
              className="mt-1 h-11 w-full rounded-lg border border-white/[0.1] bg-[#111827] px-2.5 text-xs text-white outline-none focus:border-[#FF7A36]"
            >
              <option value="">General / None</option>
              {targets.map((tgt) => (
                <option key={tgt.id} value={tgt.id}>{tgt.name}</option>
              ))}
            </select>
          </div>
        </div>

        {/* Input Text Area */}
        <div className="mt-4">
          <div className="flex items-center justify-between">
            <label className="text-xs font-semibold text-slate-300">
              {format === 'csv' ? 'Paste CSV or Tab-Separated Values' : 'Paste JSON Array'}
            </label>
            <span className="text-[11px] text-slate-400">
              {format === 'csv' ? 'Question, A, B, C, D, Answer (A–D), Explanation. Put "quotes" around text with a comma.' : '[ { "questionText": "...", "options": [...] } ]'}
            </span>
          </div>
          <textarea
            value={rawText}
            onChange={(e) => { setRawText(e.target.value); clearPreview(); }}
            disabled={isImporting}
            rows={7}
            placeholder={
              format === 'csv'
                ? '"একটি গতিশীল বস্তুর বেগ $v = 3t^2 + 2t$ হলে, $t = 2$ সেকেন্ডে ত্বরণ কত?", 14 m/s^2, 10 m/s^2, 12 m/s^2, 8 m/s^2, A, $a = dv/dt = 6t + 2 = 14$'
                : '[\n  {\n    "questionText": "What is the unit of electric field?",\n    "options": ["N/C", "J/C", "V/m^2", "Tesla"],\n    "correctOption": "A",\n    "explanation": "Electric field E = F/q (N/C)"\n  }\n]'
            }
            className="mt-1 w-full rounded-xl border border-white/[0.1] bg-[#111827] p-3 font-mono text-xs text-slate-200 outline-none focus:border-[#FF7A36]"
          />
        </div>

        {/* Action Buttons */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex gap-2">
            <button
              type="button"
              onClick={handleParse}
              disabled={isImporting}
              className="inline-flex h-11 items-center gap-2 rounded-xl bg-white/[0.06] px-4 text-xs font-semibold text-slate-200 hover:bg-white/[0.1] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]"
            >
              Parse & Validate
            </button>
            {parsedDrafts.length > 0 && (
              <span className="inline-flex items-center rounded-lg bg-emerald-500/10 px-3 text-xs font-medium text-emerald-300">
                {parsedDrafts.length} questions ready
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={handleStartImport}
            disabled={isImporting || parsedDrafts.length === 0}
            className="inline-flex h-11 items-center gap-2 rounded-xl bg-[#FF7A36] px-5 text-xs font-bold text-white shadow-md shadow-[#FF7A36]/25 transition-all hover:bg-[#e66c2d] disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]"
          >
            {isImporting ? 'Ingesting Batch…' : `Import ${parsedDrafts.length} Questions`}
          </button>
        </div>

        {/* Progress Bar */}
        {importProgress && (
          <div className="mt-4 rounded-xl border border-white/[0.08] bg-[#111827] p-4">
            <div className="flex justify-between text-xs">
              <span className="font-semibold text-white">Importing Questions...</span>
              <span className="text-slate-400">
                {importProgress.current} / {importProgress.total} ({importProgress.successful} succeeded, {importProgress.failed} failed)
              </span>
            </div>
            <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-white/[0.08]">
              <div
                className="h-full bg-gradient-to-r from-[#FF7A36] to-[#FFD166] transition-all duration-300"
                style={{ width: `${(importProgress.current / importProgress.total) * 100}%` }}
              />
            </div>
          </div>
        )}

        {/* Errors list */}
        {parseErrors.length > 0 && (
          <div className="mt-4 max-h-36 overflow-y-auto rounded-xl border border-rose-300/20 bg-rose-300/[0.06] p-3 text-xs text-rose-200">
            <p className="font-bold">{parseErrors.length} not ready to import:</p>
            <ul className="mt-1 list-disc pl-4 space-y-0.5">
              {parseErrors.map((err, i) => (
                <li key={i}>{err}</li>
              ))}
            </ul>
          </div>
        )}

        {/* Preview of Parsed Questions */}
        {parsedDrafts.length > 0 && (
          <div className="mt-4 max-h-56 overflow-y-auto rounded-xl border border-white/[0.08] bg-[#111827] p-3">
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Parsed Questions Preview</div>
            <div className="mt-2 divide-y divide-white/[0.05]">
              {parsedDrafts.slice(0, 5).map((draft, i) => (
                <div key={i} className="py-2 text-xs">
                  <div className="flex items-start gap-2">
                    <span className="font-bold text-[#FF7A36]">#{i + 1}</span>
                    <div className="flex-1">
                      <KaTeXPreview content={draft.questionText} className="text-slate-200" />
                      <div className="mt-1 flex flex-wrap gap-2 text-[10px] text-slate-400">
                        {draft.options.map((opt) => (
                          <span key={opt.id} className={opt.id === draft.correctOption ? 'font-bold text-emerald-300' : ''}>
                            {opt.id}. {opt.text}
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              ))}
              {parsedDrafts.length > 5 && (
                <div className="py-2 text-center text-[11px] italic text-slate-400">
                  + {parsedDrafts.length - 5} more questions parsed
                </div>
              )}
            </div>
          </div>
        )}

      </div>
    </div>
  );
};
