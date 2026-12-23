import { emptyMessage, shown, type LoadState } from '../lib/load-state';
import React, { useState, useEffect } from 'react';
import { BlockLearnerDialog } from './block-learner-dialog';
import { AdminApiClient } from '../lib/api-client';

/** Split instead of one pattern, so a long pasted text cannot stall the page. */
const isFullEmail = (text: string) => {
  const [name, domain, ...rest] = text.split('@');
  return !!name && !!domain && rest.length === 0 && !/\s/.test(text) && domain.slice(1, -1).includes('.');
};

export const isExactLearnerSearch = (text: string) =>
  isFullEmail(text)
  || /^(880?|0)1\d{9}$/.test(text.replace(/[\s()+-]/g, ''))
  || /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(text);

export const LearnersDirectoryTab: React.FC = () => {
  const [learners, setLearners] = useState<any[]>([]);
  const [totalLearners, setTotalLearners] = useState(0);
  const [search, setSearch] = useState('');
  const [mediumFilter, setMediumFilter] = useState('all');
  const [page, setPage] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  const [listState, setListState] = useState<LoadState>('loading');
  const listReqRef = React.useRef(0);
  const [error, setError] = useState<string | null>(null);

  // Drilldown modal state
  const [selectedLearnerId, setSelectedLearnerId] = useState<string | null>(null);
  const [learnerHistory, setLearnerHistory] = useState<any | null>(null);
  const [blockTarget, setBlockTarget] = useState<any | null>(null);
  const [learnerBehavior, setLearnerBehavior] = useState<any | null>(null);
  const [isHistoryLoading, setIsHistoryLoading] = useState(false);
  const [historyTab, setHistoryTab] = useState<'exams' | 'practice' | 'behavior' | 'profile'>('exams');

  /** The server finds learners by exact match only, so nothing is sent until the text is complete. */
  const typed = search.trim();
  const searchIncomplete = typed !== '' && !isExactLearnerSearch(typed);
  const query = searchIncomplete ? '' : typed;

  const loadLearners = async () => {
    const reqId = ++listReqRef.current;
    setIsLoading(true);
    setError(null);
    try {
      const res = await AdminApiClient.fetchLearners({
        search: query || undefined,
        medium: mediumFilter !== 'all' ? mediumFilter : undefined,
        limit: 30,
        offset: page * 30,
      });
      if (listReqRef.current !== reqId) return;
      setLearners(res.learners || []);
      setTotalLearners(res.total || 0);
      setListState('ready');
    } catch (err: any) {
      if (listReqRef.current !== reqId) return;
      setLearners([]);
      setListState('failed');
      setError(err.message || 'Failed to load learners');
    } finally {
      if (listReqRef.current === reqId) setIsLoading(false);
    }
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadLearners();
    }, 250);
    return () => clearTimeout(timer);
  }, [query, mediumFilter, page]);

  const openLearnerHistory = async (id: string) => {
    setSelectedLearnerId(id);
    setIsHistoryLoading(true);
    setLearnerBehavior(null);
    setHistoryTab('exams');
    try {
      const [historyRes, behaviorRes] = await Promise.allSettled([
        AdminApiClient.fetchLearnerHistory(id),
        AdminApiClient.fetchLearnerBehavior(id, 80),
      ]);
      if (historyRes.status === 'fulfilled') {
        setLearnerHistory(historyRes.value);
      } else {
        throw historyRes.reason;
      }
      if (behaviorRes.status === 'fulfilled') {
        setLearnerBehavior(behaviorRes.value);
      }
    } catch (err: any) {
      setError(err.message || 'Failed to load learner history');
    } finally {
      setIsHistoryLoading(false);
    }
  };

  const formatDurationMs = (ms?: number | null) => {
    if (ms == null || ms <= 0) return '0s';
    if (ms < 1000) return `${ms}ms`;
    const totalSec = Math.round(ms / 1000);
    if (totalSec < 60) return `${(ms / 1000).toFixed(1)}s`;
    const mins = Math.floor(totalSec / 60);
    const secs = totalSec % 60;
    if (mins < 60) return `${mins}m ${secs}s`;
    const hrs = Math.floor(mins / 60);
    return `${hrs}h ${mins % 60}m`;
  };

  const formatDate = (iso?: string | null) => {
    if (!iso) return '—';
    try {
      return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
    } catch {
      return '—';
    }
  };

  return (
    <section className="space-y-6">
      {/* Header & Intro */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between border-b border-white/[0.08] pb-4">
        <div>
          <h2 className="text-base font-bold text-white">Learners Directory & Full History</h2>
          <p className="mt-0.5 text-xs text-slate-400">
            Search candidates, inspect complete exam attempts, practice mastery, and academic profiles.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input
            value={search}
            onChange={(e) => { setPage(0); setSearch(e.target.value); }}
            aria-label="Search learners"
            placeholder="Full email, full phone or learner ID"
            className="h-10 w-64 sm:w-80 rounded-xl border border-white/[0.09] bg-[#111827] px-3 text-xs text-slate-200 outline-none focus:border-[#FF7A36]"
          />
          <select
            value={mediumFilter}
            onChange={(e) => { setPage(0); setMediumFilter(e.target.value); }}
            className="h-10 rounded-xl border border-white/[0.09] bg-[#111827] px-3 text-xs text-slate-300 outline-none focus:border-[#FF7A36]"
          >
            <option value="all">All Mediums</option>
            <option value="nctb_bangla">Bangla Medium</option>
            <option value="nctb_english_version">English Version</option>
            <option value="cambridge">Cambridge</option>
            <option value="edexcel">Edexcel</option>
            <option value="ib">IB</option>
            <option value="other">Other</option>
          </select>
        </div>
      </div>

      {searchIncomplete && (
        <p role="status" className="text-xs text-amber-100">
          Type the full email, phone number or learner ID. Names can’t be searched, to protect learners. The list below is not filtered by this text.
        </p>
      )}

      {error && (
        <div role="alert" className="rounded-xl border border-rose-400/30 bg-rose-400/[0.08] p-4 text-xs text-rose-200">
          {error}
        </div>
      )}

      {/* Learners Table */}
      <div className="overflow-x-auto rounded-2xl border border-white/[0.08] bg-[#1F2937]">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-white/[0.06] bg-white/[0.02] text-[10px] font-bold uppercase tracking-wider text-slate-400">
            <tr>
              <th className="px-5 py-3.5">Learner Profile</th>
              <th className="px-5 py-3.5">Medium & Institution</th>
              <th className="px-5 py-3.5">Target Universities</th>
              <th className="px-5 py-3.5">Performance & Submissions</th>
              <th className="px-5 py-3.5 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/[0.04]">
            {isLoading ? (
              <tr><td colSpan={5} className="py-10 text-center text-slate-400">Loading candidates...</td></tr>
            ) : learners.length === 0 ? (
              <tr><td colSpan={5} className="py-10 text-center text-slate-400">{emptyMessage(listState, 'learners', 'No candidates match your search.')}</td></tr>
            ) : (
              learners.map((learner) => {
                const targetList = Array.isArray(learner.targetUniversities) ? learner.targetUniversities : [];
                return (
                  <tr key={learner.id} className="hover:bg-white/[0.02] transition-colors">
                    <td className="px-5 py-4">
                      <div className="font-bold text-white text-sm">{learner.fullName || 'Candidate'}</div>
                      {learner.status === 'suspended' && <span className="mt-1 inline-block rounded-md bg-rose-400/15 px-2 py-0.5 text-[10px] font-bold text-rose-200">Blocked</span>}
                      <div className="text-[11px] text-slate-400 mt-0.5">{learner.email || learner.phone || '—'}</div>
                      <div className="font-mono text-[10px] text-slate-400 mt-0.5">ID: {learner.id.slice(0, 8)}...</div>
                    </td>
                    <td className="px-5 py-4">
                      <div className="font-semibold text-slate-200">{learner.institutionName || 'College not selected'}</div>
                      <div className="text-[11px] text-slate-400 mt-0.5">
                        {learner.medium ? learner.medium.replace(/_/g, ' ') : 'Bangla Medium'} · {learner.academicBatch || 'HSC'}
                      </div>
                    </td>
                    <td className="px-5 py-4">
                      {targetList.length > 0 ? (
                        <div className="flex flex-wrap gap-1">
                          {targetList.map((targetUni: string, idx: number) => (
                            <span key={idx} className="rounded-md bg-[#FF7A36]/15 px-2 py-0.5 text-[10px] font-bold text-[#FF7A36]">
                              {targetUni}
                            </span>
                          ))}
                        </div>
                      ) : (
                        <span className="text-[11px] text-slate-400">None selected</span>
                      )}
                    </td>
                    <td className="px-5 py-4">
                      {learner.submissionCount == null && learner.topicsTracked == null && learner.totalXp == null ? (
                        <span className="text-[11px] text-slate-400">Open history to view</span>
                      ) : (
                        <div className="flex items-center gap-3">
                          <div>
                            <div className="font-bold text-[#FF7A36] text-xs">{learner.submissionCount ?? '—'}</div>
                            <div className="text-[10px] text-slate-400">Exam Attempts</div>
                          </div>
                          <div>
                            <div className="font-bold text-slate-200 text-xs">{learner.topicsTracked ?? '—'}</div>
                            <div className="text-[10px] text-slate-400">Topics Mastered</div>
                          </div>
                          <div>
                            <div className="font-bold text-amber-300 text-xs">{learner.totalXp ?? '—'}</div>
                            <div className="text-[10px] text-slate-400">Total XP</div>
                          </div>
                        </div>
                      )}
                    </td>
                    <td className="px-5 py-4 text-right">
                      <button
                        onClick={() => openLearnerHistory(learner.id)}
                        className="min-h-11 rounded-xl border border-[#FF7A36]/30 bg-[#FF7A36]/10 px-3 py-1.5 text-xs font-bold text-[#FF7A36] hover:bg-[#FF7A36]/20 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]"
                      >
                        Whole History →
                      </button>
                      <button
                        onClick={() => setBlockTarget(learner)}
                        className="ml-2 min-h-11 rounded-xl border border-white/[0.12] px-3 py-1.5 text-xs font-bold text-slate-200 hover:bg-white/[0.05] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]"
                      >
                        {learner.status === 'suspended' ? 'Unblock' : 'Block'}
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination Bar */}
      {totalLearners > 30 && (
        <div className="flex items-center justify-between text-xs text-slate-400 pt-2">
          <span>Showing {shown(listState, `${page * 30 + 1}–${Math.min((page + 1) * 30, totalLearners)}`)} of {shown(listState, totalLearners.toLocaleString())} candidates</span>
          <div className="flex gap-2">
            <button
              disabled={page === 0}
              onClick={() => setPage((p) => Math.max(0, p - 1))}
              className="min-h-11 rounded-lg border border-white/[0.1] px-3 py-1.5 text-slate-300 hover:bg-white/[0.05] disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]"
            >
              Previous
            </button>
            <button
              disabled={(page + 1) * 30 >= totalLearners}
              onClick={() => setPage((p) => p + 1)}
              className="min-h-11 rounded-lg border border-white/[0.1] px-3 py-1.5 text-slate-300 hover:bg-white/[0.05] disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]"
            >
              Next
            </button>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* WHOLE HISTORY DRILLDOWN MODAL */}
      {/* ========================================================================= */}
      {blockTarget && (
        <BlockLearnerDialog
          learner={blockTarget}
          onClose={() => setBlockTarget(null)}
          onDone={() => { setBlockTarget(null); void loadLearners(); }}
        />
      )}

      {selectedLearnerId && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-3 backdrop-blur-md sm:p-6"
          onMouseDown={(e) => { if (e.target === e.currentTarget) setSelectedLearnerId(null); }}
        >
          <div className="my-auto w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden rounded-2xl border border-white/[0.1] bg-[#161F2E] shadow-2xl">
            {/* Modal Header */}
            <div className="flex items-center justify-between border-b border-white/[0.08] px-5 py-4 bg-[#1F2937]/50">
              <div>
                <div className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#FF7A36]">Learner Dossier & Complete History</div>
                <h3 className="text-base font-bold text-white mt-0.5">
                  {learnerHistory?.learner?.fullName || 'Candidate Record'}
                </h3>
                <p className="text-xs text-slate-400">
                  Joined: {formatDate(learnerHistory?.learner?.createdAt)} · Track: {learnerHistory?.learner?.track || 'General'}
                </p>
              </div>
              <button
                onClick={() => setSelectedLearnerId(null)}
                className="flex h-11 w-11 min-h-11 items-center justify-center rounded-lg text-slate-400 hover:bg-white/[0.08] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]"
              >
                ✕
              </button>
            </div>

            {/* Modal Subtabs */}
            <div className="flex border-b border-white/[0.07] px-5 bg-black/20 text-xs">
              <button
                onClick={() => setHistoryTab('exams')}
                className={`min-h-11 py-3 px-4 font-semibold border-b-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36] ${historyTab === 'exams' ? 'border-[#FF7A36] text-[#FF7A36]' : 'border-transparent text-slate-400 hover:text-white'}`}
              >
                Exam Submissions ({learnerHistory?.submissions?.length || 0})
              </button>
              <button
                onClick={() => setHistoryTab('practice')}
                className={`min-h-11 py-3 px-4 font-semibold border-b-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36] ${historyTab === 'practice' ? 'border-[#FF7A36] text-[#FF7A36]' : 'border-transparent text-slate-400 hover:text-white'}`}
              >
                Practice Progress ({learnerHistory?.practiceProgress?.length || 0})
              </button>
              <button
                onClick={() => setHistoryTab('behavior')}
                className={`min-h-11 py-3 px-4 font-semibold border-b-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36] ${historyTab === 'behavior' ? 'border-emerald-400 text-emerald-300' : 'border-transparent text-slate-400 hover:text-white'}`}
              >
                Behavior &amp; Timing ({learnerBehavior?.summary?.totalEvents ?? 0})
              </button>
              <button
                onClick={() => setHistoryTab('profile')}
                className={`min-h-11 py-3 px-4 font-semibold border-b-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36] ${historyTab === 'profile' ? 'border-[#FF7A36] text-[#FF7A36]' : 'border-transparent text-slate-400 hover:text-white'}`}
              >
                Academic & Contact Profile
              </button>
            </div>

            {/* Modal Body */}
            <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-4">
              {isHistoryLoading ? (
                <p className="py-12 text-center text-xs text-slate-400">Loading complete learner history...</p>
              ) : !learnerHistory ? (
                <p className="py-12 text-center text-xs text-slate-400">Unable to load details.</p>
              ) : (
                <>
                  {/* TAB 1: ALL EXAM SUBMISSIONS */}
                  {historyTab === 'exams' && (
                    <div className="space-y-3">
                      {learnerHistory.submissions?.length === 0 ? (
                        <p className="py-8 text-center text-xs text-slate-400">No exam attempts recorded yet.</p>
                      ) : (
                        learnerHistory.submissions.map((sub: any) => (
                          <div
                            key={sub.id}
                            className="rounded-xl border border-white/[0.06] bg-black/20 p-4 space-y-2"
                          >
                            <div className="flex flex-wrap items-start justify-between gap-2">
                              <div>
                                <h4 className="font-semibold text-xs text-white">{sub.examTitle || 'Exam'}</h4>
                                <div className="text-[11px] text-slate-400 mt-0.5">
                                  Track: {sub.examTrack || 'General'} · Submitted {formatDate(sub.submittedAt)}
                                </div>
                              </div>
                              <div className="flex items-center gap-2">
                                <span className={`rounded px-2 py-0.5 text-[10px] font-bold ${sub.isPractice ? 'bg-amber-400/15 text-amber-300' : 'bg-emerald-400/15 text-emerald-300'}`}>
                                  {sub.isPractice ? 'Practice Mode' : 'Live Official'}
                                </span>
                                <div className="rounded-lg bg-[#FF7A36]/15 px-3 py-1 text-xs font-bold text-[#FF7A36]">
                                  Score: {sub.score} / {sub.totalMarks || '—'}
                                </div>
                              </div>
                            </div>
                            <div className="flex flex-wrap gap-4 text-[11px] text-slate-300 border-t border-white/[0.04] pt-2">
                              <span>✓ Correct: <strong className="text-emerald-400">{sub.correctCount ?? 0}</strong></span>
                              <span>✗ Wrong: <strong className="text-rose-400">{sub.wrongCount ?? 0}</strong></span>
                              <span>— Unanswered: <strong>{sub.unansweredCount ?? 0}</strong></span>
                              <span>⏱ Time: <strong>{Math.round((sub.timeTakenSeconds || 0) / 60)} mins</strong></span>
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  )}

                  {/* TAB 2: PRACTICE PROGRESS */}
                  {historyTab === 'practice' && (
                    <div className="space-y-3">
                      {learnerHistory.practiceProgress?.length === 0 ? (
                        <p className="py-8 text-center text-xs text-slate-400">No practice drill records found.</p>
                      ) : (
                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                          {learnerHistory.practiceProgress.map((p: any, idx: number) => (
                            <div key={idx} className="rounded-xl border border-white/[0.06] bg-black/20 p-3">
                              <div className="flex items-start justify-between gap-2">
                                <div className="font-semibold text-xs text-slate-200">{p.topicName || 'Topic'}</div>
                                <span className="font-bold text-xs text-emerald-400">
                                  {Math.round(Number(p.accuracyRate || 0) * 100)}%
                                </span>
                              </div>
                              <div className="mt-1 text-[10px] text-slate-400">
                                Subject: {p.subjectName || 'General'} · {p.totalAttempts || 0} Attempts ({p.correctCount || 0} Correct)
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {/* TAB 3: ACADEMIC PROFILE */}
                  {historyTab === 'profile' && (
                    <div className="space-y-4 text-xs">
                      <div className="rounded-xl border border-white/[0.06] bg-black/20 p-4 space-y-3">
                        <h4 className="font-bold text-slate-200 uppercase tracking-wider text-[11px]">Personal & Contact Details</h4>
                        <div className="grid grid-cols-2 gap-3 text-slate-300">
                          <div>Name: <strong className="text-white">{learnerHistory.learner?.fullName}</strong></div>
                          <div>Email: <strong className="text-white">{learnerHistory.learner?.email || '—'}</strong></div>
                          <div>Phone: <strong className="text-white">{learnerHistory.learner?.phone || '—'}</strong></div>
                          <div>Medium: <strong className="text-white">{learnerHistory.learner?.medium || '—'}</strong></div>
                          <div>Batch: <strong className="text-white">{learnerHistory.learner?.academicBatch || '—'}</strong></div>
                          <div>Institution: <strong className="text-white">{learnerHistory.learner?.institutionName || '—'}</strong></div>
                        </div>
                      </div>

                      <div className="rounded-xl border border-white/[0.06] bg-black/20 p-4 space-y-3">
                        <h4 className="font-bold text-slate-200 uppercase tracking-wider text-[11px]">Academic Records (HSC / SSC / O-A Levels)</h4>
                        <div className="grid grid-cols-2 gap-3 text-slate-300">
                          <div>HSC Group: <strong className="text-white">{learnerHistory.learner?.hscGroup || '—'}</strong></div>
                          <div>HSC GPA: <strong className="text-white">{learnerHistory.learner?.hscGpa || '—'}</strong></div>
                          <div>SSC Group: <strong className="text-white">{learnerHistory.learner?.sscGroup || '—'}</strong></div>
                          <div>SSC GPA: <strong className="text-white">{learnerHistory.learner?.sscGpa || '—'}</strong></div>
                          <div>A-Level Board: <strong className="text-white">{learnerHistory.learner?.aLevelBoard || '—'}</strong></div>
                          <div>A-Level Grades: <strong className="text-white">{learnerHistory.learner?.aLevelGrades || '—'}</strong></div>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* TAB 4: BEHAVIOR, OPEN TIME & ANSWERING TIMELINE */}
                  {historyTab === 'behavior' && (
                    <div className="space-y-4 text-xs">
                      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                        <div className="rounded-xl border border-white/[0.08] bg-black/20 p-3">
                          <div className="text-[10px] uppercase tracking-wider text-slate-400">App Open Time</div>
                          <div className="mt-1 text-base font-bold text-emerald-300">
                            {formatDurationMs(learnerBehavior?.summary?.totalOpenMs)}
                          </div>
                          <div className="mt-0.5 text-[10px] text-slate-400">
                            {learnerBehavior?.summary?.totalSessions ?? 0} sessions
                          </div>
                        </div>
                        <div className="rounded-xl border border-white/[0.08] bg-black/20 p-3">
                          <div className="text-[10px] uppercase tracking-wider text-slate-400">Avg Answer Time</div>
                          <div className="mt-1 text-base font-bold text-white">
                            {learnerBehavior?.summary?.avgAnswerTimeMs != null
                              ? formatDurationMs(learnerBehavior.summary.avgAnswerTimeMs)
                              : '—'}
                          </div>
                          <div className="mt-0.5 text-[10px] text-slate-400">
                            {learnerBehavior?.summary?.totalAnswered ?? 0} answered
                          </div>
                        </div>
                        <div className="rounded-xl border border-white/[0.08] bg-black/20 p-3">
                          <div className="text-[10px] uppercase tracking-wider text-slate-400">Option Taps</div>
                          <div className="mt-1 text-base font-bold text-sky-300">
                            {learnerBehavior?.summary?.totalOptionTaps ?? 0}
                          </div>
                          <div className="mt-0.5 text-[10px] text-slate-400">
                            {learnerBehavior?.summary?.totalSkipped ?? 0} skipped
                          </div>
                        </div>
                        <div className="rounded-xl border border-white/[0.08] bg-black/20 p-3">
                          <div className="text-[10px] uppercase tracking-wider text-slate-400">Total Events</div>
                          <div className="mt-1 text-base font-bold text-[#FF7A36]">
                            {learnerBehavior?.summary?.totalEvents ?? 0}
                          </div>
                          <div className="mt-0.5 text-[10px] text-slate-400">
                            Last: {formatDate(learnerBehavior?.summary?.lastSeenAt)}
                          </div>
                        </div>
                      </div>

                      {Array.isArray(learnerBehavior?.screens) && learnerBehavior.screens.length > 0 && (
                        <div className="rounded-xl border border-white/[0.06] bg-black/20 p-4">
                          <h4 className="mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-300">
                            Time Spent by Screen
                          </h4>
                          <div className="grid gap-2 sm:grid-cols-2">
                            {learnerBehavior.screens.map((s: any) => (
                              <div
                                key={s.screenName}
                                className="flex items-center justify-between rounded-lg border border-white/[0.06] bg-[#111827] px-3 py-2"
                              >
                                <span className="truncate font-mono text-[11px] text-slate-200">{s.screenName}</span>
                                <span className="shrink-0 text-[11px] text-slate-400">
                                  {s.views} views · <strong className="text-emerald-300">{formatDurationMs(s.totalDurationMs)}</strong>
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      <div className="rounded-xl border border-white/[0.06] bg-black/20 p-4">
                        <h4 className="mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-300">
                          Chronological Interaction Timeline
                        </h4>
                        {Array.isArray(learnerBehavior?.events) && learnerBehavior.events.length > 0 ? (
                          <div className="max-h-72 space-y-1.5 overflow-y-auto pr-1">
                            {learnerBehavior.events.map((ev: any) => (
                              <div
                                key={ev.id}
                                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/[0.05] bg-[#111827] px-3 py-2"
                              >
                                <div className="flex items-center gap-2 min-w-0">
                                  <span className="rounded bg-[#FF7A36]/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#FF7A36]">
                                    {ev.event_name}
                                  </span>
                                  {ev.screen_name && (
                                    <span className="truncate text-[11px] text-slate-300">{ev.screen_name}</span>
                                  )}
                                  {ev.subject_code && (
                                    <span className="rounded bg-white/[0.06] px-1.5 py-0.5 text-[10px] text-slate-300">
                                      {ev.subject_code}
                                    </span>
                                  )}
                                </div>
                                <div className="flex items-center gap-3 text-[10px] text-slate-400">
                                  {ev.duration_ms != null && (
                                    <span className="font-mono font-semibold text-emerald-300">
                                      {formatDurationMs(ev.duration_ms)}
                                    </span>
                                  )}
                                  <span className="uppercase">{ev.platform}</span>
                                  <span>{ev.occurred_at ? new Date(ev.occurred_at).toLocaleString() : '—'}</span>
                                </div>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <p className="py-4 text-center text-slate-400">
                            No behavioral interaction events recorded yet for this learner. Events populate automatically as they open the app and answer questions.
                          </p>
                        )}
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>

            {/* Modal Footer */}
            <div className="border-t border-white/[0.08] px-5 py-3 bg-[#1F2937]/50 flex justify-end">
              <button
                onClick={() => setSelectedLearnerId(null)}
                className="h-11 min-h-11 rounded-xl border border-white/[0.1] px-4 text-xs font-semibold text-slate-300 hover:bg-white/[0.05] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
