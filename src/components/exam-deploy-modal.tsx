import React, { FormEvent, useEffect, useState, useMemo } from 'react';
import { DeployedExamMetadata, CurriculumSubject, QuestionTargetOption, QuestionDraft, QuestionExamAppearance } from '../types/admin';
import { AdminApiClient } from '../lib/api-client';
import { savedTotalMarks } from '../lib/exam-marks';
import { KaTeXPreview } from './katex-preview';

interface ExamDeployModalProps {
  questionCount?: number;
  initialExam?: DeployedExamMetadata | null;
  curriculum?: CurriculumSubject[];
  targets?: QuestionTargetOption[];
  onDeploy: (params: {
    title: string;
    track: string;
    durationMinutes: number;
    totalMarks: number;
    negativeMark: number;
    questionCount: number;
    targetUniversityId?: string | null;
    questionIds?: string[];
    startsAt?: string | null;
    endsAt?: string | null;
  }, mode: 'draft' | 'publish') => Promise<{ shareableUrl?: string; slug: string; linkedQuestionCount?: number; status?: 'draft' | 'scheduled' | 'live' }>;
  onUpdate?: (examId: string, params: any) => Promise<any>;
  onClose: () => void;
}

const TRACK_OPTIONS = [
  { value: 'Engineering', label: 'Engineering (SEPS / Technology / CS)' },
  { value: 'Sciences', label: 'Pure Sciences (Math / Physics / Chem / Bio)' },
  { value: 'Business', label: 'Business Studies (BBA / SBE / IBA)' },
  { value: 'Humanities', label: 'Humanities & Social Sciences (Arts / English / Law)' },
  { value: 'Pharmacy', label: 'Pharmacy & Health Sciences' },
  { value: 'Architecture', label: 'Architecture & Fine Arts' },
  { value: 'General', label: 'General / All Tracks' },
];

