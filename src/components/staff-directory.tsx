'use client';

import { afterFailure, emptyMessage, shown, type LoadState } from '../lib/load-state';
import { FormEvent, useCallback, useEffect, useState } from 'react';
import { AdminApiClient } from '../lib/api-client';
import { defaultPortalAccessForRole, PORTAL_TAB_CATALOG } from '../lib/role-access';
import type { Portal, PortalAccess, PortalAccessChoice, StaffDirectoryEntry } from '../types/admin';

type EditDraft = {
  access: PortalAccessChoice;
  isActive: boolean;
};

const PORTAL_META: Array<{ id: Portal; label: string; host: string }> = [
  { id: 'admin', label: 'Admin Portal', host: 'admin.prep404.app' },
  { id: 'staff', label: 'Staff & Teacher Portal', host: 'staff.prep404.app' },
  { id: 'mentor', label: 'Mentor Portal', host: 'mentor.prep404.app' },
];

function hasAnyPortalTab(choice: PortalAccessChoice): boolean {
  if (choice === 'full') return true;
  return PORTAL_META.some(({ id }) => (choice[id]?.length ?? 0) > 0);
}

function cleanAccessPayload(choice: PortalAccessChoice): PortalAccessChoice {
  if (choice === 'full') return 'full';
  const out: PortalAccess = {};
  for (const { id } of PORTAL_META) {
    const list = choice[id];
    if (Array.isArray(list) && list.length > 0) {
      out[id] = [...new Set(list)];
    }
  }
  return out;
}

function initialDraftForMember(member: StaffDirectoryEntry): EditDraft {
  if (member.access != null) {
    return { access: member.access, isActive: member.isActive };
  }
  return {
    access: defaultPortalAccessForRole(member.role, member.permissions),
    isActive: member.isActive,
  };
}

