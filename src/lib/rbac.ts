import type { StaffRole } from '../types/admin';

/**
 * Prep404 RBAC — 14 roles in 4 groups, scoped permissions (Figma W5 "Roles & permissions").
 *
 * Storage today: `public.staff_members.role` holds 5 staff roles (setter, moderator, scheduler,
 * support, super_admin) plus `assigned_subjects` for subject scope. Those map onto design roles
 * below; the other staff design roles (content lead, ingestion operator, finance, CMS editor)
 * are defined here so the matrix and `can()` are ready once the stored role list is widened.
 */

export type RoleGroup = 'learners' | 'institution' | 'content' | 'operations';

export type DesignRole =
  | 'guest' | 'student' | 'parent' | 'mentor'
  | 'school_admin'
  | 'question_setter' | 'reviewer' | 'ingestion_operator' | 'content_lead'
  | 'exam_scheduler' | 'support_agent' | 'finance' | 'cms_editor' | 'super_admin';

export type Permission =
  | 'site.view' | 'learn.use' | 'purchase' | 'child.progress'
  | 'questions.draft' | 'questions.publish' | 'data.ingest' | 'exams.schedule'
  | 'payments.verify' | 'refunds.approve' | 'users.manage' | 'analytics.view'
  | 'cms.edit' | 'audit.view';

/** F full · R read · E edit, not publish · U manage users · 2P full but needs a second approver. */
export type Level = 'F' | 'R' | 'E' | 'U' | '2P';
/** any = unrestricted · subject = own subjects · institution = own school · own = own records · content = content roles only · sample = free sample only */
export type Scope = 'any' | 'subject' | 'institution' | 'own' | 'content' | 'sample';

export interface Grant { level: Level; scope: Scope }

export const PERMISSIONS: Array<{ id: Permission; label: string }> = [
  { id: 'site.view', label: 'Public site' },
  { id: 'learn.use', label: 'Learn & exams' },
  { id: 'purchase', label: 'Buy / pay' },
  { id: 'child.progress', label: 'Child progress' },
  { id: 'questions.draft', label: 'Draft questions' },
  { id: 'questions.publish', label: 'Review & publish' },
  { id: 'data.ingest', label: 'Ingest data' },
  { id: 'exams.schedule', label: 'Schedule exams' },
  { id: 'payments.verify', label: 'Verify payments' },
  { id: 'refunds.approve', label: 'Refunds' },
  { id: 'users.manage', label: 'Users & roles' },
  { id: 'analytics.view', label: 'Analytics' },
  { id: 'cms.edit', label: 'Edit site/CMS' },
  { id: 'audit.view', label: 'Audit log' },
];

export const ROLES: Array<{ id: DesignRole; label: string; group: RoleGroup }> = [
  { id: 'guest', label: 'Guest', group: 'learners' },
  { id: 'student', label: 'Student', group: 'learners' },
  { id: 'parent', label: 'Parent / Guardian', group: 'learners' },
  { id: 'mentor', label: 'Mentor', group: 'learners' },
  { id: 'school_admin', label: 'School / NGO admin', group: 'institution' },
  { id: 'question_setter', label: 'Question setter', group: 'content' },
  { id: 'reviewer', label: 'Reviewer (subject expert)', group: 'content' },
  { id: 'ingestion_operator', label: 'Ingestion operator', group: 'content' },
  { id: 'content_lead', label: 'Content lead', group: 'content' },
  { id: 'exam_scheduler', label: 'Exam scheduler', group: 'operations' },
  { id: 'support_agent', label: 'Support agent', group: 'operations' },
  { id: 'finance', label: 'Finance', group: 'operations' },
  { id: 'cms_editor', label: 'Marketing / CMS editor', group: 'operations' },
  { id: 'super_admin', label: 'Super admin', group: 'operations' },
];

export const ROLE_GROUP_LABELS: Record<RoleGroup, string> = {
  learners: 'Learners', institution: 'Institution', content: 'Content', operations: 'Operations',
};

const g = (level: Level, scope: Scope = 'any'): Grant => ({ level, scope });

