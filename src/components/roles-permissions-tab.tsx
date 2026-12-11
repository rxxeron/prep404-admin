'use client';

import { Fragment } from 'react';
import {
  designRoleFor, grantFor, PERMISSIONS, ROLE_GROUP_LABELS, ROLES, STORED_ROLE_TO_DESIGN,
  type Grant, type RoleGroup,
} from '../lib/rbac';

const GROUP_DOT: Record<RoleGroup, string> = {
  learners: 'bg-[#4F7CFF]', institution: 'bg-[#22A06B]', content: 'bg-[#FF7A36]', operations: 'bg-[#A67CF0]',
};

const SCOPE_SUFFIX: Record<Grant['scope'], string> = { any: '', subject: '·s', institution: '·i', own: 'read', content: '·c', sample: '*' };

function cellStyle(grant?: Grant): string {
  if (!grant) return 'bg-[#FBF5EF] text-[#B9A9B2] dark:bg-white/[0.03] dark:text-slate-500';
  if (grant.level === '2P') return 'bg-[#FFE1E1] text-[#B4232C]';
  if (grant.level === 'U' || (grant.level === 'E')) return 'bg-[#FFF0CC] text-[#7A5200]';
  if (grant.level === 'F') return 'bg-[#E3F5EA] text-[#17663F]';
  return 'bg-[#E6EEFF] text-[#2346A8]';
}

function cellLabel(grant?: Grant): string {
  if (!grant) return '—';
  if (grant.level === 'U' && grant.scope === 'own') return 'U read';
  return `${grant.level}${SCOPE_SUFFIX[grant.scope]}`;
}

export function RolesPermissionsTab({ currentRole }: { currentRole: string }) {
  const myRole = designRoleFor(currentRole);
  const groups = Object.keys(ROLE_GROUP_LABELS) as RoleGroup[];
  const storedFor = Object.fromEntries(Object.entries(STORED_ROLE_TO_DESIGN).map(([stored, design]) => [design, stored]));

  return (
    <section aria-labelledby="roles-heading" className="space-y-5">
      <header>
        <h2 id="roles-heading" className="font-display text-2xl font-bold text-[#2A1225] dark:text-white">Roles &amp; permissions — 14 roles, 4 groups, scoped access</h2>
        <p className="mt-1 text-sm text-[#7A6470] dark:text-slate-400">
          Roles are bundles of permissions. Scope narrows them: subject (Chemistry), institution (a school) or own records only. Sensitive actions need two people.
        </p>
      </header>

      <div className="overflow-x-auto rounded-2xl border border-[#F1E4D6] bg-white p-4 dark:border-white/[0.08] dark:bg-[#1A0E18]">
        <table className="w-full min-w-[1100px] border-separate border-spacing-1 text-left text-[11px]">
          <caption className="sr-only">Permission matrix: rows are roles, columns are permissions</caption>
          <thead>
            <tr>
              <th scope="col" className="w-48" />
              {PERMISSIONS.map((p) => (
                <th key={p.id} scope="col" className="rounded-md bg-[#2A1225] px-2 py-2.5 font-semibold text-white">{p.label}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {groups.map((group) => (
              <Fragment key={group}>
                {ROLES.filter((r) => r.group === group).map((role) => (
                  <tr key={role.id}>
                    <th scope="row" className={`rounded-md px-2 py-1.5 font-semibold text-[#2A1225] dark:text-white ${role.id === myRole ? 'bg-[#FFD166]/40' : 'bg-[#FFF3E6] dark:bg-white/[0.04]'}`}>
                      <span className="flex items-center gap-2">
                        <span className={`h-2 w-2 shrink-0 rounded-full ${GROUP_DOT[group]}`} aria-hidden="true" />
                        <span>
                          {role.label}
                          <span className="block text-[9px] font-normal text-[#7A6470] dark:text-slate-400">
                            {ROLE_GROUP_LABELS[group]}{storedFor[role.id] ? ` · stored as ${storedFor[role.id]}` : ''}{role.id === myRole ? ' · you' : ''}
                          </span>
                        </span>
                      </span>
                    </th>
                    {PERMISSIONS.map((p) => {
                      const grant = grantFor(role.id, p.id);
                      return <td key={p.id} className={`rounded-md px-2 py-1.5 font-semibold ${cellStyle(grant)}`}>{cellLabel(grant)}</td>;
                    })}
                  </tr>
                ))}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>

      <ul className="flex flex-wrap gap-2 text-[11px] text-[#542747] dark:text-slate-300" aria-label="Legend">
        {['F = full', 'R = read', 'E = edit, not publish', 'U = manage users', '2P = needs a second approver', '·s = own subject', '·i = own institution', '·c = content roles only', '* = free sample only'].map((item) => (
          <li key={item} className="rounded-full bg-[#FFF3E6] px-3 py-1 dark:bg-white/[0.05]">{item}</li>
        ))}
      </ul>
      <p className="text-xs text-[#7A6470] dark:text-slate-400">
        Staff accounts are stored with five roles today (setter, moderator, scheduler, support, super admin); each maps to a row above. Content lead, ingestion operator, finance and CMS editor become assignable once the staff role list is widened.
      </p>
    </section>
  );
}
