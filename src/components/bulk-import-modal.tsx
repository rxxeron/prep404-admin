'use client';

import React, { useState } from 'react';
import { CurriculumSubject, QuestionDraft, QuestionTargetOption } from '../types/admin';
import { AdminApiClient } from '../lib/api-client';
import { KaTeXPreview } from './katex-preview';

interface BulkImportModalProps {
  curriculum: CurriculumSubject[];
  targets: QuestionTargetOption[];
  onClose: () => void;
  onSuccess: (summary: { successful: number; failed: number }) => void;
}

/**
 * Sanitizes Bengali unicode characters located within LaTeX math delimiters ($...$),
 * wrapping them with \text{...} to prevent KaTeX rendering parse errors.
 */
function sanitizeBengaliLatex(text: string): string {
  if (!text || !text.includes('$')) return text;
  // Match text inside dollar delimiters
  return text.replace(/\$([^$]+)\$/g, (match, formula) => {
    // Check if there are Bengali unicode characters in the formula (\u0980-\u09FF)
    if (/[\u0980-\u09FF]/.test(formula)) {
      // Wrap contiguous Bengali character blocks with \text{...}
      const fixed = formula.replace(/([\u0980-\u09FF\s]+)/g, (bengaliPart: string) => `\\text{${bengaliPart}}`);
      return `$${fixed}$`;
    }
    return match;
  });
}

