'use client';

import { afterFailure, emptyMessage, shown, type LoadState } from '../lib/load-state';
import React, { useCallback, useEffect, useState } from 'react';
import { AdminApiClient } from '../lib/api-client';

const BENEFIT_FEATURES = [
  { id: 'ai_tutor', label: 'AI Tutor (200/day)' },
  { id: 'unlimited_mocks', label: 'Unlimited Mocks' },
  { id: 'omr_packs', label: 'OMR Packs' },
  { id: 'live_exams', label: 'Live Ranked Exams' },
  { id: 'mentor_access', label: 'Mentor Support' },
] as const;

function toLocalDateTime(iso?: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function defaultOffsetDateTime(offsetDays = 0): string {
  return toLocalDateTime(new Date(Date.now() + offsetDays * 86_400_000).toISOString());
}

export const CohortsPlansPanel: React.FC = () => {
  const [batches, setBatches] = useState<any[]>([]);
  const [plans, setPlans] = useState<any[]>([]);
  const [cohorts, setCohorts] = useState<any[]>([]);
  const [selectedCohort, setSelectedCohort] = useState('');
  const [members, setMembers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [batchState, setBatchState] = useState<LoadState>('loading');
  const [planState, setPlanState] = useState<LoadState>('loading');
  const [cohortState, setCohortState] = useState<LoadState>('loading');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [batchCode, setBatchCode] = useState('');
  const [batchName, setBatchName] = useState('');
  const [batchYear, setBatchYear] = useState('2027');
  const [batchKind, setBatchKind] = useState('hsc');

  const [planCode, setPlanCode] = useState('');
  const [planName, setPlanName] = useState('');
  const [planBatch, setPlanBatch] = useState('');
  const [planPriceBdt, setPlanPriceBdt] = useState('490');
  const [planPeriodDays, setPlanPeriodDays] = useState('30');
  const [planOpens, setPlanOpens] = useState('');
  const [planCloses, setPlanCloses] = useState('');
  const [planFeatures, setPlanFeatures] = useState<string[]>(['ai_tutor', 'unlimited_mocks']);
  const [planIsActive, setPlanIsActive] = useState(true);

  const [cohortCode, setCohortCode] = useState('');
  const [cohortName, setCohortName] = useState('');
  const [cohortBatch, setCohortBatch] = useState('');
  const [cohortPlan, setCohortPlan] = useState('');
  const [cohortRegOpens, setCohortRegOpens] = useState(() => defaultOffsetDateTime(0));
  const [cohortRegCloses, setCohortRegCloses] = useState(() => defaultOffsetDateTime(14));
  const [cohortStarts, setCohortStarts] = useState(() => defaultOffsetDateTime(0));
  const [cohortEnds, setCohortEnds] = useState(() => defaultOffsetDateTime(90));
  const [cohortMaxSeats, setCohortMaxSeats] = useState('');
  const [cohortFeatures, setCohortFeatures] = useState<string[]>(['ai_tutor', 'unlimited_mocks']);
  const [allowFreeSelfEnroll, setAllowFreeSelfEnroll] = useState(false);
  const [autoGrantOnPlan, setAutoGrantOnPlan] = useState(true);

  const [assignInputs, setAssignInputs] = useState('');
  const [assignHscBatch, setAssignHscBatch] = useState('');
  const [assignInstCode, setAssignInstCode] = useState('');
  const [assignNotes, setAssignNotes] = useState('');
  const [assignUseCustom, setAssignUseCustom] = useState(false);
  const [assignCustomFeatures, setAssignCustomFeatures] = useState<string[]>(['ai_tutor']);
  const [membersError, setMembersError] = useState<string | null>(null);

  const membersReqSeq = React.useRef(0);
  const loadAllSeq = React.useRef(0);

  const loadMembers = useCallback(async (code: string) => {
    const reqId = ++membersReqSeq.current;
    setMembers([]);
    setMembersError(null);
    if (!code) return;
    try {
      const list = await AdminApiClient.fetchCohortMembers(code);
      if (membersReqSeq.current !== reqId) return;
      setMembers(list);
    } catch (err) {
      if (membersReqSeq.current !== reqId) return;
      setMembers([]);
      setMembersError(err instanceof Error ? err.message : `Unable to load members for ${code}.`);
    }
  }, []);

  const loadAll = useCallback(async () => {
    const reqId = ++loadAllSeq.current;
    setLoading(true);
    setError(null);
    const [bRes, pRes, cRes] = await Promise.allSettled([
      AdminApiClient.fetchBatches(),
      AdminApiClient.fetchPlans(),
      AdminApiClient.fetchCohorts(),
    ]);
    if (loadAllSeq.current !== reqId) return;
    const failures: string[] = [];
    setBatchState(bRes.status === 'fulfilled' ? 'ready' : afterFailure);
    setPlanState(pRes.status === 'fulfilled' ? 'ready' : afterFailure);
    setCohortState(cRes.status === 'fulfilled' ? 'ready' : afterFailure);
    if (bRes.status === 'fulfilled') setBatches(bRes.value);
    else failures.push('batches');
    if (pRes.status === 'fulfilled') setPlans(pRes.value);
    else failures.push('plans');
    if (cRes.status === 'fulfilled') {
      setCohorts(cRes.value);
      setSelectedCohort((prev) => {
        const target = prev && cRes.value.some((c: any) => c.code === prev) ? prev : cRes.value[0]?.code ?? '';
        if (target) void loadMembers(target);
        else setMembers([]);
        return target;
      });
    } else failures.push('cohorts');
    if (failures.length) {
      setError(`Unable to load ${failures.join(', ')}.`);
    }
    setLoading(false);
  }, [loadMembers]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const toggleFeature = (list: string[], setList: (next: string[]) => void, id: string) => {
    setList(list.includes(id) ? list.filter((f) => f !== id) : [...list, id]);
  };

  const handleSaveBatch = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const code = batchCode.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '_');
      await AdminApiClient.upsertBatch(code, {
        name: batchName.trim(),
        targetYear: batchYear ? Number(batchYear) : null,
        kind: batchKind,
        isActive: true,
      });
      setBatchCode('');
      setBatchName('');
      setNotice(`Saved batch ${code}.`);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save batch.');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteBatch = async (batch: any) => {
    if (!window.confirm(`Remove batch "${batch.name}" (${batch.code})? Linked batches will be deactivated instead of deleted.`)) {
      return;
    }
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await AdminApiClient.deleteBatch(batch.code);
      setNotice(
        res.deactivated
          ? `Deactivated batch ${batch.code} (still linked to existing plans or cohorts).`
          : `Removed batch ${batch.code}.`,
      );
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to remove batch.');
    } finally {
      setBusy(false);
    }
  };

  const handleSavePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const code = planCode.trim().toLowerCase().replace(/[^a-z0-9_]/g, '_');
      await AdminApiClient.upsertPlan(code, {
        name: planName.trim(),
        batchCode: planBatch || null,
        pricePaisa: Math.max(0, Math.round(Number(planPriceBdt || 0) * 100)),
        periodDays: Math.max(1, Number(planPeriodDays || 30)),
        features: planFeatures,
        registrationOpensAt: planOpens ? new Date(planOpens).toISOString() : null,
        registrationClosesAt: planCloses ? new Date(planCloses).toISOString() : null,
        isActive: planIsActive,
      });
      setNotice(`Saved plan ${code}.`);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save plan.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveCohort = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const code = cohortCode.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '-');
      await AdminApiClient.upsertCohort(code, {
        name: cohortName.trim(),
        batchCode: cohortBatch || null,
        planCode: cohortPlan || null,
        features: cohortFeatures,
        registrationOpensAt: new Date(cohortRegOpens).toISOString(),
        registrationClosesAt: new Date(cohortRegCloses).toISOString(),
        startsAt: new Date(cohortStarts).toISOString(),
        endsAt: new Date(cohortEnds).toISOString(),
        maxSeats: cohortMaxSeats ? Number(cohortMaxSeats) : null,
        allowFreeSelfEnroll,
        autoGrantOnPlan,
        isActive: true,
      });
      setNotice(`Saved cohort ${code}.`);
      await loadAll();
      setSelectedCohort(code);
      await loadMembers(code);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save cohort.');
    } finally {
      setBusy(false);
    }
  };

  const handleAssignUsers = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCohort) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const tokens = assignInputs
        .split(/[\s,;]+/)
        .map((s) => s.trim())
        .filter(Boolean);
      const uuidRe = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
      const directUuids = tokens.filter((t) => uuidRe.test(t));
      const emails = tokens.filter((t) => t.includes('@'));

      let resolvedIds = [...directUuids];
      let unmatched: string[] = [];
      if (emails.length > 0 || assignHscBatch.trim() || assignInstCode.trim()) {
        const res = await AdminApiClient.resolveLearners({
          ...(emails.length ? { emails } : {}),
          ...(assignHscBatch.trim() ? { hscBatch: Number(assignHscBatch.trim()) } : {}),
          ...(assignInstCode.trim() ? { institutionCode: assignInstCode.trim().toUpperCase() } : {}),
        });
        resolvedIds = [...new Set([...resolvedIds, ...res.userIds])];
        unmatched = res.unmatchedEmails || [];
      }

      if (resolvedIds.length === 0) {
        throw new Error(
          unmatched.length
            ? `No matching active accounts found for: ${unmatched.join(', ')}`
            : 'Enter learner emails, UUIDs, an HSC batch year, or a target university code.',
        );
      }

      const assigned = await AdminApiClient.assignCohortMembers(selectedCohort, {
        userIds: resolvedIds,
        customFeatures: assignUseCustom ? assignCustomFeatures : null,
        notes: assignNotes.trim() || undefined,
      });
      setAssignInputs('');
      setNotice(
        `Assigned ${assigned.assigned} learner(s) to ${selectedCohort} with benefits unlocked.` +
          (unmatched.length ? ` Unmatched: ${unmatched.join(', ')}` : ''),
      );
      await loadMembers(selectedCohort);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to assign users.');
    } finally {
      setBusy(false);
    }
  };

  const handleRevoke = async (cohortCode: string, userId: string) => {
    if (!cohortCode) return;
    setBusy(true);
    setError(null);
    try {
      await AdminApiClient.revokeCohortMember(cohortCode, userId);
      setNotice(`Revoked benefits for ${userId.slice(0, 8)}…`);
      await loadMembers(cohortCode);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to revoke member.');
    } finally {
      setBusy(false);
    }
  };

  const activeCohortObj = cohorts.find((c: any) => c.code === selectedCohort) ?? null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-slate-300">
          Configure student batches, plan registration windows, cohorts with deadlines, and place learners directly into benefits.
        </p>
        <button
          type="button"
          disabled={loading}
          onClick={() => void loadAll()}
          className="min-h-11 rounded-xl border border-white/[0.12] bg-[#1F2937] px-4 text-xs font-semibold text-white hover:border-[#FF7A36]/50 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]"
        >
          {loading ? 'Refreshing…' : 'Reload Cohorts & Plans'}
        </button>
      </div>

      {error && (
        <div role="alert" className="rounded-xl border border-rose-400/25 bg-rose-400/10 p-3.5 text-xs text-rose-200">
          {error}
        </div>
      )}
      {notice && (
        <div role="status" className="rounded-xl border border-emerald-400/25 bg-emerald-400/10 p-3.5 text-xs text-emerald-200">
          {notice}
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-2">
        <section className="space-y-4 rounded-2xl border border-white/[0.08] bg-[#1F2937] p-5">
          <h3 className="text-sm font-semibold text-white">Batches ({shown(batchState, batches.length)})</h3>
          <div className="flex flex-wrap gap-2">
            {batches.map((b) => (
              <div
                key={b.code}
                className={`flex items-center justify-between gap-2.5 rounded-xl border px-3 py-2 text-xs ${
                  b.is_active === false
                    ? 'border-white/[0.05] bg-[#111827]/50 opacity-65'
                    : 'border-white/[0.08] bg-[#111827]'
                }`}
              >
                <div>
                  <div className="font-semibold text-white">
                    {b.name} <span className="font-mono text-[10px] text-[#FF7A36]">({b.code})</span>
                    {b.kind && (
                      <span className="ml-1.5 rounded bg-white/[0.08] px-1.5 py-0.5 text-[10px] uppercase text-slate-300">
                        {String(b.kind).replace('_', ' ')}
                      </span>
                    )}
                    {b.is_active === false && (
                      <span className="ml-1.5 rounded bg-rose-500/20 px-1.5 py-0.5 text-[10px] text-rose-300">
                        Inactive
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-slate-400">
                    {b.cohort_count ?? 0} cohorts · {b.active_learners ?? 0} enrolled
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      setBatchCode(b.code);
                      setBatchName(b.name);
                      setBatchYear(b.target_year ? String(b.target_year) : '');
                      setBatchKind(b.kind || 'hsc');
                    }}
                    className="rounded-lg border border-white/[0.12] px-2 py-1 text-[11px] font-semibold text-slate-200 hover:border-[#FF7A36]/50 disabled:opacity-50"
                  >
                    {b.is_active === false ? 'Restore' : 'Edit'}
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleDeleteBatch(b)}
                    className="rounded-lg border border-rose-400/25 bg-rose-500/10 px-2 py-1 text-[11px] font-semibold text-rose-200 hover:bg-rose-500/20 disabled:opacity-50"
                  >
                    Remove
                  </button>
                </div>
              </div>
            ))}
          </div>
          <form onSubmit={handleSaveBatch} className="grid gap-2.5 border-t border-white/[0.06] pt-3 sm:grid-cols-2">
            <input
              required
              value={batchCode}
              onChange={(e) => setBatchCode(e.target.value.toUpperCase())}
              placeholder="Code (SSC_2027 / HSC_2028)"
              className="h-10 rounded-xl border border-white/[0.1] bg-[#111827] px-3 font-mono text-xs text-white"
            />
            <input
              required
              value={batchName}
              onChange={(e) => setBatchName(e.target.value)}
              placeholder="SSC 2027 / HSC 2028"
              className="h-10 rounded-xl border border-white/[0.1] bg-[#111827] px-3 text-xs text-white"
            />
            <input
              type="number"
              min={2020}
              max={2040}
              value={batchYear}
              onChange={(e) => setBatchYear(e.target.value)}
              placeholder="Year"
              className="h-10 rounded-xl border border-white/[0.1] bg-[#111827] px-3 text-xs text-white"
            />
            <select
              value={batchKind}
              onChange={(e) => setBatchKind(e.target.value)}
              className="h-10 rounded-xl border border-white/[0.1] bg-[#111827] px-3 text-xs text-white"
            >
              <option value="ssc">SSC</option>
              <option value="hsc">HSC</option>
              <option value="admission">Admission</option>
              <option value="private_university">Private University</option>
              <option value="custom">Custom</option>
            </select>
            <button
              type="submit"
              disabled={busy}
              className="min-h-11 sm:col-span-2 rounded-xl bg-[#FF7A36] px-4 text-xs font-bold text-white hover:bg-[#e66c2d] disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]"
            >
              Save Batch
            </button>
          </form>
        </section>

        <section className="space-y-4 rounded-2xl border border-white/[0.08] bg-[#1F2937] p-5">
          <h3 className="text-sm font-semibold text-white">Plans &amp; Registration Windows ({shown(planState, plans.length)})</h3>
          <div className="max-h-44 space-y-2 overflow-y-auto pr-1">
            {plans.map((p) => (
              <div key={p.code} className="flex items-center justify-between gap-2 rounded-xl border border-white/[0.08] bg-[#111827] px-3 py-2 text-xs">
                <div className="min-w-0">
                  <div className="truncate font-semibold text-white">
                    {p.name} · ৳{(Number(p.price_paisa) / 100).toFixed(Number(p.price_paisa) % 100 === 0 ? 0 : 2)} / {p.period_days}d
                  </div>
                  <div className="truncate text-[11px] text-slate-400">
                    {(p.features || []).join(', ')}{' '}
                    {p.registration_status && p.registration_status !== 'always_open' ? `· Reg: ${p.registration_status}` : ''}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setPlanCode(p.code);
                    setPlanName(p.name);
                    setPlanBatch(p.batch_code || '');
                    setPlanPriceBdt(String(Number(p.price_paisa) / 100));
                    setPlanPeriodDays(String(p.period_days));
                    setPlanFeatures(p.features || []);
                    setPlanOpens(toLocalDateTime(p.registration_opens_at));
                    setPlanCloses(toLocalDateTime(p.registration_closes_at));
                    setPlanIsActive(p.is_active !== false);
                  }}
                  className="min-h-11 shrink-0 rounded-xl border border-white/[0.12] px-3 text-xs font-semibold text-slate-200 hover:border-[#FF7A36]/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]"
                >
                  Edit
                </button>
              </div>
            ))}
          </div>
          <form onSubmit={handleSavePlan} className="space-y-2.5 border-t border-white/[0.06] pt-3">
            <div className="grid grid-cols-2 gap-2">
              <input
                required
                value={planCode}
                onChange={(e) => setPlanCode(e.target.value.toLowerCase())}
                placeholder="eng_sprint_27"
                className="h-10 rounded-xl border border-white/[0.1] bg-[#111827] px-3 font-mono text-xs text-white"
              />
              <input
                required
                value={planName}
                onChange={(e) => setPlanName(e.target.value)}
                placeholder="Engineering Sprint 2027"
                className="h-10 rounded-xl border border-white/[0.1] bg-[#111827] px-3 text-xs text-white"
              />
            </div>
            <div className="grid grid-cols-3 gap-2">
              <input
                type="number"
                step="0.01"
                min={0}
                value={planPriceBdt}
                onChange={(e) => setPlanPriceBdt(e.target.value)}
                placeholder="BDT"
                className="h-10 rounded-xl border border-white/[0.1] bg-[#111827] px-3 text-xs text-white"
              />
              <input
                type="number"
                min={1}
                value={planPeriodDays}
                onChange={(e) => setPlanPeriodDays(e.target.value)}
                placeholder="Days"
                className="h-10 rounded-xl border border-white/[0.1] bg-[#111827] px-3 text-xs text-white"
              />
              <select
                value={planBatch}
                onChange={(e) => setPlanBatch(e.target.value)}
                className="h-10 rounded-xl border border-white/[0.1] bg-[#111827] px-2 text-xs text-white"
              >
                <option value="">All Batches</option>
                {batches.map((b) => (
                  <option key={b.code} value={b.code}>
                    {b.code}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <label className="text-[11px] text-slate-300">
                Opens (optional)
                <input
                  type="datetime-local"
                  value={planOpens}
                  onChange={(e) => setPlanOpens(e.target.value)}
                  className="mt-1 h-10 w-full rounded-xl border border-white/[0.1] bg-[#111827] px-2 text-xs text-white"
                />
              </label>
              <label className="text-[11px] text-slate-300">
                Deadline (optional)
                <input
                  type="datetime-local"
                  value={planCloses}
                  onChange={(e) => setPlanCloses(e.target.value)}
                  className="mt-1 h-10 w-full rounded-xl border border-white/[0.1] bg-[#111827] px-2 text-xs text-white"
                />
              </label>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {BENEFIT_FEATURES.map((f) => {
                const on = planFeatures.includes(f.id);
                return (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => toggleFeature(planFeatures, setPlanFeatures, f.id)}
                    className={`min-h-11 rounded-xl border px-3 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36] ${
                      on ? 'border-[#FF7A36] bg-[#FF7A36]/20 text-white' : 'border-white/[0.1] bg-[#111827] text-slate-300'
                    }`}
                  >
                    {f.label}
                  </button>
                );
              })}
            </div>
            <label className="flex items-center gap-2 text-xs text-slate-200">
              <input
                type="checkbox"
                checked={planIsActive}
                onChange={(e) => setPlanIsActive(e.target.checked)}
              />
              Plan active for learners
            </label>
            <button
              type="submit"
              disabled={busy}
              className="min-h-11 w-full rounded-xl bg-[#FF7A36] px-4 text-xs font-bold text-white hover:bg-[#e66c2d] disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]"
            >
              Save Plan
            </button>
          </form>
        </section>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <form onSubmit={handleSaveCohort} className="space-y-3 rounded-2xl border border-white/[0.08] bg-[#1F2937] p-5">
          <h3 className="text-sm font-semibold text-white">Create / Update Cohort Window</h3>
          <div className="grid grid-cols-2 gap-2">
            <input
              required
              value={cohortCode}
              onChange={(e) => setCohortCode(e.target.value.toLowerCase())}
              placeholder="eng-2027-alpha"
              className="h-10 rounded-xl border border-white/[0.1] bg-[#111827] px-3 font-mono text-xs text-white"
            />
            <input
              required
              value={cohortName}
              onChange={(e) => setCohortName(e.target.value)}
              placeholder="ENG 2027 Alpha Cohort"
              className="h-10 rounded-xl border border-white/[0.1] bg-[#111827] px-3 text-xs text-white"
            />
          </div>
          <div className="grid grid-cols-3 gap-2">
            <select
              value={cohortBatch}
              onChange={(e) => setCohortBatch(e.target.value)}
              className="h-10 rounded-xl border border-white/[0.1] bg-[#111827] px-2 text-xs text-white"
            >
              <option value="">No batch</option>
              {batches.map((b) => (
                <option key={b.code} value={b.code}>
                  {b.code}
                </option>
              ))}
            </select>
            <select
              value={cohortPlan}
              onChange={(e) => setCohortPlan(e.target.value)}
              className="h-10 rounded-xl border border-white/[0.1] bg-[#111827] px-2 text-xs text-white"
            >
              <option value="">No plan</option>
              {plans.map((p) => (
                <option key={p.code} value={p.code}>
                  {p.name}
                </option>
              ))}
            </select>
            <input
              type="number"
              min={1}
              value={cohortMaxSeats}
              onChange={(e) => setCohortMaxSeats(e.target.value)}
              placeholder="Max seats"
              className="h-10 rounded-xl border border-white/[0.1] bg-[#111827] px-3 text-xs text-white"
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <label className="text-[11px] text-slate-300">
              Registration Opens *
              <input
                type="datetime-local"
                required
                value={cohortRegOpens}
                onChange={(e) => setCohortRegOpens(e.target.value)}
                className="mt-1 h-10 w-full rounded-xl border border-white/[0.1] bg-[#111827] px-2 text-xs text-white"
              />
            </label>
            <label className="text-[11px] text-slate-300">
              Registration Deadline *
              <input
                type="datetime-local"
                required
                value={cohortRegCloses}
                onChange={(e) => setCohortRegCloses(e.target.value)}
                className="mt-1 h-10 w-full rounded-xl border border-white/[0.1] bg-[#111827] px-2 text-xs text-white"
              />
            </label>
            <label className="text-[11px] text-slate-300">
              Benefits Start *
              <input
                type="datetime-local"
                required
                value={cohortStarts}
                onChange={(e) => setCohortStarts(e.target.value)}
                className="mt-1 h-10 w-full rounded-xl border border-white/[0.1] bg-[#111827] px-2 text-xs text-white"
              />
            </label>
            <label className="text-[11px] text-slate-300">
              Benefits End *
              <input
                type="datetime-local"
                required
                value={cohortEnds}
                onChange={(e) => setCohortEnds(e.target.value)}
                className="mt-1 h-10 w-full rounded-xl border border-white/[0.1] bg-[#111827] px-2 text-xs text-white"
              />
            </label>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {BENEFIT_FEATURES.map((f) => {
              const on = cohortFeatures.includes(f.id);
              return (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => toggleFeature(cohortFeatures, setCohortFeatures, f.id)}
                  className={`min-h-11 rounded-xl border px-3 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36] ${
                    on ? 'border-emerald-400 bg-emerald-500/20 text-emerald-100' : 'border-white/[0.1] bg-[#111827] text-slate-300'
                  }`}
                >
                  {f.label}
                </button>
              );
            })}
          </div>
          <div className="flex flex-wrap gap-4 text-xs text-slate-200">
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={allowFreeSelfEnroll}
                onChange={(e) => setAllowFreeSelfEnroll(e.target.checked)}
              />
              Allow open self-registration
            </label>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={autoGrantOnPlan} onChange={(e) => setAutoGrantOnPlan(e.target.checked)} />
              Auto-enroll on linked plan checkout
            </label>
          </div>
          <button
            type="submit"
            disabled={busy}
            className="min-h-11 w-full rounded-xl bg-[#FF7A36] px-4 text-xs font-bold text-white hover:bg-[#e66c2d] disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]"
          >
            Save Cohort &amp; Registration Window
          </button>
        </form>

        <section className="space-y-4 rounded-2xl border border-white/[0.08] bg-[#1F2937] p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-white">Put Users Into Cohort Benefits</h3>
            <select
              value={selectedCohort}
              onChange={(e) => {
                setSelectedCohort(e.target.value);
                void loadMembers(e.target.value);
              }}
              className="h-10 rounded-xl border border-white/[0.1] bg-[#111827] px-3 text-xs text-white"
            >
              {cohorts.length === 0 && <option value="">{emptyMessage(cohortState, 'cohorts', 'No cohorts yet')}</option>}
              {cohorts.map((c: any) => (
                <option key={c.code} value={c.code}>
                  {c.name} ({c.registration_status} · {c.active_members})
                </option>
              ))}
            </select>
          </div>

          {activeCohortObj && (
            <div className="rounded-xl border border-white/[0.06] bg-[#111827] p-3 text-xs space-y-1">
              <div className="font-semibold text-white">
                {activeCohortObj.name} · <span className="text-[#FF7A36]">{activeCohortObj.registration_status}</span>
              </div>
              <div className="text-[11px] text-slate-300">
                Benefits: {(activeCohortObj.effective_features || []).join(', ') || 'none'}
              </div>
            </div>
          )}

          <form onSubmit={handleAssignUsers} className="space-y-2.5">
            <textarea
              rows={2}
              value={assignInputs}
              onChange={(e) => setAssignInputs(e.target.value)}
              placeholder="Paste learner emails or UUIDs..."
              className="w-full rounded-xl border border-white/[0.1] bg-[#111827] p-3 text-xs text-white"
            />
            <div className="grid grid-cols-3 gap-2">
              <input
                value={assignHscBatch}
                onChange={(e) => setAssignHscBatch(e.target.value)}
                placeholder="HSC Batch (2027)"
                className="h-10 rounded-xl border border-white/[0.1] bg-[#111827] px-3 text-xs text-white"
              />
              <input
                value={assignInstCode}
                onChange={(e) => setAssignInstCode(e.target.value.toUpperCase())}
                placeholder="Target Uni (NSU)"
                className="h-10 rounded-xl border border-white/[0.1] bg-[#111827] px-3 font-mono text-xs uppercase text-white"
              />
              <input
                value={assignNotes}
                onChange={(e) => setAssignNotes(e.target.value)}
                placeholder="Benefit note"
                className="h-10 rounded-xl border border-white/[0.1] bg-[#111827] px-3 text-xs text-white"
              />
            </div>

            <label className="flex items-center gap-2 text-xs text-slate-200">
              <input
                type="checkbox"
                checked={assignUseCustom}
                onChange={(e) => setAssignUseCustom(e.target.checked)}
              />
              Override benefits for these users
            </label>
            {assignUseCustom && (
              <div className="flex flex-wrap gap-1.5">
                {BENEFIT_FEATURES.map((f) => {
                  const on = assignCustomFeatures.includes(f.id);
                  return (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => toggleFeature(assignCustomFeatures, setAssignCustomFeatures, f.id)}
                      className={`min-h-11 rounded-xl border px-3 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36] ${
                        on ? 'border-[#FF7A36] bg-[#FF7A36]/20 text-white' : 'border-white/[0.1] bg-[#111827] text-slate-300'
                      }`}
                    >
                      {f.label}
                    </button>
                  );
                })}
              </div>
            )}

            <button
              type="submit"
              disabled={busy || !selectedCohort}
              className="min-h-11 w-full rounded-xl bg-emerald-600 px-4 text-xs font-bold text-white hover:bg-emerald-500 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
            >
              Put Users Into Cohort &amp; Unlock Benefits
            </button>
          </form>

          <div className="max-h-52 divide-y divide-white/[0.06] overflow-y-auto border-t border-white/[0.06] pt-2">
            {membersError && (
              <p role="alert" className="py-3 text-center text-xs text-rose-200">{membersError}</p>
            )}
            {!membersError && (selectedCohort || cohortState === 'ready') && members.length === 0 && (
              <p className="py-4 text-center text-xs text-slate-400">No members in this cohort yet.</p>
            )}
            {members.map((m) => (
              <div key={m.id} className="flex items-center justify-between gap-2 py-2 text-xs">
                <div className="min-w-0">
                  <div className="truncate font-mono text-[11px] font-semibold text-white">{m.user_id}</div>
                  <div className="text-[11px] text-slate-300">
                    {m.status} · {m.source} · ends {new Date(m.benefit_ends_at).toLocaleDateString()}
                  </div>
                </div>
                {m.status === 'active' && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleRevoke(m.cohort_code || selectedCohort, m.user_id)}
                    className="min-h-11 rounded-xl border border-rose-400/30 bg-rose-500/10 px-3 text-xs font-semibold text-rose-200 hover:bg-rose-500/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400"
                  >
                    Revoke
                  </button>
                )}
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
};
