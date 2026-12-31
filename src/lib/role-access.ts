import type { Portal, PortalAccess, PortalAccessChoice, StaffModulePermission, StaffRole, StaffUser } from '../types/admin';
import { can, designRoleFor, grantFor, type Permission } from './rbac.ts';

export const PORTAL_TAB_CATALOG: Record<Portal, ReadonlyArray<{ id: string; label: string }>> = {
  admin: [
    { id: 'overview', label: 'Overview' },
    { id: 'analytics', label: 'Item Analytics' },
    { id: 'coverage', label: 'Coverage Matrix' },
    { id: 'authoring', label: 'Authoring Studio' },
    { id: 'pool', label: 'Question Pool' },
    { id: 'review', label: 'Review Queue' },
    { id: 'ingestion', label: 'Ingestion' },
    { id: 'questionSets', label: 'Question Sets' },
    { id: 'universities', label: 'Universities & Blueprints' },
    { id: 'exams', label: 'Exams & Deploy' },
    { id: 'telemetry', label: 'Live Telemetry' },
    { id: 'notifications', label: 'Notifications' },
    { id: 'panda', label: 'Panda Events & Gifts' },
    { id: 'learners', label: 'Learners' },
    { id: 'mentoring', label: 'Mentoring' },
    { id: 'support', label: 'Support Desk' },
    { id: 'reports', label: 'Question Reports' },
    { id: 'aiReports', label: 'AI Reports' },
    { id: 'battleReports', label: 'Battle Reports' },
    { id: 'applications', label: 'Applications' },
    { id: 'billing', label: 'Billing & Payments' },
    { id: 'audit', label: 'Changes' },
    { id: 'logs', label: 'Logs' },
    { id: 'aiWork', label: 'AI at work' },
    { id: 'health', label: 'System Health' },
    { id: 'incidents', label: 'Incidents' },
    { id: 'settings', label: 'Settings' },
  ],
  staff: [
    { id: 'classes', label: 'Classes & Assignments' },
    { id: 'setter', label: 'Question Setter Studio' },
    { id: 'curriculum', label: 'Subjects, Chapters & Topics' },
    { id: 'blueprints', label: 'University Blueprints' },
    { id: 'questionSets', label: 'Model Tests & Papers' },
    { id: 'exams', label: 'Exam Scheduler & Topics' },
    { id: 'cohorts', label: 'Batches, Plans & Cohorts' },
    { id: 'stats', label: 'Platform Stats' },
  ],
  mentor: [
    { id: 'open', label: 'Inbox (Open)' },
    { id: 'mine', label: 'My Sessions' },
    { id: 'answered', label: 'Answered' },
    { id: 'closed', label: 'Closed' },
    { id: 'all', label: 'All Threads' },
  ],
};

const STAFF_ERROR_MESSAGES: Record<string, string> = {
  already_staff: 'This person already has access. Update their portals and tabs in the directory below.',
  account_deleted: 'This person deleted their Prep404 account. Use a different email address.',
  not_waiting: 'No invitation is waiting for this person, or an invitation was sent less than a minute ago.',
  too_many_invites: 'Too many invitation emails were sent recently. Wait a few minutes and try again.',
};

export function errorMessageForStaffCode(code: unknown, fallback: string): string {
  if (typeof code === 'string' && code in STAFF_ERROR_MESSAGES) {
    return STAFF_ERROR_MESSAGES[code];
  }
  return fallback;
}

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
  panda: 'exams',
  learners: 'learners',
  mentoring: 'support',
  support: 'support',
  reports: 'support',
  aiReports: 'support',
  battleReports: 'support',
  billing: 'billing',
  audit: 'audit',
  logs: 'audit',
  aiWork: 'audit',
  health: 'audit',
  incidents: 'audit',
  staff: 'staff_admin',
  roles: 'staff_admin',
  applications: 'support',
  settings: 'audit',
};

