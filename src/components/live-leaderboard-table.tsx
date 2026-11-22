import React, { useState } from 'react';

interface LeaderboardEntry {
  rank: number;
  candidateName: string;
  score: number;
  institution?: string;
  timeTaken?: number;
}

interface LiveLeaderboardTableProps {
  entries: LeaderboardEntry[];
  summary?: { totalSubmissions: number; averageScore: number | null; medianScore: number | null; lowestScore: number | null; highestScore: number | null; averageTimeSeconds: number | null; scoreDistribution: Array<{ label: string; count: number }> };
  sessions?: { available: boolean; starts: number; completions: number; failures: number; completionRate: number | null };
  totalMarks?: number;
  examTitle?: string;
  updatedAt?: string;
  onExport: () => Promise<Blob>;
}

export const LiveLeaderboardTable: React.FC<LiveLeaderboardTableProps> = ({
  entries,
  summary,
  sessions,
  totalMarks = 0,
  examTitle = 'Exam results',
  updatedAt,
  onExport,
}) => {
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const exportCsv = async () => {
    setExporting(true);
    setExportError(null);
    try {
      const blob = await onExport();
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `${examTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'exam'}-results.csv`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (error) {
      setExportError(error instanceof Error ? error.message : 'Unable to export exam results');
    } finally { setExporting(false); }
  };

  const updated = updatedAt ? new Date(updatedAt) : null;
  const updatedText = updated && !Number.isNaN(updated.getTime())
    ? new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(updated)
    : null;

  return (
    <div className="overflow-hidden rounded-2xl border border-white/[0.08] bg-[#1F2937] shadow-xl">
      {sessions && (
        <section aria-label="Exam session operations" className="border-b border-white/[0.06] px-5 py-4 sm:px-6">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h3 className="text-xs font-semibold text-slate-200">Exam sessions · last 30 days</h3>
              <p className="mt-1 text-[10px] text-slate-400">Session counts, not unique learners. Session identifiers are not shown.</p>
            </div>
            <span className={`rounded-full px-2 py-1 text-[10px] font-semibold ${sessions.available ? 'bg-emerald-300/10 text-emerald-200' : 'bg-amber-300/10 text-amber-200'}`}>
              {sessions.available ? 'Operational' : 'Migration pending'}
            </span>
          </div>
          {sessions.available ? (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {[
                ['Started', sessions.starts.toLocaleString()],
                ['Completed', sessions.completions.toLocaleString()],
                ['Completion rate', sessions.completionRate == null ? '—' : `${sessions.completionRate}%`],
                ['Failed submissions', sessions.failures.toLocaleString()],
              ].map(([label, value]) => (
                <div key={label} className="rounded-xl border border-white/[0.06] bg-white/[0.02] px-3 py-3">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">{label}</div>
                  <div className="mt-1 text-base font-semibold text-slate-100">{value}</div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-amber-100">Session telemetry is not available until its database migration has been applied.</p>
          )}
        </section>
      )}

      {summary && (
        <div className="grid grid-cols-2 gap-px border-b border-white/[0.06] bg-white/[0.05] sm:grid-cols-4">
          {[
            ['Submissions', summary.totalSubmissions.toLocaleString()],
            ['Average score', summary.averageScore == null ? '—' : `${summary.averageScore.toFixed(2)} / ${totalMarks}`],
            ['Median score', summary.medianScore == null ? '—' : `${summary.medianScore.toFixed(2)} / ${totalMarks}`],
            ['Average time', summary.averageTimeSeconds == null ? '—' : `${Math.floor(summary.averageTimeSeconds / 60)}m ${Math.round(summary.averageTimeSeconds % 60)}s`],
          ].map(([label, value]) => (
            <div key={label} className="bg-[#1F2937] px-5 py-4">
              <div className="text-[10px] font-bold uppercase tracking-[0.12em] text-slate-400">{label}</div>
              <div className="mt-1 text-lg font-semibold text-slate-100">{value}</div>
            </div>
          ))}
        </div>
      )}

      {summary && (
        <div className="border-b border-white/[0.06] px-5 py-4 sm:px-6">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <div className="text-xs font-semibold text-slate-200">Score distribution</div>
              <div className="mt-1 text-[10px] text-slate-400">Submitted attempts grouped by percentage of total marks</div>
            </div>
            <div className="text-[10px] text-slate-400">
              Range {summary.lowestScore == null ? '—' : summary.lowestScore.toFixed(1)}–{summary.highestScore == null ? '—' : summary.highestScore.toFixed(1)}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {summary.scoreDistribution.map((bucket) => (
              <div key={bucket.label}>
                <div className="mb-1 flex justify-between text-[10px] text-slate-400">
                  <span>{bucket.label}</span>
                  <span>{bucket.count}</span>
                </div>
                <div className="h-1.5 overflow-hidden rounded-full bg-white/[0.05]">
                  <div className="h-full rounded-full bg-gradient-to-r from-[#FF7A36] to-[#FFD166]" style={{ width: `${summary.totalSubmissions ? bucket.count / summary.totalSubmissions * 100 : 0}%` }} />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="flex flex-col justify-between gap-4 border-b border-white/[0.06] px-5 py-5 sm:flex-row sm:items-center sm:px-6">
        <div>
          <h3 className="text-base font-semibold text-white">Merit list</h3>
          <p className="mt-1 text-xs leading-relaxed text-slate-400">Sorted by score, then completion time. {updatedText ? `Updated ${updatedText}.` : 'Current submitted results.'}</p>
        </div>
        <div className="flex flex-col items-end gap-1">
          <button onClick={() => void exportCsv()} disabled={!entries.length || exporting} className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-white/[0.09] bg-white/[0.025] px-3 text-xs font-semibold text-slate-300 transition-colors hover:bg-white/[0.06] hover:text-white disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]">
            <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M12 3v12m0 0 4-4m-4 4-4-4M4 17v3h16v-3" />
            </svg>
            {exporting ? 'Preparing export…' : 'Export up to 10,000'}
          </button>
          {exportError && <p role="alert" className="text-right text-[11px] text-rose-200">{exportError}</p>}
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[620px] text-left text-sm text-slate-300">
          <thead className="border-b border-white/[0.06] bg-white/[0.025] text-[10px] font-bold uppercase tracking-[0.14em] text-slate-400">
            <tr>
              <th scope="col" className="px-5 py-3.5">Rank</th>
              <th scope="col" className="px-5 py-3.5">Candidate</th>
              <th scope="col" className="px-5 py-3.5 text-right">Score</th>
              <th scope="col" className="px-5 py-3.5 text-right">Time</th>
              <th scope="col" className="px-5 py-3.5 text-right">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/[0.05]">
            {entries.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-5 py-14 text-center">
                  <div className="text-sm font-medium text-slate-300">No submissions yet</div>
                  <div className="mt-1 text-xs text-slate-400">Submitted attempts will appear here.</div>
                </td>
              </tr>
            ) : (
              entries.map((entry) => {
                const topThree = entry.rank <= 3;
                const time = typeof entry.timeTaken === 'number' && Number.isFinite(entry.timeTaken)
                  ? `${Math.floor(entry.timeTaken / 60)}m ${Math.round(entry.timeTaken % 60)}s`
                  : '—';
                return (
                  <tr key={`${entry.rank}-${entry.candidateName}`} className="transition-colors hover:bg-white/[0.025]">
                    <td className="px-5 py-3.5">
                      <span className={`inline-flex h-8 min-w-8 items-center justify-center rounded-lg px-2 font-mono text-xs font-bold ${topThree ? 'border border-[#FFD166]/30 bg-[#FFD166]/10 text-[#FFD166]' : 'bg-white/[0.04] text-slate-400'}`}>
                        #{entry.rank}
                      </span>
                    </td>
                    <td className="px-5 py-3.5">
                      <div className="font-medium text-slate-100">{entry.candidateName || 'Learner'}</div>
                      {entry.institution && <div className="mt-0.5 text-xs text-slate-400">{entry.institution}</div>}
                    </td>
                    <td className="px-5 py-3.5 text-right font-mono font-semibold text-slate-100">
                      {Number(entry.score).toFixed(2)} <span className="text-xs font-normal text-slate-400">/ {totalMarks}</span>
                    </td>
                    <td className="px-5 py-3.5 text-right font-mono text-xs text-slate-400">{time}</td>
                    <td className="px-5 py-3.5 text-right">
                      <span className="rounded-md border border-emerald-300/15 bg-emerald-300/[0.05] px-2 py-1 text-[10px] font-semibold text-emerald-200">
                        Submitted
                      </span>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};
