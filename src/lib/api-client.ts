import type { Session } from '@supabase/supabase-js';
import {
  ProfileDetails,
  QuestionDraft,
  DeployedExamMetadata,
  TelemetryData,
  StaffDirectoryEntry,
  StaffUser,
  AdminOverviewStats,
  CurriculumSubject,
  QuestionBankPage,
  QuestionTargetOption,
  BroadcastNotificationPayload,
  NotificationHistoryResponse,
  BillingTransactionItem,
  BillingSummary,
  BillingSettings,
  SmsCandidate,
  MentorRequestItem,
  MentorMessage,
  MentorStats,
  StaffModulePermission,
  StaffRole,
  PortalAccess,
  PortalAccessChoice,
  QuestionSetSummary,
  QuestionSetInput,
  PassageKind,
} from '../types/admin';
import { errorMessageForStaffCode, mapUiRoleToV2, mapV2StaffRole, withoutCheckedAccess } from './role-access';
import { getSupabaseBrowserClient } from './supabase-client';
import { ensureStaffAccessInSync } from './access-sync.ts';
import { marksPerQuestion } from './exam-marks';
import type { LogLine, LogQuery } from './log-lines';
import type { AiWork } from './ai-work';
import type { AuditRow } from './audit-changes';
import type { PandaEvent, PandaEventInput, PandaGiftInput } from './panda';

const BASE_URL = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4140').replace(/\/+$/, '');
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function toV2Difficulty(value: unknown): 'easy' | 'medium' | 'hard' {
  if (value === 'easy' || value === 'medium' || value === 'hard') return value;
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 1) return 'easy';
  if (n <= 2) return 'medium';
  return 'hard';
}

function fromV2Difficulty(value: unknown): number {
  if (typeof value === 'number') return value;
  if (value === 'easy') return 1;
  if (value === 'hard') return 2.5;
  return 1.5;
}

function toV2QuestionStatus(status?: string): string | undefined {
  if (!status || status === 'all') return undefined;
  if (status === 'under_review') return 'in_review';
  if (status === 'archived') return 'retired';
  return status;
}

function fromV2QuestionStatus(status?: string): QuestionDraft['status'] {
  if (status === 'in_review') return 'under_review';
  if (status === 'draft' || status === 'approved' || status === 'rejected') return status;
  if (status === 'retired') return 'rejected';
  return 'under_review';
}

function slugify(text: string, maxLen = 48): string {
  const cleaned = text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, maxLen);
  return cleaned || 'item';
}

function extractRoleFromSession(session: Session | null): StaffRole | null {
  if (!session?.access_token) return null;
  const metaRole = session.user?.app_metadata?.prep404_staff_role;
  const mappedMeta = mapV2StaffRole(metaRole);
  if (mappedMeta) return mappedMeta;
  try {
    const payloadPart = session.access_token.split('.')[1];
    if (!payloadPart) return null;
    const base64 = payloadPart.replace(/-/g, '+').replace(/_/g, '/');
    const payload = JSON.parse(atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, '='))) as {
      app_metadata?: { prep404_staff_role?: unknown };
    };
    return mapV2StaffRole(payload.app_metadata?.prep404_staff_role);
  } catch {
    return null;
  }
}

function mapIncidentSeverity(severity: string): 'low' | 'medium' | 'high' {
  if (severity === 'critical') return 'high';
  if (severity === 'major') return 'medium';
  return 'low';
}

function mapIncidentKind(category: string): 'leak' | 'wrong_key' | 'outage' | 'cheating' | 'other' {
  if (category === 'leak' || category === 'wrong_key' || category === 'outage' || category === 'cheating' || category === 'other') {
    return category;
  }
  if (category === 'content' || category === 'scoring') return 'wrong_key';
  if (category === 'access' || category === 'submission') return 'outage';
  return 'other';
}

function mapSupportCategory(category: string): 'payment' | 'exam' | 'account' | 'content' | 'bug' | 'other' {
  if (['payment', 'exam', 'account', 'content', 'bug', 'other'].includes(category)) {
    return category as 'payment' | 'exam' | 'account' | 'content' | 'bug' | 'other';
  }
  if (category === 'account_access' || category === 'profile_update') return 'account';
  if (category === 'exam_access') return 'exam';
  if (category === 'learning_progress') return 'content';
  return 'other';
}

function mapInstitutionKind(system?: string): 'public_university' | 'engineering' | 'medical' | 'private_university' | 'college' | 'school' {
  const s = (system || '').toLowerCase();
  if (s.includes('engineer')) return 'engineering';
  if (s.includes('medical')) return 'medical';
  if (s.includes('private')) return 'private_university';
  if (s.includes('college')) return 'college';
  if (s.includes('school')) return 'school';
  return 'public_university';
}

function mapProgramTrack(track?: string): 'engineering' | 'science' | 'business' | 'arts' | 'medical' | 'law' | 'other' {
  const t = (track || '').toLowerCase();
  if (t.includes('engineer') || t === 'architecture') return 'engineering';
  if (t.includes('science') || t === 'pharmacy') return 'science';
  if (t.includes('business')) return 'business';
  if (t.includes('art') || t.includes('humanit')) return 'arts';
  if (t.includes('med')) return 'medical';
  if (t.includes('law')) return 'law';
  return 'other';
}

function mapProgramDegree(degree?: string): 'bachelor' | 'diploma' | 'masters' {
  const d = (degree || '').toLowerCase();
  if (d.includes('diploma')) return 'diploma';
  if (d.includes('master')) return 'masters';
  return 'bachelor';
}

async function parseError(res: Response, fallback: string): Promise<string> {
  const data = await res.json().catch(() => ({}));
  const code = data?.code || data?.error;
  const mapped = errorMessageForStaffCode(code, '');
  if (mapped) return mapped;
  // a refused field comes back as a list of issues; the first one says what to fix
  const issue = Array.isArray(data?.issues) ? data.issues.find((i: any) => typeof i?.message === 'string') : null;
  return data.message || issue?.message || data.error || fallback;
}

/** Thrown when the user signed out while their staff access was being checked. */
export class SignedOutDuringSync extends Error {
  constructor() { super('Signed out while staff access was being checked.'); }
}

export class AdminApiClient {
  private static token: string | null = null;
  private static currentRole: string = '';
  private static examSlugToId = new Map<string, string>();
  private static examMetaBySlug = new Map<string, DeployedExamMetadata>();
  private static questionVersionCache = new Map<string, number>();
  private static catalogCache: any[] | null = null;

  static setAuth(token: string, role: string) {
    this.token = token;
    this.currentRole = role;
  }

  static clearAuth() {
    this.token = null;
    this.currentRole = '';
    this.examSlugToId.clear();
    this.examMetaBySlug.clear();
    this.questionVersionCache.clear();
    this.catalogCache = null;
  }

  /** Bumped by logout, so a sync still waiting when the user signs out cannot bring the session back. */
  private static authEpoch = 0;

  /** A stale staff sign-in is repaired here, before any page asks for data (see access-sync.ts). */
  static async syncedSession(session: Session): Promise<Session> {
    const supabase = getSupabaseBrowserClient();
    const epoch = this.authEpoch;
    let fresh: Session | null = null;
    const out = await ensureStaffAccessInSync(BASE_URL, session.access_token, async () => {
      const { data } = await supabase.auth.refreshSession();
      fresh = data.session ?? null;
      return fresh?.access_token ?? null;
    });
    if (this.authEpoch !== epoch) throw new SignedOutDuringSync();
    if (out.error) console.warn(out.error);
    return out.repaired && fresh ? fresh : session;
  }

  static setSessionFromSupabase(session: Session): StaffUser {
    const role = extractRoleFromSession(session);
    if (!role) {
      throw new Error('This account does not have Prep404 staff access.');
    }
    this.setAuth(session.access_token, role);
    const meta = (session.user.user_metadata || {}) as Record<string, unknown>;
    return {
      userId: session.user.id,
      email: session.user.email || '',
      name: String(meta.full_name || meta.name || session.user.email || 'Staff'),
      role,
      token: session.access_token,
    };
  }

  static async restoreSession(): Promise<StaffUser | null> {
    if (typeof window === 'undefined') return null;
    try {
      const supabase = getSupabaseBrowserClient();
      const { data } = await supabase.auth.getSession();
      if (!data.session) {
        this.clearAuth();
        return null;
      }
      try {
        return this.setSessionFromSupabase(await this.syncedSession(data.session));
      } catch (e) {
        if (e instanceof SignedOutDuringSync) return null;   // logout already cleaned up; don't touch a newer session
        await supabase.auth.signOut({ scope: 'local' }).catch(() => {});
        this.clearAuth();
        return null;
      }
    } catch {
      this.clearAuth();
      return null;
    }
  }

  static subscribeAuthChanges(onChange: (user: StaffUser | null) => void): () => void {
    if (typeof window === 'undefined') return () => {};
    try {
      const supabase = getSupabaseBrowserClient();
      const { data } = supabase.auth.onAuthStateChange((_event, session) => {
        if (!session) {
          this.clearAuth();
          onChange(null);
          return;
        }
        try {
          onChange(this.setSessionFromSupabase(session));
        } catch {
          this.clearAuth();
          onChange(null);
        }
      });
      return () => data.subscription.unsubscribe();
    } catch {
      return () => {};
    }
  }

  static restoreAuth(): StaffUser | null {
    return null;
  }

  static getHeaders(hasBody = false): Record<string, string> {
    const headers: Record<string, string> = {
      Accept: 'application/json',
    };
    if (hasBody) {
      headers['Content-Type'] = 'application/json';
    }
    if (this.token) {
      headers['Authorization'] = `Bearer ${this.token}`;
    }
    return headers;
  }

  static async login(identifier: string, password: string): Promise<StaffUser> {
    const supabase = getSupabaseBrowserClient();
    const { data, error } = await supabase.auth.signInWithPassword({
      email: identifier.trim(),
      password,
    });
    if (error || !data.session) {
      throw new Error(error?.message || 'Invalid staff credentials');
    }
    try {
      const user = this.setSessionFromSupabase(await this.syncedSession(data.session));
      const access = await this.fetchMyStaffAccess().catch(() => null);
      if (access) {
        return {
          ...user,
          role: mapV2StaffRole(access.role) || user.role,
          permissions: access.customPermissions ?? null,
          effectivePermissions: access.permissions,
          access: access.access ?? null,
        };
      }
      return withoutCheckedAccess(user);
    } catch (roleError) {
      if (!(roleError instanceof SignedOutDuringSync)) await supabase.auth.signOut({ scope: 'local' }).catch(() => {});
      throw roleError;
    }
  }

  static async logout(): Promise<void> {
    this.authEpoch++;
    try {
      const supabase = getSupabaseBrowserClient();
      await supabase.auth.signOut();
    } catch {
      // Ignore if Supabase env is unavailable
    } finally {
      this.clearAuth();
    }
  }

  // ---------- Helpers ----------

  private static mapV2Question(q: any): QuestionDraft & { version?: number } {
    if (q.id && q.version) {
      this.questionVersionCache.set(q.id, Number(q.version));
    }
    const rawOptions = Array.isArray(q.options) ? q.options : [];
    const options = rawOptions.map((option: any, index: number) => ({
      id: String.fromCharCode(65 + index),
      text: option.body || option.text || '',
      isCorrect: Boolean(option.isCorrect ?? option.is_correct),
    }));
    const correct = options.find((o: any) => o.isCorrect);
    const stem = q.stem || q.questionText || q.question_text || '';
    const appearances = Array.isArray(q.exams)
      ? q.exams.map((e: any) => ({
          examId: e.examId || e.id,
          examTitle: e.title || '',
          status: e.status === 'closed' ? 'ended' : e.status || 'draft',
          isUpcoming: e.status === 'scheduled' || e.status === 'live',
        }))
      : [];

    const rawSources = Array.isArray(q.sources)
      ? q.sources
      : typeof q.sources === 'string'
      ? (() => { try { return JSON.parse(q.sources); } catch { return []; } })()
      : [];
    const firstInst = rawSources[0]?.institutionCode ? String(rawSources[0].institutionCode).toUpperCase() : null;
    const hasBn = /[\u0980-\u09FF]/.test(stem);
    const hasLatin = /[A-Za-z]/.test(stem);
    const inferredLang: QuestionDraft['language'] = hasBn && hasLatin ? 'mixed' : hasBn ? 'bangla' : 'english';

    return {
      id: q.id,
      subjectId: String(q.subject_id ?? q.subjectId ?? ''),
      subjectName: q.subject_name || q.subjectName || '',
      topicId: String(q.topic_id ?? q.topicId ?? ''),
      topicName: q.topic_name || q.topicName || '',
      questionText: stem,
      hasMath: /\$[^$]+\$/.test(stem),
      options,
      correctOption: correct?.id || 'A',
      explanation: q.explanation || '',
      hints: Array.isArray(q.hints) ? q.hints : [],
      difficulty: fromV2Difficulty(q.difficulty),
      passageId: q.passage_id ?? q.passageId ?? null,
      sources: rawSources,
      targetUniversityId: firstInst,
      targetUniversityName: firstInst,
      targetTrack: null,
      language: inferredLang,
      optionCount: options.length,
      correctOptionCount: options.filter((o: any) => o.isCorrect).length,
      isExamReady: q.status === 'approved' && options.length >= 2 && options.filter((o: any) => o.isCorrect).length === 1,
      examAppearances: appearances,
      setterName: q.created_by ? String(q.created_by).slice(0, 8) : 'Faculty',
      status: fromV2QuestionStatus(q.status),
      createdAt: q.created_at || q.createdAt,
      version: Number(q.version || 1),
    };
  }

  private static toV2QuestionBody(draft: QuestionDraft) {
    const options = (draft.options || []).map((o) => ({
      body: o.text,
      isCorrect: o.id === draft.correctOption || Boolean(o.isCorrect),
    }));
    const existingSources = Array.isArray(draft.sources) ? draft.sources : [];
    const targetCode = draft.targetUniversityId ? String(draft.targetUniversityId).toUpperCase() : null;
    const sources = targetCode
      ? existingSources[0]?.institutionCode?.toUpperCase() === targetCode
        ? existingSources
        : [{ institutionCode: targetCode }, ...existingSources.slice(1)]
      : existingSources.slice(1);
    return {
      stem: draft.questionText,
      explanation: draft.explanation || undefined,
      hints: Array.isArray(draft.hints) ? draft.hints.map((h) => h.trim()).filter(Boolean).slice(0, 5) : [],
      topicId: Number(draft.topicId),
      difficulty: toV2Difficulty(draft.difficulty),
      passageId: draft.passageId ?? undefined,
      options,
      sources,
    };
  }

  private static async resolveExamId(slugOrId: string): Promise<string> {
    if (UUID_RE.test(slugOrId)) return slugOrId;
    const cached = this.examSlugToId.get(slugOrId);
    if (cached) return cached;
    await this.fetchActiveExams();
    const after = this.examSlugToId.get(slugOrId);
    if (!after) throw new Error(`Exam "${slugOrId}" not found.`);
    return after;
  }

  // ---------- Questions ----------

  static async createQuestion(draft: QuestionDraft): Promise<{ success: boolean; question: QuestionDraft }> {
    const res = await fetch(`${BASE_URL}/api/v2/management/questions`, {
      method: 'POST',
      headers: this.getHeaders(true),
      body: JSON.stringify(this.toV2QuestionBody(draft)),
    });
    if (!res.ok) throw new Error(await parseError(res, 'Failed to create question'));
    const data = await res.json();
    if (data.id) this.questionVersionCache.set(data.id, 1);
    return { success: true, question: { ...draft, id: data.id, status: 'under_review' } };
  }

