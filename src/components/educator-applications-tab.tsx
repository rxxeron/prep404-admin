'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { AdminApiClient } from '../lib/api-client';
import { ConsoleAvatar, ConsoleBadge, ConsoleButton, EmptyState, ErrorState, LoadingRows } from './console-ui';

export function EducatorApplicationsTab() {
  const [status, setStatus] = useState<'pending' | 'approved' | 'rejected' | 'suspended'>('pending');
  const [roleFilter, setRoleFilter] = useState<'all' | 'teacher' | 'mentor'>('all');
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  // a failed action is shown on its row; `error` is only for the list itself not loading
  const [rowError, setRowError] = useState<{ key: string; text: string } | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [reasonDrafts, setReasonDrafts] = useState<Record<string, string>>({});
  const [nameDrafts, setNameDrafts] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await AdminApiClient.fetchEducatorApplications(
        status,
        roleFilter === 'all' ? undefined : roleFilter,
      );
      setItems(list);
    } catch (err: any) {
      setError(err?.message || 'Unable to load educator applications');
    } finally {
      setLoading(false);
    }
  }, [status, roleFilter]);

  useEffect(() => {
    void load();
  }, [load]);

  const decide = async (item: any, nextStatus: 'approved' | 'rejected' | 'suspended') => {
    const key = `${item.user_id}:${item.role}`;
    const reason = (reasonDrafts[key] || '').trim();
    if (nextStatus !== 'approved' && !reason) {
      setRowError({ key, text: `Please enter a short reason before marking ${item.display_name} as ${nextStatus}.` });
      return;
    }
    setBusyKey(key);
    setRowError(null);
    setNotice(null);
    try {
      await AdminApiClient.decideEducatorApplication(item.user_id, item.role, nextStatus, reason || undefined);
      setNotice(`Marked ${item.display_name} (${item.role}) as ${nextStatus}.`);
      setReasonDrafts((prev) => ({ ...prev, [key]: '' }));
      await load();
    } catch (err: any) {
      setRowError({ key, text: err?.message || 'Unable to update educator application' });
    } finally {
      setBusyKey(null);
    }
  };

  const rename = async (item: any) => {
    const key = `${item.user_id}:${item.role}`;
    const name = (nameDrafts[key] ?? '').trim();
    if (name.length < 2) { setRowError({ key, text: 'A name needs at least 2 characters.' }); return; }
    setBusyKey(key); setRowError(null); setNotice(null);
    try {
      await AdminApiClient.renameEducator(item.user_id, item.role, name);
      setNotice(`Renamed ${item.display_name} to ${name}.`);
      // keep anything typed while the save was on its way
      setNameDrafts((prev) => {
        if ((prev[key] ?? '').trim() !== name) return prev;
        const next = { ...prev }; delete next[key]; return next;
      });
      await load();
    } catch (err: any) {
      setRowError({ key, text: err?.message || 'Unable to change the name' });
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.08] pb-4">
        <div>
          <h2 className="text-lg font-semibold tracking-tight text-white">Teacher &amp; Mentor Applications</h2>
          <p className="mt-1 text-xs text-slate-400">
            Approve, reject, or suspend educators applying for staff.prep404.app (Teachers) and mentor.prep404.app (Mentors).
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {(['pending', 'approved', 'rejected', 'suspended'] as const).map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setStatus(s)}
              className={`min-h-11 rounded-xl px-3.5 text-xs font-bold capitalize focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36] ${
                status === s ? 'bg-[#FF7A36] text-white' : 'border border-white/[0.12] bg-[#1F2937] text-slate-200'
              }`}
            >
              {s}
            </button>
          ))}
          <select
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value as 'all' | 'teacher' | 'mentor')}
            aria-label="Filter by educator role"
            className="h-11 rounded-xl border border-white/[0.12] bg-[#1F2937] px-3 text-xs text-white focus:border-[#FF7A36] focus:outline-none"
          >
            <option value="all">All roles</option>
            <option value="teacher">Teachers only</option>
            <option value="mentor">Mentors only</option>
          </select>
        </div>
      </div>

      {notice && (
        <div role="status" className="rounded-xl border border-emerald-400/25 bg-emerald-400/10 p-3.5 text-xs text-emerald-200">
          {notice}
        </div>
      )}

      {loading ? (
        <LoadingRows count={4} />
      ) : error ? (
        <ErrorState title="Applications didn't load" description={error} onRetry={() => void load()} />
      ) : items.length === 0 ? (
        <EmptyState
          title={`No ${status} applications`}
          description="New teacher and mentor applications appear here as soon as an educator submits their profile."
        />
      ) : (
        <div className="space-y-3">
          {items.map((item) => {
            const key = `${item.user_id}:${item.role}`;
            const busy = busyKey === key;
            return (
              <div key={key} className="space-y-3 rounded-2xl border border-white/[0.08] bg-[#1F2937] p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <ConsoleAvatar name={item.display_name || 'E'} tone={item.role === 'mentor' ? 'plum' : 'teal'} />
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-white">{item.display_name}</span>
                        <ConsoleBadge tone={item.role === 'mentor' ? 'plum' : 'teal'}>{item.role}</ConsoleBadge>
                        <ConsoleBadge tone={item.status === 'approved' ? 'success' : item.status === 'pending' ? 'warning' : 'error'}>
                          {item.status}
                        </ConsoleBadge>
                      </div>
                      <div className="mt-1 text-xs text-slate-400">
                        {item.institution || 'Independent'} · Languages: {(item.languages || []).join(', ') || 'bn'} · Applied{' '}
                        {item.applied_at ? new Date(item.applied_at).toLocaleDateString() : '—'}
                      </div>
                      {Array.isArray(item.subjects) && item.subjects.length > 0 && (
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {item.subjects.map((sub: string) => (
                            <ConsoleBadge key={sub} tone="neutral">{sub}</ConsoleBadge>
                          ))}
                        </div>
                      )}
                      {item.bio && <p className="mt-2 text-xs text-slate-300">{item.bio}</p>}
                      {item.decision_reason && (
                        <p className="mt-1.5 text-xs text-amber-200">Reason: {item.decision_reason}</p>
                      )}
                    </div>
                  </div>
                </div>

                {rowError?.key === key && (
                  <p role="alert" className="rounded-xl border border-rose-400/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">{rowError.text}</p>
                )}

                {(item.status === 'pending' || item.status === 'approved' || item.status === 'suspended') && (
                  <div className="flex flex-wrap items-end gap-2 border-t border-white/[0.06] pt-3">
                    <label className="min-w-[220px] flex-1 text-xs font-semibold text-slate-300">
                      {item.role === 'mentor' ? 'Mentor name' : 'Teacher name'}
                      <input
                        value={nameDrafts[key] ?? item.display_name ?? ''}
                        maxLength={80}
                        onChange={(e) => setNameDrafts((prev) => ({ ...prev, [key]: e.target.value }))}
                        className="mt-1 h-11 w-full rounded-xl border border-white/[0.1] bg-[#111827] px-3 text-xs text-white focus:border-[#FF7A36] focus:outline-none"
                      />
                      <span className="mt-1 block font-normal text-slate-400">
                        {item.role === 'mentor' ? 'Shown on the mentor site and here. Learners see replies as “Mentor”.' : 'Shown to their class.'}
                      </span>
                    </label>
                    <ConsoleButton
                      variant="secondary"
                      loading={busy}
                      disabled={(nameDrafts[key] ?? item.display_name ?? '').trim() === (item.display_name ?? '')}
                      onClick={() => void rename(item)}
                    >
                      Save name
                    </ConsoleButton>
                  </div>
                )}

                {(item.status === 'pending' || item.status === 'approved' || item.status === 'suspended') && (
                  <div className="flex flex-wrap items-center gap-2 border-t border-white/[0.06] pt-3">
                    <input
                      value={reasonDrafts[key] || ''}
                      onChange={(e) => setReasonDrafts((prev) => ({ ...prev, [key]: e.target.value }))}
                      placeholder="Decision note (required for reject / suspend)"
                      className="h-11 min-w-[220px] flex-1 rounded-xl border border-white/[0.1] bg-[#111827] px-3 text-xs text-white placeholder:text-slate-400 focus:border-[#FF7A36] focus:outline-none"
                    />
                    {(item.status === 'pending' || item.status === 'suspended') && (
                      <ConsoleButton variant="primary" loading={busy} onClick={() => void decide(item, 'approved')}>
                        Approve
                      </ConsoleButton>
                    )}
                    {item.status === 'pending' && (
                      <ConsoleButton variant="danger" loading={busy} onClick={() => void decide(item, 'rejected')}>
                        Reject
                      </ConsoleButton>
                    )}
                    {item.status === 'approved' && (
                      <ConsoleButton variant="danger" loading={busy} onClick={() => void decide(item, 'suspended')}>
                        Suspend
                      </ConsoleButton>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
