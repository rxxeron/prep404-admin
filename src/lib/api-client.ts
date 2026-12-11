import { QuestionDraft, DeployedExamMetadata, TelemetryData, StaffDirectoryEntry, StaffUser, AdminOverviewStats, CurriculumSubject, QuestionBankPage, QuestionTargetOption, BroadcastNotificationPayload, NotificationHistoryResponse, BillingTransactionItem, BillingSummary, BillingSettings, MentorRequestItem, MentorMessage, MentorStats } from '../types/admin';
import { isStaffRole } from './role-access';

const BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4040';

export class AdminApiClient {
  private static token: string | null = null;
  private static currentRole: string = '';

  static setAuth(token: string, role: string) {
    this.token = token;
    this.currentRole = role;
    if (typeof window !== 'undefined') {
      localStorage.setItem('prep404_staff_token', token);
      localStorage.setItem('prep404_staff_role', role);
    }
  }

  static restoreAuth(): StaffUser | null {
    if (typeof window === 'undefined') return null;
    const token = localStorage.getItem('prep404_staff_token');
    if (!token) return null;
    try {
      const payloadPart = token.split('.')[1];
      if (!payloadPart) throw new Error('Malformed staff token');
      const base64Payload = payloadPart.replace(/-/g, '+').replace(/_/g, '/');
      const payload = JSON.parse(atob(base64Payload.padEnd(Math.ceil(base64Payload.length / 4) * 4, '='))) as { exp?: number; sessionId?: string; role?: unknown };
      if (!payload.exp || payload.exp * 1000 <= Date.now() || !payload.sessionId || !isStaffRole(payload.role)) {
        this.clearAuth();
        return null;
      }
      const role = payload.role;
      localStorage.setItem('prep404_staff_role', role);
      this.token = token;
      this.currentRole = role;
      return { userId: '', email: '', name: '', role, token };
    } catch {
      this.clearAuth();
      return null;
    }
  }

  static clearAuth() {
    this.token = null;
    this.currentRole = '';
    if (typeof window !== 'undefined') {
      localStorage.removeItem('prep404_staff_token');
      localStorage.removeItem('prep404_staff_role');
    }
  }