  static async updateQuestion(id: string, draft: QuestionDraft): Promise<void> {
    let hydratedDraft = draft;
    if (draft.passageId === undefined || draft.sources === undefined) {
      try {
        const detail = await fetch(`${BASE_URL}/api/v2/management/questions/${encodeURIComponent(id)}`, {
          headers: this.getHeaders(),
        });
        if (detail.ok) {
          const existing = await detail.json();
          const existingSources = Array.isArray(existing.sources) ? existing.sources : [];
          hydratedDraft = {
            ...draft,
            passageId: draft.passageId === undefined ? existing.passage_id ?? null : draft.passageId,
            sources: draft.sources === undefined ? existingSources : draft.sources,
          };
        }
      } catch {
        // Proceed with caller-supplied draft if pre-fetch fails
      }
    }
    const res = await fetch(`${BASE_URL}/api/v2/management/questions/${encodeURIComponent(id)}`, {
      method: 'PUT',
      headers: this.getHeaders(true),
      body: JSON.stringify(this.toV2QuestionBody(hydratedDraft)),
    });
    if (!res.ok) throw new Error(await parseError(res, 'Unable to submit correction'));
    const data = await res.json().catch(() => ({}));
    if (data.version) this.questionVersionCache.set(id, Number(data.version));
  }

