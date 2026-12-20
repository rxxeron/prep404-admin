'use client';

import { afterFailure, emptyMessage, shown, type LoadState } from '../lib/load-state';
import { FormEvent, useCallback, useEffect, useState } from 'react';
import { AdminApiClient } from '../lib/api-client';
import { defaultModulesForRole, STAFF_MODULE_PERMISSIONS } from '../lib/role-access';
import { StaffDirectoryEntry, StaffModulePermission, StaffRole } from '../types/admin';

const roles: StaffRole[] = [
  'super_admin',
  'admin',
  'content_lead',
  'question_setter',
  'reviewer',
  'support',
  'finance',
  'analyst',
];
type EditDraft = {
  username: string;
  fullName: string;
  role: StaffRole;
  isActive: boolean;
  permissions: StaffModulePermission[] | null;
};

function PermissionPicker({
  role,
  permissions,
  disabled,
  onChange,
}: {
  role: StaffRole;
  permissions: StaffModulePermission[] | null;
  disabled?: boolean;
  onChange: (next: StaffModulePermission[] | null) => void;
}) {
  const effective = permissions ?? defaultModulesForRole(role);
  const isCustom = Array.isArray(permissions);
  const toggle = (id: StaffModulePermission) => {
    const has = effective.includes(id);
    const next = has ? effective.filter((item) => item !== id) : [...effective, id];
    onChange(next);
  };

  return (
    <div className="space-y-2 rounded-xl border border-white/[0.06] bg-[#111827]/70 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-300">
          Portal &amp; module access ·{' '}
          <span className={isCustom ? 'text-[#FF7A36]' : 'text-emerald-300'}>
            {isCustom ? 'Custom access' : 'Role defaults'}
          </span>
        </span>
        {isCustom && !disabled && (
          <button
            type="button"
            onClick={() => onChange(null)}
            className="min-h-11 rounded-md px-2 text-[11px] font-semibold text-slate-300 underline decoration-slate-500 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]"
          >
            Reset to role defaults
          </button>
        )}
      </div>
      <div className="grid gap-1.5 sm:grid-cols-2 lg:grid-cols-5">
        {STAFF_MODULE_PERMISSIONS.map((perm) => {
          const checked = role === 'super_admin' || effective.includes(perm.id);
          return (
            <label
              key={perm.id}
              title={perm.description}
              className={`flex cursor-pointer items-center gap-2 rounded-lg border px-2.5 py-2 text-xs transition ${
                checked
                  ? 'border-[#FF7A36]/50 bg-[#FF7A36]/15 text-white'
                  : 'border-white/[0.07] bg-white/[0.02] text-slate-400 hover:border-white/[0.15]'
              } ${disabled || role === 'super_admin' ? 'cursor-not-allowed opacity-60' : ''}`}
            >
              <input
                type="checkbox"
                checked={checked}
                disabled={disabled || role === 'super_admin'}
                onChange={() => toggle(perm.id)}
                className="h-3.5 w-3.5 accent-[#FF7A36]"
              />
              <span className="truncate font-medium">{perm.label}</span>
            </label>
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
  const [username, setUsername] = useState('');
  const [fullName, setFullName] = useState('');
  const [role, setRole] = useState<StaffRole>('question_setter');
  const [createPermissions, setCreatePermissions] = useState<StaffModulePermission[] | null>(null);
  const [password, setPassword] = useState('');
  const [resetTarget, setResetTarget] = useState<string | null>(null);
  const [resetPassword, setResetPassword] = useState('');

  const loadStaff = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await AdminApiClient.fetchStaffDirectory();
      setStaff(result);
      setListState('ready');
      setDrafts(Object.fromEntries(result.map((member) => [
        member.id,
        {
          username: member.username,
          fullName: member.fullName,
          role: member.role,
          isActive: member.isActive,
          permissions: member.permissions ?? null,
        },
      ])));
    } catch (loadError) {
      setListState(afterFailure);
      setError(loadError instanceof Error ? loadError.message : 'Unable to load the staff directory');
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { void loadStaff(); }, [loadStaff]);

  const createStaff = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBusyId('create'); setError(null); setNotice(null);
    try {
      await AdminApiClient.createStaffMember({
        email: email.trim(),
        username: username.trim(),
        fullName: fullName.trim(),
        role,
        password,
        permissions: createPermissions,
      });
      setEmail(''); setUsername(''); setFullName(''); setPassword(''); setRole('question_setter'); setCreatePermissions(null);
      setNotice('Staff account created with its assigned module permissions.');
      await loadStaff();
    } catch (createError) {
      setError(createError instanceof Error ? createError.message : 'Unable to create staff account');
    } finally { setBusyId(null); }
  };

  const saveStaff = async (member: StaffDirectoryEntry) => {
    const draft = drafts[member.id];
    if (!draft) return;
    setBusyId(member.id); setError(null); setNotice(null);
    try {
      const result = await AdminApiClient.updateStaffMember(member.id, draft);
      if (result.requiresReauthentication) {
        setNotice(`Sign-in details or permissions changed for ${member.email}; their existing staff sessions have been invalidated.`);
      } else setNotice(`Updated ${member.email}.`);
      await loadStaff();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Unable to update staff account');
    } finally { setBusyId(null); }
  };

  const resync = async (id: string, memberEmail: string) => {
    setBusyId(id); setError(null); setNotice(null);
    try {
      await AdminApiClient.resyncStaffAccess(id);
      setNotice(`Access resynced for ${memberEmail}. Ask them to sign out and sign in again; their current sign-in still carries the old access.`);
    } catch (syncError) {
      setError(syncError instanceof Error ? syncError.message : 'Unable to resync access');
    } finally { setBusyId(null); }
  };

  const savePassword = async (event: FormEvent<HTMLFormElement>, id: string, memberEmail: string) => {
    event.preventDefault();
    setBusyId(id); setError(null); setNotice(null);
    try {
      await AdminApiClient.resetStaffPassword(id, resetPassword);
      setResetPassword(''); setResetTarget(null);
      setNotice(`Password reset for ${memberEmail}; their existing staff sessions have been invalidated.`);
    } catch (resetError) {
      setError(resetError instanceof Error ? resetError.message : 'Unable to reset staff password');
    } finally { setBusyId(null); }
  };

  return (
    <section className="space-y-5 pb-20">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-white">Staff access</h2>
          <p className="mt-1 max-w-2xl text-sm leading-relaxed text-slate-400">Manage database-backed accounts and least-privilege roles. Role, activation, and password changes invalidate the affected account’s existing sessions.</p>
        </div>
        <button onClick={() => void loadStaff()} disabled={loading} className="min-h-11 rounded-lg border border-white/[0.09] px-3 text-sm font-semibold text-slate-200 hover:bg-white/[0.04] disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]">
          {loading ? 'Refreshing…' : 'Refresh directory'}
        </button>
      </div>
      {error && <div role="alert" className="rounded-xl border border-rose-300/20 bg-rose-300/[0.06] p-4 text-sm text-rose-100">{error}</div>}
      {notice && <div role="status" className="rounded-xl border border-emerald-300/20 bg-emerald-300/[0.05] p-4 text-sm text-emerald-100">{notice}</div>}

      <form onSubmit={createStaff} className="grid gap-3 rounded-2xl border border-white/[0.08] bg-[#1F2937] p-5 sm:grid-cols-2 xl:grid-cols-6">
        <div className="sm:col-span-2 xl:col-span-6">
          <h3 className="text-sm font-semibold text-white">Add a staff account</h3>
          <p id="staff-password-guidance" className="mt-1 text-xs leading-relaxed text-slate-400">Passwords must contain at least 14 characters. Passwords are stored as scrypt hashes and never returned by the API.</p>
        </div>
        <label className="text-sm text-slate-300">Full name<input required minLength={2} maxLength={100} value={fullName} onChange={(event) => setFullName(event.target.value)} className="mt-1 h-11 w-full rounded-lg border border-white/[0.09] bg-[#111827] px-3 text-sm text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]" /></label>
        <label className="text-sm text-slate-300">Work email<input required type="email" maxLength={150} value={email} onChange={(event) => setEmail(event.target.value)} className="mt-1 h-11 w-full rounded-lg border border-white/[0.09] bg-[#111827] px-3 text-sm text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]" /></label>
        <label className="text-sm text-slate-300">Username<input required minLength={3} maxLength={32} pattern="[a-zA-Z0-9_]+" autoCapitalize="none" value={username} onChange={(event) => setUsername(event.target.value.toLowerCase())} className="mt-1 h-11 w-full rounded-lg border border-white/[0.09] bg-[#111827] px-3 text-sm text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]" /></label>
        <label className="text-sm text-slate-300">Role<select value={role} onChange={(event) => { setRole(event.target.value as StaffRole); setCreatePermissions(null); }} className="mt-1 h-11 w-full rounded-lg border border-white/[0.09] bg-[#111827] px-3 text-sm text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]">{roles.map((item) => <option key={item} value={item}>{item.replace('_', ' ')}</option>)}</select></label>
        <label className="text-sm text-slate-300">Initial password<input required type="password" minLength={14} maxLength={128} autoComplete="new-password" aria-describedby="staff-password-guidance" value={password} onChange={(event) => setPassword(event.target.value)} className="mt-1 h-11 w-full rounded-lg border border-white/[0.09] bg-[#111827] px-3 text-sm text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]" /></label>
        <div className="flex items-end">
          <button disabled={busyId === 'create'} className="min-h-11 w-full rounded-lg bg-[#FF7A36] px-4 text-sm font-bold text-white shadow-md shadow-[#FF7A36]/20 hover:bg-[#e66c2d] disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]">
            {busyId === 'create' ? 'Creating…' : 'Create account'}
          </button>
        </div>
        <div className="sm:col-span-2 xl:col-span-6">
          <PermissionPicker role={role} permissions={createPermissions} onChange={setCreatePermissions} />
        </div>
      </form>

      <div className="overflow-hidden rounded-2xl border border-white/[0.08] bg-[#1F2937]">
        <div className="border-b border-white/[0.06] px-5 py-4">
          <h3 className="text-sm font-semibold text-white">Managed staff accounts</h3>
          <p className="mt-1 text-xs text-slate-400">{shown(listState, staff.length.toLocaleString())} accounts · The environment-backed bootstrap accounts are not listed here.</p>
        </div>
        {loading ? (
          <p className="p-6 text-sm text-slate-400">Loading staff directory…</p>
        ) : staff.length === 0 ? (
          <p className="p-6 text-sm text-slate-400">{emptyMessage(listState, 'staff accounts', 'No database-managed staff accounts yet.')}</p>
        ) : (
          <div className="divide-y divide-white/[0.05]">
            {staff.map((member) => {
              const draft = drafts[member.id] || {
                username: member.username,
                fullName: member.fullName,
                role: member.role,
                isActive: member.isActive,
                permissions: member.permissions ?? null,
              };
              const isCurrent = member.email.toLowerCase() === currentEmail.toLowerCase();
              return (
                <article key={member.id} className="grid gap-3 p-4 sm:grid-cols-[minmax(0,1.3fr)_minmax(130px,.8fr)_minmax(130px,.7fr)_auto] sm:items-end sm:p-5">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-slate-100">
                      {member.email}
                      {isCurrent && <span className="ml-2 rounded-md border border-[#FF7A36]/30 bg-[#FF7A36]/10 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wide text-[#FF7A36]">You</span>}
                    </p>
                    <p className="mt-1 text-xs text-slate-400">Created {new Date(member.createdAt).toLocaleDateString()}</p>
                    <label className="mt-3 block text-xs font-semibold text-slate-300">
                      Username
                      <input value={draft.username} onChange={(event) => setDrafts((previous) => ({ ...previous, [member.id]: { ...draft, username: event.target.value.toLowerCase() } }))} disabled={isCurrent} className="mt-1 h-11 w-full rounded-lg border border-white/[0.08] bg-[#111827] px-2.5 text-sm text-slate-200 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]" />
                    </label>
                    <label className="mt-3 block text-xs font-semibold text-slate-300">
                      Display name
                      <input value={draft.fullName} onChange={(event) => setDrafts((previous) => ({ ...previous, [member.id]: { ...draft, fullName: event.target.value } }))} disabled={isCurrent} className="mt-1 h-11 w-full rounded-lg border border-white/[0.08] bg-[#111827] px-2.5 text-sm text-slate-200 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]" />
                    </label>
                  </div>
                  <label className="text-xs font-semibold text-slate-300">
                    Role
                    <select value={draft.role} onChange={(event) => setDrafts((previous) => ({ ...previous, [member.id]: { ...draft, role: event.target.value as StaffRole, permissions: null } }))} disabled={isCurrent} className="mt-1 h-11 w-full rounded-lg border border-white/[0.08] bg-[#111827] px-2.5 text-sm text-slate-200 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]">
                      {roles.map((item) => <option key={item} value={item}>{item.replace('_', ' ')}</option>)}
                    </select>
                  </label>
                  <label className="text-xs font-semibold text-slate-300">
                    Account status
                    <select value={draft.isActive ? 'active' : 'disabled'} onChange={(event) => setDrafts((previous) => ({ ...previous, [member.id]: { ...draft, isActive: event.target.value === 'active' } }))} disabled={isCurrent} className="mt-1 h-11 w-full rounded-lg border border-white/[0.08] bg-[#111827] px-2.5 text-sm text-slate-200 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]">
                      <option value="active">Active</option>
                      <option value="disabled">Disabled</option>
                    </select>
                  </label>
                  <div className="flex flex-wrap gap-2">
                    <button onClick={() => void saveStaff(member)} disabled={isCurrent || busyId === member.id} className="min-h-11 rounded-lg bg-[#FF7A36] px-3 text-sm font-bold text-white shadow-md shadow-[#FF7A36]/20 hover:bg-[#e66c2d] disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]">
                      {busyId === member.id ? 'Saving…' : 'Save access'}
                    </button>
                    {!isCurrent && (
                      <button onClick={() => { setResetTarget(resetTarget === member.id ? null : member.id); setResetPassword(''); }} className="min-h-11 rounded-lg border border-white/[0.1] px-3 text-sm font-semibold text-slate-200 hover:bg-white/[0.04] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]">
                        Reset password
                      </button>
                    )}
                    {!isCurrent && (
                      <button onClick={() => void resync(member.id, member.email)} disabled={busyId === member.id} title="Use when they are refused on Staff pages although their role is right: writes this role to their sign-in and to the server's check." className="min-h-11 rounded-lg border border-white/[0.1] px-3 text-sm font-semibold text-slate-200 hover:bg-white/[0.04] disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]">
                        Resync access
                      </button>
                    )}
                  </div>
                  <div className="sm:col-span-4">
                    <PermissionPicker
                      role={draft.role}
                      permissions={draft.permissions}
                      disabled={isCurrent}
                      onChange={(next) => setDrafts((previous) => ({ ...previous, [member.id]: { ...draft, permissions: next } }))}
                    />
                  </div>
                  {resetTarget === member.id && (
                    <form onSubmit={(event) => void savePassword(event, member.id, member.email)} className="flex flex-wrap gap-2 rounded-lg border border-amber-300/15 bg-amber-300/[0.04] p-3 sm:col-span-4">
                      <label className="min-w-56 flex-1 text-sm text-amber-100">
                        New password
                        <input required type="password" minLength={14} maxLength={128} autoComplete="new-password" aria-describedby={`reset-password-guidance-${member.id}`} value={resetPassword} onChange={(event) => setResetPassword(event.target.value)} className="mt-1 h-11 w-full rounded-md border border-white/[0.1] bg-[#111827] px-2.5 text-sm text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]" />
                        <span id={`reset-password-guidance-${member.id}`} className="mt-1 block text-xs text-amber-100/80">Use at least 14 characters. Existing sessions will be signed out.</span>
                      </label>
                      <button disabled={busyId === member.id} className="mt-4 min-h-11 rounded-md bg-[#FFD166] px-3 text-sm font-bold text-slate-950 hover:bg-[#e6bc5c] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]">
                        {busyId === member.id ? 'Resetting…' : 'Confirm reset'}
                      </button>
                    </form>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