export const ADMIN_TAB_IDS = [
  'overview', 'authoring', 'pool', 'exams', 'telemetry', 'review', 'analytics', 'audit', 'logs', 'aiWork',
  'health', 'incidents', 'coverage', 'support', 'reports', 'aiReports', 'battleReports', 'staff', 'notifications', 'panda',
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
  logs: '/logs',
  aiWork: '/ai-at-work',
  health: '/health',
  incidents: '/incidents',
  coverage: '/coverage',
  support: '/support',
  reports: '/reports',
  aiReports: '/ai-reports',
  battleReports: '/battle-reports',
  staff: '/staff',
  notifications: '/notifications',
  panda: '/panda',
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
  access?: PortalAccess | null,
): boolean {
  if (!isStaffRole(role) || !(ADMIN_TAB_IDS as readonly string[]).includes(tab)) return false;
  if (role === 'super_admin' || tab === 'profile') return true; // everyone has a profile, even with no modules granted
  if (access != null) {
    if (tab === 'staff' || tab === 'roles') return false;
    return Array.isArray(access.admin) && access.admin.includes(tab);
  }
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

/** For a signed-in person whose access could not be read: no section is shown, because the usual ones for the role may
 *  be more than a super admin granted. A super admin has every section. */
export function withoutCheckedAccess<U extends { role: string }>(user: U) {
  return user.role === 'super_admin' ? user : { ...user, permissions: [], access: { admin: [] }, accessUnchecked: true };
}

export function defaultWorkspaceTab(
  role: string,
  customPermissions?: readonly StaffModulePermission[] | null,
  access?: PortalAccess | null,
): AdminTab {
  if (access != null && role !== 'super_admin') {
    const first = ADMIN_TAB_IDS.find((tab) => tab !== 'profile' && canAccessAdminTab(role, tab, customPermissions, access));
    return first ?? 'overview';
  }
  if (Array.isArray(customPermissions)) {
    const first = ADMIN_TAB_IDS.find((tab) => tab !== 'profile' && canAccessAdminTab(role, tab, customPermissions));
    if (first) return first;
  }
  return role === 'support' ? 'support' : 'overview';
}

export function canAuthorQuestions(user: Pick<StaffUser, 'role' | 'access'>): boolean {
  if (user.role === 'super_admin') return true;
  if (user.access != null) {
    return Boolean(user.access.admin?.some((t) => t === 'authoring' || t === 'pool' || t === 'questionSets'));
  }
  return QUESTION_AUTHOR_ROLES.has(user.role);
}

export function canScheduleExams(user: Pick<StaffUser, 'role' | 'access'>): boolean {
  if (user.role === 'super_admin') return true;
  if (user.access != null) {
    return Boolean(user.access.admin?.includes('exams'));
  }
  return EXAM_SCHEDULER_ROLES.has(user.role);
}

export function canViewExamResults(user: Pick<StaffUser, 'role' | 'access'>): boolean {
  if (user.role === 'super_admin') return true;
  if (user.access != null) {
    return Boolean(user.access.admin?.includes('telemetry'));
  }
  return EXAM_SCHEDULER_ROLES.has(user.role);
}

export function canReviewQuestions(user: Pick<StaffUser, 'role' | 'access'>): boolean {
  if (user.role === 'super_admin') return true;
  if (user.access != null) {
    return Boolean(user.access.admin?.includes('review'));
  }
  return REVIEW_ROLES.has(user.role);
}

const LEGACY_MENTOR_ROLES = new Set<StaffRole>(['question_setter', 'reviewer', 'content_lead', 'admin', 'setter', 'moderator']);

/** Pre-ticks the portals and tabs an older role-based account already receives. */
export function defaultPortalAccessForRole(
  role: StaffRole,
  customPermissions?: readonly StaffModulePermission[] | null,
): PortalAccessChoice {
  if (role === 'super_admin') return 'full';
  const adminTabs = PORTAL_TAB_CATALOG.admin
    .map((t) => t.id)
    .filter((tab) => canAccessAdminTab(role, tab, customPermissions, null));

  const modules = new Set<StaffModulePermission>(
    Array.isArray(customPermissions) ? customPermissions : defaultModulesForRole(role),
  );
  const staffTabs: string[] = [];
  if (modules.has('classrooms')) staffTabs.push('classes');
  if (modules.has('questions')) staffTabs.push('setter', 'curriculum');
  if (modules.has('blueprints')) staffTabs.push('blueprints');
  if (modules.has('questions') || modules.has('exams')) staffTabs.push('questionSets');
  if (modules.has('exams')) staffTabs.push('exams');
  if (modules.has('billing')) staffTabs.push('cohorts');
  if (modules.has('stats')) staffTabs.push('stats');

  const mentorTabs = LEGACY_MENTOR_ROLES.has(role) ? PORTAL_TAB_CATALOG.mentor.map((t) => t.id) : [];

  const out: PortalAccess = {};
  if (adminTabs.length) out.admin = adminTabs;
  if (staffTabs.length) out.staff = staffTabs;
  if (mentorTabs.length) out.mentor = mentorTabs;
  return out;
}
