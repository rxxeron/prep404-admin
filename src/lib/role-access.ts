import type { StaffRole } from '../types/admin';
import { can, designRoleFor, grantFor, type Permission } from './rbac.ts';

export const STAFF_ROLES = ['setter', 'moderator', 'scheduler', 'support', 'super_admin'] as const satisfies readonly StaffRole[];

export const ADMIN_TAB_IDS = [
  'overview', 'authoring', 'pool', 'exams', 'telemetry', 'review', 'analytics', 'audit',
  'health', 'incidents', 'coverage', 'support', 'reports', 'aiReports', 'battleReports', 'staff', 'notifications',
  'universities', 'learners', 'billing', 'ingestion', 'roles', 'mentoring',
] as const;

export type AdminTab = typeof ADMIN_TAB_IDS[number];

const TAB_PATHS: Record<AdminTab, string> = {
  overview: '/',
  authoring: '/authoring',
  pool: '/pool',
  exams: '/exams',
  telemetry: '/telemetry',
  review: '/review',
  analytics: '/analytics',
  audit: '/audit',
  health: '/health',
  incidents: '/incidents',
  coverage: '/coverage',
  support: '/support',
  reports: '/reports',
  aiReports: '/ai-reports',
  battleReports: '/battle-reports',
  staff: '/staff',
  notifications: '/notifications',
  universities: '/universities',
  learners: '/learners',
  billing: '/billing',
  ingestion: '/ingestion',
  roles: '/roles',
  mentoring: '/mentoring',
};

const ROUTE_SEGMENTS: Record<string, AdminTab> = Object.fromEntries(
  Object.entries(TAB_PATHS)
    .filter(([tab]) => tab !== 'overview')
    .map(([tab, path]) => [path.slice(1), tab]),
) as Record<string, AdminTab>;

export function adminPathForTab(tab: AdminTab): string {
  return TAB_PATHS[tab];
}

export function adminTabForSection(section: string): AdminTab | null {
  return ROUTE_SEGMENTS[section] ?? null;
}

export const QUESTION_AUTHOR_ROLES: ReadonlySet<StaffRole> = new Set(['setter', 'moderator', 'super_admin']);
export const EXAM_SCHEDULER_ROLES: ReadonlySet<StaffRole> = new Set(['scheduler', 'super_admin']);
export const LEARNER_SUPPORT_ROLES: ReadonlySet<StaffRole> = new Set(['support', 'super_admin']);
export const REVIEW_ROLES: ReadonlySet<StaffRole> = new Set(['moderator', 'super_admin']);

const ROLE_TABS: Record<StaffRole, ReadonlySet<AdminTab>> = {
  setter: new Set(['overview', 'authoring', 'pool', 'exams', 'analytics', 'coverage', 'universities', 'mentoring']),
  moderator: new Set(['overview', 'authoring', 'pool', 'exams', 'review', 'analytics', 'coverage', 'reports', 'aiReports', 'battleReports', 'universities', 'learners', 'mentoring']),
  scheduler: new Set(['overview', 'pool', 'exams', 'telemetry', 'analytics', 'incidents', 'coverage', 'notifications', 'universities', 'learners']),
  support: new Set(['support', 'learners', 'billing']),
  super_admin: new Set(ADMIN_TAB_IDS),
};

export function isStaffRole(value: unknown): value is StaffRole {
  return typeof value === 'string' && (STAFF_ROLES as readonly string[]).includes(value);
}

/** Tabs added with the Admin Studio redesign are gated purely by the RBAC permission map. */
const PERMISSION_TABS: Partial<Record<AdminTab, Permission>> = {
  ingestion: 'data.ingest',
  roles: 'users.manage',
};

export function canAccessAdminTab(role: string, tab: string): boolean {
  if (!isStaffRole(role) || !(ADMIN_TAB_IDS as readonly string[]).includes(tab)) return false;
  const permission = PERMISSION_TABS[tab as AdminTab];
  if (tab === 'roles') {
    // Viewing the whole role matrix needs unscoped user management, not "own records" support access.
    const design = designRoleFor(role);
    return design != null && grantFor(design, 'users.manage')?.scope === 'any';
  }
  if (permission) return can({ role }, permission);
  return ROLE_TABS[role].has(tab as AdminTab);
}

export function defaultWorkspaceTab(role: string): AdminTab {
  return role === 'support' ? 'support' : 'overview';
}
