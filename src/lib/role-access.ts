import type { StaffModulePermission, StaffRole } from '../types/admin';
import { can, designRoleFor, grantFor, type Permission } from './rbac.ts';

export const STAFF_ROLES = [
  'super_admin',
  'admin',
  'content_lead',
  'question_setter',
  'reviewer',
  'support',
  'finance',
  'analyst',
] as const satisfies readonly StaffRole[];

export const STAFF_MODULE_PERMISSIONS: Array<{
  id: StaffModulePermission;
  label: string;
  description: string;
}> = [
  { id: 'questions', label: 'Questions Studio', description: 'Author, edit & review MCQ bank items' },
  { id: 'blueprints', label: 'University Exams & Blueprints', description: 'Upcoming university semesters, dates, requirements & question types' },
  { id: 'exams', label: 'Exam Scheduler & Topics', description: 'Curate topics, schedule & publish mock/live exams' },
  { id: 'stats', label: 'Platform Stats & Coverage', description: 'Learner counts, bank readiness & telemetry stats' },
  { id: 'classrooms', label: 'Teacher Classes', description: 'Manage classes & student assignments on staff.prep404.app' },
  { id: 'learners', label: 'Learners & Targets', description: 'Learner directory & admission target summaries' },
  { id: 'support', label: 'Support Desk', description: 'Open and resolve learner support cases & reports' },
  { id: 'billing', label: 'Billing & Payments', description: 'Verify manual payments, bKash/Nagad & refunds' },
  { id: 'audit', label: 'Audit & Incidents', description: 'Audit history, exam incidents & system health' },
  { id: 'staff_admin', label: 'Staff Directory', description: 'Inspect staff accounts & roles' },
];

export const DEFAULT_ROLE_MODULES: Record<StaffRole, readonly StaffModulePermission[]> = {
  super_admin: STAFF_MODULE_PERMISSIONS.map((m) => m.id),
  admin: ['questions', 'blueprints', 'exams', 'stats', 'classrooms', 'learners', 'support', 'billing', 'audit'],
  content_lead: ['questions', 'blueprints', 'exams', 'stats', 'learners'],
  question_setter: ['questions'],
  reviewer: ['questions', 'stats'],
  support: ['support', 'learners', 'billing', 'stats'],
  finance: ['billing', 'learners', 'stats'],
  analyst: ['stats', 'blueprints', 'exams', 'learners'],
  // Legacy aliases
  setter: ['questions', 'blueprints', 'exams', 'stats'],
  moderator: ['questions', 'blueprints', 'exams', 'stats', 'learners', 'support'],
  scheduler: ['stats', 'blueprints', 'exams', 'learners', 'audit'],
};

export function defaultModulesForRole(role: StaffRole): StaffModulePermission[] {
  return [...(DEFAULT_ROLE_MODULES[role] ?? [])];
}

const TAB_MODULE_REQUIREMENT: Partial<Record<AdminTab, StaffModulePermission>> = {
  overview: 'stats',
  analytics: 'stats',
  coverage: 'stats',
  authoring: 'questions',
  pool: 'questions',
  review: 'questions',
  ingestion: 'questions',
  questionSets: 'questions',
  universities: 'blueprints',
  exams: 'exams',
  telemetry: 'exams',
  notifications: 'exams',
  learners: 'learners',
  mentoring: 'support',
  support: 'support',
  reports: 'support',
  aiReports: 'support',
  battleReports: 'support',
  billing: 'billing',
  audit: 'audit',
  health: 'audit',
  incidents: 'audit',
  staff: 'staff_admin',
  roles: 'staff_admin',
  applications: 'support',
  settings: 'audit',
};