function PortalAccessPicker({
  value,
  disabled,
  fullAdminTestId,
  onChange,
}: {
  value: PortalAccessChoice;
  disabled?: boolean;
  fullAdminTestId?: string;
  onChange: (next: PortalAccessChoice) => void;
}) {
  const isFull = value === 'full';
  const currentMap: PortalAccess = isFull ? {} : value;

  const toggleFull = (checked: boolean) => {
    if (checked) {
      onChange('full');
    } else {
      onChange({ admin: ['overview'] });
    }
  };

  const togglePortal = (portal: Portal, enabled: boolean) => {
    const next: PortalAccess = { ...currentMap };
    if (enabled) {
      next[portal] = PORTAL_TAB_CATALOG[portal].map((t) => t.id);
    } else {
      delete next[portal];
    }
    onChange(next);
  };

  const toggleTab = (portal: Portal, tabId: string) => {
    const existing = currentMap[portal] ?? [];
    const nextTabs = existing.includes(tabId)
      ? existing.filter((id) => id !== tabId)
      : [...existing, tabId];
    const next: PortalAccess = { ...currentMap };
    if (nextTabs.length > 0) next[portal] = nextTabs;
    else delete next[portal];
    onChange(next);
  };

  return (
    <div className="space-y-3 rounded-xl border border-white/[0.06] bg-[#111827]/70 p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className={`flex cursor-pointer items-center gap-2.5 text-xs font-semibold text-white ${disabled ? 'cursor-not-allowed opacity-60' : ''}`}>
          <input
            type="checkbox"
            data-testid={fullAdminTestId}
            checked={isFull}
            disabled={disabled}
            onChange={(e) => toggleFull(e.target.checked)}
            className="h-4 w-4 accent-[#FF7A36]"
          />
          <span>Full admin (Super Admin — all portals, all tabs, including Staff &amp; Roles)</span>
        </label>
        {!isFull && !hasAnyPortalTab(value) && (
          <span className="text-xs font-medium text-amber-200">Choose at least one tab in at least one portal.</span>
        )}
      </div>

      <div className="grid gap-3 lg:grid-cols-3">
        {PORTAL_META.map(({ id: portal, label, host }) => {
          const allTabs = PORTAL_TAB_CATALOG[portal];
          const selected = isFull ? allTabs.map((t) => t.id) : (currentMap[portal] ?? []);
          const portalEnabled = selected.length > 0;
          return (
            <div key={portal} className="rounded-xl border border-white/[0.07] bg-white/[0.02] p-3">
              <div className="mb-2.5 flex items-center justify-between gap-2 border-b border-white/[0.06] pb-2">
                <label className={`flex cursor-pointer items-center gap-2 text-xs font-semibold text-white ${disabled || isFull ? 'cursor-not-allowed opacity-60' : ''}`}>
                  <input
                    type="checkbox"
                    checked={portalEnabled}
                    disabled={disabled || isFull}
                    onChange={(e) => togglePortal(portal, e.target.checked)}
                    className="h-3.5 w-3.5 accent-[#FF7A36]"
                  />
                  <span>{label}</span>
                </label>
                <span className="font-mono text-[10px] text-slate-400">{host}</span>
              </div>
              <div className="grid max-h-56 grid-cols-1 gap-1.5 overflow-y-auto pr-1 sm:grid-cols-2 lg:grid-cols-1">
                {allTabs.map((tab) => {
                  const checked = isFull || selected.includes(tab.id);
                  return (
                    <label
                      key={tab.id}
                      className={`flex cursor-pointer items-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs transition ${
                        checked
                          ? 'border-[#FF7A36]/50 bg-[#FF7A36]/15 text-white'
                          : 'border-white/[0.06] bg-white/[0.01] text-slate-300 hover:border-white/[0.15]'
                      } ${disabled || isFull ? 'cursor-not-allowed opacity-60' : ''}`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        disabled={disabled || isFull}
                        onChange={() => toggleTab(portal, tab.id)}
                        className="h-3.5 w-3.5 accent-[#FF7A36]"
                      />
                      <span className="truncate font-medium">{tab.label}</span>
                    </label>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function StaffDirectory({ currentEmail }: { currentEmail: string }) {
  const [staff, setStaff] = useState<StaffDirectoryEntry[]>([]);
  const [drafts, setDrafts] = useState<Record<string, EditDraft>>({});
  const [loading, setLoading] = useState(true);
  const [listState, setListState] = useState<LoadState>('loading');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [email, setEmail] = useState('');
  const [addAccess, setAddAccess] = useState<PortalAccessChoice>({ staff: ['classes'] });
  const [resetConfirmId, setResetConfirmId] = useState<string | null>(null);

  const loadStaff = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await AdminApiClient.fetchStaffDirectory();
      setStaff(result);
      setListState('ready');
      setDrafts(Object.fromEntries(result.map((member) => [member.id, initialDraftForMember(member)])));
    } catch (loadError) {
      setListState(afterFailure);
      setError(loadError instanceof Error ? loadError.message : 'Unable to load the staff directory');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void loadStaff(); }, [loadStaff]);

  const addOrInvite = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!hasAnyPortalTab(addAccess)) {
      setError('Choose at least one tab in at least one portal, or enable Full admin.');
      return;
    }
    setBusyId('create');
    setError(null);
    setNotice(null);
    try {
      const cleaned = cleanAccessPayload(addAccess);
      const targetEmail = email.trim().toLowerCase();
      const result = await AdminApiClient.addOrInviteStaffMember({
        email: targetEmail,
        access: cleaned,
      });
      setEmail('');
      setAddAccess({ staff: ['classes'] });
      setNotice(
        result.invited
          ? `Invitation sent to ${targetEmail}. They will enter their chosen portals once they set a password.`
          : `Portal access granted to ${targetEmail}.`,
      );
      await loadStaff();
    } catch (createError) {
      setError(createError instanceof Error ? createError.message : 'Unable to add or invite this person');
    } finally {
      setBusyId(null);
    }
  };

  const saveStaff = async (member: StaffDirectoryEntry) => {
    const draft = drafts[member.id];
    if (!draft) return;
    if (draft.isActive && !hasAnyPortalTab(draft.access)) {
      setError('Choose at least one tab in at least one portal, or set status to Disabled.');
      return;
    }
    setBusyId(member.id);
    setError(null);
    setNotice(null);
    try {
      const accessToSend: PortalAccessChoice = hasAnyPortalTab(draft.access)
        ? cleanAccessPayload(draft.access)
        : initialDraftForMember(member).access;
      const result = await AdminApiClient.updateStaffAccess(member.id, {
        access: accessToSend,
        active: draft.isActive,
      });
      if (result.requiresReauthentication) {
        setNotice(`Access updated for ${member.email}; their existing sessions have been invalidated.`);
      } else {
        setNotice(`Updated ${member.email}.`);
      }
      await loadStaff();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Unable to update staff access');
    } finally {
      setBusyId(null);
    }
  };

  const resendInvite = async (member: StaffDirectoryEntry) => {
    setBusyId(member.id);
    setError(null);
    setNotice(null);
    try {
      const res = await AdminApiClient.resendStaffInvite(member.id);
      setNotice(
        res.sent
          ? `Invitation email sent again to ${member.email}.`
          : `${member.email} has already accepted their invitation and signed in.`,
      );
      await loadStaff();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to resend invitation');
    } finally {
      setBusyId(null);
    }
  };

  const cancelInvite = async (member: StaffDirectoryEntry) => {
    setBusyId(member.id);
    setError(null);
    setNotice(null);
    try {
      const existingChoice = initialDraftForMember(member).access;
      const safeChoice: PortalAccessChoice = hasAnyPortalTab(existingChoice) ? existingChoice : 'full';
      await AdminApiClient.updateStaffAccess(member.id, {
        access: safeChoice,
        active: false,
      });
      setNotice(`Invitation cancelled and access removed for ${member.email}.`);
      await loadStaff();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to cancel invitation');
    } finally {
      setBusyId(null);
    }
  };

  const resync = async (id: string, memberEmail: string) => {
    setBusyId(id);
    setError(null);
    setNotice(null);
    try {
      await AdminApiClient.resyncStaffAccess(id);
      setNotice(`Access resynced for ${memberEmail}. Ask them to sign out and sign in again; their current sign-in still carries the old access.`);
    } catch (syncError) {
      setError(syncError instanceof Error ? syncError.message : 'Unable to resync access');
    } finally {
      setBusyId(null);
    }
  };

  const sendPasswordReset = async (id: string, memberEmail: string) => {
    setBusyId(id);
    setError(null);
    setNotice(null);
    try {
      await AdminApiClient.resetStaffPassword(id);
      setResetConfirmId(null);
      setNotice(`Password reset link sent to ${memberEmail}.`);
    } catch (resetError) {
      setError(resetError instanceof Error ? resetError.message : 'Unable to send password reset email');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <section className="space-y-5 pb-20">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-white">Staff &amp; portal access</h2>
          <p className="mt-1 max-w-2xl text-sm leading-relaxed text-slate-400">
            Grant access to Admin, Staff, and Mentor portals by email. People without a Prep404 account receive an invitation email to set their password.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadStaff()}
          disabled={loading}
          className="min-h-11 rounded-lg border border-white/[0.09] px-3 text-sm font-semibold text-slate-200 hover:bg-white/[0.04] disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]"
        >
          {loading ? 'Refreshing…' : 'Refresh directory'}
        </button>
      </div>
      {error && <div role="alert" className="rounded-xl border border-rose-300/20 bg-rose-300/[0.06] p-4 text-sm text-rose-100">{error}</div>}
      {notice && <div role="status" className="rounded-xl border border-emerald-300/20 bg-emerald-300/[0.05] p-4 text-sm text-emerald-100">{notice}</div>}

      <form onSubmit={addOrInvite} className="space-y-4 rounded-2xl border border-white/[0.08] bg-[#1F2937] p-5">
        <div>
          <h3 className="text-sm font-semibold text-white">Add or invite a person</h3>
          <p className="mt-1 text-xs leading-relaxed text-slate-400">
            Enter their email and choose which portals and tabs they can use. Existing accounts get access immediately; new emails receive an invitation link.
          </p>
        </div>
        <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
          <label className="text-sm text-slate-300">
            Email address
            <input
              required
              type="email"
              maxLength={254}
              placeholder="person@prep404.app"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              className="mt-1 h-11 w-full rounded-lg border border-white/[0.09] bg-[#111827] px-3 text-sm text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]"
            />
          </label>
          <button
            type="submit"
            disabled={busyId === 'create' || !hasAnyPortalTab(addAccess)}
            className="min-h-11 rounded-lg bg-[#FF7A36] px-5 text-sm font-bold text-white shadow-md shadow-[#FF7A36]/20 hover:bg-[#e66c2d] disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]"
          >
            {busyId === 'create' ? 'Saving…' : 'Add or invite'}
          </button>
        </div>
        <PortalAccessPicker
          value={addAccess}
          disabled={busyId === 'create'}
          fullAdminTestId="add-full-admin"
          onChange={setAddAccess}
        />
      </form>

      <div className="overflow-hidden rounded-2xl border border-white/[0.08] bg-[#1F2937]">
        <div className="border-b border-white/[0.06] px-5 py-4">
          <h3 className="text-sm font-semibold text-white">Managed accounts &amp; invitations</h3>
          <p className="mt-1 text-xs text-slate-400">{shown(listState, staff.length.toLocaleString())} accounts</p>
        </div>
        {loading ? (
          <p className="p-6 text-sm text-slate-400">Loading staff directory…</p>
        ) : staff.length === 0 ? (
          <p className="p-6 text-sm text-slate-400">{emptyMessage(listState, 'staff accounts', 'No database-managed staff accounts yet.')}</p>
        ) : (
          <div className="divide-y divide-white/[0.05]">
            {staff.map((member) => {
              const draft = drafts[member.id] ?? initialDraftForMember(member);
              const isCurrent = member.email.toLowerCase() === currentEmail.toLowerCase();
              const isWaiting = Boolean(member.isActive && member.invitedAt && !member.acceptedAt);
              const isLegacyRole = member.access == null && member.role !== 'super_admin';

              return (
                <article key={member.id} className="space-y-3 p-4 sm:p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="truncate text-sm font-semibold text-slate-100">{member.email}</p>
                        {isCurrent && (
                          <span className="rounded-md border border-[#FF7A36]/30 bg-[#FF7A36]/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-[#FF7A36]">
                            You
                          </span>
                        )}
                        {isWaiting && (
                          <span className="rounded-md border border-amber-300/30 bg-amber-300/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-amber-200">
                            Invitation pending
                          </span>
                        )}
                        {isLegacyRole && (
                          <span className="rounded-md border border-white/15 bg-white/[0.05] px-2 py-0.5 text-[10px] font-semibold text-slate-300">
                            Role-based ({member.role.replace('_', ' ')})
                          </span>
                        )}
                      </div>
                      <p className="mt-1 text-xs text-slate-400">
                        {member.fullName && member.fullName !== member.email ? `${member.fullName} · ` : ''}
                        Added {new Date(member.createdAt).toLocaleDateString()}
                        {isWaiting && member.invitedAt ? ` · Invited ${new Date(member.invitedAt).toLocaleDateString()}` : ''}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <label className="flex items-center gap-2 text-xs font-semibold text-slate-300">
                        <span>Status</span>
                        <select
                          aria-label={`Account status for ${member.email}`}
                          value={draft.isActive ? 'active' : 'disabled'}
                          onChange={(event) =>
                            setDrafts((prev) => ({
                              ...prev,
                              [member.id]: { ...draft, isActive: event.target.value === 'active' },
                            }))
                          }
                          disabled={isCurrent}
                          className="h-11 rounded-lg border border-white/[0.08] bg-[#111827] px-2.5 text-sm text-slate-200 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]"
                        >
                          <option value="active">Active</option>
                          <option value="disabled">Disabled</option>
                        </select>
                      </label>

                      <button
                        type="button"
                        onClick={() => void saveStaff(member)}
                        disabled={isCurrent || busyId === member.id}
                        className="min-h-11 rounded-lg bg-[#FF7A36] px-3.5 text-sm font-bold text-white shadow-md shadow-[#FF7A36]/20 hover:bg-[#e66c2d] disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]"
                      >
                        {busyId === member.id ? 'Saving…' : 'Save access'}
                      </button>

                      {isWaiting && !isCurrent && (
                        <>
                          <button
                            type="button"
                            onClick={() => void resendInvite(member)}
                            disabled={busyId === member.id}
                            className="min-h-11 rounded-lg border border-amber-300/30 bg-amber-300/10 px-3 text-sm font-semibold text-amber-100 hover:bg-amber-300/20 disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]"
                          >
                            Send again
                          </button>
                          <button
                            type="button"
                            onClick={() => void cancelInvite(member)}
                            disabled={busyId === member.id}
                            className="min-h-11 rounded-lg border border-rose-300/30 bg-rose-300/10 px-3 text-sm font-semibold text-rose-100 hover:bg-rose-300/20 disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]"
                          >
                            Cancel
                          </button>
                        </>
                      )}

                      {!isCurrent && !isWaiting && (
                        <button
                          type="button"
                          onClick={() => setResetConfirmId(resetConfirmId === member.id ? null : member.id)}
                          disabled={busyId === member.id}
                          className="min-h-11 rounded-lg border border-white/[0.1] px-3 text-sm font-semibold text-slate-200 hover:bg-white/[0.04] disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]"
                        >
                          Reset password
                        </button>
                      )}

                      {!isCurrent && (
                        <button
                          type="button"
                          onClick={() => void resync(member.id, member.email)}
                          disabled={busyId === member.id}
                          title="Use when they are refused on portal pages although their access is right: writes their current access to their sign-in and to the server's check."
                          className="min-h-11 rounded-lg border border-white/[0.1] px-3 text-sm font-semibold text-slate-200 hover:bg-white/[0.04] disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]"
                        >
                          Resync access
                        </button>
                      )}
                    </div>
                  </div>

                  {resetConfirmId === member.id && (
                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-300/20 bg-amber-300/[0.06] p-3 text-sm text-amber-100">
                      <span>Send a password reset email to <strong>{member.email}</strong>? They will set a new password via the portal link.</span>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => setResetConfirmId(null)}
                          className="min-h-11 rounded-md border border-white/[0.15] px-3 text-xs font-semibold text-slate-200 hover:bg-white/[0.05] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]"
                        >
                          Never mind
                        </button>
                        <button
                          type="button"
                          disabled={busyId === member.id}
                          onClick={() => void sendPasswordReset(member.id, member.email)}
                          className="min-h-11 rounded-md bg-[#FFD166] px-3.5 text-xs font-bold text-slate-950 hover:bg-[#e6bc5c] disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]"
                        >
                          {busyId === member.id ? 'Sending…' : 'Send reset email'}
                        </button>
                      </div>
                    </div>
                  )}

                  <PortalAccessPicker
                    value={draft.access}
                    disabled={isCurrent}
                    onChange={(next) =>
                      setDrafts((prev) => ({
                        ...prev,
                        [member.id]: { ...draft, access: next },
                      }))
                    }
                  />
                </article>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