export const BulkImportModal: React.FC<BulkImportModalProps> = ({
  curriculum,
  targets,
  onClose,
  onSuccess,
}) => {
  const [format, setFormat] = useState<'csv' | 'json'>('csv');
  const [rawText, setRawText] = useState('');
  const [defaultSubjectId, setDefaultSubjectId] = useState(curriculum[0]?.id || '');
  const [defaultTopicId, setDefaultTopicId] = useState(curriculum[0]?.topics[0]?.id || '');
  const [defaultDifficulty, setDefaultDifficulty] = useState(1.0);
  const [defaultUniversityId, setDefaultUniversityId] = useState<string | null>(null);
  const [parsedDrafts, setParsedDrafts] = useState<QuestionDraft[]>([]);
  const [parseErrors, setParseErrors] = useState<string[]>([]);
  const [isImporting, setIsImporting] = useState(false);
  const [importProgress, setImportProgress] = useState<{ current: number; total: number; successful: number; failed: number } | null>(null);

  // Update default topic when default subject changes
  const handleSubjectChange = (newSubjectId: string) => {
    setDefaultSubjectId(newSubjectId);
    const sub = curriculum.find((s) => s.id === newSubjectId);
    if (sub && sub.topics.length > 0) {
      setDefaultTopicId(sub.topics[0].id);
    } else {
      setDefaultTopicId('');
    }
  };

  const handleParse = () => {
    setParseErrors([]);
    setParsedDrafts([]);

    if (!rawText.trim()) {
      setParseErrors(['Input data cannot be empty. Please paste CSV or JSON content.']);
      return;
    }

    if (!defaultSubjectId || !defaultTopicId) {
      setParseErrors(['Please select a default subject and topic before parsing.']);
      return;
    }

    const errors: string[] = [];
    const drafts: QuestionDraft[] = [];

    if (format === 'json') {
      try {
        const parsed = JSON.parse(rawText);
        const items = Array.isArray(parsed) ? parsed : [parsed];

        items.forEach((item: any, idx: number) => {
          const itemNum = idx + 1;
          const qText = sanitizeBengaliLatex(item.questionText || item.question || item.stem || '');
          if (!qText || qText.length < 5) {
            errors.push(`Item #${itemNum}: Question text must be at least 5 characters.`);
            return;
          }

          let options = item.options;
          if (Array.isArray(options)) {
            options = options.map((opt: any, optIdx: number) => ({
              id: opt.id || String.fromCharCode(65 + optIdx),
              text: sanitizeBengaliLatex(typeof opt === 'string' ? opt : opt.text || ''),
            }));
          } else if (item.optionA && item.optionB) {
            options = [
              { id: 'A', text: sanitizeBengaliLatex(item.optionA) },
              { id: 'B', text: sanitizeBengaliLatex(item.optionB) },
              { id: 'C', text: sanitizeBengaliLatex(item.optionC || '') },
              { id: 'D', text: sanitizeBengaliLatex(item.optionD || '') },
            ].filter((o) => o.text.trim().length > 0);
          } else {
            errors.push(`Item #${itemNum}: Options must be an array of at least 2 choices.`);
            return;
          }

          const correct = String(item.correctOption || item.answer || 'A').toUpperCase().trim();
          const explanation = sanitizeBengaliLatex(item.explanation || item.solution || 'No explanation provided.');

          drafts.push({
            subjectId: item.subjectId || defaultSubjectId,
            topicId: item.topicId || defaultTopicId,
            questionText: qText,
            hasMath: qText.includes('$') || explanation.includes('$'),
            options,
            correctOption: correct,
            explanation: explanation.length >= 3 ? explanation : 'No explanation provided.',
            hints: Array.isArray(item.hints) ? item.hints : [],
            difficulty: Number(item.difficulty) || defaultDifficulty,
            targetUniversityId: item.targetUniversityId || defaultUniversityId,
            targetTrack: item.targetTrack || null,
            language: item.language || (/[\u0980-\u09FF]/.test(qText) ? 'bangla' : 'english'),
            setterName: item.setterName || 'Batch Ingestion',
          });
        });
      } catch (err: any) {
        errors.push(`JSON Parse Error: ${err.message}`);
      }
    } else {
      // CSV / TSV parser
      const lines = rawText.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
      if (lines.length === 0) {
        errors.push('No lines found in CSV input.');
      } else {
        // Detect delimiter (tab or comma)
        const firstLine = lines[0];
        const isTab = firstLine.includes('\t');
        const delimiter = isTab ? '\t' : ',';

        // Check if first line is a header
        const isHeader = /question|stem|option/i.test(firstLine);
        const dataLines = isHeader ? lines.slice(1) : lines;

        dataLines.forEach((line, idx) => {
          const itemNum = idx + (isHeader ? 2 : 1);
          // Simple split (handles non-quoted and quoted tokens)
          let tokens: string[] = [];
          if (delimiter === '\t') {
            tokens = line.split('\t').map((t) => t.trim().replace(/^"|"$/g, ''));
          } else {
            // Regex for CSV split handling quotes
            const matched = line.match(/(".*?"|[^",\s]+)(?=\s*,|\s*$)/g);
            tokens = matched ? matched.map((t) => t.trim().replace(/^"|"$/g, '')) : line.split(',').map((t) => t.trim());
          }

          if (tokens.length < 4) {
            errors.push(`Line ${itemNum}: Insufficient columns. Minimum required: Question, Option A, Option B, Correct Answer.`);
            return;
          }

          const qText = sanitizeBengaliLatex(tokens[0]);
          const optA = sanitizeBengaliLatex(tokens[1]);
          const optB = sanitizeBengaliLatex(tokens[2]);
          const optC = tokens[3] ? sanitizeBengaliLatex(tokens[3]) : '';
          const optD = tokens[4] ? sanitizeBengaliLatex(tokens[4]) : '';
          const answer = tokens[5] ? tokens[5].toUpperCase().trim() : 'A';
          const explanation = tokens[6] ? sanitizeBengaliLatex(tokens[6]) : 'Solution available in question explanation.';

          const options = [
            { id: 'A', text: optA },
            { id: 'B', text: optB },
            ...(optC ? [{ id: 'C', text: optC }] : []),
            ...(optD ? [{ id: 'D', text: optD }] : []),
          ];

          if (qText.length < 5) {
            errors.push(`Line ${itemNum}: Question text too short (< 5 characters).`);
            return;
          }

          drafts.push({
            subjectId: defaultSubjectId,
            topicId: defaultTopicId,
            questionText: qText,
            hasMath: qText.includes('$') || explanation.includes('$'),
            options,
            correctOption: ['A', 'B', 'C', 'D'].includes(answer) ? answer : 'A',
            explanation: explanation.length >= 3 ? explanation : 'Solution available in question explanation.',
            hints: [],
            difficulty: defaultDifficulty,
            targetUniversityId: defaultUniversityId,
            targetTrack: null,
            language: /[\u0980-\u09FF]/.test(qText) ? 'bangla' : 'english',
            setterName: 'Batch Ingestion',
          });
        });
      }
    }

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
                  onClick={() => setFormat('csv')}
                  className="inline-flex h-11 flex-1 items-center justify-center rounded-lg border border-[#FF7A36] bg-[#FF7A36]/10 text-xs font-semibold text-[#FF7A36] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]"
                >
                  CSV / TSV
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setFormat('csv')}
                  className="inline-flex h-11 flex-1 items-center justify-center rounded-lg border border-white/[0.1] bg-[#111827] text-xs font-semibold text-slate-300 hover:bg-white/[0.04] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]"
                >
                  CSV / TSV
                </button>
              )}
              {format === 'json' ? (
                <button
                  type="button"
                  onClick={() => setFormat('json')}
                  className="inline-flex h-11 flex-1 items-center justify-center rounded-lg border border-[#FF7A36] bg-[#FF7A36]/10 text-xs font-semibold text-[#FF7A36] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]"
                >
                  JSON Array
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setFormat('json')}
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
              {curriculum.map((sub) => (
                <option key={sub.id} value={sub.id}>{sub.name}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-300">Default Topic</label>
            <select
              value={defaultTopicId}
              onChange={(e) => setDefaultTopicId(e.target.value)}
              className="mt-1 h-11 w-full rounded-lg border border-white/[0.1] bg-[#111827] px-2.5 text-xs text-white outline-none focus:border-[#FF7A36]"
            >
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
              onChange={(e) => setDefaultUniversityId(e.target.value || null)}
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
              {format === 'csv' ? 'Format: Question, OptA, OptB, OptC, OptD, Answer(A-D), Explanation' : '[ { "questionText": "...", "options": [...] } ]'}
            </span>
          </div>
          <textarea
            value={rawText}
            onChange={(e) => setRawText(e.target.value)}
            disabled={isImporting}
            rows={7}
            placeholder={
              format === 'csv'
                ? 'একটি গতিশীল বস্তুর বেগ $v = 3t^2 + 2t$ হলে, $t = 2$ সেকেন্ডে ত্বরণ কত?, 14 m/s^2, 10 m/s^2, 12 m/s^2, 8 m/s^2, A, $a = dv/dt = 6t + 2 = 14$'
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
            <p className="font-bold">Validation Warnings:</p>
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