export const ExamDeployModal: React.FC<ExamDeployModalProps> = ({
  questionCount: availableQuestions = 100,
  initialExam,
  curriculum = [],
  targets = [],
  onDeploy,
  onUpdate,
  onClose,
}) => {
  const isEditing = Boolean(initialExam?.id || initialExam?.slug);
  const examId = initialExam?.id || initialExam?.slug || '';

  // Exam parameters
  const [title, setTitle] = useState(initialExam?.title || '');
  const [track, setTrack] = useState(initialExam?.track || 'Engineering');
  const [targetUniId, setTargetUniId] = useState<string>(initialExam?.targetUniversityId || '');
  const [durationMinutes, setDurationMinutes] = useState(initialExam?.durationMinutes || 30);
  const [totalMarks, setTotalMarks] = useState(initialExam?.totalMarks || 50);
  const [negativeMark, setNegativeMark] = useState(initialExam?.negativeMark ?? 0.25);
  const [targetQuestionCount, setTargetQuestionCount] = useState(initialExam?.questionCount || 25);

  // Schedule times
  const formatForInput = (iso?: string | null) => {
    if (!iso) return '';
    try {
      const d = new Date(iso);
      if (isNaN(d.getTime())) return '';
      return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
    } catch {
      return '';
    }
  };

  const [startsAt, setStartsAt] = useState<string>(formatForInput(initialExam?.startsAt));
  const [endsAt, setEndsAt] = useState<string>(formatForInput(initialExam?.endsAt));

  // Selected questions in this exam (ordered array of IDs + map of objects)
  const [selectedQuestionIds, setSelectedQuestionIds] = useState<string[]>([]);
  const [selectedQuestionMap, setSelectedQuestionMap] = useState<Map<string, QuestionDraft>>(new Map());

  // Database browser filters & pagination
  const [subjectFilter, setSubjectFilter] = useState('all');
  const [topicFilter, setTopicFilter] = useState('all');
  const [trackFilter, setTrackFilter] = useState('all');
  const [difficultyFilter, setDifficultyFilter] = useState('all');
  const [searchFilter, setSearchFilter] = useState('');
  const [searchQueryCommitted, setSearchQueryCommitted] = useState('');
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(50);
  const [totalQuestionsInDb, setTotalQuestionsInDb] = useState(0);
  const [bankQuestions, setBankQuestions] = useState<QuestionDraft[]>([]);
  const [isBankLoading, setIsBankLoading] = useState(false);
  const [bankError, setBankError] = useState<string | null>(null);

  // Filter mode
  const [showSelectedOnly, setShowSelectedOnly] = useState(false);

  // Sidebar / Drawer for question inspection (exam appearances & details)
  const [inspectedQuestion, setInspectedQuestion] = useState<QuestionDraft | null>(null);

  // Pop-up modal for viewing full question setted
  const [fullViewQuestion, setFullViewQuestion] = useState<{ question: QuestionDraft; index: number } | null>(null);

  // An edit replaces the whole paper, so it must not be saved before the current one is loaded
  const [paperState, setPaperState] = useState<'loading' | 'ready' | 'failed'>(isEditing ? 'loading' : 'ready');
  const [paperAttempt, setPaperAttempt] = useState(0);

  // Submission state
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [deployedResult, setDeployedResult] = useState<{ shareableUrl?: string; slug: string; linkedQuestionCount?: number; status?: 'draft' | 'scheduled' | 'live' } | null>(null);
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'failed'>('idle');

  // University details & admission test patterns for active target university
  const [uniDetails, setUniDetails] = useState<{
    university: any;
    patterns: any[];
    programs: any[];
  } | null>(null);
  const [isUniDetailsLoading, setIsUniDetailsLoading] = useState(false);
  const [selectedPatternId, setSelectedPatternId] = useState<string | null>(null);
  const [patternNotice, setPatternNotice] = useState<string | null>(null);

  // Fetch university details whenever targetUniId changes
  useEffect(() => {
    if (!targetUniId) {
      setUniDetails(null);
      setSelectedPatternId(null);
      return;
    }
    let active = true;
    setIsUniDetailsLoading(true);
    AdminApiClient.fetchUniversityDetails(targetUniId)
      .then((data) => {
        if (!active) return;
        setUniDetails(data);
        if (data?.patterns && data.patterns.length > 0) {
          const tLower = (track || '').toLowerCase();
          const matched = data.patterns.find((p: any) => {
            const pName = (p.patternName || '').toLowerCase();
            const pArch = (p.testArchetype || '').toLowerCase();
            if (tLower.includes('eng')) return pName.includes('eng') || pArch.includes('eng') || pArch.includes('science');
            if (tLower.includes('sci')) return pName.includes('sci') || pArch.includes('science');
            if (tLower.includes('bus') || tLower.includes('bba')) return pName.includes('bus') || pName.includes('bba') || pArch.includes('aptitude');
            if (tLower.includes('pharm')) return pName.includes('pharm') || pArch.includes('pharm');
            if (tLower.includes('arch')) return pName.includes('arch');
            return false;
          });
          setSelectedPatternId(matched ? matched.id : data.patterns[0].id);
        } else {
          setSelectedPatternId(null);
        }
      })
      .catch((err) => {
        console.warn('Failed to load university details:', err);
        if (active) setUniDetails(null);
      })
      .finally(() => {
        if (active) setIsUniDetailsLoading(false);
      });

    return () => { active = false; };
  }, [targetUniId]);

  // Sync selected pattern when track changes
  useEffect(() => {
    if (!uniDetails?.patterns || uniDetails.patterns.length <= 1) return;
    const tLower = (track || '').toLowerCase();
    const matched = uniDetails.patterns.find((p: any) => {
      const pName = (p.patternName || '').toLowerCase();
      const pArch = (p.testArchetype || '').toLowerCase();
      if (tLower.includes('eng')) return pName.includes('eng') || pArch.includes('eng') || pArch.includes('science');
      if (tLower.includes('sci')) return pName.includes('sci') || pArch.includes('science');
      if (tLower.includes('bus') || tLower.includes('bba')) return pName.includes('bus') || pName.includes('bba') || pArch.includes('aptitude');
      if (tLower.includes('pharm')) return pName.includes('pharm') || pArch.includes('pharm');
      if (tLower.includes('arch')) return pName.includes('arch');
      return false;
    });
    if (matched && matched.id !== selectedPatternId) {
      setSelectedPatternId(matched.id);
    }
  }, [track, uniDetails, selectedPatternId]);

  // Active pattern derived
  const activePattern = useMemo(() => {
    if (!uniDetails?.patterns || uniDetails.patterns.length === 0) return null;
    return uniDetails.patterns.find((p: any) => p.id === selectedPatternId) || uniDetails.patterns[0] || null;
  }, [uniDetails, selectedPatternId]);

  // Apply pattern blueprint to exam setter state
  const handleApplyPattern = (pat: any) => {
    if (!pat) return;
    if (pat.durationMinutes) setDurationMinutes(pat.durationMinutes);
    if (pat.totalMarks) setTotalMarks(pat.totalMarks);
    setNegativeMark(pat.hasNegativeMarking ? (pat.negativeMarkingPenalty ?? 0.25) : 0);
    const totalSecQs = (pat.sections || []).reduce((acc: number, s: any) => acc + Number(s.questions || s.marks || 0), 0);
    if (totalSecQs > 0) {
      setTargetQuestionCount(totalSecQs);
    }
    setPatternNotice(`Applied ${pat.patternName} blueprint settings!`);
    setTimeout(() => setPatternNotice(null), 4000);
  };

  // Helper to compute section quota progress
  const getSectionQuestionStats = (section: any) => {
    const normSec = (section.name || '').toLowerCase();
    const selectedList = selectedQuestionIds
      .map((id) => selectedQuestionMap.get(id))
      .filter(Boolean) as QuestionDraft[];

    const matched = selectedList.filter((q) => {
      const sName = (q.subjectName || '').toLowerCase();
      const tName = (q.topicName || '').toLowerCase();
      if (normSec.includes('math') && (sName.includes('math') || tName.includes('math') || tName.includes('calculus') || tName.includes('algebra') || tName.includes('trig'))) return true;
      if (normSec.includes('physic') && (sName.includes('physic') || tName.includes('physic') || tName.includes('mechanic'))) return true;
      if (normSec.includes('chem') && (sName.includes('chem') || tName.includes('chem') || tName.includes('organic'))) return true;
      if (normSec.includes('eng') && (sName.includes('eng') || tName.includes('eng') || tName.includes('grammar') || tName.includes('vocab'))) return true;
      if (normSec.includes('bio') && (sName.includes('bio') || tName.includes('bio') || tName.includes('botany') || tName.includes('zoology'))) return true;
      if ((normSec.includes('gk') || normSec.includes('general know')) && (sName.includes('general') || sName.includes('know'))) return true;
      return sName.includes(normSec) || normSec.includes(sName);
    });

    const targetCount = Number(section.questions || section.marks || 0);
    return {
      currentCount: matched.length,
      targetCount,
      isComplete: targetCount > 0 && matched.length >= targetCount,
      percent: targetCount > 0 ? Math.min(100, Math.round((matched.length / targetCount) * 100)) : 0,
    };
  };

  // 1-Click quick filter left question database by section
  const handleFilterBySection = (sectionName: string) => {
    const normSec = sectionName.toLowerCase();
    const match = curriculum.find((s) => {
      const sName = (s.name || '').toLowerCase();
      if (normSec.includes('math') && sName.includes('math')) return true;
      if (normSec.includes('physic') && sName.includes('physic')) return true;
      if (normSec.includes('chem') && sName.includes('chem')) return true;
      if (normSec.includes('eng') && sName.includes('eng')) return true;
      if (normSec.includes('bio') && sName.includes('bio')) return true;
      return sName.includes(normSec) || normSec.includes(sName);
    });
    if (match) {
      setSubjectFilter(match.id);
      setTopicFilter('all');
      setPage(0);
    }
  };

  // Pre-load linked questions if editing existing exam
  useEffect(() => {
    if (isEditing && examId) {
      let active = true;
      setPaperState('loading');
      AdminApiClient.fetchExamQuestions(examId)
        .then((linked) => {
          if (!active) return;
          setPaperState('ready');
          if (linked && linked.length > 0) {
            const ids = linked.map((q: any) => q.id);
            setSelectedQuestionIds(ids);
            const map = new Map<string, QuestionDraft>();
            linked.forEach((q: any) => {
              const formatted: QuestionDraft = {
                id: q.id,
                subjectId: q.subjectId || q.subject_id || '',
                subjectName: q.subjectName || '',
                topicId: q.topicId || q.topic_id || '',
                topicName: q.topicName || '',
                questionText: q.stem_primary || q.questionText || '',
                hasMath: Boolean(q.hasMath ?? /\$[^$]+\$/.test(q.stem_primary || q.questionText || '')),
                options: (q.options || []).map((opt: any, idx: number) => ({
                  id: opt.key_original || opt.id || String.fromCharCode(65 + idx),
                  text: opt.text || '',
                  isCorrect: Boolean(opt.is_correct ?? opt.isCorrect),
                })),
                correctOption: q.correctOption || q.correct_option || '',
                explanation: q.explanation || q.solution_markdown || '',
                hints: q.hints || [],
                difficulty: Number(q.difficulty ?? q.difficulty_rating ?? 1),
                targetTrack: q.targetTrack || q.target_track || null,
                targetUniversityId: q.targetUniversityId || q.target_university_id || null,
                examAppearances: q.examAppearances || [],
                setterName: q.setterName || 'Faculty',
              };
              map.set(q.id, formatted);
            });
            setSelectedQuestionMap(map);
            setTargetQuestionCount(ids.length);
          }
        })
        .catch(() => { if (active) setPaperState('failed'); });
      return () => { active = false; };
    }
  }, [isEditing, examId, paperAttempt]);

  // Load question database with pagination & filters
  useEffect(() => {
    let active = true;
    setIsBankLoading(true);
    setBankError(null);

    AdminApiClient.fetchQuestionBank({
      subjectId: subjectFilter !== 'all' ? subjectFilter : undefined,
      topicId: topicFilter !== 'all' ? topicFilter : undefined,
      track: trackFilter !== 'all' ? trackFilter : undefined,
      difficulty: difficultyFilter !== 'all' ? difficultyFilter : undefined,
      search: searchQueryCommitted.trim() || undefined,
      status: 'approved', // the server refuses to publish a paper with any other question
      limit: pageSize,
      offset: page * pageSize,
    })
      .then((res) => {
        if (!active) return;
        setBankQuestions(res.questions || []);
        setTotalQuestionsInDb(res.total || 0);
      })
      .catch((err) => {
        if (!active) return;
        setBankError(err instanceof Error ? err.message : 'Unable to query question database');
      })
      .finally(() => {
        if (active) setIsBankLoading(false);
      });

    return () => { active = false; };
  }, [subjectFilter, topicFilter, trackFilter, difficultyFilter, searchQueryCommitted, page, pageSize]);

  // Debounced search commit
  useEffect(() => {
    const handler = setTimeout(() => {
      setPage(0);
      setSearchQueryCommitted(searchFilter);
    }, 350);
    return () => clearTimeout(handler);
  }, [searchFilter]);

  // Available topics for selected subject
  const currentTopics = useMemo(() => {
    if (subjectFilter === 'all') {
      return curriculum.flatMap((s) => s.topics.map((t) => ({ ...t, subjectName: s.name })));
    }
    const match = curriculum.find((s) => s.id === subjectFilter || s.slug === subjectFilter || s.name === subjectFilter);
    return (match?.topics || []).map((t) => ({ ...t, subjectName: match?.name || '' }));
  }, [curriculum, subjectFilter]);

  // Toggle question selection
  const toggleQuestionSelection = (q: QuestionDraft) => {
    if (!q.id) return;
    const qId = q.id;
    setSelectedQuestionIds((prev) => {
      const exists = prev.includes(qId);
      if (exists) {
        setSelectedQuestionMap((m) => {
          const next = new Map(m);
          next.delete(qId);
          return next;
        });
        return prev.filter((id) => id !== qId);
      } else {
        setSelectedQuestionMap((m) => {
          const next = new Map(m);
          next.set(qId, q);
          return next;
        });
        return [...prev, qId];
      }
    });
  };

  const removeQuestion = (qId: string) => {
    setSelectedQuestionIds((prev) => prev.filter((id) => id !== qId));
    setSelectedQuestionMap((m) => {
      const next = new Map(m);
      next.delete(qId);
      return next;
    });
  };

  const moveQuestion = (index: number, direction: 'up' | 'down') => {
    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= selectedQuestionIds.length) return;
    setSelectedQuestionIds((prev) => {
      const copy = [...prev];
      const temp = copy[index];
      copy[index] = copy[targetIndex];
      copy[targetIndex] = temp;
      return copy;
    });
  };

  const handleSelectAllVisible = () => {
    const newIds = [...selectedQuestionIds];
    const newMap = new Map(selectedQuestionMap);
    bankQuestions.forEach((q) => {
      if (q.id && !newIds.includes(q.id)) {
        newIds.push(q.id);
        newMap.set(q.id, q);
      }
    });
    setSelectedQuestionIds(newIds);
    setSelectedQuestionMap(newMap);
  };

  const handleClearSelection = () => {
    if (window.confirm('Remove all selected questions from this exam paper?')) {
      setSelectedQuestionIds([]);
      setSelectedQuestionMap(new Map());
    }
  };

  const handleQuickSchedulePreset = (preset: 'immediate' | '24h' | 'clear') => {
    const now = new Date();
    if (preset === 'immediate') {
      const end = new Date(now.getTime() + 7 * 86400000);
      setStartsAt(formatForInput(now.toISOString()));
      setEndsAt(formatForInput(end.toISOString()));
    } else if (preset === '24h') {
      const start = new Date(now.getTime() + 3600000);
      const end = new Date(start.getTime() + 24 * 3600000);
      setStartsAt(formatForInput(start.toISOString()));
      setEndsAt(formatForInput(end.toISOString()));
    } else {
      setStartsAt('');
      setEndsAt('');
    }
  };

  // Submit exam
  const handleSubmit = async (mode: 'draft' | 'publish') => {
    setError(null);
    if (!title.trim()) {
      setError('Exam title is required.');
      return;
    }
    if (selectedQuestionIds.length === 0) {
      setError('Select at least 1 question from the Question Database on the left to set up this exam.');
      return;
    }
    if (isEditing && (!startsAt || !endsAt)) {
      setError('A saved exam needs both an opening and a closing time.');
      return;
    }

    setIsSaving(true);
    try {
      const payload = {
        title: title.trim(),
        track: track.trim(),
        durationMinutes,
        totalMarks,
        negativeMark,
        questionCount: selectedQuestionIds.length,
        targetUniversityId: targetUniId || null,
        questionIds: selectedQuestionIds,
        startsAt: startsAt ? new Date(startsAt).toISOString() : null,
        endsAt: endsAt ? new Date(endsAt).toISOString() : null,
      };

      if (isEditing) {
        if (onUpdate) {
          await onUpdate(examId, payload);
          onClose();
        } else {
          await AdminApiClient.updateExam(examId, payload);
          onClose();
        }
      } else {
        const result = await onDeploy(payload, mode);
        setDeployedResult(result);
      }
    } catch (deployError) {
      setError(deployError instanceof Error ? deployError.message : 'The exam could not be deployed. Please verify all fields.');
    } finally {
      setIsSaving(false);
    }
  };

  // Summary breakdown of selected questions by subject
  const subjectDistribution = useMemo(() => {
    const counts: Record<string, number> = {};
    selectedQuestionIds.forEach((id) => {
      const q = selectedQuestionMap.get(id);
      const sName = q?.subjectName || 'General';
      counts[sName] = (counts[sName] || 0) + 1;
    });
    return counts;
  }, [selectedQuestionIds, selectedQuestionMap]);

  const displayedBankQuestions = useMemo(() => {
    if (showSelectedOnly) {
      return selectedQuestionIds.map((id) => selectedQuestionMap.get(id)).filter(Boolean) as QuestionDraft[];
    }
    return bankQuestions;
  }, [showSelectedOnly, selectedQuestionIds, selectedQuestionMap, bankQuestions]);

  const totalPages = Math.ceil(totalQuestionsInDb / pageSize) || 1;

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(deployedResult?.shareableUrl || '');
      setCopyState('copied');
      setTimeout(() => setCopyState('idle'), 3000);
    } catch {
      setCopyState('failed');
    }
  };

  // Success view if exam created
  if (deployedResult) {
    return (
      <div className="rounded-2xl border border-white/[0.08] bg-[#161F2E] p-6 sm:p-8 space-y-6 shadow-2xl">
        <div className="rounded-2xl border border-emerald-400/25 bg-emerald-400/[0.08] p-6 text-emerald-200 space-y-3">
          <div className="flex items-center gap-2">
            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-emerald-400/20 text-emerald-300 font-bold">✓</span>
            <h3 className="text-lg font-bold text-white">Exam Created & Configured Successfully!</h3>
          </div>
          <p className="text-sm text-slate-300">
            <strong>{title}</strong> is registered with <strong>{deployedResult.linkedQuestionCount ?? selectedQuestionIds.length} questions</strong> ({totalMarks} marks, {durationMinutes} min, -{negativeMark} negative mark).
          </p>
          {deployedResult.shareableUrl && (
            <div className="mt-3 rounded-xl border border-white/[0.1] bg-[#111827] p-3 text-xs font-mono text-[#FF7A36] break-all select-all">
              {deployedResult.shareableUrl}
            </div>
          )}
        </div>

        <div className="flex justify-end gap-3 border-t border-white/[0.08] pt-5">
          <button
            onClick={onClose}
            className="min-h-11 rounded-xl border border-white/[0.12] bg-[#1F2937] px-5 text-sm font-semibold text-slate-200 hover:bg-white/[0.08] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]"
          >
            ← Back to Exam Operations
          </button>
          {deployedResult.shareableUrl && (
            <button
              onClick={() => void copyLink()}
              className="min-h-11 rounded-xl bg-[#FF7A36] px-5 text-sm font-bold text-white shadow-lg shadow-[#FF7A36]/25 hover:bg-[#e66c2d] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]"
            >
              {copyState === 'copied' ? 'Link Copied!' : 'Copy Shareable Exam Link'}
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Top Header & Navigation Bar */}
      <div className="flex flex-col gap-4 rounded-2xl border border-white/[0.08] bg-[#1F2937] p-5 sm:flex-row sm:items-center sm:justify-between shadow-xl">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onClose}
            disabled={isSaving}
            className="inline-flex h-11 items-center justify-center gap-1.5 rounded-xl border border-white/[0.12] bg-white/[0.04] px-3.5 text-xs font-semibold text-slate-200 transition-colors hover:bg-white/[0.08] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]"
          >
            <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10 19l-7-7m0 0l7-7m-7 7h18" /></svg>
            Back to Exams
          </button>
          <div>
            <div className="flex items-center gap-2">
              <span className="rounded-md bg-[#FF7A36]/20 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#FF7A36]">
                {isEditing ? 'Editing Mode' : 'Exam Studio'}
              </span>
              <h2 className="text-base font-bold text-white sm:text-lg">
                {isEditing ? `Revise Exam: ${initialExam?.title}` : 'Question Setter & Exam Workbench'}
              </h2>
            </div>
            <p className="mt-0.5 text-xs text-slate-400">
              Divided screen: select from the entire Question Database on the left; configure and review your exam paper on the right.
            </p>
          </div>
        </div>

        {/* Global Action Buttons */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onClose}
            disabled={isSaving}
            className="min-h-11 rounded-xl border border-white/[0.1] px-4 text-xs font-semibold text-slate-300 hover:bg-white/[0.05] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]"
          >
            Cancel
          </button>
          {!isEditing && (
            <button
              type="button"
              disabled={isSaving || selectedQuestionIds.length === 0}
              onClick={() => void handleSubmit('draft')}
              className="min-h-11 rounded-xl border border-amber-300/30 bg-amber-300/10 px-4 text-xs font-bold text-amber-200 hover:bg-amber-300/20 disabled:opacity-40 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]"
            >
              {isSaving ? 'Saving…' : 'Save as Draft'}
            </button>
          )}
          <button
            type="button"
            disabled={isSaving || paperState !== 'ready' || selectedQuestionIds.length === 0}
            onClick={() => void handleSubmit(isEditing ? 'draft' : 'publish')}
            className="min-h-11 rounded-xl bg-[#FF7A36] px-5 text-xs font-bold text-white shadow-lg shadow-[#FF7A36]/25 hover:bg-[#e66c2d] disabled:opacity-40 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]"
          >
            {isSaving ? 'Processing…' : isEditing ? 'Save changes' : 'Publish Live Now'}
          </button>
        </div>
      </div>

      {error && (
        <div role="alert" className="rounded-xl border border-rose-400/30 bg-rose-400/[0.08] p-4 text-xs text-rose-200">
          {error}
        </div>
      )}

      {paperState !== 'ready' && (
        <div role={paperState === 'failed' ? 'alert' : 'status'} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300/30 bg-amber-300/10 p-4 text-xs text-amber-100">
          <span>
            {paperState === 'loading'
              ? 'Loading this exam’s questions…'
              : 'This exam’s questions did not load. Saving is off, because it would replace the whole paper.'}
          </span>
          {paperState === 'failed' && (
            <button
              type="button"
              onClick={() => setPaperAttempt((n) => n + 1)}
              className="min-h-11 rounded-xl border border-amber-300/30 px-4 font-bold hover:bg-amber-300/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]"
            >
              Try again
            </button>
          )}
        </div>
      )}

      {/* Divided Screen: Left = Question Database (5 cols), Right = Question Setter (7 cols) */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
        
        {/* ========================================================================= */}
        {/* LEFT COLUMN: QUESTION DATABASE / BANK (WHOLE DB)                           */}
        {/* ========================================================================= */}
        <div className="lg:col-span-6 flex flex-col rounded-2xl border border-white/[0.08] bg-[#1F2937] p-5 shadow-xl space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.06] pb-3">
            <div>
              <div className="flex items-center gap-2">
                <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#FF7A36] text-[10px] font-bold text-white">1</span>
                <h3 className="text-sm font-bold uppercase tracking-wider text-white">Question Database</h3>
              </div>
              <p className="mt-0.5 text-xs text-slate-400">
                {totalQuestionsInDb.toLocaleString()} approved questions available
              </p>
            </div>
            <div className="flex items-center gap-2">
              <span className="rounded-full bg-[#FF7A36]/15 px-2.5 py-0.5 text-xs font-bold text-[#FF7A36]">
                {selectedQuestionIds.length} Added to Exam
              </span>
              <button
                type="button"
                onClick={() => setShowSelectedOnly(!showSelectedOnly)}
                className={`min-h-11 px-2 text-xs rounded-lg transition-colors ${showSelectedOnly ? 'bg-[#FF7A36] text-white font-bold' : 'text-slate-400 hover:text-white border border-white/[0.08]'} focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]`}
              >
                {showSelectedOnly ? 'Show All DB' : 'Selected Only'}
              </button>
            </div>
          </div>

          {/* Real-life Question Query & Filter Bar */}
          <div className="space-y-2.5 rounded-xl border border-white/[0.06] bg-[#111827]/70 p-3">
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <div>
                <label className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 block mb-1">Subject</label>
                <select
                  value={subjectFilter}
                  onChange={(e) => {
                    setSubjectFilter(e.target.value);
                    setTopicFilter('all');
                    setPage(0);
                  }}
                  className="h-9 w-full rounded-lg border border-white/[0.09] bg-[#1F2937] px-2.5 text-xs text-slate-200 outline-none focus:border-[#FF7A36]"
                >
                  <option value="all">All Subjects</option>
                  {curriculum.map((sub) => (
                    <option key={sub.id} value={sub.id}>{sub.name}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 block mb-1">Topic</label>
                <select
                  value={topicFilter}
                  onChange={(e) => {
                    setTopicFilter(e.target.value);
                    setPage(0);
                  }}
                  className="h-9 w-full rounded-lg border border-white/[0.09] bg-[#1F2937] px-2.5 text-xs text-slate-200 outline-none focus:border-[#FF7A36]"
                >
                  <option value="all">All Topics ({currentTopics.length})</option>
                  {currentTopics.map((t) => (
                    <option key={t.id} value={t.id}>
                      {subjectFilter === 'all' && t.subjectName ? `${t.subjectName} · ` : ''}{t.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              <div>
                <label className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 block mb-1">Track</label>
                <select
                  value={trackFilter}
                  onChange={(e) => {
                    setTrackFilter(e.target.value);
                    setPage(0);
                  }}
                  className="h-9 w-full rounded-lg border border-white/[0.09] bg-[#1F2937] px-2.5 text-xs text-slate-200 outline-none focus:border-[#FF7A36]"
                >
                  <option value="all">All Tracks</option>
                  <option value="engineering">Engineering</option>
                  <option value="sciences">Sciences</option>
                  <option value="business">Business</option>
                  <option value="humanities">Humanities</option>
                  <option value="pharmacy">Pharmacy</option>
                  <option value="architecture">Architecture</option>
                  <option value="law">Law</option>
                </select>
              </div>

              <div>
                <label className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 block mb-1">Difficulty</label>
                <select
                  value={difficultyFilter}
                  onChange={(e) => {
                    setDifficultyFilter(e.target.value);
                    setPage(0);
                  }}
                  className="h-9 w-full rounded-lg border border-white/[0.09] bg-[#1F2937] px-2.5 text-xs text-slate-200 outline-none focus:border-[#FF7A36]"
                >
                  <option value="all">Any Difficulty</option>
                  <option value="0.5">Diff 0.5 (Easy)</option>
                  <option value="1.0">Diff 1.0 (Standard)</option>
                  <option value="1.5">Diff 1.5 (Moderate)</option>
                  <option value="2.0">Diff 2.0 (Hard)</option>
                  <option value="2.5">Diff 2.5 (Admission)</option>
                </select>
              </div>

              <div>
                <label className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 block mb-1">Search Real Questions</label>
                <input
                  value={searchFilter}
                  onChange={(e) => setSearchFilter(e.target.value)}
                  placeholder="Formula, keywords, ID..."
                  className="h-9 w-full rounded-lg border border-white/[0.09] bg-[#1F2937] px-2.5 text-xs text-slate-200 outline-none placeholder:text-slate-400 focus:border-[#FF7A36]"
                />
              </div>
            </div>

            {/* Quick Bulk Selection Buttons & Pagination Toolbar */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-white/[0.04]">
              <div className="flex items-center gap-1.5 text-xs">
                <button
                  type="button"
                  onClick={handleSelectAllVisible}
                  className="rounded-lg border border-white/[0.08] bg-white/[0.03] px-2.5 py-1 text-slate-300 hover:bg-white/[0.06] transition-colors min-h-11 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]"
                >
                  Select All Visible ({displayedBankQuestions.length})
                </button>
                <button
                  type="button"
                  onClick={handleClearSelection}
                  disabled={selectedQuestionIds.length === 0}
                  className="rounded-lg border border-white/[0.08] bg-white/[0.03] px-2.5 py-1 text-rose-300 hover:bg-rose-500/10 disabled:opacity-40 transition-colors min-h-11 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]"
                >
                  Clear Selection
                </button>
              </div>

              {/* Pagination controls for Whole DB */}
              {!showSelectedOnly && (
                <div className="flex items-center gap-1.5 text-xs text-slate-400">
                  <span>Page {page + 1} / {totalPages}</span>
                  <button
                    type="button"
                    disabled={page === 0 || isBankLoading}
                    onClick={() => setPage((p) => Math.max(0, p - 1))}
                    className="rounded-md border border-white/[0.1] px-2 py-0.5 hover:bg-white/[0.05] disabled:opacity-30 min-h-11 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]"
                  >
                    ‹ Prev
                  </button>
                  <button
                    type="button"
                    disabled={(page + 1) >= totalPages || isBankLoading}
                    onClick={() => setPage((p) => p + 1)}
                    className="rounded-md border border-white/[0.1] px-2 py-0.5 hover:bg-white/[0.05] disabled:opacity-30 min-h-11 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]"
                  >
                    Next ›
                  </button>
                  <select
                    value={pageSize}
                    onChange={(e) => { setPageSize(Number(e.target.value)); setPage(0); }}
                    className="rounded-md border border-white/[0.1] bg-[#111827] px-1.5 py-0.5 text-[11px] text-slate-300 outline-none"
                  >
                    <option value={30}>30 / page</option>
                    <option value={50}>50 / page</option>
                    <option value={100}>100 / page</option>
                    <option value={200}>200 / page</option>
                  </select>
                </div>
              )}
            </div>
          </div>

          {/* Database Question Feed */}
          <div className="space-y-2.5 max-h-[720px] overflow-y-auto pr-1">
            {isBankLoading && (
              <div className="rounded-xl border border-white/[0.06] bg-[#111827] p-8 text-center text-xs text-slate-400">
                <span className="inline-block animate-spin mr-2">⟳</span> Querying question database…
              </div>
            )}

            {bankError && (
              <div role="alert" className="rounded-xl border border-rose-400/20 bg-rose-400/[0.06] p-4 text-xs text-rose-200">
                {bankError}
              </div>
            )}

            {!isBankLoading && displayedBankQuestions.length === 0 && (
              <div className="rounded-xl border border-white/[0.06] bg-[#111827] p-8 text-center text-xs text-slate-400">
                {showSelectedOnly ? 'No questions added to this exam yet.' : 'No questions match the selected query and filters.'}
              </div>
            )}

            {!isBankLoading && displayedBankQuestions.map((q) => {
              const isChecked = Boolean(q.id && selectedQuestionIds.includes(q.id));
              const upcomingAppearances = (q.examAppearances || []).filter((ea) => ea.isUpcoming);
              const pastAppearances = (q.examAppearances || []).filter((ea) => !ea.isUpcoming);

              return (
                <div
                  key={q.id}
                  className={`group relative rounded-xl border p-3.5 transition-all ${
                    isChecked
                      ? 'border-[#FF7A36] bg-[#FF7A36]/[0.08] shadow-md'
                      : 'border-white/[0.07] bg-[#111827]/80 hover:border-white/[0.15] hover:bg-[#111827]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onChange={() => toggleQuestionSelection(q)}
                        aria-label={`Select question ${q.id}`}
                        className="h-4 w-4 rounded accent-[#FF7A36] cursor-pointer"
                      />
                      <span className="text-xs font-semibold text-white">
                        {q.subjectName || 'General'}
                      </span>
                      <span className="text-slate-400">·</span>
                      <span className="text-xs text-slate-300">
                        {q.topicName || 'Topic'}
                      </span>
                      <span className="rounded bg-white/[0.06] px-1.5 py-0.5 text-[10px] font-mono text-amber-200">
                        Diff {Number(q.difficulty || 1.0).toFixed(1)}
                      </span>
                    </div>

                    {/* Action buttons on card: Details / Inspector and Add */}
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setInspectedQuestion(q)}
                        title="View exam appearances & details in sidebar"
                        className="rounded-lg border border-white/[0.1] bg-white/[0.04] px-2 py-1 text-[11px] font-semibold text-slate-300 hover:bg-white/[0.08] hover:text-white transition-colors min-h-11 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]"
                      >
                        Inspect ℹ️
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleQuestionSelection(q)}
                        className={`rounded-lg px-2.5 py-1 text-xs font-bold transition-colors ${
                          isChecked
                            ? 'bg-[#FF7A36] text-white shadow-sm'
                            : 'border border-[#FF7A36]/40 bg-[#FF7A36]/10 text-[#FF7A36] hover:bg-[#FF7A36] hover:text-white'
                        } min-h-11 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]`}
                      >
                        {isChecked ? '✓ Added' : '+ Add'}
                      </button>
                    </div>
                  </div>

                  {/* Question Stem rendered with KaTeX */}
                  <div className="mt-2 text-xs sm:text-sm text-slate-200 leading-relaxed font-sans">
                    <KaTeXPreview content={q.questionText} />
                  </div>

                  {/* Compact Option choices preview */}
                  {q.options && q.options.length > 0 && (
                    <div className="mt-2.5 grid grid-cols-2 gap-1.5 text-[11px]">
                      {q.options.slice(0, 4).map((opt) => (
                        <div
                          key={opt.id}
                          className={`flex items-center gap-1.5 rounded-md px-2 py-1 ${
                            opt.isCorrect || opt.id === q.correctOption
                              ? 'bg-emerald-400/10 border border-emerald-400/30 text-emerald-200 font-semibold'
                              : 'bg-white/[0.03] text-slate-400'
                          }`}
                        >
                          <span className="font-bold font-mono">{opt.id}:</span>
                          <span className="truncate">{opt.text}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Exam Appearance Overlap Warning Badges */}
                  <div className="mt-2.5 flex flex-wrap items-center gap-1.5 pt-2 border-t border-white/[0.04]">
                    {upcomingAppearances.length > 0 ? (
                      <span className="inline-flex items-center gap-1 rounded-md border border-amber-400/30 bg-amber-400/10 px-2 py-0.5 text-[10px] font-semibold text-amber-200">
                        ⚠️ In Upcoming: {upcomingAppearances[0].examTitle}
                        {upcomingAppearances.length > 1 && ` (+${upcomingAppearances.length - 1} more)`}
                      </span>
                    ) : pastAppearances.length > 0 ? (
                      <span className="inline-flex items-center gap-1 rounded-md border border-sky-400/20 bg-sky-400/10 px-2 py-0.5 text-[10px] font-medium text-sky-200">
                        Used in {pastAppearances.length} past exam{pastAppearances.length > 1 ? 's' : ''}
                      </span>
                    ) : (
                      <span className="rounded-md bg-emerald-400/10 px-2 py-0.5 text-[10px] text-emerald-300 font-medium">
                        ✨ Fresh Question (Not in any exam)
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* ========================================================================= */}
        {/* RIGHT COLUMN: QUESTION SETTER WORKSPACE & SETTED QUESTIONS                 */}
        {/* ========================================================================= */}
        <div className="lg:col-span-6 flex flex-col rounded-2xl border border-white/[0.08] bg-[#1F2937] p-5 shadow-xl space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.06] pb-3">
            <div>
              <div className="flex items-center gap-2">
                <span className="flex h-5 w-5 items-center justify-center rounded-full bg-emerald-500 text-[10px] font-bold text-white">2</span>
                <h3 className="text-sm font-bold uppercase tracking-wider text-white">Question Setter Workspace</h3>
              </div>
              <p className="mt-0.5 text-xs text-slate-400">
                Review questions in sequence, set duration, marking rules, and live scheduling window.
              </p>
            </div>
            <div className="flex items-center gap-1.5 text-xs font-mono font-bold text-slate-200">
              <span className="text-[#FF7A36]">{selectedQuestionIds.length}</span> / {targetQuestionCount} Target
            </div>
          </div>

          {/* ========================================================================= */}
          {/* TOP REFERENCE BAR: OFFICIAL UNIVERSITY EXAM STRUCTURE & BLUEPRINT         */}
          {/* ========================================================================= */}
          {isUniDetailsLoading ? (
            <div className="rounded-xl border border-white/[0.08] bg-[#111827]/60 p-4 text-xs text-slate-300 flex items-center justify-center gap-2">
              <span className="h-4 w-4 animate-spin rounded-full border-2 border-[#FF7A36] border-t-transparent" />
              <span>Fetching official university admission exam structure...</span>
            </div>
          ) : uniDetails && activePattern ? (
            <div className="rounded-xl border border-[#FF7A36]/40 bg-gradient-to-br from-[#111827] via-[#111827] to-[#FF7A36]/10 p-4 space-y-3.5 shadow-lg relative overflow-hidden">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-md bg-[#FF7A36]/20 px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider text-[#FF7A36] font-mono border border-[#FF7A36]/30">
                      {uniDetails.university?.code || 'TARGET'}
                    </span>
                    <span className="text-xs sm:text-sm font-bold text-white">
                      {uniDetails.university?.fullName || uniDetails.university?.shortName}
                    </span>
                    {uniDetails.university?.examFormatType && (
                      <span className="rounded bg-white/[0.08] px-2 py-0.5 text-[10px] text-slate-300 font-mono capitalize">
                        {uniDetails.university.examFormatType.replace('_', ' ')}
                      </span>
                    )}
                  </div>
                  <div className="mt-1 text-sm font-semibold text-slate-100 flex items-center gap-1.5">
                    <span className="text-base">🏛️</span>
                    <span className="truncate">{activePattern.patternName}</span>
                  </div>
                </div>

                {/* 1-Click Pattern Sync Button */}
                <button
                  type="button"
                  onClick={() => handleApplyPattern(activePattern)}
                  title="Auto-fill duration, total marks, negative penalty, and question target to match this official blueprint"
                  className="rounded-lg border border-[#FF7A36] bg-[#FF7A36]/15 hover:bg-[#FF7A36] text-[#FF7A36] hover:text-white px-3 py-1.5 text-xs font-bold transition-all shadow-md flex items-center gap-1.5 shrink-0 min-h-11 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]"
                >
                  <span>⚡ Apply Pattern Blueprint</span>
                </button>
              </div>

              {patternNotice && (
                <div className="rounded-lg bg-emerald-500/15 border border-emerald-500/30 px-3 py-1.5 text-xs font-medium text-emerald-300 flex items-center gap-1.5">
                  <span>✓</span>
                  <span>{patternNotice}</span>
                </div>
              )}

              {/* Stream / Pattern Switcher if University Has Multiple Patterns */}
              {uniDetails.patterns && uniDetails.patterns.length > 1 && (
                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                  <span className="text-[10px] uppercase font-bold text-slate-400">Select Pattern Stream:</span>
                  {uniDetails.patterns.map((p: any) => {
                    const isSelected = p.id === (selectedPatternId || activePattern.id);
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => setSelectedPatternId(p.id)}
                        className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                          isSelected
                            ? 'bg-[#FF7A36] text-white shadow-sm'
                            : 'bg-white/[0.05] text-slate-300 hover:bg-white/[0.1]'
                        } min-h-11 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]`}
                      >
                        {p.patternName}
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Blueprint Key Rules Grid */}
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 pt-1">
                <div className="rounded-lg bg-white/[0.03] border border-white/[0.06] p-2.5 text-center">
                  <div className="text-[10px] uppercase font-semibold text-slate-400">Total Marks</div>
                  <div className="text-sm font-bold font-mono text-white mt-0.5">{activePattern.totalMarks ?? '-'} Marks</div>
                </div>
                <div className="rounded-lg bg-white/[0.03] border border-white/[0.06] p-2.5 text-center">
                  <div className="text-[10px] uppercase font-semibold text-slate-400">Duration</div>
                  <div className="text-sm font-bold font-mono text-white mt-0.5">{activePattern.durationMinutes ?? '-'} Mins</div>
                </div>
                <div className="rounded-lg bg-white/[0.03] border border-white/[0.06] p-2.5 text-center">
                  <div className="text-[10px] uppercase font-semibold text-slate-400">Negative Penalty</div>
                  <div className="text-sm font-bold font-mono text-amber-300 mt-0.5">
                    {activePattern.hasNegativeMarking ? `-${activePattern.negativeMarkingPenalty ?? 0.25} / error` : 'No Penalty'}
                  </div>
                </div>
                <div className="rounded-lg bg-white/[0.03] border border-white/[0.06] p-2.5 text-center">
                  <div className="text-[10px] uppercase font-semibold text-slate-400">Viva / Interview</div>
                  <div className="text-sm font-bold font-mono text-cyan-300 mt-0.5">
                    {activePattern.hasViva ? 'Mandatory Viva' : 'No Viva'}
                  </div>
                </div>
              </div>

              {/* Official Subject Quotas Breakdown with Live Question Counter & 1-Click Finder */}
              {activePattern.sections && activePattern.sections.length > 0 && (
                <div className="space-y-2 pt-1 border-t border-white/[0.06]">
                  <div className="flex items-center justify-between text-[11px] font-semibold text-slate-300">
                    <span className="flex items-center gap-1.5">
                      <span>📊 Official Subject Quotas & Setter Progress</span>
                    </span>
                    <span className="text-[10px] text-slate-400">Click section to find questions in DB</span>
                  </div>

                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {activePattern.sections.map((sec: any, idx: number) => {
                      const stats = getSectionQuestionStats(sec);
                      const isFocused = subjectFilter !== 'all' && (
                        (sec.name || '').toLowerCase().includes(subjectFilter.toLowerCase()) ||
                        (subjectFilter.toLowerCase().includes((sec.name || '').toLowerCase()))
                      );

                      return (
                        <div
                          key={idx}
                          className={`rounded-xl border p-3 transition-all ${
                            isFocused
                              ? 'border-[#FF7A36] bg-[#FF7A36]/[0.08] shadow-sm'
                              : stats.isComplete
                              ? 'border-emerald-500/40 bg-emerald-500/[0.04]'
                              : 'border-white/[0.08] bg-white/[0.02]'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="text-xs font-bold text-white flex items-center gap-1.5">
                                <span className="truncate">{sec.name}</span>
                                {stats.isComplete && (
                                  <span className="rounded bg-emerald-500/20 px-1.5 py-0.2 text-[9px] font-bold text-emerald-300">
                                    ✓ Quota Met
                                  </span>
                                )}
                              </div>
                              <div className="text-[10px] text-slate-400 mt-0.5 font-mono">
                                Target: {sec.questions ? `${sec.questions} Qs` : ''} {sec.marks ? `(${sec.marks} Marks)` : ''}
                              </div>
                            </div>

                            <button
                              type="button"
                              onClick={() => handleFilterBySection(sec.name)}
                              title={`Filter database by ${sec.name}`}
                              className="rounded-lg bg-white/[0.06] hover:bg-[#FF7A36]/20 hover:text-[#FF7A36] px-2.5 py-1 text-[10px] font-semibold text-slate-300 transition-colors shrink-0 flex items-center gap-1 min-h-11 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]"
                            >
                              <span>Find Qs</span>
                              <span>🔍</span>
                            </button>
                          </div>

                          {/* Progress bar */}
                          <div className="mt-2.5 space-y-1">
                            <div className="flex justify-between text-[10px]">
                              <span className="text-slate-400">Added to exam:</span>
                              <span className={`font-mono font-bold ${stats.isComplete ? 'text-emerald-300' : 'text-slate-200'}`}>
                                {stats.currentCount} / {stats.targetCount || '?'} Qs
                              </span>
                            </div>
                            <div className="h-1.5 w-full rounded-full bg-white/[0.08] overflow-hidden">
                              <div
                                className={`h-full rounded-full transition-all duration-300 ${
                                  stats.isComplete ? 'bg-emerald-400' : 'bg-[#FF7A36]'
                                }`}
                                style={{ width: `${stats.percent}%` }}
                              />
                            </div>
                          </div>

                          {sec.topics && sec.topics.length > 0 && (
                            <div className="mt-2 flex flex-wrap gap-1 text-[9px] text-slate-400">
                              {sec.topics.slice(0, 3).map((t: string, i: number) => (
                                <span key={i} className="rounded bg-white/[0.04] px-1.5 py-0.5 border border-white/[0.04]">
                                  {t}
                                </span>
                              ))}
                              {sec.topics.length > 3 && (
                                <span className="text-slate-400 self-center">+{sec.topics.length - 3} more</span>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* University Exam Pattern Summary Callout */}
              {uniDetails.university?.examPatternSummary && (
                <div className="rounded-lg bg-white/[0.025] border border-white/[0.06] p-2.5 text-[11px] text-slate-300 leading-relaxed flex items-start gap-2">
                  <span className="text-amber-400 text-xs shrink-0 mt-0.5">ℹ️</span>
                  <span>{uniDetails.university.examPatternSummary}</span>
                </div>
              )}
            </div>
          ) : uniDetails?.university ? (
            <div className="rounded-xl border border-white/[0.08] bg-[#111827]/60 p-4 space-y-2">
              <div className="flex items-center gap-2">
                <span className="rounded-md bg-[#FF7A36]/20 px-2 py-0.5 text-[11px] font-bold text-[#FF7A36] font-mono">
                  {uniDetails.university.code || 'UNI'}
                </span>
                <span className="text-xs sm:text-sm font-bold text-white">
                  {uniDetails.university.fullName || uniDetails.university.shortName}
                </span>
              </div>
              {uniDetails.university.examPatternSummary && (
                <p className="text-xs text-slate-300 leading-relaxed">{uniDetails.university.examPatternSummary}</p>
              )}
            </div>
          ) : (
            <div className="rounded-xl border border-white/[0.06] bg-[#111827]/40 p-3.5 text-xs text-slate-400 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <span className="text-lg">🏛️</span>
                <span>Select a <strong>Target University</strong> below to inspect official admission blueprints, subject quotas, duration, and negative marking rules.</span>
              </div>
            </div>
          )}

          {/* Section A: Exam Configuration & Live Window */}
          <div className="space-y-3 rounded-xl border border-white/[0.06] bg-[#111827]/70 p-4">
            <div>
              <label className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 block mb-1">Exam Title *</label>
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. DU A-Unit Model Test 01 - Engineering & Pure Sciences"
                required
                className="h-9 w-full rounded-lg border border-white/[0.09] bg-[#1F2937] px-3 text-xs sm:text-sm text-white outline-none focus:border-[#FF7A36]"
              />
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <div>
                <label className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 block mb-1">Target University (Optional)</label>
                <select
                  value={targetUniId}
                  disabled={isEditing}
                  onChange={(e) => setTargetUniId(e.target.value)}
                  className="h-9 w-full rounded-lg border border-white/[0.09] bg-[#1F2937] px-2.5 text-xs text-slate-200 outline-none focus:border-[#FF7A36] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <option value="">General (All Universities)</option>
                  {targets.map((t) => (
                    <option key={t.id} value={t.id}>{t.name} ({t.code})</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 block mb-1">Target Track *</label>
                <select
                  value={track}
                  disabled={isEditing}
                  onChange={(e) => setTrack(e.target.value)}
                  className="h-9 w-full rounded-lg border border-white/[0.09] bg-[#1F2937] px-2.5 text-xs text-slate-200 outline-none focus:border-[#FF7A36] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {TRACK_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>{opt.label}</option>
                  ))}
                  {!TRACK_OPTIONS.some((o) => o.value.toLowerCase() === (track || '').toLowerCase()) && track && (
                    <option value={track}>{track} (Custom)</option>
                  )}
                </select>
              </div>
            </div>

            {isEditing && (
              <p className="text-[11px] leading-snug text-slate-400">
                The university and track are fixed once an exam is created. To change them, create a new exam.
              </p>
            )}

            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 block mb-1">Duration (Min)</label>
                <input
                  type="number"
                  min={1}
                  max={600}
                  value={durationMinutes}
                  onChange={(e) => setDurationMinutes(Number(e.target.value))}
                  className="h-9 w-full rounded-lg border border-white/[0.09] bg-[#1F2937] px-2.5 text-xs text-white outline-none focus:border-[#FF7A36]"
                />
              </div>

              <div>
                <label className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 block mb-1">Total Marks</label>
                <input
                  type="number"
                  min={1}
                  max={2000}
                  step="0.25"
                  value={totalMarks}
                  onChange={(e) => setTotalMarks(Number(e.target.value))}
                  className="h-9 w-full rounded-lg border border-white/[0.09] bg-[#1F2937] px-2.5 text-xs text-white outline-none focus:border-[#FF7A36]"
                />
              </div>

              <div>
                <label className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 block mb-1">Negative Penalty</label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  step="0.05"
                  value={negativeMark}
                  onChange={(e) => setNegativeMark(Number(e.target.value))}
                  className="h-9 w-full rounded-lg border border-white/[0.09] bg-[#1F2937] px-2.5 text-xs text-white outline-none focus:border-[#FF7A36]"
                />
              </div>
            </div>

            {selectedQuestionIds.length > 0 && savedTotalMarks(totalMarks, selectedQuestionIds.length) !== totalMarks && (
              <p className="text-[11px] leading-snug text-amber-200">
                {totalMarks} marks do not divide evenly over {selectedQuestionIds.length} questions. The exam will be out of {savedTotalMarks(totalMarks, selectedQuestionIds.length)}.
              </p>
            )}

            {/* Live Window Scheduling */}
            <div className="pt-2 border-t border-white/[0.06] space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">Live Window</span>
                <div className="flex gap-1.5 text-[10px]">
                  <button
                    type="button"
                    onClick={() => handleQuickSchedulePreset('immediate')}
                    className="rounded bg-white/[0.05] px-2 py-0.5 text-slate-300 hover:bg-white/[0.1] min-h-11 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]"
                  >
                    Live Now (7d)
                  </button>
                  <button
                    type="button"
                    onClick={() => handleQuickSchedulePreset('24h')}
                    className="rounded bg-white/[0.05] px-2 py-0.5 text-slate-300 hover:bg-white/[0.1] min-h-11 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]"
                  >
                    Tomorrow 24h
                  </button>
                  <button
                    type="button"
                    onClick={() => handleQuickSchedulePreset('clear')}
                    className="rounded bg-white/[0.05] px-2 py-0.5 text-slate-400 hover:bg-white/[0.1] min-h-11 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]"
                  >
                    Draft Only
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <div>
                  <label className="text-[10px] text-slate-400 block mb-0.5">Start Time</label>
                  <input
                    type="datetime-local"
                    value={startsAt}
                    onChange={(e) => setStartsAt(e.target.value)}
                    className="h-8 w-full rounded-lg border border-white/[0.09] bg-[#1F2937] px-2 text-xs text-slate-200 outline-none focus:border-[#FF7A36]"
                  />
                </div>
                <div>
                  <label className="text-[10px] text-slate-400 block mb-0.5">End Time</label>
                  <input
                    type="datetime-local"
                    value={endsAt}
                    onChange={(e) => setEndsAt(e.target.value)}
                    className="h-8 w-full rounded-lg border border-white/[0.09] bg-[#1F2937] px-2 text-xs text-slate-200 outline-none focus:border-[#FF7A36]"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Section B: Exam Paper Metrics Bar */}
          <div className="rounded-xl border border-white/[0.06] bg-[#111827]/40 p-3 space-y-2">
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-lg bg-white/[0.02] p-2">
                <div className="text-[10px] text-slate-400 uppercase font-semibold">Total Questions</div>
                <div className="text-base font-bold text-white font-mono">{selectedQuestionIds.length}</div>
              </div>
              <div className="rounded-lg bg-white/[0.02] p-2">
                <div className="text-[10px] text-slate-400 uppercase font-semibold">Mark / Question</div>
                <div className="text-base font-bold text-emerald-300 font-mono">
                  {selectedQuestionIds.length > 0 ? (totalMarks / selectedQuestionIds.length).toFixed(2) : '0.00'}
                </div>
              </div>
              <div className="rounded-lg bg-white/[0.02] p-2">
                <div className="text-[10px] text-slate-400 uppercase font-semibold">Wrong Penalty</div>
                <div className="text-base font-bold text-rose-300 font-mono">-{negativeMark}</div>
              </div>
            </div>

            {/* Subject Distribution Chips */}
            {Object.keys(subjectDistribution).length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 pt-1 text-[11px]">
                <span className="text-[10px] text-slate-400 font-semibold uppercase">Balance:</span>
                {Object.entries(subjectDistribution).map(([sub, count]) => (
                  <span key={sub} className="rounded-md bg-white/[0.06] px-2 py-0.5 text-slate-300 font-medium">
                    {sub}: <strong className="text-white">{count}</strong>
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Section C: Ordered Setted Questions List (What the setter is setting up!) */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-300">
                Exam Paper Order ({selectedQuestionIds.length} Questions)
              </h4>
              <span className="text-[11px] text-slate-400">
                Click 🔍 to pop up full setted question
              </span>
            </div>

            {selectedQuestionIds.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-white/[0.15] bg-[#111827]/50 p-8 text-center space-y-2">
                <div className="text-2xl">📝</div>
                <h5 className="text-sm font-semibold text-white">No questions in this exam paper yet</h5>
                <p className="text-xs text-slate-400 max-w-sm mx-auto">
                  Browse questions from the Question Database on the left and click <strong className="text-[#FF7A36]">+ Add</strong> to construct your exam paper.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5 max-h-[520px] overflow-y-auto pr-1">
                {selectedQuestionIds.map((id, index) => {
                  const q = selectedQuestionMap.get(id);
                  if (!q) return null;

                  return (
                    <div
                      key={id}
                      className="group relative rounded-xl border border-white/[0.08] bg-[#111827] p-3.5 space-y-2 shadow-sm hover:border-white/[0.18] transition-colors"
                    >
                      <div className="flex items-center justify-between gap-2 border-b border-white/[0.04] pb-2">
                        <div className="flex items-center gap-2">
                          <span className="flex h-5 w-5 items-center justify-center rounded-md bg-[#FF7A36] text-[11px] font-bold text-white font-mono">
                            #{index + 1}
                          </span>
                          <span className="text-xs font-semibold text-slate-200">
                            {q.subjectName || 'General'}
                          </span>
                          <span className="text-slate-400">·</span>
                          <span className="text-xs text-slate-400">
                            {q.topicName || 'Topic'}
                          </span>
                          <span className="rounded bg-white/[0.05] px-1.5 py-0.5 text-[9px] text-amber-200 font-mono">
                            Diff {Number(q.difficulty || 1.0).toFixed(1)}
                          </span>
                        </div>

                        {/* Question Setter Controls: Move Up/Down, Full View Pop up, Remove */}
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            disabled={index === 0}
                            onClick={() => moveQuestion(index, 'up')}
                            title="Move Question Up"
                            className="inline-flex min-h-11 min-w-11 items-center justify-center rounded p-1 text-slate-400 hover:text-white hover:bg-white/[0.05] disabled:opacity-20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]"
                          >
                            ▲
                          </button>
                          <button
                            type="button"
                            disabled={index === selectedQuestionIds.length - 1}
                            onClick={() => moveQuestion(index, 'down')}
                            title="Move Question Down"
                            className="inline-flex min-h-11 min-w-11 items-center justify-center rounded p-1 text-slate-400 hover:text-white hover:bg-white/[0.05] disabled:opacity-20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]"
                          >
                            ▼
                          </button>
                          <button
                            type="button"
                            onClick={() => setFullViewQuestion({ question: q, index })}
                            title="Pop up full setted question"
                            className="min-h-11 min-w-11 rounded-lg border border-[#FF7A36]/30 bg-[#FF7A36]/10 px-2 py-0.5 text-[11px] font-semibold text-[#FF7A36] hover:bg-[#FF7A36] hover:text-white transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]"
                          >
                            Full View 🔍
                          </button>
                          <button
                            type="button"
                            onClick={() => removeQuestion(id)}
                            title="Remove from exam"
                            className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg p-1 text-rose-400 hover:bg-rose-500/10 hover:text-rose-300 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]"
                          >
                            ✕
                          </button>
                        </div>
                      </div>

                      {/* Question Stem preview with KaTeX */}
                      <div className="text-xs sm:text-sm text-slate-200 leading-snug">
                        <KaTeXPreview content={q.questionText} />
                      </div>

                      {/* Options preview with correct option highlighted */}
                      {q.options && q.options.length > 0 && (
                        <div className="grid grid-cols-2 gap-1.5 text-[11px]">
                          {q.options.slice(0, 4).map((opt) => {
                            const isCorrect = opt.isCorrect || opt.id === q.correctOption;
                            return (
                              <div
                                key={opt.id}
                                className={`flex items-center gap-1.5 rounded px-2 py-0.5 ${
                                  isCorrect
                                    ? 'bg-emerald-400/15 text-emerald-200 border border-emerald-400/30 font-semibold'
                                    : 'bg-white/[0.02] text-slate-400'
                                }`}
                              >
                                <span className="font-mono font-bold">{opt.id}:</span>
                                <span className="truncate">{opt.text}</span>
                                {isCorrect && <span className="ml-auto text-[9px] text-emerald-300">✓ Correct</span>}
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* SIDEBAR / DRAWER: QUESTION INSPECTOR & EXAM HISTORY                       */}
      {/* ========================================================================= */}
      {inspectedQuestion && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-sm"
          onClick={() => setInspectedQuestion(null)}
        >
          <div
            className="w-full max-w-lg h-full overflow-y-auto bg-[#161F2E] border-l border-white/[0.1] p-6 shadow-2xl space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-white/[0.08] pb-4">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-widest text-[#FF7A36]">Question Inspector</span>
                <h3 className="text-base font-bold text-white mt-0.5">Question & Exam Details</h3>
              </div>
              <button
                type="button"
                onClick={() => setInspectedQuestion(null)}
                className="rounded-lg p-2 text-slate-400 hover:text-white hover:bg-white/[0.08] min-h-11 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]"
              >
                ✕
              </button>
            </div>

            {/* Question Provenance & Upcoming Exam Overlap */}
            <div className="rounded-xl border border-white/[0.08] bg-[#111827] p-4 space-y-3">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
                <span>🗓️</span> Exam Appearances & Overlap Check
              </h4>

              {/* Upcoming Exams containing this question */}
              {(() => {
                const upcoming = (inspectedQuestion.examAppearances || []).filter((ea) => ea.isUpcoming);
                const past = (inspectedQuestion.examAppearances || []).filter((ea) => !ea.isUpcoming);

                return (
                  <div className="space-y-3">
                    {upcoming.length > 0 ? (
                      <div className="rounded-lg border border-amber-400/30 bg-amber-400/[0.08] p-3 space-y-2">
                        <div className="flex items-center gap-1.5 text-xs font-bold text-amber-200">
                          <span>⚠️</span> Included in Upcoming / Active Scheduled Exams:
                        </div>
                        <div className="space-y-1.5">
                          {upcoming.map((ea) => (
                            <div key={ea.examId} className="rounded border border-amber-400/20 bg-amber-400/10 p-2 text-xs">
                              <div className="font-semibold text-white">{ea.examTitle}</div>
                              <div className="text-[10px] text-amber-200/90 mt-0.5">
                                Track: {ea.track || 'General'} · Status: <span className="uppercase font-bold">{ea.status}</span>
                                {ea.startsAt && ` · Starts ${new Date(ea.startsAt).toLocaleDateString()}`}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    ) : (
                      <div className="rounded-lg border border-emerald-400/20 bg-emerald-400/[0.06] p-3 text-xs text-emerald-200">
                        ✓ No overlapping upcoming exams contain this question.
                      </div>
                    )}

                    {/* Past Exams */}
                    <div>
                      <div className="text-[11px] font-semibold text-slate-400 uppercase mb-1">Past Exam History</div>
                      {past.length > 0 ? (
                        <div className="space-y-1">
                          {past.map((ea) => (
                            <div key={ea.examId} className="flex items-center justify-between rounded bg-white/[0.03] px-2.5 py-1.5 text-xs text-slate-300">
                              <span className="truncate">{ea.examTitle}</span>
                              <span className="text-[10px] text-slate-400 shrink-0 font-mono">
                                {ea.startsAt ? new Date(ea.startsAt).toLocaleDateString() : 'Previous'}
                              </span>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <p className="text-xs text-slate-400 italic">No past exam appearances recorded.</p>
                      )}
                    </div>
                  </div>
                );
              })()}
            </div>

            {/* Question Details in Sidebar */}
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded bg-[#FF7A36]/15 px-2 py-0.5 text-xs font-semibold text-[#FF7A36]">
                  {inspectedQuestion.subjectName}
                </span>
                <span className="rounded bg-white/[0.06] px-2 py-0.5 text-xs text-slate-300">
                  {inspectedQuestion.topicName}
                </span>
                <span className="rounded bg-white/[0.06] px-2 py-0.5 text-xs text-amber-200 font-mono">
                  Diff {Number(inspectedQuestion.difficulty || 1.0).toFixed(1)}
                </span>
              </div>

              <div>
                <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1">Question Body</label>
                <div className="rounded-xl border border-white/[0.08] bg-[#111827] p-3.5 text-sm text-white leading-relaxed">
                  <KaTeXPreview content={inspectedQuestion.questionText} />
                </div>
              </div>

              <div>
                <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1">Answer Choices</label>
                <div className="space-y-1.5">
                  {(inspectedQuestion.options || []).map((opt) => {
                    const isCorrect = opt.isCorrect || opt.id === inspectedQuestion.correctOption;
                    return (
                      <div
                        key={opt.id}
                        className={`flex items-start gap-2.5 rounded-lg border p-2.5 text-xs ${
                          isCorrect
                            ? 'border-emerald-400/40 bg-emerald-400/10 text-emerald-200 font-semibold'
                            : 'border-white/[0.06] bg-[#111827] text-slate-300'
                        }`}
                      >
                        <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded font-mono font-bold bg-white/[0.08]">
                          {opt.id}
                        </span>
                        <div className="flex-1">
                          <KaTeXPreview content={opt.text} />
                        </div>
                        {isCorrect && <span className="text-[10px] font-bold text-emerald-300 uppercase">Correct</span>}
                      </div>
                    );
                  })}
                </div>
              </div>

              {inspectedQuestion.explanation && (
                <div>
                  <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1">Full Solution / Explanation</label>
                  <div className="rounded-xl border border-white/[0.08] bg-[#111827] p-3 text-xs text-slate-300 leading-relaxed">
                    <KaTeXPreview content={inspectedQuestion.explanation} />
                  </div>
                </div>
              )}
            </div>

            {/* Quick Action in Sidebar */}
            <div className="border-t border-white/[0.08] pt-4 flex gap-2">
              <button
                type="button"
                onClick={() => {
                  toggleQuestionSelection(inspectedQuestion);
                }}
                className={`w-full min-h-11 rounded-xl text-xs font-bold transition-colors ${
                  inspectedQuestion.id && selectedQuestionIds.includes(inspectedQuestion.id)
                    ? 'bg-rose-500/20 text-rose-200 border border-rose-500/30 hover:bg-rose-500/30'
                    : 'bg-[#FF7A36] text-white shadow-lg shadow-[#FF7A36]/20 hover:bg-[#e66c2d]'
                } focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]`}
              >
                {inspectedQuestion.id && selectedQuestionIds.includes(inspectedQuestion.id)
                  ? 'Remove from Exam'
                  : '+ Add to this Exam'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* POP-UP MODAL: FULL QUESTION SETTED VIEW                                    */}
      {/* ========================================================================= */}
      {fullViewQuestion && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-md"
          role="dialog"
          aria-modal="true"
          onClick={() => setFullViewQuestion(null)}
        >
          <div
            className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl border border-white/[0.1] bg-[#161F2E] p-6 shadow-2xl space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-white/[0.08] pb-4">
              <div className="flex items-center gap-2.5">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#FF7A36] text-xs font-bold text-white font-mono">
                  #{fullViewQuestion.index + 1}
                </span>
                <div>
                  <h3 className="text-base font-bold text-white">Full Setted Question Preview</h3>
                  <p className="text-xs text-slate-400">
                    Question #{fullViewQuestion.index + 1} of {selectedQuestionIds.length} in this exam paper
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setFullViewQuestion(null)}
                className="rounded-lg p-2 text-slate-400 hover:text-white hover:bg-white/[0.08] min-h-11 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]"
              >
                ✕
              </button>
            </div>

            <div className="space-y-4">
              {/* Badges */}
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded bg-[#FF7A36]/15 px-2.5 py-1 text-xs font-bold text-[#FF7A36]">
                  {fullViewQuestion.question.subjectName}
                </span>
                <span className="rounded bg-white/[0.06] px-2.5 py-1 text-xs text-slate-300">
                  {fullViewQuestion.question.topicName}
                </span>
                <span className="rounded bg-white/[0.06] px-2.5 py-1 text-xs font-mono text-amber-200">
                  Difficulty: {Number(fullViewQuestion.question.difficulty || 1.0).toFixed(1)}
                </span>
                <span className="rounded bg-emerald-400/10 px-2.5 py-1 text-xs font-mono text-emerald-300 font-bold">
                  Mark: {(totalMarks / Math.max(1, selectedQuestionIds.length)).toFixed(2)} pts
                </span>
              </div>

              {/* Question Stem */}
              <div className="rounded-xl border border-white/[0.08] bg-[#111827] p-4 text-base text-white leading-relaxed">
                <KaTeXPreview content={fullViewQuestion.question.questionText} />
              </div>

              {/* Options */}
              <div className="space-y-2">
                <div className="text-xs font-bold uppercase tracking-wider text-slate-400">Answer Options</div>
                {(fullViewQuestion.question.options || []).map((opt) => {
                  const isCorrect = opt.isCorrect || opt.id === fullViewQuestion.question.correctOption;
                  return (
                    <div
                      key={opt.id}
                      className={`flex items-start gap-3 rounded-xl border p-3 text-sm ${
                        isCorrect
                          ? 'border-emerald-400/50 bg-emerald-400/[0.12] text-white font-medium shadow-sm'
                          : 'border-white/[0.06] bg-[#111827] text-slate-300'
                      }`}
                    >
                      <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md font-mono font-bold text-xs ${
                        isCorrect ? 'bg-emerald-400 text-slate-900' : 'bg-white/[0.08] text-slate-300'
                      }`}>
                        {opt.id}
                      </span>
                      <div className="flex-1">
                        <KaTeXPreview content={opt.text} />
                      </div>
                      {isCorrect && (
                        <span className="rounded bg-emerald-400/20 px-2 py-0.5 text-xs font-bold text-emerald-300">
                          ✓ Correct Answer
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Explanation */}
              {fullViewQuestion.question.explanation && (
                <div className="rounded-xl border border-white/[0.08] bg-white/[0.02] p-4 space-y-1.5">
                  <div className="text-xs font-bold uppercase tracking-wider text-slate-400">Step-by-Step Resolution</div>
                  <div className="text-xs sm:text-sm text-slate-200 leading-relaxed">
                    <KaTeXPreview content={fullViewQuestion.question.explanation} />
                  </div>
                </div>
              )}

              {/* Socratic Hints */}
              {fullViewQuestion.question.hints && fullViewQuestion.question.hints.length > 0 && (
                <div className="rounded-xl border border-white/[0.08] bg-white/[0.02] p-4 space-y-1.5">
                  <div className="text-xs font-bold uppercase tracking-wider text-slate-400">Socratic Progressive Hints</div>
                  <ul className="list-disc list-inside space-y-1 text-xs text-slate-300">
                    {fullViewQuestion.question.hints.map((h, i) => (
                      <li key={i}>{h}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            <div className="flex justify-end border-t border-white/[0.08] pt-4">
              <button
                type="button"
                onClick={() => setFullViewQuestion(null)}
                className="min-h-11 rounded-xl bg-white/[0.08] px-5 text-xs font-semibold text-white hover:bg-white/[0.12] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]"
              >
                Close Preview
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
