import { DEFAULT_ROLE_MODULES, STAFF_MODULE_PERMISSIONS, STAFF_ROLES } from '../lib/role-access';
import type { StaffRole } from '../types/admin';

const LABELS: Record<StaffRole, string> = {
  super_admin: 'Super admin', admin: 'Admin', content_lead: 'Content lead', question_setter: 'Question setter',
  reviewer: 'Reviewer', support: 'Support', finance: 'Finance', analyst: 'Analyst',
};

/** What the server really allows: the ticked tabs of a person, or else the areas of their role. */
export function RolesPermissionsTab({ currentRole }: { currentRole: string }) {
  return (
    <section aria-labelledby="roles-heading" className="space-y-5">
      <header className="max-w-3xl space-y-2 text-sm text-[#7A6470] dark:text-slate-400">
        <h2 id="roles-heading" className="font-display text-2xl font-bold text-[#2A1225] dark:text-white">Roles &amp; permissions</h2>
        <p>Access is given in the Staff directory by ticking tabs. A ticked tab allows only the work that tab has buttons for, and the server checks it.</p>
        <p>A role counts only for people whose tabs were never chosen. The table shows the areas a role works in; some roles can also open a few overview pages. A super admin always has everything.</p>
        <p>Questions: only the Review Queue tab approves them, and nobody approves a question they wrote. A super admin may.</p>
      </header>
      <div className="overflow-x-auto rounded-2xl border border-[#F1E4D6] bg-white p-4 dark:border-white/[0.08] dark:bg-[#1A0E18]">
        <table className="w-full min-w-[960px] border-separate border-spacing-1 text-left text-xs">
          <caption className="sr-only">Rows are roles, columns are the areas a role may use when no tabs were chosen</caption>
          <thead>
            <tr>
              <th scope="col" className="w-40 px-2 py-2.5 font-semibold text-[#2A1225] dark:text-white">Role</th>
              {STAFF_MODULE_PERMISSIONS.map((m) => <th key={m.id} scope="col" className="rounded-md bg-[#2A1225] px-2 py-2.5 font-semibold text-white">{m.label}</th>)}
            </tr>
          </thead>
          <tbody>
            {STAFF_ROLES.map((role) => (
              <tr key={role}>
                <th scope="row" className={`rounded-md px-2 py-2.5 font-semibold text-[#2A1225] dark:text-white ${role === currentRole ? 'bg-[#FFD166]/40' : 'bg-[#FFF3E6] dark:bg-white/[0.04]'}`}>
                  {LABELS[role]}{role === currentRole ? ' (you)' : ''}
                </th>
                {STAFF_MODULE_PERMISSIONS.map((m) => {
                  const has = DEFAULT_ROLE_MODULES[role].includes(m.id);
                  return <td key={m.id} className={`rounded-md px-2 py-2.5 font-semibold ${has ? 'bg-[#E3F5EA] text-[#17663F]' : 'bg-[#FBF5EF] text-[#7A6470] dark:bg-white/[0.03] dark:text-slate-400'}`}>{has ? 'Yes' : 'No'}</td>;
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