export const PERMISSION_MAP: Record<DesignRole, Partial<Record<Permission, Grant>>> = {
  guest: { 'site.view': g('R'), 'learn.use': g('R', 'sample') },
  student: { 'site.view': g('R'), 'learn.use': g('F'), purchase: g('F') },
  parent: { 'site.view': g('R'), purchase: g('F'), 'child.progress': g('R') },
  mentor: { 'site.view': g('R'), 'learn.use': g('R', 'subject'), 'child.progress': g('R', 'subject') },
  school_admin: {
    'site.view': g('R'), 'learn.use': g('R', 'institution'), purchase: g('F', 'institution'),
    'child.progress': g('R', 'institution'), 'users.manage': g('U', 'institution'), 'analytics.view': g('R', 'institution'),
  },
  question_setter: { 'learn.use': g('R'), 'questions.draft': g('F', 'subject') },
  reviewer: {
    'learn.use': g('R'), 'questions.draft': g('E', 'subject'), 'questions.publish': g('F', 'subject'),
    'analytics.view': g('R', 'subject'),
  },
  ingestion_operator: { 'questions.draft': g('E'), 'data.ingest': g('F') },
  content_lead: {
    'learn.use': g('R'), 'questions.draft': g('F'), 'questions.publish': g('F'), 'data.ingest': g('F'),
    'exams.schedule': g('F'), 'users.manage': g('U', 'content'), 'analytics.view': g('R'), 'audit.view': g('R'),
  },
  exam_scheduler: { 'learn.use': g('R'), 'exams.schedule': g('F'), 'analytics.view': g('R') },
  support_agent: {
    'site.view': g('R'), 'learn.use': g('R'), 'payments.verify': g('R'), 'users.manage': g('U', 'own'),
    'analytics.view': g('R'),
  },
  finance: { 'payments.verify': g('F'), 'refunds.approve': g('2P'), 'analytics.view': g('R'), 'audit.view': g('R') },
  cms_editor: { 'analytics.view': g('R'), 'cms.edit': g('F') },
  super_admin: {
    'site.view': g('F'), 'learn.use': g('F'), purchase: g('F'), 'child.progress': g('F'),
    'questions.draft': g('F'), 'questions.publish': g('F'), 'data.ingest': g('F'), 'exams.schedule': g('F'),
    'payments.verify': g('F'), 'refunds.approve': g('2P'), 'users.manage': g('F'), 'analytics.view': g('F'),
    'cms.edit': g('F'), 'audit.view': g('R'),
  },
};

/** Stored staff_members.role → design role. */
export const STORED_ROLE_TO_DESIGN: Record<StaffRole, DesignRole> = {
  super_admin: 'super_admin',
  admin: 'super_admin',
  content_lead: 'content_lead',
  question_setter: 'question_setter',
  reviewer: 'reviewer',
  support: 'support_agent',
  finance: 'finance',
  analyst: 'exam_scheduler',
  // Legacy aliases
  setter: 'question_setter',
  moderator: 'reviewer',
  scheduler: 'exam_scheduler',
};

export function designRoleFor(role: string): DesignRole | null {
  return (STORED_ROLE_TO_DESIGN as Record<string, DesignRole>)[role] ?? null;
}

export interface ScopeTarget {
  /** Kind of target the action touches. Omit or 'any' for a global check ("can do this anywhere?"). */
  kind?: 'any' | 'subject' | 'institution' | 'own';
  subject?: string;
  institutionId?: string;
  ownerId?: string;
}

export interface Actor {
  role: string;
  userId?: string;
  subjects?: string[];
  institutionId?: string;
}

function resolveDesignRole(role: string): DesignRole | null {
  return designRoleFor(role) ?? (ROLES.some((r) => r.id === role) ? (role as DesignRole) : null);
}

/**
 * Can `actor` exercise `permission` on `target`? Scoped grants only match a target inside their scope;
 * a check without a target asks whether the actor holds the permission at all (used to show/hide nav).
 */
export function can(actor: Actor | null | undefined, permission: Permission, target: ScopeTarget = {}): boolean {
  if (!actor) return false;
  const role = resolveDesignRole(actor.role);
  if (!role) return false;
  const grant = PERMISSION_MAP[role][permission];
  if (!grant) return false;
  if (grant.scope === 'any' || !target.kind || target.kind === 'any') return true;
  switch (grant.scope) {
    case 'subject':
      // Empty assigned_subjects means "not yet restricted" in the existing staff directory.
      return !actor.subjects?.length || (target.subject != null && actor.subjects.includes(target.subject));
    case 'institution':
      return target.institutionId != null && target.institutionId === actor.institutionId;
    case 'own':
      return target.ownerId != null && target.ownerId === actor.userId;
    default:
      return false;
  }
}

export function grantFor(role: DesignRole, permission: Permission): Grant | undefined {
  return PERMISSION_MAP[role][permission];
}

/** True when this permission's grant demands a second, different approver (refunds). */
export function needsSecondApprover(actor: Actor | null | undefined, permission: Permission): boolean {
  const role = actor ? resolveDesignRole(actor.role) : null;
  return role ? PERMISSION_MAP[role][permission]?.level === '2P' : false;
}

/** A 2P action is final only once two distinct, permitted staff have approved it. */
export function isDualApproved(approvals: Actor[], permission: Permission): boolean {
  const ids = new Set(approvals.filter((a) => a.userId && can(a, permission)).map((a) => a.userId));
  return ids.size >= 2;
}
