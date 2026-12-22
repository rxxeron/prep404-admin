import React, { useEffect, useMemo, useState } from 'react';
import { QuestionDraft, QuestionTargetOption } from '../types/admin';
import { KaTeXPreview } from './katex-preview';
import { AdminApiClient } from '../lib/api-client';
import { CurriculumSubject } from '../types/admin';

interface QuestionBuilderFormProps {
  onSave: (draft: QuestionDraft) => Promise<void>;
  isLoading?: boolean;
  initialDraft?: QuestionDraft;
}

export const QuestionBuilderForm: React.FC<QuestionBuilderFormProps> = ({ onSave, isLoading = false, initialDraft }) => {
  const [subjects, setSubjects] = useState<CurriculumSubject[]>([]);
  const [targets, setTargets] = useState<QuestionTargetOption[]>([]);
  const [curriculumLoading, setCurriculumLoading] = useState(true);
  const [curriculumError, setCurriculumError] = useState<string | null>(null);
  const [subjectId, setSubjectId] = useState(initialDraft?.subjectId || '');
  const [paperFilter, setPaperFilter] = useState<'all' | '1' | '2'>('all');
  const [chapterFilter, setChapterFilter] = useState<string>('all');
  const [topicId, setTopicId] = useState(initialDraft?.topicId || '');
  // Bilingual stems: with language "mixed" the Bangla and English stems are stored together in
  // questionText, separated by a blank line (Bangla first), so existing drafts and the API stay free of markup markers.
  const initialStems = splitStems(initialDraft?.questionText || '', initialDraft?.language || 'mixed');
  const [stemBn, setStemBn] = useState(initialStems.bn);
  const [stemEn, setStemEn] = useState(initialStems.en);
  const [previewMode, setPreviewMode] = useState<'phone' | 'low-data' | 'screen-reader'>('phone');
  const [options, setOptions] = useState(initialDraft?.options?.length ? initialDraft.options.map((option) => ({ id: option.id, text: option.text })) : [
    { id: 'A', text: '' },
    { id: 'B', text: '' },
    { id: 'C', text: '' },
    { id: 'D', text: '' },
  ]);
  const [correctOption, setCorrectOption] = useState(initialDraft?.correctOption || 'A');
  const [explanation, setExplanation] = useState(initialDraft?.explanation || '');
  const [hintValues, setHintValues] = useState<string[]>(() => {
    const init = Array.isArray(initialDraft?.hints) ? initialDraft.hints : [];
    return init.length >= 2 ? init.slice(0, 5) : [init[0] || '', init[1] || ''];
  });
  const [difficulty, setDifficulty] = useState(initialDraft?.difficulty ?? 1.2);
  const [targetUniversityId, setTargetUniversityId] = useState(initialDraft?.targetUniversityId || '');
  const [language, setLanguage] = useState<QuestionDraft['language']>(initialDraft?.language || 'mixed');
  const hasSplit = language === 'mixed' && Boolean(stemBn.trim()) && Boolean(stemEn.trim());
  const questionText =
    language === 'bangla'
      ? stemBn
      : language === 'english'
      ? stemEn
      : hasSplit
      ? `${stemBn.trim()}\n\n${stemEn.trim()}`
      : stemBn.trim() || stemEn.trim();
  const [savedSuccess, setSavedSuccess] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    AdminApiClient.fetchCurriculum()
      .then((items) => {
        if (!mounted) return;
        setSubjects(items);
        if (!initialDraft) setSubjectId(items[0]?.id || '');
      })
      .catch((error) => {
        if (mounted) setCurriculumError(error instanceof Error ? error.message : 'Unable to load curriculum');
      })
      .finally(() => { if (mounted) setCurriculumLoading(false); });
    AdminApiClient.fetchQuestionTargets().then((items) => { if (mounted) setTargets(items); }).catch(() => {
      if (mounted) setSaveError('University targeting options could not be loaded. You can still save questions without an institution target.');
    });
    return () => { mounted = false; };
  }, [initialDraft]);

  const allSubjectTopics = useMemo(() => subjects.find((subject) => subject.id === subjectId)?.topics || [], [subjects, subjectId]);
  const availablePapers = useMemo(
    () => Array.from(new Set(allSubjectTopics.map((t) => t.paper).filter((p): p is number => p === 1 || p === 2))).sort((a, b) => a - b),
    [allSubjectTopics],
  );
  const availableChapters = useMemo(() => {
    const map = new Map<string, { id: string; label: string }>();
    for (const t of allSubjectTopics) {
      if (paperFilter !== 'all' && String(t.paper ?? '') !== paperFilter) continue;
      if (!t.chapterName) continue;
      const key = t.chapterId || t.chapterName;
      if (!map.has(key)) {
        const paperPrefix = t.paper === 1 ? '1st Paper · ' : t.paper === 2 ? '2nd Paper · ' : '';
        map.set(key, { id: key, label: `${paperPrefix}${t.chapterName}` });
      }
    }
    return Array.from(map.values());
  }, [allSubjectTopics, paperFilter]);
  const topics = useMemo(
    () =>
      allSubjectTopics.filter((t) => {
        if (paperFilter !== 'all' && String(t.paper ?? '') !== paperFilter) return false;
        if (chapterFilter !== 'all' && (t.chapterId || t.chapterName || '') !== chapterFilter) return false;
        return true;
      }),
    [allSubjectTopics, paperFilter, chapterFilter],
  );

  const handleOptionChange = (index: number, text: string) => {
    const updated = [...options];
    updated[index] = { ...updated[index], text };
    setOptions(updated);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaveError(null);
    setSavedSuccess(false);
    try {
      await onSave({
        subjectId,
        topicId: topicId || '',
        questionText,
        hasMath: /\$[^$]+\$/.test(questionText),
        options,
        correctOption,
        explanation,
        hints: hintValues.map((h) => h.trim()).filter(Boolean).slice(0, 5),
        difficulty,
        passageId: initialDraft?.passageId ?? null,
        sources: initialDraft?.sources,
        targetUniversityId: targetUniversityId || null,
        targetTrack: null,
        language: language || 'mixed',
        setterName: 'Faculty Setter',
      });
      setSavedSuccess(true);
      window.setTimeout(() => setSavedSuccess(false), 4000);
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : 'Unable to save this question');
    }
  };

  return (
    <div className="grid grid-cols-1 gap-5 font-sans 2xl:grid-cols-[1.05fr_0.95fr]">
      {/* Left Pane: Authoring Form */}
      <form onSubmit={handleSubmit} className="space-y-5 rounded-2xl border border-white/[0.08] bg-[#1F2937] p-5 shadow-xl sm:p-6">
        <div className="flex items-center justify-between border-b border-white/[0.06] pb-4">
          <div>
            <h2 className="text-base font-semibold text-white">{initialDraft ? 'Revise question' : 'Create a question'}</h2>
            <p className="mt-1 text-xs text-slate-400">Complete the content and choose the correct answer.</p>
          </div>
          <span className="rounded-lg border border-[#FFD166]/20 bg-[#FFD166]/10 px-2.5 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-[#FFD166]">
            Review required
          </span>
        </div>

        <p className="-mt-2 text-xs leading-relaxed text-slate-400">
          {initialDraft ? 'Submitting a correction unpublishes the current version until a reviewer approves the update.' : 'New questions remain unpublished until a reviewer approves them.'} Review the answer and explanation before submitting.
        </p>

        {curriculumError && (
          <div role="alert" className="rounded-xl border border-rose-400/20 bg-rose-400/[0.06] p-3 text-xs text-rose-200">
            {curriculumError}. The curriculum service must be available to save a question.
          </div>
        )}

        {/* Taxonomy Row */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <label htmlFor="question-subject" className="mb-1.5 block text-xs font-semibold text-slate-300">Subject</label>
            <select
              id="question-subject"
              value={subjectId}
              onChange={(e) => { setSubjectId(e.target.value); setPaperFilter('all'); setChapterFilter('all'); setTopicId(''); }}
              disabled={curriculumLoading || !subjects.length}
              className="h-11 w-full rounded-xl border border-white/[0.09] bg-[#111827] px-3 text-sm text-white outline-none transition-colors focus:border-[#FF7A36] focus-visible:ring-2 focus-visible:ring-[#FF7A36] disabled:opacity-50"
              required
            >
              <option value="">{curriculumLoading ? 'Loading subjects…' : 'Select subject'}</option>
              {subjects.map((subject) => <option key={subject.id} value={subject.id}>{subject.name}</option>)}
            </select>
          </div>
          {availablePapers.length > 1 && (
            <div>
              <label htmlFor="question-paper" className="mb-1.5 block text-xs font-semibold text-slate-300">HSC Paper</label>
              <select
                id="question-paper"
                value={paperFilter}
                onChange={(e) => { setPaperFilter(e.target.value as 'all' | '1' | '2'); setChapterFilter('all'); setTopicId(''); }}
                className="h-11 w-full rounded-xl border border-white/[0.09] bg-[#111827] px-3 text-sm text-white outline-none transition-colors focus:border-[#FF7A36] focus-visible:ring-2 focus-visible:ring-[#FF7A36]"
              >
                <option value="all">All Papers</option>
                {availablePapers.map((p) => <option key={p} value={String(p)}>{p === 1 ? '1st Paper' : '2nd Paper'}</option>)}
              </select>
            </div>
          )}
          {availableChapters.length > 0 && (
            <div>
              <label htmlFor="question-chapter" className="mb-1.5 block text-xs font-semibold text-slate-300">Chapter</label>
              <select
                id="question-chapter"
                value={chapterFilter}
                onChange={(e) => { setChapterFilter(e.target.value); setTopicId(''); }}
                className="h-11 w-full rounded-xl border border-white/[0.09] bg-[#111827] px-3 text-sm text-white outline-none transition-colors focus:border-[#FF7A36] focus-visible:ring-2 focus-visible:ring-[#FF7A36]"
              >
                <option value="all">All Chapters</option>
                {availableChapters.map((ch) => <option key={ch.id} value={ch.id}>{ch.label}</option>)}
              </select>
            </div>
          )}
          <div>
            <label htmlFor="question-institution" className="mb-1.5 block text-xs font-semibold text-slate-300">Institution target</label>
            <select id="question-institution" value={targetUniversityId} onChange={(e) => setTargetUniversityId(e.target.value)} className="h-11 w-full rounded-xl border border-white/[0.09] bg-[#111827] px-3 text-sm text-white outline-none focus:border-[#FF7A36] focus-visible:ring-2 focus-visible:ring-[#FF7A36]">
              <option value="">General question</option>
              {targets.map((target) => <option key={target.id} value={target.id}>{target.name} · {target.code}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="question-topic" className="mb-1.5 block text-xs font-semibold text-slate-300">Topic</label>
            <select id="question-topic" required value={topicId} onChange={(e) => setTopicId(e.target.value)} disabled={!topics.length} className="h-11 w-full rounded-xl border border-white/[0.09] bg-[#111827] px-3 text-sm text-white outline-none transition-colors focus:border-[#FF7A36] focus-visible:ring-2 focus-visible:ring-[#FF7A36] disabled:opacity-50">
              <option value="">{topics.length ? 'Select a topic' : 'No topics available'}</option>
              {topics.map((topic) => <option key={topic.id} value={topic.id}>{topic.name}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="question-difficulty" className="mb-1.5 block text-xs font-semibold text-slate-300">Difficulty (0.5–2.5)</label>
            <input
              id="question-difficulty"
              type="number"
              step="0.1"
              min="0.5"
              max="2.5"
              value={difficulty}
              onChange={(e) => setDifficulty(parseFloat(e.target.value))}
              className="h-11 w-full rounded-xl border border-white/[0.09] bg-[#111827] px-3 text-sm text-white outline-none focus:border-[#FF7A36] focus-visible:ring-2 focus-visible:ring-[#FF7A36]"
            />
          </div>
        </div>

        {/* Language + bilingual stems (Figma W5 · Question setter) */}
        <div className="flex flex-wrap items-center gap-2" role="radiogroup" aria-label="Question language">
          {([['bangla', 'Bangla'], ['english', 'English'], ['mixed', 'Both']] as const).map(([value, label]) => (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={language === value}
              onClick={() => setLanguage(value)}
              className={`min-h-11 rounded-full px-4 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36] ${language === value ? 'bg-[#FF7A36] text-white' : 'bg-[#FFF3E6] text-[#542747] dark:bg-white/[0.06] dark:text-slate-200'}`}
            >
              {label}
            </button>
          ))}
          <span className="ml-auto text-[11px] text-slate-400">Use $…$ for inline math, $$…$$ for display math</span>
        </div>
        {language !== 'english' && (
          <div>
            <label htmlFor="question-stem-bn" className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-slate-400">Stem (Bangla)</label>
            <textarea id="question-stem-bn" lang="bn" rows={3} value={stemBn} onChange={(e) => setStemBn(e.target.value)}
              className="w-full rounded-xl border border-white/[0.09] bg-[#111827] px-3 py-3 text-sm leading-relaxed text-slate-100 outline-none focus:border-[#FF7A36] focus-visible:ring-2 focus-visible:ring-[#FF7A36]"
              placeholder="প্রশ্নটি বাংলায় লিখুন…" required={language === 'bangla' || !stemEn.trim()} />
          </div>
        )}
        {language !== 'bangla' && (
          <div>
            <label htmlFor="question-stem-en" className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-slate-400">Stem (English)</label>
            <textarea id="question-stem-en" lang="en" rows={3} value={stemEn} onChange={(e) => setStemEn(e.target.value)}
              className="w-full rounded-xl border border-white/[0.09] bg-[#111827] px-3 py-3 text-sm leading-relaxed text-slate-100 outline-none focus:border-[#FF7A36] focus-visible:ring-2 focus-visible:ring-[#FF7A36]"
              placeholder="Type the question in English…" required={language === 'english' || !stemBn.trim()} />
          </div>
        )}

        {/* 4-Option Matrix */}
        <div className="space-y-2">
          <div className="mb-2 flex items-center justify-between">
            <label className="text-xs font-semibold text-slate-300">Answer options</label>
            <span className="text-[11px] text-slate-400">Select the radio for the correct answer</span>
          </div>
          {options.map((opt, idx) => (
            <div key={opt.id} className="flex items-center gap-3">
              <input
                type="radio"
                name="correctOption"
                aria-label={`Mark option ${opt.id} as correct`}
                checked={correctOption === opt.id}
                onChange={() => setCorrectOption(opt.id)}
                className="h-4 w-4 accent-[#FF7A36] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]"
              />
              <span className="w-6 font-bold text-xs text-slate-400">{opt.id}</span>
              <input
                type="text"
                value={opt.text}
                onChange={(e) => handleOptionChange(idx, e.target.value)}
                aria-label={`Option ${opt.id} text`}
                className="h-10 min-w-0 flex-1 rounded-xl border border-white/[0.09] bg-[#111827] px-3 text-sm text-white outline-none focus:border-[#FF7A36] focus-visible:ring-2 focus-visible:ring-[#FF7A36]"
                placeholder={`Option ${opt.id} LaTeX`}
                required
              />
            </div>
          ))}
        </div>

        {/* Explanation & Hints */}
        <div>
          <label htmlFor="question-explanation" className="mb-1.5 block text-xs font-semibold text-slate-300">Explanation</label>
          <textarea
            id="question-explanation"
            rows={2}
            value={explanation}
            onChange={(e) => setExplanation(e.target.value)}
            className="w-full rounded-xl border border-white/[0.09] bg-[#111827] px-3 py-3 text-sm leading-relaxed text-slate-100 outline-none focus:border-[#FF7A36] focus-visible:ring-2 focus-visible:ring-[#FF7A36]"
            placeholder="Detailed explanation with math..."
            required
          />
        </div>

        <div className="space-y-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {hintValues.map((value, idx) => (
              <div key={idx}>
                <label htmlFor={`question-hint-${idx + 1}`} className="mb-1.5 block text-xs font-semibold text-slate-300">
                  Hint {idx + 1} <span className="font-normal text-slate-400">(optional)</span>
                </label>
                <input
                  id={`question-hint-${idx + 1}`}
                  type="text"
                  value={value}
                  onChange={(e) => {
                    const next = [...hintValues];
                    next[idx] = e.target.value;
                    setHintValues(next);
                  }}
                  className="h-10 w-full rounded-xl border border-white/[0.09] bg-[#111827] px-3 text-sm text-white outline-none focus:border-[#FF7A36] focus-visible:ring-2 focus-visible:ring-[#FF7A36]"
                />
              </div>
            ))}
          </div>
          {hintValues.length < 5 && (
            <button
              type="button"
              onClick={() => setHintValues((prev) => (prev.length < 5 ? [...prev, ''] : prev))}
              className="min-h-11 rounded-xl border border-white/[0.1] px-3 text-xs font-semibold text-slate-300 hover:bg-white/[0.05] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]"
            >
              + Add hint level ({hintValues.length}/5)
            </button>
          )}
        </div>

        <button
          type="submit"
          disabled={isLoading || curriculumLoading || !subjects.length}
          className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#FF7A36] py-3 text-sm font-bold text-white shadow-lg shadow-[#FF7A36]/20 transition-colors hover:bg-[#e66c2d] disabled:cursor-wait disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]"
        >
          {isLoading ? 'Submitting…' : initialDraft ? 'Submit correction for review' : 'Submit question for review'}
        </button>

        {saveError && <div role="alert" className="rounded-xl border border-rose-400/20 bg-rose-400/[0.06] p-3 text-sm text-rose-200">{saveError}</div>}

        {savedSuccess && (
          <div role="status" className="rounded-xl border border-emerald-400/20 bg-emerald-400/[0.06] p-3 text-sm text-emerald-200">
            Question submitted for review. It will be published after approval.
          </div>
        )}
      </form>

      {/* Right Pane: Live KaTeX Student Preview */}
      <div className="flex flex-col justify-between rounded-2xl border border-white/[0.08] bg-[#1F2937] p-5 shadow-xl sm:p-6">
        <div>
          <div className="mb-4 flex items-center justify-between border-b border-white/[0.06] pb-4">
            <div>
              <h2 className="text-base font-semibold text-white">Learner preview</h2>
              <p className="mt-1 text-xs text-slate-400">How a student sees this question in the app</p>
            </div>
          </div>
          <div className="mb-4 flex flex-wrap gap-2" role="radiogroup" aria-label="Preview mode">
            {([['phone', 'Phone'], ['low-data', 'Low data'], ['screen-reader', 'Screen reader']] as const).map(([value, label]) => (
              <button key={value} type="button" role="radio" aria-checked={previewMode === value} onClick={() => setPreviewMode(value)}
                className={`min-h-11 rounded-full px-3 text-[11px] font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36] ${previewMode === value ? 'bg-[#2A1225] text-white' : 'bg-[#FFF3E6] text-[#542747] dark:bg-white/[0.06] dark:text-slate-200'}`}>
                {label}
              </button>
            ))}
          </div>
          {previewMode === 'screen-reader' && (
            <p className="mb-3 rounded-xl bg-[#FFF3E6] p-3 text-xs leading-relaxed text-[#542747] dark:bg-white/[0.04] dark:text-slate-300" aria-live="polite">
              “Question 1 of 25. {questionText.replace(/\$+/g, '') || 'Question text'}. {options.map((o) => `Option ${o.id}, ${o.text.replace(/\$+/g, '') || 'blank'}`).join('. ')}.”
            </p>
          )}

          <div className={`mx-auto max-w-[340px] rounded-[28px] border-[6px] border-[#2A1225] bg-[#2A1225] p-5 text-white shadow-xl ${previewMode === 'low-data' ? 'saturate-0' : ''}`} data-preview="phone">
            <div className="flex items-center justify-between mb-3 text-xs text-slate-400">
              <span>Question 01 of 25</span>
              <span className="font-semibold text-[#FFD166] font-mono">1.0 Mark</span>
            </div>

            <KaTeXPreview content={questionText} className="text-base font-medium leading-relaxed mb-6" />

            <div className="space-y-3">
              {options.map((opt) => {
                const isSelected = correctOption === opt.id;
                return (
                  <div
                    key={opt.id}
                    className={`flex items-center gap-3 p-3 rounded-xl border transition-all ${
                      isSelected
                        ? 'bg-[#FF7A36]/20 border-[#FF7A36] text-white shadow-sm'
                        : 'bg-[#542747] border-white/[0.07] text-white/85'
                    }`}
                  >
                    <span
                      className={`w-6 h-6 rounded-lg text-xs font-bold flex items-center justify-center ${
                        isSelected ? 'bg-[#FF7A36] text-white' : 'bg-white/[0.06] text-slate-400'
                      }`}
                    >
                      {opt.id}
                    </span>
                    <KaTeXPreview content={opt.text} className="text-sm font-mono" />
                    {isSelected && <span className="ml-auto text-xs font-semibold text-[#FF7A36]">Correct answer</span>}
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Explanation Card */}
        <div className="mt-4 rounded-xl border border-white/[0.08] bg-white/[0.025] p-4">
          <div className="mb-1 text-[10px] font-bold uppercase tracking-[0.15em] text-slate-400">
            Explanation preview
          </div>
          <KaTeXPreview content={explanation} className="text-xs text-slate-300 leading-relaxed" />
        </div>
      </div>
    </div>
  );
};

const LEGACY_STEM_MARKER = '\n<!-- p404-en -->\n';

function splitStems(text: string, language: QuestionDraft['language']): { bn: string; en: string } {
  if (language === 'bangla') return { bn: text, en: '' };
  if (language === 'english') return { bn: '', en: text };
  const legacyCut = text.indexOf(LEGACY_STEM_MARKER);
  if (legacyCut !== -1) {
    return { bn: text.slice(0, legacyCut), en: text.slice(legacyCut + LEGACY_STEM_MARKER.length) };
  }
  // Unmarked drafts stay intact in one field rather than guessing a split across paragraph breaks.
  return /[\u0980-\u09FF]/.test(text) ? { bn: text, en: '' } : { bn: '', en: text };
}