  static getHeaders(hasBody = false): Record<string, string> {
    const headers: Record<string, string> = {
      'Accept': 'application/json',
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
    const res = await fetch(`${BASE_URL}/api/v1/staff/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier, password }),
    });
    if (!res.ok) throw new Error('Invalid staff credentials');
    const data = await res.json();
    this.setAuth(data.token, data.staff.role);
    return {
      userId: data.staff.email,
      email: data.staff.email,
      name: data.staff.name,
      role: data.staff.role,
      token: data.token,
    };
  }

  static async loginWithGoogle(supabaseAccessToken: string): Promise<StaffUser> {
    const res = await fetch(`${BASE_URL}/api/v1/staff/auth/google`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${supabaseAccessToken}`,
      },
      body: '{}',
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Unable to verify Google staff access.');
    this.setAuth(data.token, data.staff.role);
    return {
      userId: data.staff.email,
      email: data.staff.email,
      name: data.staff.name,
      role: data.staff.role,
      token: data.token,
    };
  }

  static async logout(): Promise<void> {
    if (!this.token) { this.clearAuth(); return; }
    const res = await fetch(`${BASE_URL}/api/v1/staff/auth/logout`, {
      method: 'POST',
      headers: this.getHeaders(),
    });
    if (res.status === 401 || res.status === 403) { this.clearAuth(); return; }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Unable to revoke this staff session. Try again.');
    this.clearAuth();
  }

  static async createQuestion(draft: QuestionDraft): Promise<{ success: boolean; question: QuestionDraft }> {
    const res = await fetch(`${BASE_URL}/api/v1/management/questions/create`, {
      method: 'POST',
      headers: this.getHeaders(true),
      body: JSON.stringify(draft),
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error || 'Failed to create question');
    }
    return res.json();
  }

  static async updateQuestion(id: string, draft: QuestionDraft): Promise<void> {
    const res = await fetch(`${BASE_URL}/api/v1/management/questions/${id}`, { method: 'PUT', headers: this.getHeaders(true), body: JSON.stringify(draft) });
    if (!res.ok) {
      const error = await res.json().catch(() => ({}));
      throw new Error(error.error || 'Unable to submit correction');
    }
  }

  static async fetchQuestionHistory(id: string): Promise<any[]> {
    const res = await fetch(`${BASE_URL}/api/v1/management/questions/${id}/history`, { headers: this.getHeaders() });
    if (!res.ok) {
      const error = await res.json().catch(() => ({}));
      throw new Error(error.error || 'Unable to load revision history');
    }
    const data = await res.json();
    return data.history || [];
  }

  static async fetchQuestionBank(params: { subjectId?: string; topicId?: string; search?: string; difficulty?: string; institutionId?: string; track?: string; language?: string; readiness?: string; limit?: number; offset?: number } = {}): Promise<QuestionBankPage> {
    const url = new URL(`${BASE_URL}/api/v1/management/questions`);
    if (params.subjectId && params.subjectId !== 'all') url.searchParams.set('subjectId', params.subjectId);
    if (params.topicId && params.topicId !== 'all') url.searchParams.set('topicId', params.topicId);
    if (params.search?.trim()) url.searchParams.set('search', params.search.trim());
    if (params.difficulty && params.difficulty !== 'all') url.searchParams.set('difficulty', params.difficulty);
    if (params.institutionId && params.institutionId !== 'all') url.searchParams.set('institutionId', params.institutionId);
    if (params.track && params.track !== 'all') url.searchParams.set('track', params.track);
    if (params.language && params.language !== 'all') url.searchParams.set('language', params.language);
    if (params.readiness && params.readiness !== 'all') url.searchParams.set('readiness', params.readiness);
    url.searchParams.set('limit', String(params.limit || 50));
    url.searchParams.set('offset', String(params.offset || 0));

    const res = await fetch(url.toString(), { headers: this.getHeaders() });
    if (!res.ok) throw new Error(res.status === 401 || res.status === 403 ? 'Your staff session cannot access the question bank. Sign in again or contact an administrator.' : 'Failed to fetch question bank');
    const data = await res.json();
    return { questions: (data.questions || []).map((q: any) => {
      const options = (q.options || []).map((option: any, index: number) => ({
        id: option.key_original || option.id || String.fromCharCode(65 + index),
        text: option.text || '',
        isCorrect: Boolean(option.is_correct ?? option.isCorrect),
      }));
      const correct = options.find((option: any) => option.isCorrect);
      return {
        id: q.id,
        subjectId: q.subjectId || q.subject_id || '',
        subjectName: q.subjectName || '',
        topicId: q.topicId || q.topic_id || '',
        topicName: q.topicName || '',
        questionText: q.questionText || q.question_text || '',
        hasMath: q.hasMath ?? q.has_math ?? /\$[^$]+\$/.test(q.questionText || q.question_text || ''),
        options,
        correctOption: q.correctOption || q.correct_option || correct?.id || '',
        explanation: q.explanation || '',
        hints: q.hints || [],
        difficulty: Number(q.difficulty ?? q.difficulty_rating ?? 1),
        targetUniversityId: q.targetUniversityId || q.target_university_id || null,
        targetUniversityName: q.targetUniversityName || null,
        targetTrack: q.targetTrack || q.target_track || null,
        language: q.language || 'mixed',
        optionCount: Number(q.optionCount ?? q.option_count ?? options.length),
        correctOptionCount: Number(q.correctOptionCount ?? q.correct_option_count ?? options.filter((option: any) => option.isCorrect).length),
        isExamReady: Boolean(q.isExamReady ?? q.is_exam_ready),
        examAppearances: Array.isArray(q.examAppearances) ? q.examAppearances : [],
        setterName: q.setterName || 'Faculty',
        status: q.status || q.reviewStatus || 'approved',
        createdAt: q.createdAt || q.created_at,
      };
    }), total: Number(data.total) || 0 };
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
    const res = await fetch(`${BASE_URL}/api/v1/management/exams/deploy-daily`, {
      method: 'POST',
      headers: this.getHeaders(true),
      body: JSON.stringify(examPayload),
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error || 'Failed to deploy daily exam');
    }
    const data = await res.json();
    return { ...data, slug: data.slug || data.examId, linkedQuestionCount: data.linkedQuestionCount };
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
    const res = await fetch(`${BASE_URL}/api/v1/management/exams/drafts`, {
      method: 'POST', headers: this.getHeaders(true), body: JSON.stringify(examPayload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Failed to save exam draft');
    return data;
  }

  static async fetchExamQuestions(examId: string): Promise<any[]> {
    const res = await fetch(`${BASE_URL}/api/v1/management/exams/${examId}/questions`, {
      headers: this.getHeaders(),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Failed to fetch exam questions');
    return data.questions || [];
  }

  static async updateExam(examId: string, payload: any): Promise<any> {
    const res = await fetch(`${BASE_URL}/api/v1/management/exams/${examId}`, {
      method: 'PUT',
      headers: this.getHeaders(true),
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Failed to update exam');
    return data;
  }

  static async fetchUniversitiesFull(): Promise<any[]> {
    const res = await fetch(`${BASE_URL}/api/v1/management/academic/universities`, {
      headers: this.getHeaders(),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Failed to fetch universities');
    return data.universities || [];
  }

  static async fetchUniversityDetails(id: string): Promise<any> {
    const res = await fetch(`${BASE_URL}/api/v1/management/academic/universities/${id}`, {
      headers: this.getHeaders(),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Failed to fetch university details');
    return data;
  }

  static async createUniversity(payload: any): Promise<any> {
    const res = await fetch(`${BASE_URL}/api/v1/management/academic/universities`, {
      method: 'POST',
      headers: this.getHeaders(true),
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Failed to create university');
    return data;
  }

  static async updateUniversity(id: string, payload: any): Promise<any> {
    const res = await fetch(`${BASE_URL}/api/v1/management/academic/universities/${id}`, {
      method: 'PUT',
      headers: this.getHeaders(true),
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Failed to update university');
    return data;
  }

  static async createPattern(uniId: string, payload: any): Promise<any> {
    const res = await fetch(`${BASE_URL}/api/v1/management/academic/universities/${uniId}/patterns`, {
      method: 'POST',
      headers: this.getHeaders(true),
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Failed to create exam pattern');
    return data;
  }

  static async updatePattern(patternId: string, payload: any): Promise<any> {
    const res = await fetch(`${BASE_URL}/api/v1/management/academic/patterns/${patternId}`, {
      method: 'PUT',
      headers: this.getHeaders(true),
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Failed to update exam pattern');
    return data;
  }

  static async deletePattern(patternId: string): Promise<void> {
    const res = await fetch(`${BASE_URL}/api/v1/management/academic/patterns/${patternId}`, {
      method: 'DELETE',
      headers: this.getHeaders(),
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      throw new Error(data.error || 'Failed to delete pattern');
    }
  }

  static async createProgram(uniId: string, payload: any): Promise<any> {
    const res = await fetch(`${BASE_URL}/api/v1/management/academic/universities/${uniId}/programs`, {
      method: 'POST',
      headers: this.getHeaders(true),
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Failed to create program');
    return data;
  }

  static async updateProgram(programId: string, payload: any): Promise<any> {
    const res = await fetch(`${BASE_URL}/api/v1/management/academic/programs/${programId}`, {
      method: 'PUT',
      headers: this.getHeaders(true),
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Failed to update program');
    return data;
  }

  static async deleteProgram(programId: string): Promise<void> {
    const res = await fetch(`${BASE_URL}/api/v1/management/academic/programs/${programId}`, {
      method: 'DELETE',
      headers: this.getHeaders(),
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      throw new Error(data.error || 'Failed to delete program');
    }
  }

  // Academic Units (Faculties & Schools)
  static async createAcademicUnit(uniId: string, payload: any): Promise<any> {
    const res = await fetch(`${BASE_URL}/api/v1/management/academic/universities/${uniId}/units`, {
      method: 'POST',
      headers: this.getHeaders(true),
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Failed to create academic unit');
    return data;
  }

  static async updateAcademicUnit(unitId: string, payload: any): Promise<any> {
    const res = await fetch(`${BASE_URL}/api/v1/management/academic/units/${unitId}`, {
      method: 'PUT',
      headers: this.getHeaders(true),
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Failed to update academic unit');
    return data;
  }

  static async deleteAcademicUnit(unitId: string): Promise<void> {
    const res = await fetch(`${BASE_URL}/api/v1/management/academic/units/${unitId}`, {
      method: 'DELETE',
      headers: this.getHeaders(),
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      throw new Error(data.error || 'Failed to delete academic unit');
    }
  }

  // Admission Cycles & Test Slots
  static async createAdmissionCycle(uniId: string, payload: any): Promise<any> {
    const res = await fetch(`${BASE_URL}/api/v1/management/academic/universities/${uniId}/cycles`, {
      method: 'POST',
      headers: this.getHeaders(true),
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Failed to create admission cycle');
    return data;
  }

  static async updateAdmissionCycle(cycleId: string, payload: any): Promise<any> {
    const res = await fetch(`${BASE_URL}/api/v1/management/academic/cycles/${cycleId}`, {
      method: 'PUT',
      headers: this.getHeaders(true),
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Failed to update admission cycle');
    return data;
  }

  static async deleteAdmissionCycle(cycleId: string): Promise<void> {
    const res = await fetch(`${BASE_URL}/api/v1/management/academic/cycles/${cycleId}`, {
      method: 'DELETE',
      headers: this.getHeaders(),
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      throw new Error(data.error || 'Failed to delete admission cycle');
    }
  }

  // Program Fee Structure
  static async updateProgramFees(programId: string, payload: any): Promise<any> {
    const res = await fetch(`${BASE_URL}/api/v1/management/academic/programs/${programId}/fees`, {
      method: 'PUT',
      headers: this.getHeaders(true),
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Failed to update program fees');
    return data;
  }

  static async fetchUniversityTargetsSummary(): Promise<any[]> {
    const res = await fetch(`${BASE_URL}/api/v1/management/academic/targets/summary`, {
      headers: this.getHeaders(),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Failed to fetch target summary');
    return data.targets || [];
  }

  static async fetchInstitutions(params: { search?: string; type?: string; limit?: number; offset?: number } = {}): Promise<{ total: number; institutions: any[] }> {
    const url = new URL(`${BASE_URL}/api/v1/management/academic/institutions`);
    if (params.search) url.searchParams.set('search', params.search);
    if (params.type) url.searchParams.set('type', params.type);
    if (params.limit) url.searchParams.set('limit', String(params.limit));
    if (params.offset) url.searchParams.set('offset', String(params.offset));
    const res = await fetch(url.toString(), { headers: this.getHeaders() });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Failed to fetch institutions');
    return data;
  }

  static async createInstitution(payload: any): Promise<any> {
    const res = await fetch(`${BASE_URL}/api/v1/management/academic/institutions`, {
      method: 'POST',
      headers: this.getHeaders(true),
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Failed to create institution');
    return data;
  }

  static async updateInstitution(id: string, payload: any): Promise<any> {
    const res = await fetch(`${BASE_URL}/api/v1/management/academic/institutions/${id}`, {
      method: 'PUT',
      headers: this.getHeaders(true),
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Failed to update institution');
    return data;
  }

  static async fetchLearners(params: { search?: string; medium?: string; limit?: number; offset?: number } = {}): Promise<{ total: number; learners: any[] }> {
    const url = new URL(`${BASE_URL}/api/v1/management/learners`);
    if (params.search) url.searchParams.set('search', params.search);
    if (params.medium) url.searchParams.set('medium', params.medium);
    if (params.limit) url.searchParams.set('limit', String(params.limit));
    if (params.offset) url.searchParams.set('offset', String(params.offset));
    const res = await fetch(url.toString(), { headers: this.getHeaders() });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Failed to fetch learners');
    return data;
  }

  static async fetchLearnerHistory(id: string): Promise<any> {
    const res = await fetch(`${BASE_URL}/api/v1/management/learners/${id}/history`, {
      headers: this.getHeaders(),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Failed to fetch learner history');
    return data;
  }

  static async fetchActiveExams(): Promise<DeployedExamMetadata[]> {
    const res = await fetch(`${BASE_URL}/api/v1/management/exams/active`, {
      headers: this.getHeaders(),
    });
    if (!res.ok) throw new Error(res.status === 401 || res.status === 403 ? 'Your staff session cannot access active exams. Sign in again or contact an administrator.' : 'Unable to load active exams');
    const data = await res.json();
    return data.exams || [];
  }

  static async cancelExam(slug: string): Promise<void> {
    const res = await fetch(`${BASE_URL}/api/v1/management/exams/${slug}/cancel`, {
      method: 'POST',
      headers: this.getHeaders(),
    });
    if (!res.ok) {
      const error = await res.json().catch(() => ({}));
      throw new Error(error.error || 'Unable to cancel exam');
    }
  }

  static async rescheduleExam(slug: string, schedule: { startsAt: string; endsAt: string }): Promise<void> {
    const res = await fetch(`${BASE_URL}/api/v1/management/exams/${slug}/reschedule`, { method: 'POST', headers: this.getHeaders(true), body: JSON.stringify(schedule) });
    if (!res.ok) {
      const error = await res.json().catch(() => ({}));
      throw new Error(error.error || 'Unable to reschedule exam');
    }
  }

  static async publishExamDraft(slug: string, schedule: { startsAt: string; endsAt: string }): Promise<void> {
    const res = await fetch(`${BASE_URL}/api/v1/management/exams/${slug}/publish`, { method: 'POST', headers: this.getHeaders(true), body: JSON.stringify(schedule) });
    if (!res.ok) {
      const error = await res.json().catch(() => ({}));
      throw new Error(error.error || 'Unable to publish exam draft');
    }
  }

  static async fetchTelemetry(slug: string): Promise<TelemetryData> {
    const res = await fetch(`${BASE_URL}/api/v1/management/exams/${slug}/telemetry`, {
      headers: this.getHeaders(),
    });
    if (!res.ok) {
      const error = await res.json().catch(() => ({}));
      throw new Error(error.error || 'Exam results are unavailable');
    }
    return res.json();
  }

  static async exportExamResults(slug: string): Promise<Blob> {
    const res = await fetch(`${BASE_URL}/api/v1/management/exams/${slug}/export.csv`, { headers: this.getHeaders() });
    if (!res.ok) {
      const error = await res.json().catch(() => ({}));
      throw new Error(error.error || 'Unable to export exam results');
    }
    return res.blob();
  }

  static async fetchStaffDirectory(): Promise<StaffDirectoryEntry[]> {
    const res = await fetch(`${BASE_URL}/api/v1/management/staff`, { headers: this.getHeaders() });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Unable to load staff directory');
    return Array.isArray(data.staff) ? data.staff : [];
  }

  static async createStaffMember(input: { email: string; username: string; fullName: string; role: StaffDirectoryEntry['role']; password: string }): Promise<void> {
    const res = await fetch(`${BASE_URL}/api/v1/management/staff`, { method: 'POST', headers: this.getHeaders(true), body: JSON.stringify(input) });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Unable to create staff account');
  }

  static async updateStaffMember(id: string, input: { username?: string; fullName?: string; role?: StaffDirectoryEntry['role']; isActive?: boolean }): Promise<{ requiresReauthentication: boolean }> {
    const res = await fetch(`${BASE_URL}/api/v1/management/staff/${id}/update`, { method: 'POST', headers: this.getHeaders(true), body: JSON.stringify(input) });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Unable to update staff account');
    return { requiresReauthentication: Boolean(data.requiresReauthentication) };
  }

  static async resetStaffPassword(id: string, password: string): Promise<void> {
    const res = await fetch(`${BASE_URL}/api/v1/management/staff/${id}/reset-password`, { method: 'POST', headers: this.getHeaders(true), body: JSON.stringify({ password }) });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Unable to reset staff password');
  }

  static async fetchOverviewStats(): Promise<AdminOverviewStats> {
    const res = await fetch(`${BASE_URL}/api/v1/management/stats`, {
      headers: this.getHeaders(),
    });
    if (!res.ok) {
      const error = await res.json().catch(() => ({}));
      throw new Error(error.error || 'Admin overview metrics unavailable');
    }
    const data = await res.json();
    if (!data.stats) throw new Error('Admin overview metrics unavailable');
    return data.stats;
  }

  static async fetchCurriculum(): Promise<CurriculumSubject[]> {
    const res = await fetch(`${BASE_URL}/api/v1/curriculum/subjects`, {
      headers: this.getHeaders(),
    });
    if (!res.ok) throw new Error('Unable to load subjects and topics');
    const data = await res.json();
    return Array.isArray(data.subjects) ? data.subjects : [];
  }

  static async fetchQuestionTargets(): Promise<QuestionTargetOption[]> {
    const res = await fetch(`${BASE_URL}/api/v1/management/question-targets`, { headers: this.getHeaders() });
    if (!res.ok) throw new Error('Unable to load university targets');
    const data = await res.json();
    return data.targets || [];
  }

  static async broadcastNotification(
    payload: BroadcastNotificationPayload
  ): Promise<{ dispatchedCount: number }> {
    const res = await fetch(
      `${BASE_URL}/api/v1/management/notifications/broadcast`,
      {
        method: 'POST',
        headers: this.getHeaders(true),
        body: JSON.stringify(payload),
      }
    );
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Failed to dispatch broadcast');
    return data;
  }

  static async fetchNotificationHistory(): Promise<NotificationHistoryResponse> {
    const res = await fetch(
      `${BASE_URL}/api/v1/management/notifications/history`,
      {
        headers: this.getHeaders(),
      }
    );
    const data = await res.json().catch(() => ({}));
    if (!res.ok)
      throw new Error(data.error || 'Failed to fetch notification history');
    return data;
  }

  static async fetchBillingTransactions(params?: {
    status?: string;
    search?: string;
  }): Promise<{ transactions: BillingTransactionItem[]; summary: BillingSummary }> {
    const qs = new URLSearchParams();
    if (params?.status && params.status !== 'all') qs.set('status', params.status);
    if (params?.search?.trim()) qs.set('search', params.search.trim());
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    const res = await fetch(`${BASE_URL}/api/v1/management/billing/transactions${suffix}`, {
      headers: this.getHeaders(),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Failed to load billing transactions');
    return {
      transactions: Array.isArray(data.transactions) ? data.transactions : [],
      summary: data.summary || {
        pendingCount: 0,
        verifiedCount: 0,
        rejectedCount: 0,
        verifiedRevenueBdt: 0,
      },
    };
  }

  static async verifyBillingTransaction(id: string, note?: string): Promise<void> {
    const res = await fetch(`${BASE_URL}/api/v1/management/billing/transactions/${encodeURIComponent(id)}/verify`, {
      method: 'POST',
      headers: this.getHeaders(true),
      body: JSON.stringify(note ? { note } : {}),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Failed to verify transaction');
  }

  static async rejectBillingTransaction(id: string, reason?: string): Promise<void> {
    const res = await fetch(`${BASE_URL}/api/v1/management/billing/transactions/${encodeURIComponent(id)}/reject`, {
      method: 'POST',
      headers: this.getHeaders(true),
      body: JSON.stringify(reason ? { reason } : {}),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Failed to reject transaction');
  }

  static async fetchMentorRequests(status?: string): Promise<{ requests: MentorRequestItem[]; stats: MentorStats }> {
    const qs = status && status !== 'all' ? `?status=${encodeURIComponent(status)}` : '';
    const res = await fetch(`${BASE_URL}/api/v1/management/mentor/requests${qs}`, { headers: this.getHeaders() });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Failed to load mentor requests');
    return { requests: data.requests ?? [], stats: data.stats ?? { open: 0, claimed: 0, answered: 0, avgRating: null, medianHoursToAnswer: null } };
  }

  static async fetchMentorMessages(id: string): Promise<MentorMessage[]> {
    const res = await fetch(`${BASE_URL}/api/v1/management/mentor/requests/${encodeURIComponent(id)}/messages`, { headers: this.getHeaders() });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Failed to load conversation');
    return data.messages ?? [];
  }

  static async mentorAction(id: string, action: 'claim' | 'reply' | 'close', body?: string): Promise<void> {
    const res = await fetch(`${BASE_URL}/api/v1/management/mentor/requests/${encodeURIComponent(id)}/${action}`, {
      method: 'POST',
      headers: this.getHeaders(true),
      body: JSON.stringify(body ? { body } : {}),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `Failed to ${action}`);
  }

  static async fetchBillingSettings(): Promise<BillingSettings> {
    const res = await fetch(`${BASE_URL}/api/v1/management/billing/settings`, {
      headers: this.getHeaders(),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Failed to load billing settings');
    return data.settings;
  }

  static async saveBillingSettings(input: Partial<BillingSettings>): Promise<BillingSettings> {
    const res = await fetch(`${BASE_URL}/api/v1/management/billing/settings`, {
      method: 'PUT',
      headers: this.getHeaders(true),
      body: JSON.stringify(input),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Failed to save billing settings');
    return data.settings;
  }
}