  static async fetchQuestionHistory(id: string): Promise<any[]> {
    const res = await fetch(`${BASE_URL}/api/v2/management/questions/${encodeURIComponent(id)}`, {
      headers: this.getHeaders(),
    });
    if (!res.ok) throw new Error(await parseError(res, 'Unable to load revision history'));
    const data = await res.json();
    const revisions = (data.revisions || []).map((r: any) => ({
      version: r.version,
      editedBy: r.edited_by,
      note: r.note,
      createdAt: r.at,
      type: 'revision',
    }));
    const reviews = (data.reviews || []).map((r: any) => ({
      decision: r.decision,
      reviewedBy: r.reviewer_id,
      note: r.note,
      createdAt: r.at,
      type: 'review',
    }));
    return [...revisions, ...reviews].sort(
      (a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime(),
    );
  }

  private static applyQuestionBankClientFilters(
    questions: QuestionDraft[],
    params: { institutionId?: string; language?: string; readiness?: string },
  ): QuestionDraft[] {
    let mapped = questions;
    if (params.institutionId && params.institutionId !== 'all') {
      const target = params.institutionId.toUpperCase();
      mapped = mapped.filter((q) =>
        (q.sources || []).some((s) => s.institutionCode?.toUpperCase() === target) || q.targetUniversityId?.toUpperCase() === target);
    }
    if (params.language && params.language !== 'all') {
      mapped = mapped.filter((q) => q.language === params.language);
    }
    if (params.readiness === 'exam_ready' || params.readiness === 'ready') {
      mapped = mapped.filter((q) => Boolean(q.isExamReady));
    } else if (params.readiness === 'needs_review') {
      mapped = mapped.filter((q) => !q.isExamReady);
    }
    return mapped;
  }

  static async fetchQuestionBank(
    params: {
      subjectId?: string;
      topicId?: string;
      search?: string;
      difficulty?: string;
      institutionId?: string;
      track?: string;
      language?: string;
      readiness?: string;
      /** Filtered by the server, so totals and pages stay right. */
      status?: 'approved';
      limit?: number;
      offset?: number;
    } = {},
  ): Promise<QuestionBankPage> {
    const buildUrl = (limit: number, offset: number) => {
      const url = new URL(`${BASE_URL}/api/v2/management/questions`);
      if (params.subjectId && params.subjectId !== 'all') url.searchParams.set('subjectId', params.subjectId);
      if (params.topicId && params.topicId !== 'all') url.searchParams.set('topicId', params.topicId);
      const trimmedSearch = params.search?.trim();
      if (trimmedSearch && trimmedSearch.length >= 2) url.searchParams.set('search', trimmedSearch);
      if (params.difficulty && params.difficulty !== 'all') {
        url.searchParams.set('difficulty', toV2Difficulty(params.difficulty));
      }
      if (params.readiness === 'ready' || params.readiness === 'exam_ready' || params.status === 'approved') url.searchParams.set('status', 'approved');
      url.searchParams.set('limit', String(limit));
      url.searchParams.set('offset', String(offset));
      return url.toString();
    };

    const fetchPage = async (limit: number, offset: number) => {
      const res = await fetch(buildUrl(limit, offset), { headers: this.getHeaders() });
      if (!res.ok) {
        throw new Error(
          res.status === 401 || res.status === 403
            ? 'Your staff session cannot access the question bank. Sign in again or contact an administrator.'
            : await parseError(res, 'Failed to fetch question bank'),
        );
      }
      return res.json();
    };

    const pageLimit = Math.max(1, params.limit || 50);
    const pageOffset = Math.max(0, params.offset || 0);
    const clientFiltered = Boolean(
      (params.institutionId && params.institutionId !== 'all') ||
      (params.language && params.language !== 'all') ||
      (params.readiness && params.readiness !== 'all'),
    );

    if (!clientFiltered) {
      const data = await fetchPage(Math.min(100, pageLimit), pageOffset);
      return {
        questions: (data.questions || []).map((q: any) => this.mapV2Question(q)),
        total: Number(data.total) || 0,
      };
    }

    const filtered: QuestionDraft[] = [];
    let scanOffset = 0;
    let totalRaw = Infinity;
    const maxPages = 20;
    let exhaustedBatch = false;
    for (let page = 0; page < maxPages && scanOffset < totalRaw; page++) {
      const data = await fetchPage(100, scanOffset);
      const rawBatch = Array.isArray(data.questions) ? data.questions : [];
      totalRaw = Number(data.total ?? rawBatch.length) || 0;
      const mapped = rawBatch.map((q: any) => this.mapV2Question(q));
      filtered.push(...this.applyQuestionBankClientFilters(mapped, params));
      scanOffset += rawBatch.length;
      if (rawBatch.length < 100) {
        exhaustedBatch = true;
        break;
      }
    }
    const truncated = !exhaustedBatch && scanOffset < totalRaw;

    return {
      questions: filtered.slice(pageOffset, pageOffset + pageLimit),
      total: filtered.length,
      truncated,
    };
  }

  static async reviewQuestion(
    id: string,
    decision: 'approved' | 'rejected' | 'approve' | 'reject' | 'request_changes',
    notes?: string,
    version?: number,
  ): Promise<void> {
    let ver = version ?? this.questionVersionCache.get(id);
    if (!ver) {
      const detail = await fetch(`${BASE_URL}/api/v2/management/questions/${encodeURIComponent(id)}`, {
        headers: this.getHeaders(),
      });
      if (detail.ok) {
        const d = await detail.json();
        ver = Number(d.version || 1);
      } else {
        ver = 1;
      }
    }
    const v2Decision = decision === 'approved' ? 'approve' : decision === 'rejected' ? 'reject' : decision;
    const res = await fetch(`${BASE_URL}/api/v2/management/questions/${encodeURIComponent(id)}/review`, {
      method: 'POST',
      headers: this.getHeaders(true),
      body: JSON.stringify({
        decision: v2Decision,
        version: ver,
        note: notes?.trim() || undefined,
      }),
    });
    if (!res.ok) throw new Error(await parseError(res, 'Unable to save review decision'));
  }

  // ---------- Exams & Telemetry ----------

  private static async createV2Exam(examPayload: {
    title: string;
    track: string;
    durationMinutes: number;
    totalMarks: number;
    negativeMark: number;
    questionCount: number;
    targetUniversityId?: string | null;
    questionIds?: string[];
    startsAt?: string | null;
    endsAt?: string | null;
  }): Promise<{ id: string; slug: string; linkedQuestionCount: number }> {
    const slug = `${slugify(examPayload.title, 40)}-${Date.now().toString(36).slice(-5)}`;
    const opensAt = examPayload.startsAt ? new Date(examPayload.startsAt).toISOString() : new Date(Date.now() + 5 * 60_000).toISOString();
    const durationMin = Math.max(1, Number(examPayload.durationMinutes) || 30);
    const closesAt = examPayload.endsAt
      ? new Date(examPayload.endsAt).toISOString()
      : new Date(new Date(opensAt).getTime() + Math.max(durationMin, 60) * 60_000).toISOString();

    let questionIds = Array.isArray(examPayload.questionIds) ? examPayload.questionIds.filter(Boolean) : [];
    if (questionIds.length === 0) {
      const bank = await this.fetchQuestionBank({ readiness: 'ready', limit: Math.min(300, examPayload.questionCount || 20) });
      questionIds = bank.questions.map((q) => q.id!).filter(Boolean).slice(0, examPayload.questionCount || 20);
    }
    if (questionIds.length === 0) {
      throw new Error('Select at least one approved question to create an exam.');
    }

    const marksPerCorrect = marksPerQuestion(examPayload.totalMarks, questionIds.length);

    const res = await fetch(`${BASE_URL}/api/v2/management/exams`, {
      method: 'POST',
      headers: this.getHeaders(true),
      body: JSON.stringify({
        slug,
        title: examPayload.title.trim(),
        categorySlug: 'daily_live',
        institutionCode: examPayload.targetUniversityId ? String(examPayload.targetUniversityId).toUpperCase() : undefined,
        opensAt,
        closesAt,
        durationSec: durationMin * 60,
        marksPerCorrect,
        negativeMark: Math.max(0, Number(examPayload.negativeMark) || 0),
        questionIds,
      }),
    });
    if (!res.ok) throw new Error(await parseError(res, 'Failed to create exam'));
    const data = await res.json();
    this.examSlugToId.set(slug, data.id);
    return { id: data.id, slug, linkedQuestionCount: questionIds.length };
  }

  static async deployDailyExam(examPayload: {
    title: string;
    track: string;
    durationMinutes: number;
    totalMarks: number;
    negativeMark: number;
    questionCount: number;
    targetUniversityId?: string | null;
    questionIds?: string[];
    startsAt?: string | null;
    endsAt?: string | null;
  }): Promise<{ success: boolean; shareableUrl: string; slug: string; linkedQuestionCount?: number }> {
    const created = await this.createV2Exam(examPayload);
    const pub = await fetch(`${BASE_URL}/api/v2/management/exams/${encodeURIComponent(created.id)}/publish`, {
      method: 'POST',
      headers: this.getHeaders(true),
      body: '{}',
    });
    if (!pub.ok) throw new Error(await parseError(pub, 'Exam draft created, but publish failed'));
    return {
      success: true,
      slug: created.slug,
      shareableUrl: `https://prep404.app/exam/${created.slug}`,
      linkedQuestionCount: created.linkedQuestionCount,
    };
  }

  static async createExamDraft(examPayload: {
    title: string;
    track: string;
    durationMinutes: number;
    totalMarks: number;
    negativeMark: number;
    questionCount: number;
    targetUniversityId?: string | null;
    questionIds?: string[];
    startsAt?: string | null;
    endsAt?: string | null;
  }): Promise<{ success: boolean; examId: string; linkedQuestionCount: number }> {
    const created = await this.createV2Exam(examPayload);
    return {
      success: true,
      examId: created.slug,
      linkedQuestionCount: created.linkedQuestionCount,
    };
  }

  static async fetchExamQuestions(examId: string): Promise<any[]> {
    const id = await this.resolveExamId(examId);
    const res = await fetch(`${BASE_URL}/api/v2/management/exams/${encodeURIComponent(id)}`, {
      headers: this.getHeaders(),
    });
    if (!res.ok) throw new Error(await parseError(res, 'Failed to fetch exam questions'));
    const data = await res.json();
    return (data.questions || []).map((q: any) => this.mapV2Question(q));
  }

  static async updateExam(examId: string, payload: any): Promise<any> {
    const id = await this.resolveExamId(examId);
    const body: Record<string, unknown> = {};
    if (payload.title) body.title = payload.title;
    if (payload.startsAt) body.opensAt = new Date(payload.startsAt).toISOString();
    if (payload.endsAt) body.closesAt = new Date(payload.endsAt).toISOString();
    if (payload.durationMinutes) body.durationSec = Math.max(60, Math.round(Number(payload.durationMinutes) * 60));
    if (payload.negativeMark != null) body.negativeMark = Number(payload.negativeMark);
    if (Array.isArray(payload.questionIds) && payload.questionIds.length > 0) {
      body.questionIds = payload.questionIds;
      // the server stores marks per question, so a new total or a new question count both change it
      if (payload.totalMarks) body.marksPerCorrect = marksPerQuestion(Number(payload.totalMarks), payload.questionIds.length);
    }

    const res = await fetch(`${BASE_URL}/api/v2/management/exams/${encodeURIComponent(id)}`, {
      method: 'PUT',
      headers: this.getHeaders(true),
      body: JSON.stringify(body),
    });
    if (!res.ok) throw new Error(await parseError(res, 'Failed to update exam'));
    return res.json();
  }

  static async fetchActiveExams(): Promise<DeployedExamMetadata[]> {
    const res = await fetch(`${BASE_URL}/api/v2/management/exams?limit=100`, {
      headers: this.getHeaders(),
    });
    if (!res.ok) {
      throw new Error(
        res.status === 401 || res.status === 403
          ? 'Your staff session cannot access active exams. Sign in again or contact an administrator.'
          : await parseError(res, 'Unable to load active exams'),
      );
    }
    const data = await res.json();
    const exams: DeployedExamMetadata[] = (data.exams || []).map((e: any) => {
      const qCount = Number(e.question_count || 0);
      const mpc = Number(e.marks_per_correct || 1);
      const mapped: DeployedExamMetadata = {
        id: e.id,
        slug: e.slug,
        title: e.title,
        track: e.category_slug || e.institution_code || 'daily_live',
        durationMinutes: Math.max(1, Math.round(Number(e.duration_sec || 0) / 60)),
        totalMarks: qCount > 0 ? Math.round(qCount * mpc * 100) / 100 : 100,
        negativeMark: Number(e.negative_mark || 0),
        questionCount: qCount,
        totalSubmissions: Number(e.total_submissions || 0),
        shareableUrl: `https://app.prep404.app/exam/${e.slug}`,
        startsAt: e.opens_at || e.updated_at || new Date().toISOString(),
        endsAt: e.closes_at || null,
        status: e.status === 'closed' ? 'completed' : e.status,
        isActive: e.status === 'scheduled' || e.status === 'live',
        isDraft: e.status === 'draft',
        targetUniversityId: e.institution_code || null,
        deployedAt: e.updated_at || e.opens_at || new Date().toISOString(),
      };
      this.examSlugToId.set(mapped.slug, mapped.id);
      this.examMetaBySlug.set(mapped.slug, mapped);
      return mapped;
    });
    return exams;
  }

  static async cancelExam(slug: string): Promise<void> {
    const id = await this.resolveExamId(slug);
    const res = await fetch(`${BASE_URL}/api/v2/management/exams/${encodeURIComponent(id)}/cancel`, {
      method: 'POST',
      headers: this.getHeaders(true),
      body: JSON.stringify({ reason: 'Cancelled by staff from admin panel' }),
    });
    if (!res.ok) throw new Error(await parseError(res, 'Unable to cancel exam'));
  }

  static async rescheduleExam(slug: string, schedule: { startsAt: string; endsAt: string }): Promise<void> {
    const id = await this.resolveExamId(slug);
    const res = await fetch(`${BASE_URL}/api/v2/management/exams/${encodeURIComponent(id)}/reschedule`, {
      method: 'POST',
      headers: this.getHeaders(true),
      body: JSON.stringify({
        opensAt: schedule.startsAt,
        closesAt: schedule.endsAt,
        reason: 'Rescheduled by staff from admin panel',
      }),
    });
    if (!res.ok) throw new Error(await parseError(res, 'Unable to reschedule exam'));
  }

  static async publishExamDraft(slug: string, schedule: { startsAt: string; endsAt: string }): Promise<void> {
    const id = await this.resolveExamId(slug);
    if (schedule.startsAt && schedule.endsAt) {
      const editRes = await fetch(`${BASE_URL}/api/v2/management/exams/${encodeURIComponent(id)}`, {
        method: 'PUT',
        headers: this.getHeaders(true),
        body: JSON.stringify({ opensAt: schedule.startsAt, closesAt: schedule.endsAt }),
      });
      if (!editRes.ok) throw new Error(await parseError(editRes, 'Unable to set exam schedule window'));
    }
    const res = await fetch(`${BASE_URL}/api/v2/management/exams/${encodeURIComponent(id)}/publish`, {
      method: 'POST',
      headers: this.getHeaders(true),
      body: '{}',
    });
    if (!res.ok) throw new Error(await parseError(res, 'Unable to publish exam draft'));
  }

  static async fetchTelemetry(slug: string): Promise<TelemetryData> {
    const id = await this.resolveExamId(slug);
    const res = await fetch(`${BASE_URL}/api/v2/management/exams/${encodeURIComponent(id)}/telemetry`, {
      headers: this.getHeaders(),
    });
    if (!res.ok) throw new Error(await parseError(res, 'Exam results are unavailable'));
    const data = await res.json();
    const t = data.telemetry || {};
    const meta = this.examMetaBySlug.get(slug);
    const started = Number(t.started || 0);
    const completions = Number(t.submitted || 0) + Number(t.graded || 0);
    return {
      slug,
      totalSubmissions: Number(t.graded || completions),
      totalMarks: meta?.totalMarks || 100,
      summary: {
        totalSubmissions: Number(t.graded || completions),
        averageScore: t.avg_score != null ? Number(t.avg_score) : null,
        medianScore: t.median_score != null ? Number(t.median_score) : null,
        lowestScore: t.low_score != null ? Number(t.low_score) : null,
        highestScore: t.top_score != null ? Number(t.top_score) : null,
        averageTimeSeconds: t.avg_time_sec != null ? Number(t.avg_time_sec) : null,
        scoreDistribution: Array.isArray(data.distribution) ? data.distribution : [],
      },
      sessions: {
        available: true,
        starts: started,
        completions,
        failures: 0,
        completionRate: started > 0 ? Math.round((completions / started) * 100) : null,
      },
      leaderboard: (data.leaderboard || []).map((entry: any) => ({
        rank: Number(entry.rank),
        candidateName: entry.name || 'Learner',
        score: Number(entry.score),
        timeTaken: entry.timeTakenSec != null ? Number(entry.timeTakenSec) : undefined,
      })),
      generatedAt: data.generatedAt || new Date().toISOString(),
    };
  }

  static async exportExamResults(slug: string): Promise<Blob> {
    const id = await this.resolveExamId(slug);
    const res = await fetch(`${BASE_URL}/api/v2/management/exams/${encodeURIComponent(id)}/export.csv`, {
      headers: this.getHeaders(),
    });
    if (!res.ok) throw new Error(await parseError(res, 'Unable to export exam results'));
    return res.blob();
  }

  // ---------- Catalog (Universities, Units, Programs, Cycles, Blueprints) ----------

  private static async loadCatalogRaw(force = false): Promise<any[]> {
    if (!force && this.catalogCache) return this.catalogCache;
    const res = await fetch(`${BASE_URL}/api/v2/management/catalog/institutions`, {
      headers: this.getHeaders(),
    });
    if (!res.ok) throw new Error(await parseError(res, 'Failed to fetch catalog institutions'));
    const data = await res.json();
    const items = Array.isArray(data.institutions) ? data.institutions : [];
    this.catalogCache = items;
    return items;
  }

  private static mapCatalogUniversity(inst: any) {
    const activeUnits = Array.isArray(inst.units) ? inst.units.filter((u: any) => u.isActive !== false) : [];
    const activePrograms = Array.isArray(inst.programs) ? inst.programs.filter((p: any) => p.isActive !== false) : [];
    const cycles = Array.isArray(inst.cycles) ? inst.cycles : [];
    return {
      id: inst.code,
      code: inst.code,
      fullName: inst.name,
      shortName: inst.short_name || inst.code,
      academicSystem: inst.kind,
      campusLocation: inst.campus || null,
      websiteUrl: inst.website || null,
      admissionPortalUrl: inst.admission_url || null,
      examFormatType: inst.exam_format_type || inst.kind,
      examPatternSummary: inst.exam_pattern_summary || null,
      logoUrl: inst.logo_url || null,
      isActive: inst.is_active !== false,
      unitCount: activeUnits.length,
      programCount: activePrograms.length,
      cycleCount: cycles.length,
      examCount: Number(inst.exam_count ?? cycles.length),
      patternCount: Number(inst.pattern_count || 0),
    };
  }

  static async fetchUniversitiesFull(): Promise<any[]> {
    const list = await this.loadCatalogRaw(true);
    return list.map((inst) => this.mapCatalogUniversity(inst));
  }

  static async fetchUniversityDetails(id: string): Promise<any> {
    const list = await this.loadCatalogRaw(true);
    const code = id.toUpperCase();
    const inst = list.find((x) => x.code?.toUpperCase() === code || x.id === id);
    if (!inst) throw new Error('University not found in catalog');

    let blueprints: any[] = [];
    try {
      const bpRes = await fetch(`${BASE_URL}/api/v2/management/blueprints`, { headers: this.getHeaders() });
      if (bpRes.ok) {
        const bpData = await bpRes.json();
        const allBlueprints = Array.isArray(bpData.items)
          ? bpData.items
          : Array.isArray(bpData.blueprints)
            ? bpData.blueprints
            : [];
        blueprints = allBlueprints.filter(
          (b: any) => b.institution_code && b.institution_code.toUpperCase() === inst.code.toUpperCase(),
        );
      }
    } catch {
      // Non-fatal
    }

    const rawPrograms = Array.isArray(inst.programs) ? inst.programs : [];
    const rawUnits = Array.isArray(inst.units) ? inst.units : [];
    const unitByCode = new Map<string, any>();
    for (const u of rawUnits) {
      if (u.code) unitByCode.set(String(u.code).toUpperCase(), u);
    }

    const units = rawUnits.map((u: any) => {
      const unitPrograms = rawPrograms.filter(
        (p: any) => p.isActive !== false && p.academicUnitId && p.academicUnitId === u.id,
      );
      return {
        id: `${inst.code}|${u.code}`,
        rawId: u.id,
        code: u.code,
        shortCode: u.code,
        name: u.name,
        unitType: inst.kind === 'public_university' || inst.kind === 'engineering' || inst.kind === 'medical' ? 'unit' : 'faculty',
        examFormat: u.examFormat || {},
        examDate: u.examDate || null,
        examDateSource: u.examDateSource || null,
        programCount: unitPrograms.length,
        isActive: u.isActive !== false,
      };
    });

    const unitCompositeByUuid = new Map<string, string>();
    for (const u of units) {
      if (u.rawId) unitCompositeByUuid.set(u.rawId, u.id);
    }

    const programs = rawPrograms.map((p: any) => ({
      id: `${inst.code}|${p.slug}`,
      slug: p.slug,
      name: p.name,
      degreeType: p.degree,
      trackCategory: p.track,
      academicUnitId: p.academicUnitId ? (unitCompositeByUuid.get(p.academicUnitId) || p.academicUnitId) : null,
      durationYears: p.durationYears ?? null,
      totalCredits: p.totalCredits ?? null,
      isActive: p.isActive !== false,
    }));

    const cycles = (inst.cycles || []).map((c: any) => {
      const parts = String(c.label || '').split(/\s+/);
      const season = parts[0] || 'Admission';
      const academicYear = Number(parts[1]) || new Date().getFullYear();
      return {
        id: `${inst.code}|${c.label}`,
        label: c.label,
        season,
        academicYear,
        status: 'upcoming',
        slotNumber: 1,
        slotTitle: c.label,
        examDate: c.examDate || '',
        applicationDeadline: c.applicationsClose || null,
        applicationFee: c.applicationFeePaisa != null ? `৳ ${Math.round(c.applicationFeePaisa / 100)}` : '—',
        sourceUrl: c.sourceUrl || null,
      };
    });

    const isPrivate = inst.kind === 'private_university';
    const patterns = blueprints.map((b: any) => {
      const sections = Array.isArray(b.sections) ? b.sections : [];
      const total = sections.reduce((sum: number, s: any) => sum + Number(s.count || 0), 0);
      const unit = b.unit_code ? unitByCode.get(String(b.unit_code).toUpperCase()) : null;
      const fmt = (unit && typeof unit.examFormat === 'object' && unit.examFormat) || {};
      const negVal = typeof fmt.negative_marking === 'number'
        ? Math.abs(fmt.negative_marking)
        : isPrivate
          ? 0
          : 0.25;
      const durationMinutes = typeof fmt.duration_minutes === 'number'
        ? fmt.duration_minutes
        : isPrivate
          ? 90
          : 60;
      return {
        id: b.code,
        patternName: b.name,
        testArchetype: b.unit_code || 'standard',
        totalMarks: Number(fmt.total_marks || total || 100),
        durationMinutes,
        hasNegativeMarking: negVal > 0,
        negativeMarkingPenalty: negVal,
        hasViva: Boolean(fmt.has_viva),
        sections,
        isActive: b.is_active !== false,
      };
    });

    return {
      university: { ...this.mapCatalogUniversity(inst), patternCount: patterns.length || Number(inst.pattern_count || 0) },
      units,
      academicUnits: units,
      programs,
      cycles,
      admissionCycles: cycles,
      patterns,
      examPatterns: patterns,
    };
  }

  static async fetchPrometheusMetrics(): Promise<string> {
    const res = await fetch(`${BASE_URL}/api/v2/management/ai/prometheus`, {
      headers: this.getHeaders(),
    });
    if (!res.ok) throw new Error(await parseError(res, 'Failed to load Prometheus metrics'));
    return res.text();
  }

  static async fetchAiFleetStatus(): Promise<any> {
    const res = await fetch(`${BASE_URL}/api/v2/ai/fleet/status`, {
      headers: this.getHeaders(),
    });
    if (!res.ok) throw new Error(await parseError(res, 'Failed to load AI fleet status'));
    return res.json();
  }

  static async fetchLearnerBehavior(userId: string, limit = 80): Promise<any> {
    const res = await fetch(
      `${BASE_URL}/api/v2/management/learners/${encodeURIComponent(userId)}/behavior?limit=${limit}`,
      { headers: this.getHeaders() },
    );
    if (!res.ok) throw new Error(await parseError(res, 'Failed to load learner behavior'));
    return res.json();
  }

  static async fetchSmsDevices(): Promise<any[]> {
    const res = await fetch(`${BASE_URL}/api/v2/management/billing/sms-devices`, {
      headers: this.getHeaders(),
    });
    if (!res.ok) throw new Error(await parseError(res, 'Failed to load SMS receiver devices'));
    const data = await res.json();
    return Array.isArray(data.devices) ? data.devices : [];
  }

  static async registerSmsDevice(payload: { label: string; wallet: 'bkash' | 'nagad'; walletNumber: string }): Promise<{ id: string; token: string; note?: string }> {
    const res = await fetch(`${BASE_URL}/api/v2/management/billing/sms-devices`, {
      method: 'POST',
      headers: this.getHeaders(true),
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error(await parseError(res, 'Failed to register receiver device'));
    return res.json();
  }

  static async disableSmsDevice(id: string): Promise<void> {
    const res = await fetch(`${BASE_URL}/api/v2/management/billing/sms-devices/${encodeURIComponent(id)}/disable`, {
      method: 'POST',
      headers: this.getHeaders(),
    });
    if (!res.ok) throw new Error(await parseError(res, 'Failed to disable receiver device'));
  }

  static async resetSmsDeviceKey(id: string): Promise<{ id: string; token: string; note?: string }> {
    const res = await fetch(`${BASE_URL}/api/v2/management/billing/sms-devices/${encodeURIComponent(id)}/reset-key`, {
      method: 'POST',
      headers: this.getHeaders(),
    });
    if (!res.ok) throw new Error(await parseError(res, 'Failed to reset receiver device key'));
    return res.json();
  }

  static async fetchSmsInbox(unmatchedOnly = true): Promise<any[]> {
    const res = await fetch(`${BASE_URL}/api/v2/management/billing/sms-inbox?unmatched=${unmatchedOnly}`, {
      headers: this.getHeaders(),
    });
    if (!res.ok) throw new Error(await parseError(res, 'Failed to load SMS inbox'));
    const data = await res.json();
    return Array.isArray(data.items) ? data.items : [];
  }

  static async fetchCoupons(): Promise<any[]> {
    const res = await fetch(`${BASE_URL}/api/v2/management/coupons`, {
      headers: this.getHeaders(),
    });
    if (!res.ok) throw new Error(await parseError(res, 'Failed to load coupons'));
    const data = await res.json();
    return Array.isArray(data.coupons) ? data.coupons : [];
  }

  static async createCoupon(payload: {
    code: string;
    kind: 'percent' | 'fixed';
    value: number;
    endsAt: string;
    maxRedemptions?: number;
    perUser?: number;
  }): Promise<any> {
    const res = await fetch(`${BASE_URL}/api/v2/management/coupons`, {
      method: 'POST',
      headers: this.getHeaders(true),
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error(await parseError(res, 'Failed to create coupon'));
    return res.json();
  }

  static async deactivateCoupon(code: string): Promise<void> {
    const res = await fetch(`${BASE_URL}/api/v2/management/coupons/${encodeURIComponent(code)}/deactivate`, {
      method: 'POST',
      headers: this.getHeaders(),
    });
    if (!res.ok) throw new Error(await parseError(res, 'Failed to deactivate coupon'));
  }

  static async fetchEducatorApplications(status = 'pending', role?: 'teacher' | 'mentor'): Promise<any[]> {
    const qs = new URLSearchParams({ status });
    if (role) qs.set('role', role);
    const res = await fetch(`${BASE_URL}/api/v2/management/educators?${qs.toString()}`, {
      headers: this.getHeaders(),
    });
    if (!res.ok) throw new Error(await parseError(res, 'Failed to load educator applications'));
    const data = await res.json();
    return Array.isArray(data.items) ? data.items : [];
  }

  static async decideEducatorApplication(
    userId: string,
    role: 'teacher' | 'mentor',
    status: 'approved' | 'rejected' | 'suspended',
    reason?: string,
  ): Promise<{ status: string }> {
    const res = await fetch(
      `${BASE_URL}/api/v2/management/educators/${encodeURIComponent(userId)}/${encodeURIComponent(role)}/decide`,
      {
        method: 'POST',
        headers: this.getHeaders(true),
        body: JSON.stringify({ status, ...(reason ? { reason } : {}) }),
      },
    );
    if (!res.ok) throw new Error(await parseError(res, 'Failed to update educator application'));
    return res.json();
  }

  static async fetchMyDetails(): Promise<ProfileDetails> {
    const res = await fetch(`${BASE_URL}/api/v2/me/details`, { headers: this.getHeaders() });
    if (!res.ok) throw new Error(await parseError(res, 'Could not load your profile'));
    return res.json();
  }

  /** Changes only the fields sent; null empties one. */
  static async saveMyDetails(changes: Partial<Omit<ProfileDetails, 'avatarUrl' | 'missing'>>): Promise<ProfileDetails> {
    const res = await fetch(`${BASE_URL}/api/v2/me/details`, { method: 'PUT', headers: this.getHeaders(true), body: JSON.stringify(changes) });
    if (!res.ok) throw new Error(await parseError(res, 'Could not save your profile'));
    return res.json();
  }

  static async saveMyPhoto(jpeg: Blob): Promise<{ avatarUrl: string }> {
    const res = await fetch(`${BASE_URL}/api/v2/me/avatar`, { method: 'PUT', headers: { ...this.getHeaders(), 'Content-Type': 'image/jpeg' }, body: jpeg });
    if (!res.ok) throw new Error(await parseError(res, 'Could not save the picture'));
    return res.json();
  }

  /** Changes a teacher's or mentor's name (shown on the mentor and staff sites and here; learners see "Mentor"). */
  static async renameEducator(userId: string, role: 'teacher' | 'mentor', displayName: string): Promise<{ display_name: string }> {
    const res = await fetch(`${BASE_URL}/api/v2/management/educators/${encodeURIComponent(userId)}/${encodeURIComponent(role)}`, {
      method: 'PATCH',
      headers: this.getHeaders(true),
      body: JSON.stringify({ displayName }),
    });
    if (!res.ok) throw new Error(await parseError(res, 'Unable to change the name'));
    return res.json();
  }

  static async fetchCommunityCircles(): Promise<any[]> {
    const res = await fetch(`${BASE_URL}/api/v2/management/community/circles`, {
      headers: this.getHeaders(),
    });
    if (!res.ok) throw new Error(await parseError(res, 'Failed to load community circles'));
    const data = await res.json();
    return Array.isArray(data.items) ? data.items : [];
  }

  static async upsertCommunityCircle(payload: {
    slug: string;
    name: string;
    nameBn?: string;
    track: string;
    levelBand: 'foundation' | 'core' | 'advanced';
    description?: string;
    isActive?: boolean;
  }): Promise<any> {
    const res = await fetch(`${BASE_URL}/api/v2/management/community/circles`, {
      method: 'POST',
      headers: this.getHeaders(true),
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error(await parseError(res, 'Failed to save community circle'));
    return res.json();
  }

  static async fetchAppConfig(): Promise<any[]> {
    const res = await fetch(`${BASE_URL}/api/v2/management/app-config`, {
      headers: this.getHeaders(),
    });
    if (!res.ok) throw new Error(await parseError(res, 'Failed to load app config'));
    const data = await res.json();
    return Array.isArray(data.items) ? data.items : [];
  }

  static async updateAppConfig(key: string, value: unknown, isPublic?: boolean): Promise<any> {
    const res = await fetch(`${BASE_URL}/api/v2/management/app-config/${encodeURIComponent(key)}`, {
      method: 'PUT',
      headers: this.getHeaders(true),
      body: JSON.stringify({ value, ...(isPublic !== undefined ? { isPublic } : {}) }),
    });
    if (!res.ok) throw new Error(await parseError(res, 'Failed to save app config'));
    return res.json();
  }

  static async createUniversity(payload: any): Promise<any> {
    const code = String(payload.code || payload.shortName || slugify(payload.fullName || 'UNI', 8))
      .replace(/[^A-Za-z0-9]/g, '')
      .toUpperCase()
      .slice(0, 12);
    return this.updateUniversity(code, payload);
  }

  static async updateUniversity(id: string, payload: any): Promise<any> {
    const code = String(payload.code || id).toUpperCase();
    const res = await fetch(`${BASE_URL}/api/v2/management/catalog/institutions/${encodeURIComponent(code)}`, {
      method: 'PUT',
      headers: this.getHeaders(true),
      body: JSON.stringify({
        name: payload.fullName || payload.name || code,
        kind: mapInstitutionKind(payload.academicSystem || payload.kind),
        website: payload.websiteUrl?.startsWith('https://') ? payload.websiteUrl : undefined,
        admissionUrl: payload.admissionPortalUrl?.startsWith('https://') ? payload.admissionPortalUrl : undefined,
        campus: payload.campusLocation || undefined,
        isActive: payload.isActive !== false,
      }),
    });
    if (!res.ok) throw new Error(await parseError(res, 'Failed to save university'));
    this.catalogCache = null;
    return res.json();
  }

  static async createPattern(uniId: string, payload: any): Promise<any> {
    const code = `${slugify(uniId, 12)}_${slugify(payload.patternName || 'pattern', 36)}`.replace(/[^a-z0-9_-]/g, '');
    return this.updatePattern(code, { ...payload, institutionCode: uniId });
  }

  static async updatePattern(patternId: string, payload: any): Promise<any> {
    const rawSections = Array.isArray(payload.sections) ? payload.sections : [];
    const sections = rawSections
      .map((s: any) => ({
        subjectCode: String(s.subjectCode || s.subject || s.code || '').toLowerCase(),
        count: Math.max(1, Number(s.count || s.questions || 10)),
      }))
      .filter((s: any) => s.subjectCode);
    if (sections.length === 0) {
      throw new Error('Provide at least one section with { subjectCode, count }.');
    }
    const res = await fetch(`${BASE_URL}/api/v2/management/blueprints/${encodeURIComponent(patternId)}`, {
      method: 'PUT',
      headers: this.getHeaders(true),
      body: JSON.stringify({
        name: payload.patternName || payload.name || patternId,
        institutionCode: payload.institutionCode ? String(payload.institutionCode).toUpperCase() : undefined,
        unitCode: payload.unitCode ? String(payload.unitCode).toUpperCase() : undefined,
        sections,
        isActive: payload.isActive !== false,
      }),
    });
    if (!res.ok) throw new Error(await parseError(res, 'Failed to save exam blueprint'));
    return res.json();
  }

  static async deletePattern(patternId: string): Promise<void> {
    const bpRes = await fetch(`${BASE_URL}/api/v2/management/blueprints`, { headers: this.getHeaders() });
    if (!bpRes.ok) throw new Error('Unable to load blueprint to deactivate');
    const bpData = await bpRes.json();
    const existing = (bpData.items || []).find((b: any) => b.code === patternId);
    if (!existing) throw new Error('Blueprint not found');
    const res = await fetch(`${BASE_URL}/api/v2/management/blueprints/${encodeURIComponent(patternId)}`, {
      method: 'PUT',
      headers: this.getHeaders(true),
      body: JSON.stringify({
        name: existing.name,
        institutionCode: existing.institution_code || undefined,
        unitCode: existing.unit_code || undefined,
        sections: existing.sections,
        isActive: false,
      }),
    });
    if (!res.ok) throw new Error(await parseError(res, 'Failed to deactivate blueprint'));
  }

  static async createProgram(uniId: string, payload: any): Promise<any> {
    const slug = slugify(payload.name || 'program', 50);
    return this.updateProgram(`${uniId.toUpperCase()}|${slug}`, payload);
  }

  static async updateProgram(programId: string, payload: any): Promise<any> {
    const [code, slug] = programId.split('|');
    if (!code || !slug) throw new Error('Invalid program key');
    const res = await fetch(
      `${BASE_URL}/api/v2/management/catalog/institutions/${encodeURIComponent(code)}/programs/${encodeURIComponent(slug)}`,
      {
        method: 'PUT',
        headers: this.getHeaders(true),
        body: JSON.stringify({
          name: payload.name || slug,
          degree: mapProgramDegree(payload.degreeType || payload.degree),
          track: mapProgramTrack(payload.trackCategory || payload.track),
          durationYears: payload.durationYears ? Number(payload.durationYears) : undefined,
          totalCredits: payload.totalCredits ? Number(payload.totalCredits) : undefined,
          isActive: payload.isActive !== false,
        }),
      },
    );
    if (!res.ok) throw new Error(await parseError(res, 'Failed to save program'));
    this.catalogCache = null;
    return res.json();
  }

  static async deleteProgram(programId: string): Promise<void> {
    const [code, slug] = programId.split('|');
    if (!code || !slug) throw new Error('Invalid program key');
    const list = await this.loadCatalogRaw();
    const inst = list.find((i) => i.code?.toUpperCase() === code.toUpperCase());
    const prog = inst?.programs?.find((p: any) => p.slug === slug);
    await this.updateProgram(programId, {
      name: prog?.name || slug,
      degree: prog?.degree || 'bachelor',
      track: prog?.track || 'other',
      durationYears: prog?.durationYears,
      totalCredits: prog?.totalCredits,
      isActive: false,
    });
  }

  static async createAcademicUnit(uniId: string, payload: any): Promise<any> {
    const unitCode = String(payload.shortCode || payload.code || slugify(payload.name || 'UNIT', 10))
      .replace(/[^A-Za-z0-9_-]/g, '')
      .toUpperCase()
      .slice(0, 12);
    return this.updateAcademicUnit(`${uniId.toUpperCase()}|${unitCode}`, payload);
  }

  static async updateAcademicUnit(unitId: string, payload: any): Promise<any> {
    const [code, unit] = unitId.split('|');
    if (!code || !unit) throw new Error('Invalid academic unit key');
    const res = await fetch(
      `${BASE_URL}/api/v2/management/catalog/institutions/${encodeURIComponent(code)}/units/${encodeURIComponent(unit)}`,
      {
        method: 'PUT',
        headers: this.getHeaders(true),
        body: JSON.stringify({
          name: payload.name || unit,
          examFormat: payload.examFormat || {},
          examDate: payload.examDate || undefined,
          examDateSource: payload.examDateSource || undefined,
          isActive: payload.isActive !== false,
        }),
      },
    );
    if (!res.ok) throw new Error(await parseError(res, 'Failed to save academic unit'));
    this.catalogCache = null;
    return res.json();
  }

  static async deleteAcademicUnit(unitId: string): Promise<void> {
    const [code, unit] = unitId.split('|');
    if (!code || !unit) throw new Error('Invalid academic unit key');
    const list = await this.loadCatalogRaw();
    const inst = list.find((i) => i.code?.toUpperCase() === code.toUpperCase());
    const existing = inst?.units?.find((u: any) => u.code?.toUpperCase() === unit.toUpperCase());
    await this.updateAcademicUnit(unitId, {
      name: existing?.name || unit,
      examFormat: existing?.examFormat || {},
      examDate: existing?.examDate || undefined,
      examDateSource: existing?.examDateSource || undefined,
      isActive: false,
    });
  }

  static async createAdmissionCycle(uniId: string, payload: any): Promise<any> {
    const label = `${payload.season || 'Admission'} ${payload.academicYear || new Date().getFullYear()}`.trim().slice(0, 40);
    return this.updateAdmissionCycle(`${uniId.toUpperCase()}|${label}`, { ...payload, label });
  }

  static async updateAdmissionCycle(cycleId: string, payload: any): Promise<any> {
    const [code, existingLabel] = cycleId.split('|');
    if (!code) throw new Error('Invalid admission cycle key');
    const label = payload.label || existingLabel || `${payload.season || 'Admission'} ${payload.academicYear || new Date().getFullYear()}`;
    const feeDigits = String(payload.applicationFee || '').replace(/[^\d]/g, '');
    const feePaisa = feeDigits ? Number(feeDigits) * 100 : undefined;
    const list = await this.loadCatalogRaw();
    const inst = list.find((i) => i.code?.toUpperCase() === code.toUpperCase());
    const sourceUrl = payload.sourceUrl || inst?.admission_url || inst?.website || 'https://admission.eis.du.ac.bd/';

    const res = await fetch(`${BASE_URL}/api/v2/management/catalog/institutions/${encodeURIComponent(code)}/cycles`, {
      method: 'PUT',
      headers: this.getHeaders(true),
      body: JSON.stringify({
        label,
        applicationsClose: payload.applicationDeadline || undefined,
        examDate: payload.examDate || undefined,
        applicationFeePaisa: feePaisa,
        sourceUrl,
      }),
    });
    if (!res.ok) throw new Error(await parseError(res, 'Failed to save admission cycle'));
    this.catalogCache = null;
    return res.json();
  }

  static async deleteAdmissionCycle(cycleId: string): Promise<void> {
    const [code, label] = cycleId.split('|');
    if (!code || !label) throw new Error('Invalid admission cycle key');
    const res = await fetch(
      `${BASE_URL}/api/v2/management/catalog/institutions/${encodeURIComponent(code)}/cycles/${encodeURIComponent(label)}`,
      {
        method: 'DELETE',
        headers: this.getHeaders(),
      },
    );
    if (!res.ok) throw new Error(await parseError(res, 'Failed to delete admission cycle'));
    this.catalogCache = null;
  }

  static async updateProgramFees(_programId: string, _payload: any): Promise<any> {
    throw new Error('Program fee schedules are managed in admission cycles in v2.');
  }

  static async fetchUniversityTargetsSummary(): Promise<any[]> {
    const res = await fetch(`${BASE_URL}/api/v2/management/targets/summary`, {
      headers: this.getHeaders(),
    });
    if (!res.ok) throw new Error(await parseError(res, 'Failed to fetch target summary'));
    const data = await res.json();
    return (data.targets || []).map((t: any) => ({
      universityId: t.institution_code,
      code: t.institution_code,
      universityName: t.institution_code,
      fullName: t.institution_code,
      kind: t.institution_kind,
      learnerCount: Number(t.learners || 0),
      targetCount: Number(t.learners || 0),
      firstChoiceCount: Number(t.first_choice || 0),
      units: Array.isArray(t.units) ? t.units : [],
    }));
  }

  static async fetchInstitutions(
    params: { search?: string; type?: string; limit?: number; offset?: number } = {},
  ): Promise<{ total: number; institutions: any[] }> {
    const all = await this.loadCatalogRaw(true);
    let filtered = all.map((i) => ({
      id: i.code,
      eiin: i.code,
      nameEn: i.name,
      nameBn: null,
      isSchool: i.kind === 'school',
      isCollege: i.kind === 'college',
      isMadrasa: false,
      isTechnical: i.kind === 'engineering',
      kind: i.kind,
    }));
    if (params.search?.trim()) {
      const q = params.search.trim().toLowerCase();
      filtered = filtered.filter((i) => i.nameEn.toLowerCase().includes(q) || i.eiin.toLowerCase().includes(q));
    }
    if (params.type && params.type !== 'all') {
      filtered = filtered.filter((i) => i.kind === params.type);
    }
    const offset = params.offset || 0;
    const limit = params.limit || 30;
    return { total: filtered.length, institutions: filtered.slice(offset, offset + limit) };
  }

  static async createInstitution(payload: any): Promise<any> {
    const code = String(payload.eiin || slugify(payload.nameEn || 'INST', 8))
      .replace(/[^A-Za-z0-9]/g, '')
      .toUpperCase()
      .slice(0, 12);
    return this.updateInstitution(code, payload);
  }

  static async updateInstitution(id: string, payload: any): Promise<any> {
    const kind = payload.isSchool ? 'school' : payload.isCollege ? 'college' : 'public_university';
    return this.updateUniversity(id, {
      code: id,
      fullName: payload.nameEn || id,
      kind,
    });
  }

  // ---------- Learners ----------

  static async setLearnerStatus(id: string, status: 'active' | 'suspended', reason: string): Promise<void> {
    const res = await fetch(`${BASE_URL}/api/v2/management/learners/${encodeURIComponent(id)}/status`, {
      method: 'POST',
      headers: { ...this.getHeaders(), 'Content-Type': 'application/json' },
      body: JSON.stringify({ status, reason }),
    });
    if (!res.ok) throw new Error(await parseError(res, 'Unable to change this learner'));
  }

  static async fetchLearners(
    params: { search?: string; medium?: string; limit?: number; offset?: number } = {},
  ): Promise<{ total: number; learners: any[] }> {
    const url = new URL(`${BASE_URL}/api/v2/management/learners`);
    url.searchParams.set('limit', String(Math.min(100, params.limit || 30)));
    url.searchParams.set('offset', String(params.offset || 0));
    if (params.search) url.searchParams.set('q', params.search);
    if (params.medium) url.searchParams.set('curriculum', params.medium);
    const res = await fetch(url.toString(), { headers: this.getHeaders() });
    if (!res.ok) throw new Error(await parseError(res, 'Failed to fetch learners'));
    const data = await res.json();
    const learners = (data.learners || []).map((l: any) => ({
      id: l.id,
      fullName: l.display_name || 'Learner',
      email: null,
      phone: l.phone_last_four ? `••••${l.phone_last_four}` : null,
      phoneLastFour: l.phone_last_four || null,
      institutionName: l.district || null,
      medium: l.curriculum || null,
      academicBatch: l.hsc_batch ? `HSC ${l.hsc_batch}` : null,
      status: l.status,
      createdAt: l.created_at,
      targetUniversities: Array.isArray(l.target_universities) ? l.target_universities : [],
      submissionCount: l.submission_count != null ? Number(l.submission_count) : null,
      topicsTracked: l.topics_tracked != null ? Number(l.topics_tracked) : null,
      totalXp: l.total_xp != null ? Number(l.total_xp) : null,
    }));
    return { total: Number(data.total || 0), learners };
  }

  static async fetchLearnerHistory(id: string): Promise<any> {
    const [attemptsRes, progressRes] = await Promise.all([
      fetch(`${BASE_URL}/api/v2/management/learners/${encodeURIComponent(id)}/attempts`, { headers: this.getHeaders() }),
      fetch(`${BASE_URL}/api/v2/management/learners/${encodeURIComponent(id)}/progress`, { headers: this.getHeaders() }),
    ]);
    if (!attemptsRes.ok) throw new Error(await parseError(attemptsRes, 'Failed to fetch learner attempts'));
    const attemptsData = await attemptsRes.json();
    const progressData = progressRes.ok ? await progressRes.json() : { stats: null, days: [] };
    return {
      learner: {
        id,
        fullName: 'Learner',
        createdAt: null,
        track: 'General',
        totalXp: progressData.stats?.xp_total ?? 0,
        currentStreak: progressData.stats?.current_streak ?? 0,
      },
      submissions: (attemptsData.attempts || []).map((a: any) => ({
        id: a.id,
        examId: a.exam_id,
        examTitle: a.exam_title || 'Exam',
        status: a.status,
        score: a.score != null ? Number(a.score) : 0,
        correctCount: a.correct_count ?? 0,
        wrongCount: a.wrong_count ?? 0,
        skippedCount: a.skipped_count ?? 0,
        submittedAt: a.submitted_at || a.started_at,
      })),
      practiceProgress: (progressData.days || []).map((d: any) => ({
        day: d.day,
        topicName: d.day,
        questionsAnswered: d.questions,
        correct: d.correct,
        accuracy: d.questions > 0 ? Math.round((d.correct / d.questions) * 100) : 0,
        xp: d.xp,
      })),
      stats: progressData.stats,
    };
  }

  // ---------- Staff ----------

  static async fetchMyStaffAccess(): Promise<{
    userId: string;
    role: string;
    isActive: boolean;
    permissions: StaffModulePermission[];
    customPermissions: StaffModulePermission[] | null;
    hasCustomPermissions: boolean;
    access: PortalAccess | null;
  } | null> {
    if (!this.token) return null;
    const res = await fetch(`${BASE_URL}/api/v2/staff/me`, { headers: this.getHeaders() });
    if (!res.ok) return null;
    const data = await res.json();
    if (!data?.isStaff) return null;
    return {
      userId: String(data.userId || ''),
      role: String(data.role || ''),
      isActive: Boolean(data.isActive ?? true),
      permissions: Array.isArray(data.permissions) ? (data.permissions as StaffModulePermission[]) : [],
      customPermissions: Array.isArray(data.customPermissions)
        ? (data.customPermissions as StaffModulePermission[])
        : null,
      hasCustomPermissions: Boolean(data.hasCustomPermissions),
      access: data.access && typeof data.access === 'object' && !Array.isArray(data.access)
        ? (data.access as PortalAccess)
        : null,
    };
  }

  static async fetchStaffDirectory(): Promise<StaffDirectoryEntry[]> {
    const res = await fetch(`${BASE_URL}/api/v2/management/staff`, { headers: this.getHeaders() });
    if (!res.ok) throw new Error(await parseError(res, 'Unable to load staff directory'));
    const data = await res.json();
    const rows = Array.isArray(data.items) ? data.items : Array.isArray(data.staff) ? data.staff : [];
    return rows.map((s: any) => ({
      id: s.user_id || s.id,
      email: s.email || '',
      username: s.email ? String(s.email).split('@')[0] : String(s.user_id || '').slice(0, 8),
      fullName: s.display_name ? String(s.display_name) : '',
      avatarUrl: s.avatar_url || s.avatarUrl || null,
      university: s.university || null,
      subjects: Array.isArray(s.subjects) ? s.subjects.map(String) : [],
      role: mapV2StaffRole(s.role) || 'support',
      isActive: Boolean(s.is_active ?? s.isActive ?? true),
      permissions: Array.isArray(s.permissions) ? (s.permissions as StaffModulePermission[]) : null,
      effectivePermissions: Array.isArray(s.effective_permissions)
        ? (s.effective_permissions as StaffModulePermission[])
        : undefined,
      access: s.access && typeof s.access === 'object' && !Array.isArray(s.access)
        ? (s.access as PortalAccess)
        : null,
      invitedAt: s.invited_at || s.invitedAt || null,
      acceptedAt: s.accepted_at || s.acceptedAt || null,
      lastActionAt: s.last_action_at || s.lastActionAt || null,
      createdAt: s.created_at || s.createdAt || new Date().toISOString(),
    }));
  }

  static async addOrInviteStaffMember(input: {
    email: string;
    access: PortalAccessChoice;
  }): Promise<{ userId: string; invited: boolean }> {
    const res = await fetch(`${BASE_URL}/api/v2/management/staff`, {
      method: 'POST',
      headers: this.getHeaders(true),
      body: JSON.stringify({
        email: input.email.trim().toLowerCase(),
        access: input.access,
      }),
    });
    if (!res.ok) throw new Error(await parseError(res, 'Unable to add or invite this person'));
    const data = await res.json().catch(() => ({}));
    return {
      userId: String(data.userId || ''),
      invited: Boolean(data.invited),
    };
  }

  static async updateStaffAccess(
    id: string,
    input: {
      access: PortalAccessChoice;
      active: boolean;
    },
  ): Promise<{ requiresReauthentication: boolean }> {
    const res = await fetch(`${BASE_URL}/api/v2/management/staff/${encodeURIComponent(id)}`, {
      method: 'PUT',
      headers: this.getHeaders(true),
      body: JSON.stringify({
        access: input.access,
        active: input.active,
      }),
    });
    if (!res.ok) throw new Error(await parseError(res, 'Unable to update staff access'));
    return { requiresReauthentication: true };
  }

  static async resendStaffInvite(id: string): Promise<{ sent: boolean }> {
    const res = await fetch(`${BASE_URL}/api/v2/management/staff/${encodeURIComponent(id)}/invite`, {
      method: 'POST',
      headers: this.getHeaders(true),
      body: '{}',
    });
    if (!res.ok) throw new Error(await parseError(res, 'Unable to resend invitation'));
    const data = await res.json().catch(() => ({}));
    return { sent: Boolean(data.sent) };
  }

  static async createStaffMember(input: {
    email: string;
    username: string;
    fullName: string;
    role: StaffDirectoryEntry['role'];
    password: string;
    permissions?: StaffModulePermission[] | null;
  }): Promise<void> {
    const payload: Record<string, unknown> = {
      email: input.email.trim().toLowerCase(),
      role: mapUiRoleToV2(input.role),
    };
    if (input.permissions !== undefined) {
      payload.permissions = input.permissions;
    }
    const res = await fetch(`${BASE_URL}/api/v2/management/staff`, {
      method: 'POST',
      headers: this.getHeaders(true),
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error(await parseError(res, 'Unable to add staff account'));
  }

  static async updateStaffMember(
    id: string,
    input: {
      username?: string;
      fullName?: string;
      role?: StaffDirectoryEntry['role'];
      isActive?: boolean;
      permissions?: StaffModulePermission[] | null;
    },
  ): Promise<{ requiresReauthentication: boolean }> {
    const payload: Record<string, unknown> = {
      role: mapUiRoleToV2(input.role || 'support'),
      active: input.isActive !== undefined ? input.isActive : true,
    };
    if (input.permissions !== undefined) {
      payload.permissions = input.permissions;
    }
    const res = await fetch(`${BASE_URL}/api/v2/management/staff/${encodeURIComponent(id)}`, {
      method: 'PUT',
      headers: this.getHeaders(true),
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error(await parseError(res, 'Unable to update staff account'));
    return { requiresReauthentication: true };
  }

  /** Resync access: writes the server's current role and version to the sign-in claim and the staff check. */
  static async resyncStaffAccess(id: string): Promise<{ role: string | null; tokenVersion: number; signInAgain: boolean }> {
    const res = await fetch(`${BASE_URL}/api/v2/management/staff/${encodeURIComponent(id)}/resync`, {
      method: 'POST',
      headers: this.getHeaders(true),
      body: '{}',
    });
    if (!res.ok) throw new Error(await parseError(res, 'Unable to resync access'));
    return res.json();
  }

  static async resetStaffPassword(id: string, _password?: string): Promise<void> {
    const res = await fetch(`${BASE_URL}/api/v2/management/staff/${encodeURIComponent(id)}/reset-password`, {
      method: 'POST',
      headers: this.getHeaders(true),
      body: '{}',
    });
    if (!res.ok) throw new Error(await parseError(res, 'Unable to send staff password reset email'));
  }

  // ---------- Overview, Curriculum, Targets ----------

  static async fetchOverviewStats(): Promise<AdminOverviewStats> {
    const [contentRes, assessmentRes] = await Promise.all([
      fetch(`${BASE_URL}/api/v2/management/content-stats`, { headers: this.getHeaders() }),
      fetch(`${BASE_URL}/api/v2/management/assessment-stats`, { headers: this.getHeaders() }),
    ]);
    if (!contentRes.ok) throw new Error(await parseError(contentRes, 'Admin overview metrics unavailable'));
    const c = await contentRes.json();
    const a = assessmentRes.ok ? await assessmentRes.json() : null;

    const subjectCounts: Record<string, number> = {};
    for (const s of c.subjects || []) {
      subjectCounts[s.name || s.code] = Number(s.total || 0);
    }

    return {
      totalQuestions: Number(c.total_questions || 0),
      deployableQuestionCount: Number(c.live_questions || 0),
      activeExamsCount: Number(c.active_exams || 0),
      totalSubmissions: a?.submissions != null ? Number(a.submissions) : null,
      subjectCounts,
      recentExams: (c.recentExams || []).map((e: any) => ({
        slug: e.slug,
        title: e.title,
        deployedAt: e.opens_at || '',
        shareableUrl: `https://app.prep404.app/exam/${e.slug}`,
      })),
    };
  }

  static async fetchCurriculum(): Promise<CurriculumSubject[]> {
    // one request for everything: asking subject by subject took one for each, and one that failed looked like a subject without topics
    const res = await fetch(`${BASE_URL}/api/v2/curriculum/tree`, { headers: this.getHeaders() });
    if (!res.ok) throw new Error('Unable to load subjects and topics');
    const data = await res.json();
    return (Array.isArray(data.tree) ? data.tree : []).map((s: any) => ({
      id: String(s.id),
      slug: s.code,
      name: s.name,
      topics: (s.chapters || []).flatMap((ch: any) =>
        (ch.topics || []).map((t: any) => ({
          id: String(t.id),
          slug: t.code,
          name: t.name,
          chapterId: ch.id != null ? String(ch.id) : undefined,
          chapterName: ch.name || undefined,
          paper: typeof ch.paper === 'number' ? ch.paper : null,
        })),
      ),
    }));
  }

  static async fetchQuestionTargets(): Promise<QuestionTargetOption[]> {
    const res = await fetch(`${BASE_URL}/api/v2/catalog/institutions`, { headers: this.getHeaders() });
    if (!res.ok) throw new Error('Unable to load university targets');
    const data = await res.json();
    return (data.institutions || []).map((i: any) => ({
      id: i.code,
      code: i.code,
      name: i.name,
    }));
  }

  // ---------- Notifications ----------

  static async broadcastNotification(payload: BroadcastNotificationPayload): Promise<{ dispatchedCount: number }> {
    const body: Record<string, unknown> = {
      title: payload.title.trim(),
      body: payload.body.trim(),
      audience: 'all',
    };
    if (payload.imageUrl?.trim()) body.imageUrl = payload.imageUrl.trim();
    if (payload.actionType === 'deep_link' && payload.targetRoute?.trim()) {
      body.targetRoute = payload.targetRoute.trim();
    } else if (payload.actionType === 'web_link' && payload.externalUrl?.trim()) {
      body.externalUrl = payload.externalUrl.trim();
    } else if (payload.targetRoute?.trim()) {
      body.targetRoute = payload.targetRoute.trim();
    } else if (payload.externalUrl?.trim()) {
      body.externalUrl = payload.externalUrl.trim();
    }

    // a narrower audience without its target must never fall through to everyone
    if (payload.audience === 'university') {
      if (!payload.universityCode?.trim()) throw new Error('Choose the university to send this to. Nothing was sent.');
      const code = payload.universityCode.trim().toUpperCase();
      const targetRes = await fetch(
        `${BASE_URL}/api/v2/management/targets/learners?institutionCode=${encodeURIComponent(code)}`,
        { headers: this.getHeaders() },
      );
      if (!targetRes.ok) throw new Error(await parseError(targetRes, 'Failed to resolve target university learners'));
      const targetData = await targetRes.json();
      const userIds: string[] = Array.isArray(targetData.userIds) ? targetData.userIds : [];
      if (userIds.length === 0) return { dispatchedCount: 0 };
      body.audience = 'users';
      body.userIds = userIds;
      body.audienceLabel = `Targeting ${code}`;
    } else if (payload.audience === 'user') {
      if (!payload.userId?.trim()) throw new Error('Choose the student to send this to. Nothing was sent.');
      body.audience = 'users';
      body.userIds = [payload.userId.trim()];
      body.audienceLabel = 'Single learner';
    }

    const res = await fetch(`${BASE_URL}/api/v2/management/notifications/broadcast`, {
      method: 'POST',
      headers: this.getHeaders(true),
      body: JSON.stringify(body),
    });
    if (!res.ok) throw new Error(await parseError(res, 'Failed to dispatch broadcast'));
    const data = await res.json();
    return { dispatchedCount: Number(data.recipients || 0) };
  }

  static async fetchNotificationHistory(): Promise<NotificationHistoryResponse> {
    const res = await fetch(`${BASE_URL}/api/v2/management/notifications/history`, {
      headers: this.getHeaders(),
    });
    if (!res.ok) throw new Error(await parseError(res, 'Failed to fetch notification history'));
    const data = await res.json();
    const broadcasts = Array.isArray(data.broadcasts) ? data.broadcasts : [];
    return {
      success: true,
      history: broadcasts.map((b: any) => ({
        title: b.title,
        body: b.body,
        imageUrl: b.image_url || undefined,
        eventType: b.audience_label || b.audience || 'broadcast',
        actionType: b.external_url ? 'web_link' : b.target_route ? 'deep_link' : 'app_open',
        targetRoute: b.target_route || b.external_url || undefined,
        recipientCount: Number(b.recipients || 0),
        readCount: Number(b.read_count || 0),
        createdAt: b.created_at,
      })),
      telemetry: [],
      activeDevices: [],
    };
  }

  // ---------- Panda events and gifts ----------

  static async fetchPandaEvents(): Promise<PandaEvent[]> {
    const res = await fetch(`${BASE_URL}/api/v2/management/panda/events`, { headers: this.getHeaders() });
    if (!res.ok) throw new Error(await parseError(res, 'Failed to load the panda’s events'));
    const data = await res.json();
    return Array.isArray(data.events) ? data.events : [];
  }

  /** Makes the event, or changes the one that has this id. */
  static async savePandaEvent(id: string, input: PandaEventInput): Promise<void> {
    const res = await fetch(`${BASE_URL}/api/v2/management/panda/events/${encodeURIComponent(id)}`, {
      method: 'PUT', headers: this.getHeaders(true), body: JSON.stringify(input),
    });
    if (!res.ok) throw new Error(await parseError(res, 'The event was not saved'));
  }

  /** How many learners got it; those who had it already are not counted. */
  static async givePandaGift(input: PandaGiftInput): Promise<number> {
    const res = await fetch(`${BASE_URL}/api/v2/management/panda/gifts`, {
      method: 'POST', headers: this.getHeaders(true), body: JSON.stringify(input),
    });
    if (!res.ok) throw new Error(await parseError(res, 'The gift was not given'));
    return Number((await res.json()).recipients || 0);
  }

  // ---------- Billing & App Config ----------

  static async fetchBillingTransactions(params?: {
    status?: string;
    search?: string;
  }): Promise<{ transactions: BillingTransactionItem[]; summary: BillingSummary }> {
    const qs = new URLSearchParams();
    if (params?.status && params.status !== 'all') {
      const mappedStatus =
        params.status === 'verified'
          ? 'succeeded'
          : params.status === 'pending'
          ? 'under_review'
          : params.status;
      qs.set('status', mappedStatus);
    }
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    const res = await fetch(`${BASE_URL}/api/v2/management/billing/payments${suffix}`, {
      headers: this.getHeaders(),
    });
    if (!res.ok) throw new Error(await parseError(res, 'Failed to load billing transactions'));
    const data = await res.json();
    const payments = Array.isArray(data.payments) ? data.payments : [];
    let transactions: BillingTransactionItem[] = payments.map((p: any) => ({
      id: p.id,
      invoiceNumber: String(p.id).slice(0, 8).toUpperCase(),
      userId: p.user_id,
      userName: null,
      userEmail: null,
      userPhone: null,
      planSlug: p.plan_code,
      planName: p.plan_code,
      amountBdt: Math.round(Number(p.amount_paisa || 0) / 100),
      paymentMethod: p.wallet || p.provider,
      payerAccount: p.payer_phone || null,
      providerTrxId: p.provider_txn_id || null,
      status:
        p.status === 'succeeded'
          ? 'verified'
          : p.status === 'under_review' || p.status === 'pending'
          ? 'pending'
          : p.status === 'refunded'
          ? 'refunded'
          : 'failed',
      reviewedByEmail: p.verified_by ? String(p.verified_by).slice(0, 8) : null,
      reviewedAt: p.settled_at || null,
      reviewNote: p.review_reason || null,
      createdAt: p.created_at,
    }));

    if (params?.search?.trim()) {
      const q = params.search.trim().toLowerCase();
      transactions = transactions.filter(
        (t) =>
          t.id.toLowerCase().includes(q) ||
          t.userId.toLowerCase().includes(q) ||
          (t.providerTrxId || '').toLowerCase().includes(q) ||
          (t.payerAccount || '').toLowerCase().includes(q) ||
          t.planSlug.toLowerCase().includes(q),
      );
    }

    const s = data.summary || {};
    return {
      transactions,
      summary: {
        pendingCount: Number(s.under_review || 0) + Number(s.pending || 0),
        verifiedCount: Number(s.succeeded_30d || 0),
        rejectedCount: transactions.filter((t) => t.status === 'failed').length,
        verifiedRevenueBdt: Math.round(Number(s.revenue_30d_paisa || 0) / 100),
      },
    };
  }

  static async fetchBillingReviewQueue(): Promise<import('../types/admin').BillingReviewItem[]> {
    const res = await fetch(`${BASE_URL}/api/v2/management/billing/review`, {
      headers: this.getHeaders(),
    });
    if (!res.ok) throw new Error(await parseError(res, 'Failed to load second-approver review queue'));
    const data = await res.json();
    const list = Array.isArray(data.payments) ? data.payments : [];
    return list.map((p: any) => ({
      id: p.id,
      userId: p.user_id ?? '',
      planCode: p.plan_code ?? '',
      provider: p.provider ?? 'manual',
      wallet: p.wallet ?? null,
      providerTxnId: p.provider_txn_id ?? null,
      amountBdt: Math.round(Number(p.amount_paisa || 0) / 100),
      payerPhone: p.payer_phone ?? null,
      reviewReason: p.review_reason ?? null,
      createdAt: p.created_at ?? '',
      expiresAt: p.expires_at ?? null,
      smsAmountBdt: p.sms_amount_paisa != null ? Math.round(Number(p.sms_amount_paisa) / 100) : null,
      smsChainOk: p.sms_chain_ok ?? null,
      smsSender: p.sms_sender ?? null,
      smsReceivedAt: p.sms_received_at ?? null,
      smsSenderMatches: Boolean(p.sms_sender_matches),
      decisionId: p.decision_id ?? null,
      decisionAction: p.decision_action ?? null,
      decisionSmsId: p.decision_sms_id ?? null,
      decisionNote: p.decision_note ?? null,
      decisionProposedBy: p.decision_proposed_by ?? null,
      decisionProposedAt: p.decision_proposed_at ?? null,
    }));
  }

  static async withdrawBillingDecision(id: string): Promise<{ withdrawn: boolean }> {
    const res = await fetch(`${BASE_URL}/api/v2/management/billing/payments/${encodeURIComponent(id)}/decision/withdraw`, {
      method: 'POST',
      headers: this.getHeaders(),
    });
    if (!res.ok) throw new Error(await parseError(res, 'Failed to withdraw payment proposal'));
    return res.json();
  }

  static async verifyBillingTransaction(id: string, note?: string): Promise<any> {
    const res = await fetch(`${BASE_URL}/api/v2/management/billing/payments/${encodeURIComponent(id)}/verify`, {
      method: 'POST',
      headers: this.getHeaders(true),
      body: JSON.stringify({ approve: true, ...(note?.trim() ? { note: note.trim() } : {}) }),
    });
    if (!res.ok) throw new Error(await parseError(res, 'Failed to verify transaction'));
    return res.json().catch(() => ({}));
  }

  static async rejectBillingTransaction(id: string, reason?: string): Promise<any> {
    const res = await fetch(`${BASE_URL}/api/v2/management/billing/payments/${encodeURIComponent(id)}/verify`, {
      method: 'POST',
      headers: this.getHeaders(true),
      body: JSON.stringify({ approve: false, ...(reason?.trim() ? { note: reason.trim() } : {}) }),
    });
    if (!res.ok) throw new Error(await parseError(res, 'Failed to reject transaction'));
    return res.json().catch(() => ({}));
  }

  static async fetchSmsCandidates(id: string): Promise<SmsCandidate[]> {
    const res = await fetch(`${BASE_URL}/api/v2/management/billing/payments/${encodeURIComponent(id)}/sms-candidates`, {
      headers: this.getHeaders(),
    });
    if (!res.ok) throw new Error(await parseError(res, 'Failed to load matching SMS'));
    const data = await res.json();
    const list = Array.isArray(data.candidates) ? data.candidates : [];
    return list.map((c: any): SmsCandidate => ({
      id: c.id,
      wallet: c.wallet === 'Nagad' || c.wallet === 'nagad' ? 'Nagad' : 'bKash',
      trxId: c.trxId ?? c.trx_id ?? '',
      amountBdt: c.amountBdt ?? Math.round(Number(c.amount_paisa || 0) / 100),
      senderNumber: c.senderNumber ?? c.sender_number ?? null,
      balanceChainOk: c.balanceChainOk ?? c.balance_chain_ok ?? null,
      receivedAt: c.receivedAt ?? c.received_at ?? '',
      rawText: c.rawText ?? c.raw_text ?? '',
      trxDistance: Number(c.trxDistance ?? c.trx_distance ?? 0),
      amountOk: Boolean(c.amountOk ?? c.amount_ok),
      senderOk: Boolean(c.senderOk ?? c.sender_ok ?? true),
      score: Number(c.score ?? 0),
    }));
  }

  static async linkSmsToTransaction(id: string, smsId: string, note?: string): Promise<{ status?: string; decisionId?: string }> {
    const res = await fetch(`${BASE_URL}/api/v2/management/billing/payments/${encodeURIComponent(id)}/link-sms`, {
      method: 'POST',
      headers: this.getHeaders(true),
      body: JSON.stringify(note ? { smsId, note } : { smsId }),
    });
    if (!res.ok) throw new Error(await parseError(res, 'Failed to link SMS'));
    return res.json().catch(() => ({}));
  }

  static async fetchBillingSettings(): Promise<BillingSettings> {
    const res = await fetch(`${BASE_URL}/api/v2/management/app-config`, {
      headers: this.getHeaders(),
    });
    if (!res.ok) throw new Error(await parseError(res, 'Failed to load billing settings'));
    const data = await res.json();
    const row = (data.items || []).find((i: any) => i.key === 'billing.manual_accounts');
    const val = (row?.value || {}) as Record<string, any>;
    return {
      checkoutMode: 'manual_trxid',
      bkashNumber: val.bkashNumber || '',
      bkashAccountType: val.bkashAccountType || 'personal',
      nagadNumber: val.nagadNumber || '',
      nagadAccountType: val.nagadAccountType || 'personal',
      instructions: val.instructions || '',
    };
  }

  static async saveBillingSettings(input: Partial<BillingSettings>): Promise<BillingSettings> {
    const value = {
      bkashNumber: (input.bkashNumber || '').trim(),
      bkashAccountType: input.bkashAccountType || 'personal',
      nagadNumber: (input.nagadNumber || '').trim(),
      nagadAccountType: input.nagadAccountType || 'personal',
      instructions: (input.instructions || '').trim(),
    };
    const res = await fetch(`${BASE_URL}/api/v2/management/app-config/billing.manual_accounts`, {
      method: 'PUT',
      headers: this.getHeaders(true),
      body: JSON.stringify({ value, isPublic: true }),
    });
    if (!res.ok) throw new Error(await parseError(res, 'Failed to save billing settings'));
    return {
      checkoutMode: input.checkoutMode || 'manual_trxid',
      ...value,
    };
  }

  // ---------- Batches, Plans, Cohorts & Benefit Grants ----------

  static async fetchBatches(): Promise<any[]> {
    const res = await fetch(`${BASE_URL}/api/v2/management/billing/batches`, { headers: this.getHeaders() });
    if (!res.ok) throw new Error(await parseError(res, 'Failed to load batches'));
    const data = await res.json();
    return Array.isArray(data.batches) ? data.batches : [];
  }

  static async upsertBatch(
    code: string,
    payload: { name: string; targetYear?: number | null; kind: string; description?: string | null; isActive?: boolean },
  ): Promise<void> {
    const res = await fetch(`${BASE_URL}/api/v2/management/billing/batches/${encodeURIComponent(code)}`, {
      method: 'PUT',
      headers: this.getHeaders(true),
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error(await parseError(res, 'Failed to save batch'));
  }

  static async deleteBatch(code: string): Promise<{ code: string; deleted: boolean; deactivated: boolean }> {
    const res = await fetch(`${BASE_URL}/api/v2/management/billing/batches/${encodeURIComponent(code)}`, {
      method: 'DELETE',
      headers: this.getHeaders(),
    });
    if (!res.ok) throw new Error(await parseError(res, 'Failed to remove batch'));
    return res.json();
  }

  static async fetchPlans(): Promise<any[]> {
    const res = await fetch(`${BASE_URL}/api/v2/management/billing/plans`, { headers: this.getHeaders() });
    if (!res.ok) throw new Error(await parseError(res, 'Failed to load plans'));
    const data = await res.json();
    return Array.isArray(data.plans) ? data.plans : [];
  }

  static async upsertPlan(
    code: string,
    payload: {
      name: string;
      description?: string | null;
      batchCode?: string | null;
      pricePaisa: number;
      periodDays: number;
      features: string[];
      registrationOpensAt?: string | null;
      registrationClosesAt?: string | null;
      benefitNotes?: string | null;
      isActive?: boolean;
    },
  ): Promise<void> {
    const res = await fetch(`${BASE_URL}/api/v2/management/billing/plans/${encodeURIComponent(code)}`, {
      method: 'PUT',
      headers: this.getHeaders(true),
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error(await parseError(res, 'Failed to save plan'));
  }

  static async fetchCohorts(): Promise<any[]> {
    const res = await fetch(`${BASE_URL}/api/v2/management/billing/cohorts`, { headers: this.getHeaders() });
    if (!res.ok) throw new Error(await parseError(res, 'Failed to load cohorts'));
    const data = await res.json();
    return Array.isArray(data.cohorts) ? data.cohorts : [];
  }

  static async upsertCohort(
    code: string,
    payload: {
      name: string;
      description?: string | null;
      batchCode?: string | null;
      planCode?: string | null;
      features: string[];
      registrationOpensAt: string;
      registrationClosesAt: string;
      startsAt: string;
      endsAt: string;
      maxSeats?: number | null;
      allowFreeSelfEnroll?: boolean;
      autoGrantOnPlan?: boolean;
      isActive?: boolean;
    },
  ): Promise<void> {
    const res = await fetch(`${BASE_URL}/api/v2/management/billing/cohorts/${encodeURIComponent(code)}`, {
      method: 'PUT',
      headers: this.getHeaders(true),
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error(await parseError(res, 'Failed to save cohort'));
  }

  static async fetchCohortMembers(code: string): Promise<any[]> {
    const res = await fetch(`${BASE_URL}/api/v2/management/billing/cohorts/${encodeURIComponent(code)}/members`, {
      headers: this.getHeaders(),
    });
    if (!res.ok) throw new Error(await parseError(res, 'Failed to load cohort members'));
    const data = await res.json();
    return Array.isArray(data.members) ? data.members : [];
  }

  static async resolveLearners(payload: {
    emails?: string[];
    userIds?: string[];
    hscBatch?: number;
    institutionCode?: string;
  }): Promise<{ userIds: string[]; unmatchedEmails: string[] }> {
    const res = await fetch(`${BASE_URL}/api/v2/management/learners/resolve`, {
      method: 'POST',
      headers: this.getHeaders(true),
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error(await parseError(res, 'Failed to resolve learners'));
    return res.json();
  }

  static async assignCohortMembers(
    cohortCode: string,
    payload: { userIds: string[]; customFeatures?: string[] | null; notes?: string },
  ): Promise<{ assigned: number }> {
    const res = await fetch(`${BASE_URL}/api/v2/management/billing/cohorts/${encodeURIComponent(cohortCode)}/members`, {
      method: 'POST',
      headers: this.getHeaders(true),
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error(await parseError(res, 'Failed to assign users to cohort'));
    return res.json();
  }

  static async revokeCohortMember(cohortCode: string, userId: string): Promise<void> {
    const res = await fetch(
      `${BASE_URL}/api/v2/management/billing/cohorts/${encodeURIComponent(cohortCode)}/members/${encodeURIComponent(userId)}/revoke`,
      { method: 'POST', headers: this.getHeaders(true), body: '{}' },
    );
    if (!res.ok) throw new Error(await parseError(res, 'Failed to revoke cohort membership'));
  }

  // ---------- Mentor Inbox ----------

  // ---------- question sets (model tests / past papers as printed) and passages ----------
  static async fetchQuestionSets(filter: { institutionCode?: string; sourceKind?: string } = {}): Promise<QuestionSetSummary[]> {
    const qs = new URLSearchParams();
    if (filter.institutionCode) qs.set('institutionCode', filter.institutionCode);
    if (filter.sourceKind) qs.set('sourceKind', filter.sourceKind);
    const res = await fetch(`${BASE_URL}/api/v2/management/question-sets${qs.size ? `?${qs}` : ''}`, { headers: this.getHeaders() });
    if (!res.ok) throw new Error(await parseError(res, 'Failed to load question sets'));
    const data = await res.json();
    return (Array.isArray(data.items) ? data.items : []).map((r: any) => ({
      code: r.code, title: r.title, institutionCode: r.institution_code, sourceKind: r.source_kind,
      examYear: r.exam_year ?? null, session: r.session ?? null, edition: r.edition ?? null,
      blueprintCode: r.blueprint_code ?? null, status: r.status,
      questionCount: r.question_count ?? 0, approvedCount: r.approved_count ?? 0,
    }));
  }

  static async saveQuestionSet(code: string, body: QuestionSetInput): Promise<{ code: string; questionCount: number }> {
    const res = await fetch(`${BASE_URL}/api/v2/management/question-sets/${encodeURIComponent(code)}`, {
      method: 'PUT', headers: this.getHeaders(true), body: JSON.stringify(body),
    });
    if (!res.ok) throw new Error(await parseError(res, 'Failed to save question set'));
    return res.json();
  }

  static async createExamFromSet(code: string, body: { slug: string; categorySlug: string; durationSec: number; title?: string }): Promise<{ id: string }> {
    const res = await fetch(`${BASE_URL}/api/v2/management/question-sets/${encodeURIComponent(code)}/exams`, {
      method: 'POST', headers: this.getHeaders(true), body: JSON.stringify(body),
    });
    if (!res.ok) throw new Error(await parseError(res, 'Failed to create exam from set'));
    const data = await res.json();
    this.examSlugToId.set(body.slug, data.id);
    return data;
  }

  static async createPassage(body: { kind: PassageKind; title?: string; instructions?: string; body: string; wordBox?: string[]; subjectCode?: string }): Promise<{ id: string }> {
    const res = await fetch(`${BASE_URL}/api/v2/management/passages`, {
      method: 'POST', headers: this.getHeaders(true), body: JSON.stringify(body),
    });
    if (!res.ok) throw new Error(await parseError(res, 'Failed to save passage'));
    return res.json();
  }

  static async fetchMentorRequests(status?: string): Promise<{ requests: MentorRequestItem[]; stats: MentorStats }> {
    const qs = status && status !== 'all' ? `?status=${encodeURIComponent(status)}` : '';
    const res = await fetch(`${BASE_URL}/api/v2/management/mentor/requests${qs}`, {
      headers: this.getHeaders(),
    });
    if (!res.ok) throw new Error(await parseError(res, 'Failed to load mentor requests'));
    const data = await res.json();
    const items = Array.isArray(data.items) ? data.items : [];
    const s = data.stats || {};
    return {
      requests: items.map((r: any) => ({
        id: r.id,
        subject: r.subject,
        status: r.status,
        questionId: r.question_id || null,
        questionText: null,
        questionSubject: r.subject,
        language: r.language || 'bn',
        context: r.context || {},
        learnerName: 'Learner',
        mentorName: r.mentor_id ? String(r.mentor_id).slice(0, 8) : null,
        claimedByEmail: null,
        rating: null,
        messageCount: Number(r.messages || 0),
        createdAt: r.created_at,
        updatedAt: r.updated_at,
      })),
      stats: {
        open: Number(s.open || 0),
        claimed: Number(s.claimed || 0),
        answered: Number(s.answered || 0),
        avgRating: s.avg_rating != null ? Number(s.avg_rating) : null,
        medianHoursToAnswer: null,
      },
    };
  }

  static async fetchMentorMessages(id: string): Promise<MentorMessage[]> {
    const res = await fetch(`${BASE_URL}/api/v2/management/mentor/requests/${encodeURIComponent(id)}/messages`, {
      headers: this.getHeaders(),
    });
    if (!res.ok) throw new Error(await parseError(res, 'Failed to load conversation'));
    const data = await res.json();
    return (data.messages || []).map((m: any) => ({
      id: m.id,
      authorType: m.author_type || m.authorType,
      authorName: m.author_type === 'mentor' ? 'Mentor' : 'Learner',
      body: m.body,
      createdAt: m.created_at || m.createdAt,
    }));
  }

  static async mentorAction(id: string, action: 'claim' | 'reply' | 'close', body?: string): Promise<void> {
    const res = await fetch(`${BASE_URL}/api/v2/management/mentor/requests/${encodeURIComponent(id)}/${action}`, {
      method: 'POST',
      headers: this.getHeaders(true),
      body: JSON.stringify(body ? { body } : {}),
    });
    if (!res.ok) throw new Error(await parseError(res, `Failed to ${action}`));
  }

  // ---------- Operations Tabs (used by src/app/page.tsx) ----------

  static async fetchOpsTab(
    tab: string,
    opts: {
      analyticsDays?: number;
      reviewStatus?: string;
      reviewSubject?: string;
      reviewTopic?: string;
      reviewDifficulty?: string;
      reviewInstitution?: string;
      reviewLanguage?: string;
      reviewSearch?: string;
      incidentStatus?: string;
      supportCaseStatus?: string;
      supportCaseSearch?: string;
      reportStatus?: string;
      battleReportStatus?: string;
    } = {},
  ): Promise<any> {
    if (tab === 'review') {
      const hasClientFilters = Boolean(
        (opts.reviewSubject && opts.reviewSubject !== 'all') ||
        (opts.reviewDifficulty && opts.reviewDifficulty !== 'all') ||
        (opts.reviewInstitution && opts.reviewInstitution !== 'all') ||
        (opts.reviewLanguage && opts.reviewLanguage !== 'all') ||
        (opts.reviewSearch && opts.reviewSearch.trim()),
      );
      const maxPages = hasClientFilters ? 10 : 1;
      const allItems: QuestionDraft[] = [];
      let cursor: string | null = null;
      for (let page = 0; page < maxPages; page++) {
        const qs = new URLSearchParams();
        const mapped = toV2QuestionStatus(opts.reviewStatus || 'under_review');
        if (mapped && ['draft', 'in_review', 'rejected'].includes(mapped)) qs.set('status', mapped);
        if (opts.reviewTopic && opts.reviewTopic !== 'all') qs.set('topicId', opts.reviewTopic);
        qs.set('limit', hasClientFilters ? '100' : '50');
        if (cursor) qs.set('after', cursor);
        const res = await fetch(`${BASE_URL}/api/v2/management/questions/review-queue?${qs}`, {
          headers: this.getHeaders(),
        });
        if (!res.ok) throw new Error(await parseError(res, 'Unable to load review queue'));
        const data = await res.json();
        allItems.push(...(data.items || []).map((q: any) => this.mapV2Question(q)));
        cursor = data.next || null;
        if (!cursor) break;
      }

      let questions = allItems;
      if (opts.reviewSubject && opts.reviewSubject !== 'all') {
        questions = questions.filter((q) => !q.subjectId || q.subjectId === opts.reviewSubject);
      }
      if (opts.reviewDifficulty && opts.reviewDifficulty !== 'all') {
        const wanted = toV2Difficulty(opts.reviewDifficulty);
        questions = questions.filter((q) => toV2Difficulty(q.difficulty) === wanted);
      }
      if (opts.reviewInstitution && opts.reviewInstitution !== 'all') {
        const target = opts.reviewInstitution.toUpperCase();
        questions = questions.filter((q) =>
          (q.sources || []).some((s) => s.institutionCode?.toUpperCase() === target) || q.targetUniversityId?.toUpperCase() === target);
      }
      if (opts.reviewLanguage && opts.reviewLanguage !== 'all') {
        questions = questions.filter((q) => q.language === opts.reviewLanguage);
      }
      if (opts.reviewSearch && opts.reviewSearch.trim()) {
        const needle = opts.reviewSearch.trim().toLowerCase();
        questions = questions.filter((q) =>
          (q.id || '').toLowerCase().includes(needle) || q.questionText.toLowerCase().includes(needle));
      }
      return {
        questions,
        next: cursor,
        hasMore: Boolean(cursor),
      };
    }

    if (tab === 'analytics') {
      const days = opts.analyticsDays || 30;
      const res = await fetch(`${BASE_URL}/api/v2/management/analytics/learning?days=${days}`, {
        headers: this.getHeaders(),
      });
      if (!res.ok) throw new Error(await parseError(res, 'Unable to load learning analytics'));
      const data = await res.json();
      const daily = (data.daily || []).map((d: any) => ({
        date: d.day,
        signups: 0,
        examSubmissions: 0,
        recordedAccountIds: Number(d.learners || 0),
        averageRecordedTopicAccuracy:
          Number(d.questions || 0) > 0 ? Math.round((Number(d.correct || 0) / Number(d.questions)) * 1000) / 10 : null,
      }));
      const topicOutcomes = (data.weakestTopics || []).map((t: any) => ({
        subjectId: '',
        subjectName: 'Topic',
        topicId: String(t.topic_id),
        topicName: `Topic #${t.topic_id}`,
        answeredAttempts: Number(t.seen || 0),
        correctAttempts: Math.round(Number(t.seen || 0) * Number(t.accuracy || 0)),
        skippedAttempts: 0,
        accuracyPercent: Number(t.accuracy || 0) * 100,
      }));
      const totals = data.totals || {};
      const answered = Number(totals.answered || 0);
      const correct = Number(totals.correct || 0);
      return {
        days,
        totals: {
          current: { signups: Number(totals.learners || 0), examSubmissions: 0 },
          previous: { signups: 0, examSubmissions: 0 },
          changePercent: { signups: null, examSubmissions: null },
        },
        practiceTotals: {
          current: {
            attempts: answered,
            learners: Number(totals.learners || 0),
            accuracyPercent: answered > 0 ? Math.round((correct / answered) * 1000) / 10 : null,
          },
          previous: null,
        },
        consentedAnalytics: { available: false },
        humanBattles: { available: false },
        onboardingProfileSnapshot: { completionPercent: null, profilesComplete: 0, eligibleAccounts: 0 },
        signupTracks: [],
        examSubmissionTracks: [],
        observedTopicProgress: { current: null, changePoints: null },
        matchedTopicGains: [],
        daily,
        topicOutcomes,
        practiceOutcomes: [],
        learningOutcomes: [],
        hardestQuestions: data.hardestQuestions || [],
        suspectKeys: data.suspectKeys || [],
        caveat: 'v2 learning analytics: aggregates from daily activity, topic mastery, and question stats (min 20 answers).',
      };
    }

    if (tab === 'audit') {
      const res = await fetch(`${BASE_URL}/api/v2/management/audit-log?limit=100`, { headers: this.getHeaders() });
      if (!res.ok) throw new Error(await parseError(res, 'Unable to load audit log'));
      const data = await res.json();
      return {
        entries: (data.items || []).map((e: any) => ({
          id: e.id,
          action: e.action,
          entityType: e.target_type || '',
          entityId: e.target_id || '',
          // no name: a server that does not send it yet, or an account that was deleted
          actorName: e.actor_name || (e.actor_id ? `account ${String(e.actor_id).slice(0, 8)}` : 'the system'),
          actorRole: e.actor_role || null,
          createdAt: e.at,
          metadata: e.after || {},
        })),
      };
    }

    if (tab === 'health') {
      const res = await fetch(`${BASE_URL}/api/v2/management/health`, { headers: this.getHeaders() });
      if (!res.ok) throw new Error(await parseError(res, 'The services could not be checked'));
      const data = await res.json().catch(() => ({}));
      const servicesMap: Record<string, string> = {};
      for (const s of data.services || []) {
        servicesMap[s.name] = s.ok ? 'healthy' : s.error || 'unhealthy';
      }
      return {
        status: data.ok ? 'operational' : 'degraded',
        checkedAt: data.checkedAt || new Date().toISOString(),
        services: servicesMap,
        probes: (data.services || []).map((s: any) => ({ service: s.name, ok: s.ok === true, latencyMs: s.ms, error: s.error })),
        submissionReadiness: {
          status: data.ok ? 'ready' : 'degraded',
          note: data.configured === false ? 'Service health targets are not configured on identity.' : 'Live service probes from v2 identity.',
        },
        aiTutor: { mode: 'v2_fleet' },
        aiTutorUsage: { available: false },
        databasePool: {},
      };
    }

    if (tab === 'incidents') {
      const status = opts.incidentStatus || 'open';
      const res = await fetch(`${BASE_URL}/api/v2/management/exam-incidents?status=${encodeURIComponent(status)}`, {
        headers: this.getHeaders(),
      });
      if (!res.ok) throw new Error(await parseError(res, 'Unable to load exam incidents'));
      const data = await res.json();
      return {
        signalsAvailable: false,
        detectedSignals: [],
        incidents: (data.items || []).map((i: any) => ({
          id: i.id,
          examId: i.exam_slug || i.exam_id,
          status: i.status,
          reportedAt: i.created_at,
          reportedBy: i.reported_by ? String(i.reported_by).slice(0, 8) : 'staff',
          statusNote: i.status_note || null,
          statusChangedBy: i.updated_by ? String(i.updated_by).slice(0, 8) : null,
          metadata: {
            severity: i.severity,
            category: i.kind,
            summary: i.description,
          },
        })),
        generatedAt: new Date().toISOString(),
      };
    }

    if (tab === 'coverage') {
      const res = await fetch(`${BASE_URL}/api/v2/management/coverage`, { headers: this.getHeaders() });
      if (!res.ok) throw new Error(await parseError(res, 'Unable to load content coverage'));
      const data = await res.json();
      const topics = (data.topics || []).map((t: any) => ({
        topicId: String(t.topic_id),
        topicName: t.topic_name,
        subjectName: [
          t.subject_name || t.subject_code,
          t.paper === 1 ? '1st Paper' : t.paper === 2 ? '2nd Paper' : null,
          t.chapter_name || t.chapter_code || null,
        ].filter(Boolean).join(' · '),
        approvedQuestions: Number(t.approved || 0),
        inReview: Number(t.in_review || 0),
      }));
      return {
        totalTopics: topics.length,
        zeroCoverage: Number(data.emptyTopics ?? topics.filter((t: any) => t.approvedQuestions === 0).length),
        qualitySignals: {
          shortStems: 0,
          missingExplanations: 0,
          invalidOptionSets: 0,
          multipleCorrectOptionSets: 0,
        },
        topics: topics.sort((a: any, b: any) => a.approvedQuestions - b.approvedQuestions),
        blueprints: data.blueprints || [],
      };
    }

    if (tab === 'reports') {
      const rawStatus = opts.reportStatus || 'open';
      const v2Status = rawStatus === 'resolved' ? 'accepted' : rawStatus === 'dismissed' ? 'rejected' : rawStatus === 'in_review' ? 'open' : rawStatus;
      const res = await fetch(`${BASE_URL}/api/v2/management/question-reports?status=${encodeURIComponent(v2Status)}`, {
        headers: this.getHeaders(),
      });
      if (!res.ok) throw new Error(await parseError(res, 'Unable to load question reports'));
      const data = await res.json();
      return {
        reports: (data.items || []).map((r: any) => ({
          id: r.question_id,
          questionId: r.question_id,
          category: Array.isArray(r.reasons) ? r.reasons.join(', ') : 'report',
          subjectName: `${r.reports || 1} report(s)`,
          topicName: Array.isArray(r.versions) ? `v${r.versions.join(', v')}` : '',
          description: (r.items || []).map((x: any) => x.note).filter(Boolean).join(' · ') || 'Learner flagged this question',
          questionText: r.stem || '',
          status: rawStatus === 'in_review' ? 'open' : rawStatus,
          createdAt: r.last_at || r.first_at,
        })),
      };
    }

    if (tab === 'aiReports') {
      const rawStatus = opts.reportStatus || 'open';
      const v2Status = rawStatus === 'resolved' ? 'actioned' : rawStatus === 'dismissed' ? 'dismissed' : 'open';
      const res = await fetch(`${BASE_URL}/api/v2/management/ai-response-reports?status=${encodeURIComponent(v2Status)}`, {
        headers: this.getHeaders(),
      });
      if (!res.ok) throw new Error(await parseError(res, 'Unable to load AI response reports'));
      const data = await res.json();
      const items = data.items || [];
      return {
        reports: items.map((r: any) => ({
          id: r.id,
          category: r.reason || 'other',
          status: r.status === 'actioned' ? 'resolved' : r.status,
          responseText: r.reply || '',
          questionId: r.question_id || null,
          questionText: r.prompt || null,
          resolutionNote: r.review_note || null,
          createdAt: r.created_at,
        })),
        summary: {
          open: items.filter((r: any) => r.status === 'open').length,
          inReview: 0,
          unsafe: items.filter((r: any) => r.reason === 'unsafe').length,
          incorrect: items.filter((r: any) => r.reason === 'incorrect' || r.reason === 'wrong').length,
        },
        generatedAt: new Date().toISOString(),
      };
    }

    if (tab === 'battleReports') {
      const status = opts.battleReportStatus || 'open';
      const res = await fetch(`${BASE_URL}/api/v2/management/battle-reports?status=${encodeURIComponent(status)}`, {
        headers: this.getHeaders(),
      });
      if (!res.ok) throw new Error(await parseError(res, 'Unable to load battle reports'));
      const data = await res.json();
      return {
        reports: (data.items || []).map((r: any) => ({
          id: r.id,
          matchId: r.match_id,
          category: r.reason || 'conduct',
          status: r.status,
          details: r.note || '',
          resolutionNote: r.review_note || null,
          createdAt: r.created_at,
        })),
      };
    }

    if (tab === 'support') {
      const qs = new URLSearchParams({ status: opts.supportCaseStatus || 'open' });
      if (opts.supportCaseSearch && UUID_RE.test(opts.supportCaseSearch.trim())) {
        qs.set('q', opts.supportCaseSearch.trim());
      }
      const res = await fetch(`${BASE_URL}/api/v2/management/support/cases?${qs}`, {
        headers: this.getHeaders(),
      });
      if (!res.ok) throw new Error(await parseError(res, 'Unable to load support cases'));
      const data = await res.json();
      const items = data.items || [];
      const mapped = items.map((c: any) => ({
        id: c.id,
        learnerId: c.user_id,
        category: c.category,
        status: c.status,
        subject: c.subject,
        summary: `${c.subject}: ${c.body}`,
        message: c.body,
        createdBy: c.display_name || 'Learner',
        createdAt: c.created_at,
        statusNote: null,
        statusChangedBy: c.assigned_to ? String(c.assigned_to).slice(0, 8) : null,
      }));
      return {
        count: mapped.length,
        cases: mapped,
        supportRequestsAvailable: true,
        supportRequestsCount: mapped.length,
        supportRequests: mapped,
      };
    }

    throw new Error(`Unsupported operations tab: ${tab}`);
  }

  static async lookupSupportLearner(query: string): Promise<any> {
    const url = new URL(`${BASE_URL}/api/v2/management/support/learners/lookup`);
    url.searchParams.set('q', query.trim());
    const res = await fetch(url.toString(), { headers: this.getHeaders() });
    if (!res.ok) throw new Error(await parseError(res, 'Learner lookup failed'));
    const l = await res.json();
    return {
      id: l.id,
      fullName: l.display_name || 'Learner',
      phoneLastFour: l.phone_last_four || null,
      track: l.hsc_batch ? `HSC ${l.hsc_batch}` : null,
      createdAt: l.created_at,
      examSubmissions: 0,
      topicsTracked: 0,
      averageTopicAccuracy: null,
      lastObservedActivityAt: l.onboarded_at || l.created_at,
      totalXp: 0,
    };
  }

  static async createSupportCase(input: { learnerId: string; category: string; summary: string }): Promise<void> {
    const text = input.summary.trim();
    const subject = text.slice(0, 120).padEnd(3, '.');
    const body = text.length >= 10 ? text : `${text} (opened by support)`;
    const res = await fetch(`${BASE_URL}/api/v2/management/support/cases`, {
      method: 'POST',
      headers: this.getHeaders(true),
      body: JSON.stringify({
        userId: input.learnerId,
        category: mapSupportCategory(input.category),
        subject,
        body,
      }),
    });
    if (!res.ok) throw new Error(await parseError(res, 'Unable to create support case'));
  }

  static async updateSupportCaseStatus(id: string, status: 'in_progress' | 'resolved' | 'closed', note: string): Promise<void> {
    const res = await fetch(`${BASE_URL}/api/v2/management/support/cases/${encodeURIComponent(id)}/status`, {
      method: 'POST',
      headers: this.getHeaders(true),
      body: JSON.stringify({ status, note: note.trim() }),
    });
    if (!res.ok) throw new Error(await parseError(res, 'Unable to update support case'));
  }

  static async resolveQuestionReport(questionId: string, status: 'resolved' | 'dismissed', note: string): Promise<void> {
    const res = await fetch(`${BASE_URL}/api/v2/management/question-reports/${encodeURIComponent(questionId)}/resolve`, {
      method: 'POST',
      headers: this.getHeaders(true),
      body: JSON.stringify({
        status: status === 'resolved' ? 'accepted' : 'rejected',
        resolution: note.trim(),
      }),
    });
    if (!res.ok) throw new Error(await parseError(res, 'Unable to update report'));
  }

  static async reviewAiResponseReport(
    id: string,
    status: 'resolved' | 'dismissed',
    note: string,
  ): Promise<void> {
    const v2Status = status === 'dismissed' ? 'dismissed' : 'actioned';
    const res = await fetch(`${BASE_URL}/api/v2/management/ai-response-reports/${encodeURIComponent(id)}/review`, {
      method: 'POST',
      headers: this.getHeaders(true),
      body: JSON.stringify({
        status: v2Status,
        note: note.trim(),
      }),
    });
    if (!res.ok) throw new Error(await parseError(res, 'Unable to update tutor response report'));
  }

  static async reviewBattleReport(
    id: string,
    status: 'in_review' | 'resolved' | 'dismissed',
    note: string,
  ): Promise<void> {
    const res = await fetch(`${BASE_URL}/api/v2/management/battle-reports/${encodeURIComponent(id)}/review`, {
      method: 'POST',
      headers: this.getHeaders(true),
      body: JSON.stringify({ status, note: note.trim() }),
    });
    if (!res.ok) throw new Error(await parseError(res, 'Unable to review battle report'));
  }

  static async reportExamIncident(
    examSlugOrId: string,
    input: { severity: string; category: string; summary: string },
  ): Promise<void> {
    const id = await this.resolveExamId(examSlugOrId);
    const res = await fetch(`${BASE_URL}/api/v2/management/exams/${encodeURIComponent(id)}/incidents`, {
      method: 'POST',
      headers: this.getHeaders(true),
      body: JSON.stringify({
        kind: mapIncidentKind(input.category),
        severity: mapIncidentSeverity(input.severity),
        description: input.summary.trim(),
      }),
    });
    if (!res.ok) throw new Error(await parseError(res, 'Unable to record incident'));
  }

  static async updateExamIncidentStatus(id: number, status: 'acknowledged' | 'resolved', note: string): Promise<void> {
    const res = await fetch(`${BASE_URL}/api/v2/management/exam-incidents/${id}/status`, {
      method: 'POST',
      headers: this.getHeaders(true),
      body: JSON.stringify({ status, note: note.trim() }),
    });
    if (!res.ok) throw new Error(await parseError(res, 'Unable to update incident'));
  }

  static async fetchAiBlueprints(): Promise<{
    noRepeatWindowDays: number;
    blueprints: Array<{
      code: string;
      name: string;
      negativeMark: number;
      subjects: Array<{ subject: string; weightPercent: number; marksPerQuestion: number }>;
    }>;
  }> {
    const res = await fetch(`${BASE_URL}/api/v2/ai/blueprints`, { headers: this.getHeaders(false) });
    if (!res.ok) throw new Error(await parseError(res, 'Unable to load AI blueprints'));
    return res.json();
  }

  static async generateBlueprintQuestions(input: {
    universityCode: string;
    totalQuestions: number;
    difficulty: 'easy' | 'medium' | 'hard';
    language: 'bn' | 'en' | 'mixed';
  }): Promise<{
    universityCode: string;
    universityName: string;
    negativeMark: number;
    noRepeatWindowDays: number;
    skippedRepeats: number;
    questions: Array<{
      id: string;
      subject: string;
      topic?: string | null;
      stem: string;
      options: Array<{ body: string; isCorrect: boolean }>;
      explanation: string;
      marksPerQuestion: number;
    }>;
  }> {
    const res = await fetch(`${BASE_URL}/api/v2/management/ai/generate-blueprint-questions`, {
      method: 'POST',
      headers: this.getHeaders(true),
      body: JSON.stringify(input),
    });
    if (!res.ok) throw new Error(await parseError(res, 'Unable to generate blueprint questions'));
    return res.json();
  }

  static async crosscheckQuestion(input: {
    stem: string;
    options: string[];
    claimedCorrectIndex: number;
    subjectName?: string;
  }): Promise<{
    status: 'pass' | 'flag' | 'conflict';
    agreement: boolean;
    claimedCorrectIndex: number;
    aiDerivedIndex: number | null;
    confidence: number;
    issues: string[];
    suggestedFix: string;
    model: string;
  }> {
    const res = await fetch(`${BASE_URL}/api/v2/management/ai/crosscheck-question`, {
      method: 'POST',
      headers: this.getHeaders(true),
      body: JSON.stringify(input),
    });
    if (!res.ok) throw new Error(await parseError(res, 'Unable to cross-check question'));
    return res.json();
  }

  static async mentorAssist(input: {
    mode: 'draft' | 'verify';
    learnerQuestion: string;
    questionContext?: string;
    mentorDraftReply?: string;
    subjectName?: string;
  }): Promise<{
    mode: 'draft' | 'verify';
    suggestedReply?: string;
    approved?: boolean;
    issues?: string[];
    improvedReply?: string;
    model: string;
  }> {
    const res = await fetch(`${BASE_URL}/api/v2/management/ai/mentor-assist`, {
      method: 'POST',
      headers: this.getHeaders(true),
      body: JSON.stringify(input),
    });
    if (!res.ok) throw new Error(await parseError(res, 'Unable to run mentor AI assistant'));
    return res.json();
  }

  /** Who changed what, newest first; `next` is the id to go on from. */
  static async fetchChanges(q: { before?: string; actorId?: string } = {}): Promise<{ items: AuditRow[]; next: string | number | null }> {
    const params = new URLSearchParams({ limit: '100', ...(q.before ? { before: q.before } : {}), ...(q.actorId ? { actorId: q.actorId } : {}) });
    const res = await fetch(`${BASE_URL}/api/v2/management/audit-log?${params}`, { headers: this.getHeaders(), signal: AbortSignal.timeout(15_000) });
    if (!res.ok) throw new Error(await parseError(res, 'The changes could not be read.'));
    const j = await res.json(); return { items: j.items ?? [], next: j.next ?? null };
  }

  /** What the AI did with learners' mistakes, newest first. */
  static async fetchAiWork(): Promise<AiWork> {
    const res = await fetch(`${BASE_URL}/api/v2/management/ai/mistake-checks?limit=30`, { headers: this.getHeaders(), signal: AbortSignal.timeout(15_000) });
    if (!res.ok) throw new Error(await parseError(res, 'The AI’s work could not be read.'));
    return res.json();
  }

  /** Newest first; `next` is where the following page starts. */
  static async fetchLogs(query: LogQuery): Promise<{ items: LogLine[]; next: string | null; keptDays: number }> {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(query)) {
      if (value == null || value === '' || value === false || (Array.isArray(value) && value.length === 0)) continue;
      params.set(key, value instanceof Date ? value.toISOString() : Array.isArray(value) ? value.join(',') : String(value));
    }
    const res = await fetch(`${BASE_URL}/api/v2/management/logs?${params}`, { headers: this.getHeaders() });
    if (res.status === 404) throw new Error('The server does not keep a log yet. It starts with the next server update.');
    if (!res.ok) throw new Error(await parseError(res, 'The log could not be read.'));
    return res.json();
  }

  // ---------- Observability Hub (Auth-Proxied Grafana, Prometheus, Sentry, PostHog) ----------

  static async createObservabilitySession(): Promise<{ ok: boolean; user: string; role: string; ttlSeconds: number }> {
    const res = await fetch(`${BASE_URL}/api/v2/management/observability/session`, {
      method: 'POST',
      credentials: 'include',
      headers: this.getHeaders(),
    });
    if (!res.ok) throw new Error(await parseError(res, 'Unable to start authenticated Grafana session'));
    return res.json();
  }

  static async fetchObservabilityPrometheus(): Promise<{
    reachable: boolean;
    targets: Array<{ job: string; instance: string; health: string; lastScrape: string | null; lastScrapeDuration: number; lastError: string | null }>;
    summary: { targetsUp: number; targetsTotal: number; upSeriesCount: number; aiRequestsTotal: number | null; aiErrorsTotal: number | null; aiHandoversTotal: number | null; aiLatencyP95Ms: number | null };
    checkedAt: string;
  }> {
    const res = await fetch(`${BASE_URL}/api/v2/management/observability/prometheus`, {
      headers: this.getHeaders(),
    });
    if (!res.ok) throw new Error(await parseError(res, 'Unable to load Prometheus status'));
    return res.json();
  }

  static async fetchObservabilitySentry(): Promise<{
    org: string;
    dsnConfigured: boolean;
    apiConnected: boolean;
    apiError: string | null;
    unresolvedCount: number;
    issues: Array<{ id: string; shortId: string; title: string; culprit: string; level: string; count: number; userCount: number; project: string; lastSeen: string; permalink: string }>;
    dashboardUrl: string;
    checkedAt: string;
  }> {
    const res = await fetch(`${BASE_URL}/api/v2/management/observability/sentry`, {
      headers: this.getHeaders(),
    });
    if (!res.ok) throw new Error(await parseError(res, 'Unable to load Sentry issues'));
    return res.json();
  }

  static async fetchObservabilityPosthog(): Promise<{
    configured: boolean;
    host: string;
    dashboardUrl: string;
    summary: {
      events_7d?: number;
      events_24h?: number;
      active_learners_7d?: number;
      active_learners_24h?: number;
      app_opens_7d?: number;
      sessions_7d?: number;
      answered_count?: number;
      avg_answer_ms?: number | null;
      median_answer_ms?: number | null;
    };
    topEvents: Array<{ event_name: string; count: number; unique_users: number }>;
    topScreens: Array<{ screen_name: string; views: number; avg_duration_ms: number | null }>;
    checkedAt: string;
  }> {
    const res = await fetch(`${BASE_URL}/api/v2/management/observability/posthog`, {
      headers: this.getHeaders(),
    });
    if (!res.ok) throw new Error(await parseError(res, 'Unable to load PostHog & behavior telemetry'));
    return res.json();
  }
}