export const ADMIN_TAB_IDS = [
  'overview', 'authoring', 'pool', 'exams', 'telemetry', 'review', 'analytics', 'audit',
  'health', 'incidents', 'coverage', 'support', 'reports', 'aiReports', 'battleReports', 'staff', 'notifications',
  'universities', 'learners', 'billing', 'ingestion', 'roles', 'mentoring', 'questionSets', 'applications', 'settings', 'profile',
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
  questionSets: '/question-sets',
  applications: '/applications',
  settings: '/settings',
  profile: '/profile',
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

export const QUESTION_AUTHOR_ROLES: ReadonlySet<StaffRole> = new Set([
  'question_setter', 'content_lead', 'admin', 'super_admin', 'setter', 'moderator',
]);
export const EXAM_SCHEDULER_ROLES: ReadonlySet<StaffRole> = new Set([
  'content_lead', 'analyst', 'admin', 'super_admin', 'scheduler', 'moderator',
]);
export const LEARNER_SUPPORT_ROLES: ReadonlySet<StaffRole> = new Set([
  'support', 'finance', 'admin', 'super_admin',
]);
export const REVIEW_ROLES: ReadonlySet<StaffRole> = new Set([
  'reviewer', 'content_lead', 'admin', 'super_admin', 'moderator',
]);

const V2_TO_UI_ROLE: Record<string, StaffRole> = {
  super_admin: 'super_admin',
  admin: 'admin',
  content_lead: 'content_lead',
  reviewer: 'reviewer',
  question_setter: 'question_setter',
  support: 'support',
  finance: 'finance',
  analyst: 'analyst',
};

const UI_TO_V2_ROLE: Record<StaffRole, string> = {
  super_admin: 'super_admin',
  admin: 'admin',
  content_lead: 'content_lead',
  question_setter: 'question_setter',
  reviewer: 'reviewer',
  support: 'support',
  finance: 'finance',
  analyst: 'analyst',
  // Legacy aliases
  moderator: 'content_lead',
  setter: 'question_setter',
  scheduler: 'analyst',
};

export function mapV2StaffRole(value: unknown): StaffRole | null {
  if (typeof value !== 'string') return null;
  if (value in V2_TO_UI_ROLE) return V2_TO_UI_ROLE[value];
  if (isStaffRole(value)) return value;
  return null;
}

export function mapUiRoleToV2(role: StaffRole | string): string {
  if (role in V2_TO_UI_ROLE) return role;
  if (isStaffRole(role)) return UI_TO_V2_ROLE[role];
  return 'support';
}

const ROLE_TABS: Record<StaffRole, ReadonlySet<AdminTab>> = {
  super_admin: new Set(ADMIN_TAB_IDS),
  admin: new Set(ADMIN_TAB_IDS.filter((t) => t !== 'staff' && t !== 'roles')),
  content_lead: new Set(['overview', 'authoring', 'pool', 'exams', 'review', 'analytics', 'coverage', 'reports', 'aiReports', 'battleReports', 'universities', 'learners', 'mentoring']),
  question_setter: new Set(['overview', 'authoring', 'pool', 'analytics', 'coverage']),
  reviewer: new Set(['overview', 'pool', 'review', 'analytics', 'coverage', 'reports']),
  support: new Set(['support', 'learners', 'billing', 'reports', 'aiReports', 'battleReports', 'mentoring', 'applications']),
  finance: new Set(['overview', 'billing', 'learners', 'analytics']),
  analyst: new Set(['overview', 'exams', 'telemetry', 'analytics', 'coverage', 'universities', 'learners']),
  // Legacy aliases
  setter: new Set(['overview', 'authoring', 'pool', 'exams', 'analytics', 'coverage', 'universities', 'mentoring', 'questionSets']),
  moderator: new Set(['overview', 'authoring', 'pool', 'exams', 'review', 'analytics', 'coverage', 'reports', 'aiReports', 'battleReports', 'universities', 'learners', 'mentoring', 'questionSets']),
  scheduler: new Set(['overview', 'pool', 'exams', 'telemetry', 'analytics', 'incidents', 'coverage', 'notifications', 'universities', 'learners']),
};

const ALL_ACCEPTED_ROLES: ReadonlySet<string> = new Set([
  ...STAFF_ROLES,
  'setter',
  'moderator',
  'scheduler',
]);

export function isStaffRole(value: unknown): value is StaffRole {
  return typeof value === 'string' && ALL_ACCEPTED_ROLES.has(value);
}

/** Tabs added with the Admin Studio redesign are gated purely by the RBAC permission map. */
const PERMISSION_TABS: Partial<Record<AdminTab, Permission>> = {
  ingestion: 'data.ingest',
  roles: 'users.manage',
};

export function canAccessAdminTab(
  role: string,
  tab: string,
  customPermissions?: readonly StaffModulePermission[] | null,
): boolean {
  if (!isStaffRole(role) || !(ADMIN_TAB_IDS as readonly string[]).includes(tab)) return false;
  if (role === 'super_admin' || tab === 'profile') return true; // everyone has a profile, even with no modules granted
  if (Array.isArray(customPermissions)) {
    const req = TAB_MODULE_REQUIREMENT[tab as AdminTab];
    return req ? customPermissions.includes(req) : false;
  }
  const permission = PERMISSION_TABS[tab as AdminTab];
  if (tab === 'roles') {
    // Only super_admin (or explicit staff_admin custom permission above) may manage People & Access / Roles.
    if (role === 'admin') return false;
    const design = designRoleFor(role);
    return design != null && grantFor(design, 'users.manage')?.scope === 'any';
  }
  if (permission) return can({ role }, permission);
  return ROLE_TABS[role].has(tab as AdminTab);
}

export function defaultWorkspaceTab(
  role: string,
  customPermissions?: readonly StaffModulePermission[] | null,
): AdminTab {
  if (Array.isArray(customPermissions)) {
    const first = ADMIN_TAB_IDS.find((tab) => tab !== 'profile' && canAccessAdminTab(role, tab, customPermissions));
    if (first) return first;
  }
  return role === 'support' ? 'support' : 'overview';
}
