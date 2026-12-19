'use client';

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AdminApiClient } from '../lib/api-client';
import { AdminOverviewStats, CurriculumSubject, DeployedExamMetadata, QuestionDraft, QuestionTargetOption, StaffUser, TelemetryData } from '../types/admin';
import { ExamDeployModal } from '../components/exam-deploy-modal';
import { LiveLeaderboardTable } from '../components/live-leaderboard-table';
import { QuestionBuilderForm } from '../components/question-builder-form';
import { StaffLoginForm } from '../components/staff-login-form';
import { StaffDirectory } from '../components/staff-directory';
import { StatCard } from '../components/stat-card';
import { KaTeXPreview } from '../components/katex-preview';
import { OMRPrintModal } from '../components/omr-print-modal';
import { BulkImportModal } from '../components/bulk-import-modal';
import { AccessBar } from '../components/access-bar';
import { DataIngestionTab } from '../components/data-ingestion-tab';
import { RolesPermissionsTab } from '../components/roles-permissions-tab';
import { NotificationStudio } from '../components/notification-studio';
import { UniversityAcademicsTab } from '../components/university-academics-tab';
import { LearnersDirectoryTab } from '../components/learners-directory-tab';
import { BillingVerificationTab } from '../components/billing-verification-tab';
import { MentorInboxTab } from '../components/mentor-inbox-tab';
import { AiStudioPanel } from '../components/ai-studio-panel';
import { InspectorSheet } from '../components/inspector-sheet';
import { adminPathForTab, canAccessAdminTab, defaultWorkspaceTab, EXAM_SCHEDULER_ROLES, QUESTION_AUTHOR_ROLES, REVIEW_ROLES, type AdminTab } from '../lib/role-access';

export type { AdminTab } from '../lib/role-access';

interface NavGroup {
  id: string;
  label: string;
  items: AdminTab[];
}

const NAV_GROUPS: NavGroup[] = [
  { id: 'content', label: 'Content', items: ['authoring', 'pool', 'review', 'ingestion', 'universities', 'coverage'] },
  { id: 'exams', label: 'Exams & schedule', items: ['exams', 'telemetry', 'incidents', 'notifications'] },
  { id: 'money', label: 'Money', items: ['billing'] },
  { id: 'people', label: 'People & roles', items: ['learners', 'mentoring', 'support', 'staff', 'roles'] },
  { id: 'quality', label: 'Quality', items: ['reports', 'aiReports', 'battleReports', 'analytics', 'health', 'audit'] },
];

const NAV_ITEMS: Array<{ id: AdminTab; label: string; caption: string; icon: string }> = [
  { id: 'overview', label: 'Overview', caption: 'Platform snapshot', icon: 'grid' },
  { id: 'notifications', label: 'Push notifications', caption: 'Broadcasts & alerts', icon: 'bell' },
  { id: 'authoring', label: 'Question setter', caption: 'Bangla + English stems, learner preview', icon: 'edit' },
  { id: 'ingestion', label: 'Data ingestion', caption: 'Papers, scans and spreadsheets into the bank', icon: 'book' },
  { id: 'roles', label: 'Roles & permissions', caption: '14 roles, 4 groups, scoped access', icon: 'grid' },
  { id: 'pool', label: 'Question bank', caption: 'Browse content', icon: 'book' },
  { id: 'exams', label: 'Exam operations', caption: 'Schedule and monitor', icon: 'exam' },
  { id: 'telemetry', label: 'Exam results', caption: 'Submissions and merit', icon: 'chart' },
  { id: 'review', label: 'Review queue', caption: 'Quality decisions', icon: 'edit' },
  { id: 'analytics', label: 'Learning analytics', caption: 'Observed activity', icon: 'chart' },
  { id: 'audit', label: 'Audit history', caption: 'Staff actions', icon: 'clock' },
  { id: 'health', label: 'System health', caption: 'Service readiness', icon: 'refresh' },
  { id: 'incidents', label: 'Exam incidents', caption: 'Live issue log', icon: 'clock' },
  { id: 'coverage', label: 'Content coverage', caption: 'Topic gaps and quality', icon: 'book' },
  { id: 'universities', label: 'Universities & Schools', caption: 'Target list, exam formats & institutions', icon: 'book' },
  { id: 'learners', label: 'Learners & History', caption: 'Candidate profiles & whole history', icon: 'grid' },
  { id: 'billing', label: 'Payments', caption: 'Verify bKash / Nagad TrxIDs', icon: 'exam' },
  { id: 'mentoring', label: 'Mentor inbox', caption: 'Learners asking a human mentor', icon: 'edit' },
  { id: 'support', label: 'Learner support', caption: 'Cases and lookup', icon: 'grid' },
  { id: 'reports', label: 'Question reports', caption: 'Learner feedback', icon: 'edit' },
  { id: 'aiReports', label: 'Tutor response reports', caption: 'Safety and quality review', icon: 'edit' },
  { id: 'battleReports', label: 'Battle reports', caption: 'Player conduct review', icon: 'clock' },
  { id: 'staff', label: 'Staff directory', caption: 'Accounts, roles and subject scope', icon: 'grid' },
];

function Icon({ name, className = 'h-5 w-5' }: { name: string; className?: string }) {
  const common = { className, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.7, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, 'aria-hidden': true as const };
  switch (name) {
    case 'grid': return <svg {...common}><rect x="3.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="13.5" width="7" height="7" rx="1.5"/></svg>;
    case 'bell': return <svg {...common}><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/></svg>;
    case 'edit': return <svg {...common}><path d="m14 5 5 5M4 20l4.2-.8L19 8.4a2.1 2.1 0 0 0-3-3L5.2 16.2 4 20Z"/><path d="M12 20h8"/></svg>;
    case 'book': return <svg {...common}><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v16H6.5A2.5 2.5 0 0 0 4 21V5.5Z"/><path d="M4 17a2.5 2.5 0 0 1 2.5-2.5H20M8 7h8M8 10h6"/></svg>;
    case 'exam': return <svg {...common}><rect x="5" y="3" width="14" height="18" rx="2"/><path d="M9 3.5h6M8.5 9h7M8.5 13h7M8.5 17h4"/></svg>;
    case 'chart': return <svg {...common}><path d="M4 19V5M4 19h17"/><path d="m7 15 4-4 3 2 6-7"/><path d="M16 6h4v4"/></svg>;
    case 'refresh': return <svg {...common}><path d="M20 7v5h-5M4 17v-5h5"/><path d="M5.6 9A7 7 0 0 1 18 6l2 1M4 17l2-1a7 7 0 0 0 12.4-3"/></svg>;
    case 'logout': return <svg {...common}><path d="M10 17l5-5-5-5M15 12H3"/><path d="M12 3h6a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-6"/></svg>;
    case 'plus': return <svg {...common}><path d="M12 5v14M5 12h14"/></svg>;
    case 'arrow': return <svg {...common}><path d="M5 12h14M13 6l6 6-6 6"/></svg>;
    case 'clock': return <svg {...common}><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>;
    case 'close': return <svg {...common}><path d="m6 6 12 12M18 6 6 18"/></svg>;
    case 'panel-left-close': return <svg {...common}><rect width="18" height="18" x="3" y="3" rx="2"/><path d="M9 3v18M14 9l-3 3 3 3"/></svg>;
    case 'panel-left-open': return <svg {...common}><rect width="18" height="18" x="3" y="3" rx="2"/><path d="M9 3v18M13 15l3-3-3-3"/></svg>;
    case 'chevron-left': return <svg {...common}><path d="m15 18-6-6 6-6"/></svg>;
    case 'chevron-right': return <svg {...common}><path d="m9 18 6-6-6-6"/></svg>;
    case 'sun': return <svg {...common}><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/></svg>;
    case 'moon': return <svg {...common}><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/></svg>;
    default: return <svg {...common}><circle cx="12" cy="12" r="8"/></svg>;
  }
}

const formatDate = (value?: string) => {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '—' : new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(date);
};

const toLocalDateTimeInput = (value?: string) => {
  if (!value) return '';
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return '';
  return new Date(parsed.getTime() - parsed.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
};

export default function AdminDashboardPage({ initialTab = 'overview' }: { initialTab?: AdminTab }) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<AdminTab>(initialTab);
  const navigateToTab = useCallback((tab: AdminTab) => {
    setActiveTab(tab);
    router.push(adminPathForTab(tab));
  }, [router]);
  useEffect(() => { setActiveTab(initialTab); }, [initialTab]);
  const [questions, setQuestions] = useState<QuestionDraft[]>([]);
  const [questionTotal, setQuestionTotal] = useState(0);
  const [questionTruncated, setQuestionTruncated] = useState(false);
  const [questionPage, setQuestionPage] = useState(0);
  const [questionLoading, setQuestionLoading] = useState(false);
  const [questionError, setQuestionError] = useState<string | null>(null);
  const [editingQuestion, setEditingQuestion] = useState<QuestionDraft | null>(null);
  const [questionHistory, setQuestionHistory] = useState<any[] | null>(null);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [saveNotice, setSaveNotice] = useState<string | null>(null);
  const [lastImportNotice, setLastImportNotice] = useState<string | null>(null);
  const [curriculum, setCurriculum] = useState<CurriculumSubject[]>([]);
  const [questionTargets, setQuestionTargets] = useState<QuestionTargetOption[]>([]);
  const [activeExams, setActiveExams] = useState<DeployedExamMetadata[]>([]);
  const [telemetry, setTelemetry] = useState<TelemetryData | null>(null);
  const [overview, setOverview] = useState<AdminOverviewStats | null>(null);
  const [activeExamSlug, setActiveExamSlug] = useState('');
  const activeExamSlugRef = useRef('');
  const [staffUser, setStaffUser] = useState<StaffUser | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authActionError, setAuthActionError] = useState<string | null>(null);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [lastDataRefresh, setLastDataRefresh] = useState<Date | null>(null);
  const [clockNow, setClockNow] = useState(Date.now());
  const [isSavingQuestion, setIsSavingQuestion] = useState(false);
  const [telemetryLoading, setTelemetryLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [telemetryError, setTelemetryError] = useState<string | null>(null);
  const [showDeployModal, setShowDeployModal] = useState(false);
  const [showBulkImportModal, setShowBulkImportModal] = useState(false);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);

  useEffect(() => {
    try {
      const saved = localStorage.getItem('prep404_admin_sidebar_collapsed');
      if (saved === 'true') setIsSidebarCollapsed(true);
    } catch {}
  }, []);

  const toggleSidebar = useCallback(() => {
    setIsSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('prep404_admin_sidebar_collapsed', String(next));
      } catch {}
      return next;
    });
  }, []);
  const [omrExamTarget, setOmrExamTarget] = useState<DeployedExamMetadata | null>(null);
  const [questionSearch, setQuestionSearch] = useState('');
  const [subjectFilter, setSubjectFilter] = useState('all');
  const [topicFilter, setTopicFilter] = useState('all');
  const [questionDifficulty, setQuestionDifficulty] = useState('all');
  const [questionInstitution, setQuestionInstitution] = useState('all');
  const [questionLanguage, setQuestionLanguage] = useState('all');
  const [questionReadiness, setQuestionReadiness] = useState('all');
  const [opsData, setOpsData] = useState<any>(null);
  const [opsError, setOpsError] = useState<string | null>(null);
  const [analyticsDays, setAnalyticsDays] = useState(30);
  const [reviewStatus, setReviewStatus] = useState('under_review');
  const [reviewSubject, setReviewSubject] = useState('all');
  const [reviewTopic, setReviewTopic] = useState('all');
  const [reviewDifficulty, setReviewDifficulty] = useState('all');
  const [reviewInstitution, setReviewInstitution] = useState('all');
  const [reviewLanguage, setReviewLanguage] = useState('all');
  const [reviewSearch, setReviewSearch] = useState('');
  const [reviewSearchCommitted, setReviewSearchCommitted] = useState('');
  const [incidentExamId, setIncidentExamId] = useState('');
  const [incidentSeverity, setIncidentSeverity] = useState('minor');
  const [incidentCategory, setIncidentCategory] = useState('submission');
  const [incidentSummary, setIncidentSummary] = useState('');
  const [incidentRefresh, setIncidentRefresh] = useState(0);
  const [incidentStatus, setIncidentStatus] = useState('open');
  const [incidentSaving, setIncidentSaving] = useState(false);
  const [rescheduleTarget, setRescheduleTarget] = useState<DeployedExamMetadata | null>(null);
  const [publishingDraft, setPublishingDraft] = useState(false);
  const [rescheduleStart, setRescheduleStart] = useState('');
  const [rescheduleEnd, setRescheduleEnd] = useState('');
  const [rescheduleSaving, setRescheduleSaving] = useState(false);
  const [learnerQuery, setLearnerQuery] = useState('');
  const [learnerResult, setLearnerResult] = useState<any>(null);
  const [learnerLookupLoading, setLearnerLookupLoading] = useState(false);
  const [learnerLookupError, setLearnerLookupError] = useState<string | null>(null);
  const [supportCaseStatus, setSupportCaseStatus] = useState('open');
  const [supportCaseSearch, setSupportCaseSearch] = useState('');
  const [supportCaseSearchCommitted, setSupportCaseSearchCommitted] = useState('');
  const [supportCaseCategory, setSupportCaseCategory] = useState('account_access');
  const [supportCaseSummary, setSupportCaseSummary] = useState('');
  const [supportCaseSaving, setSupportCaseSaving] = useState(false);
  const [supportCaseRefresh, setSupportCaseRefresh] = useState(0);
  const [reportStatus, setReportStatus] = useState('open');
  const [aiReportRefresh, setAiReportRefresh] = useState(0);
  const [battleReportStatus, setBattleReportStatus] = useState('open');
  const [battleReportRefresh, setBattleReportRefresh] = useState(0);
  const [examActionError, setExamActionError] = useState<string | null>(null);
  const [editingExam, setEditingExam] = useState<DeployedExamMetadata | null>(null);
  const questionRequestId = useRef(0);

  // Switchable Theme state (Glassmorphic Retool / Canvas console)
  const [theme, setTheme] = useState<'light' | 'dark'>('dark');

  useEffect(() => {
    const saved = typeof window !== 'undefined' ? localStorage.getItem('prep404_admin_theme') : null;
    if (saved === 'light' || saved === 'dark') {
      setTheme(saved);
      if (saved === 'dark') document.documentElement.classList.add('dark');
      else document.documentElement.classList.remove('dark');
    } else {
      const prefersDark = typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
      const initial = prefersDark ? 'dark' : 'light';
      setTheme(initial);
      if (initial === 'dark') document.documentElement.classList.add('dark');
      else document.documentElement.classList.remove('dark');
    }
  }, []);

  const toggleTheme = () => {
    const next = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    if (typeof window !== 'undefined') {
      localStorage.setItem('prep404_admin_theme', next);
      if (next === 'dark') document.documentElement.classList.add('dark');
      else document.documentElement.classList.remove('dark');
    }
  };

  // Inspector Sheet Drawer state (replaces browser window.prompt)
  const [inspectorOpen, setInspectorOpen] = useState(false);
  const [inspectorType, setInspectorType] = useState<
    'questionReview' | 'questionReport' | 'aiReport' | 'battleReport' | 'incident' | 'supportCase' | null
  >(null);
  const [inspectorItem, setInspectorItem] = useState<any>(null);
  const [inspectorNote, setInspectorNote] = useState('');
  const [inspectorSaving, setInspectorSaving] = useState(false);

  const loadTelemetry = useCallback(async (slug: string) => {
    if (!slug) {
      setTelemetry(null);
      return;
    }
    setTelemetryLoading(true);
    setTelemetryError(null);
    try {
      const data = await AdminApiClient.fetchTelemetry(slug);
      setTelemetry(data);
    } catch (error) {
      setTelemetryError(error instanceof Error ? error.message : 'Unable to load exam results');
      setTelemetry(null);
    } finally {
      setTelemetryLoading(false);
    }
  }, []);

  const loadData = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);
    const [statsResult, examsResult, curriculumResult] = await Promise.allSettled([
      AdminApiClient.fetchOverviewStats(),
      AdminApiClient.fetchActiveExams(),
      AdminApiClient.fetchCurriculum(),
    ]);
    const errors: string[] = [];
    if (statsResult.status === 'fulfilled') setOverview(statsResult.value);
    else errors.push('Overview metrics');
    if (examsResult.status === 'fulfilled') {
      setActiveExams(examsResult.value);
      const selected = examsResult.value.find((exam) => exam.slug === activeExamSlugRef.current) || examsResult.value[0];
      if (selected) {
        activeExamSlugRef.current = selected.slug;
        setActiveExamSlug(selected.slug);
      } else {
        activeExamSlugRef.current = '';
        setActiveExamSlug('');
        setTelemetry(null);
      }
    } else errors.push('Active exams');
    if (curriculumResult.status === 'fulfilled') setCurriculum(curriculumResult.value);
    if (errors.length) setLoadError(`Could not refresh: ${errors.join(', ')}. Retry to load the latest data.`);
    if (statsResult.status === 'fulfilled') setLastDataRefresh(new Date());
    setIsLoading(false);
  }, []);

  const loadQuestionPage = useCallback(async () => {
    const requestId = ++questionRequestId.current;
    setQuestionLoading(true);
    setQuestionError(null);
    try {
      const result = await AdminApiClient.fetchQuestionBank({
        subjectId: subjectFilter === 'all' ? undefined : subjectFilter,
        topicId: topicFilter === 'all' ? undefined : topicFilter,
        search: questionSearch,
        difficulty: questionDifficulty === 'all' ? undefined : questionDifficulty,
        institutionId: questionInstitution === 'all' ? undefined : questionInstitution,
        language: questionLanguage === 'all' ? undefined : questionLanguage,
        readiness: questionReadiness,
        limit: 50,
        offset: questionPage * 50,
      });
      if (requestId !== questionRequestId.current) return;
      setQuestions(result.questions);
      setQuestionTotal(result.total);
      setQuestionTruncated(Boolean(result.truncated));
    } catch (error) {
      if (requestId === questionRequestId.current) setQuestionError(error instanceof Error ? error.message : 'Unable to load questions');
    } finally {
      if (requestId === questionRequestId.current) setQuestionLoading(false);
    }
  }, [questionPage, questionSearch, subjectFilter, topicFilter, questionDifficulty, questionInstitution, questionLanguage, questionReadiness]);

  useEffect(() => {
    const timer = window.setTimeout(() => setReviewSearchCommitted(reviewSearch.trim()), 250);
    return () => window.clearTimeout(timer);
  }, [reviewSearch]);

  useEffect(() => {
    const timer = window.setTimeout(() => setSupportCaseSearchCommitted(supportCaseSearch.trim()), 250);
    return () => window.clearTimeout(timer);
  }, [supportCaseSearch]);

  useEffect(() => {
    const timer = window.setInterval(() => setClockNow(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (activeTab === 'telemetry' && activeExamSlug && !telemetry && !telemetryLoading) {
      void loadTelemetry(activeExamSlug);
    }
  }, [activeTab, activeExamSlug, telemetry, telemetryLoading, loadTelemetry]);

  useEffect(() => {
    let active = true;
    void AdminApiClient.restoreSession().then(async (restored) => {
      if (!active) return;
      let userWithPerms = restored;
      if (restored) {
        const access = await AdminApiClient.fetchMyStaffAccess().catch(() => null);
        if (access && active) {
          userWithPerms = {
            ...restored,
            permissions: access.customPermissions ?? null,
            effectivePermissions: access.permissions,
          };
        }
      }
      if (!active) return;
      setStaffUser(userWithPerms);
      setAuthReady(true);
      if (userWithPerms) {
        const keepRequestedTab = canAccessAdminTab(userWithPerms.role, activeTab, userWithPerms.permissions);
        if (!keepRequestedTab) {
          const def = defaultWorkspaceTab(userWithPerms.role, userWithPerms.permissions);
          if (def !== activeTab) navigateToTab(def);
        }
        if (userWithPerms.role !== 'support' || canAccessAdminTab(userWithPerms.role, 'overview', userWithPerms.permissions)) {
          void loadData();
        }
      }
    });
    const unsubscribe = AdminApiClient.subscribeAuthChanges((nextUser) => {
      if (!active) return;
      setStaffUser(nextUser);
    });
    return () => {
      active = false;
      unsubscribe();
    };
    // Restore the staff session once when the dashboard mounts.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (
      !staffUser ||
      (!canAccessAdminTab(staffUser.role, 'pool', staffUser.permissions) &&
        !canAccessAdminTab(staffUser.role, 'exams', staffUser.permissions) &&
        !canAccessAdminTab(staffUser.role, 'authoring', staffUser.permissions))
    ) {
      return;
    }
    let mounted = true;
    AdminApiClient.fetchQuestionTargets().then((items) => { if (mounted) setQuestionTargets(items); }).catch(() => undefined);
    return () => { mounted = false; };
  }, [staffUser]);

  useEffect(() => {
    if (!staffUser || activeTab !== 'pool' || !canAccessAdminTab(staffUser.role, activeTab, staffUser.permissions)) return;
    const timer = window.setTimeout(() => void loadQuestionPage(), 250);
    return () => window.clearTimeout(timer);
  }, [activeTab, staffUser, loadQuestionPage]);

  useEffect(() => {
    if (!staffUser || !['review', 'analytics', 'audit', 'health', 'incidents', 'coverage', 'reports', 'aiReports', 'battleReports', 'support'].includes(activeTab) || !canAccessAdminTab(staffUser.role, activeTab, staffUser.permissions)) return;
    let active = true;
    setOpsError(null); setOpsData(null);
    AdminApiClient.fetchOpsTab(activeTab, {
      analyticsDays,
      reviewStatus,
      reviewSubject,
      reviewTopic,
      reviewDifficulty,
      reviewInstitution,
      reviewLanguage,
      reviewSearch: reviewSearchCommitted,
      incidentStatus,
      supportCaseStatus,
      supportCaseSearch: supportCaseSearchCommitted,
      reportStatus,
      battleReportStatus,
    })
      .then((data) => { if (active) setOpsData(data); })
      .catch((err) => { if (active) setOpsError(err instanceof Error ? err.message : 'Unable to load operations data'); });
    return () => { active = false; };
  }, [activeTab, staffUser, analyticsDays, reviewStatus, reviewSubject, reviewTopic, reviewDifficulty, reviewInstitution, reviewLanguage, reviewSearchCommitted, incidentRefresh, incidentStatus, reportStatus, supportCaseStatus, supportCaseSearchCommitted, supportCaseRefresh, aiReportRefresh, battleReportStatus, battleReportRefresh]);

  const handleLogin = (user: StaffUser) => {
    setAuthActionError(null);
    setStaffUser(user);
    const keepRequestedTab = canAccessAdminTab(user.role, activeTab, user.permissions);
    if (!keepRequestedTab) {
      const defaultTab = defaultWorkspaceTab(user.role, user.permissions);
      if (defaultTab !== activeTab) navigateToTab(defaultTab);
    }
    if (user.role !== 'support' || canAccessAdminTab(user.role, 'overview', user.permissions)) {
      void loadData();
    }
  };

  const handleStaffLogout = async () => {
    setIsLoggingOut(true);
    setAuthActionError(null);
    try {
      await AdminApiClient.logout();
      setStaffUser(null);
    } catch (error) {
      setAuthActionError(error instanceof Error ? error.message : 'Unable to revoke this staff session. Try again.');
    } finally { setIsLoggingOut(false); }
  };

  const handleSaveQuestion = async (draft: QuestionDraft) => {
    setIsSavingQuestion(true);
    try {
      await AdminApiClient.createQuestion(draft);
      await loadData();
      navigateToTab('pool');
    } finally {
      setIsSavingQuestion(false);
    }
  };

  const handleUpdateQuestion = async (draft: QuestionDraft) => {
    if (!editingQuestion?.id) return;
    setIsSavingQuestion(true);
    try {
      await AdminApiClient.updateQuestion(editingQuestion.id, draft);
      setEditingQuestion(null);
      setSaveNotice('Correction submitted. The previous question version is preserved and the updated version is awaiting review.');
      await loadQuestionPage();
      window.setTimeout(() => setSaveNotice(null), 7000);
    } finally { setIsSavingQuestion(false); }
  };

  const loadQuestionHistory = async (id: string) => {
    setHistoryLoading(true);
    setHistoryError(null);
    setQuestionHistory([]);
    try { setQuestionHistory(await AdminApiClient.fetchQuestionHistory(id)); }
    catch (error) { setHistoryError(error instanceof Error ? error.message : 'Unable to load revision history'); }
    finally { setHistoryLoading(false); }
  };

  const handleDeployExam = async (params: { title: string; track: string; durationMinutes: number; totalMarks: number; negativeMark: number; questionCount: number }, mode: 'draft' | 'publish') => {
    if (mode === 'draft') {
      const result = await AdminApiClient.createExamDraft(params);
      await loadData();
      return { slug: result.examId, linkedQuestionCount: result.linkedQuestionCount, status: 'draft' as const };
    }
    const result = await AdminApiClient.deployDailyExam(params);
    await loadData();
    activeExamSlugRef.current = result.slug;
    setActiveExamSlug(result.slug);
    void loadTelemetry(result.slug);
    return result;
  };

  const handleUpdateExam = async (examId: string, params: any) => {
    await AdminApiClient.updateExam(examId, params);
    await loadData();
    setEditingExam(null);
  };

  const handleCancelExam = async (slug: string) => {
    setExamActionError(null);
    try {
      await AdminApiClient.cancelExam(slug);
      await loadData();
    } catch (error) {
      setExamActionError(error instanceof Error ? error.message : 'Unable to cancel exam');
    }
  };

  const handleRescheduleExam = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!rescheduleTarget) return;
    setRescheduleSaving(true);
    setExamActionError(null);
    try {
      const schedule = { startsAt: new Date(rescheduleStart).toISOString(), endsAt: new Date(rescheduleEnd).toISOString() };
      if (publishingDraft) await AdminApiClient.publishExamDraft(rescheduleTarget.slug, schedule);
      else await AdminApiClient.rescheduleExam(rescheduleTarget.slug, schedule);
      setRescheduleTarget(null);
      setPublishingDraft(false);
      await loadData();
    } catch (error) {
      setExamActionError(error instanceof Error ? error.message : 'Unable to reschedule exam');
    } finally { setRescheduleSaving(false); }
  };

  const handleLearnerLookup = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setLearnerLookupLoading(true);
    setLearnerLookupError(null);
    setLearnerResult(null);
    try {
      setLearnerResult(await AdminApiClient.lookupSupportLearner(learnerQuery));
    } catch (error) {
      setLearnerLookupError(error instanceof Error ? error.message : 'Learner lookup failed');
    } finally { setLearnerLookupLoading(false); }
  };

  const handleCreateSupportCase = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!learnerResult?.id) return;
    setSupportCaseSaving(true);
    setOpsError(null);
    try {
      await AdminApiClient.createSupportCase({
        learnerId: learnerResult.id,
        category: supportCaseCategory,
        summary: supportCaseSummary.trim(),
      });
      setSupportCaseSummary('');
      setSupportCaseStatus('open');
      setSupportCaseRefresh((value) => value + 1);
    } catch (error) {
      setOpsError(error instanceof Error ? error.message : 'Unable to create support case');
    } finally { setSupportCaseSaving(false); }
  };

  const handleSupportCaseStatus = async (id: string, status: 'in_progress' | 'resolved' | 'closed', note?: string) => {
    const finalNote = note !== undefined ? note : (inspectorNote || window.prompt(`Add a note for ${status.replace('_', ' ')}`));
    if (!finalNote?.trim() || finalNote.trim().length < 3) return;
    setOpsError(null);
    try {
      await AdminApiClient.updateSupportCaseStatus(id, status, finalNote.trim());
      setSupportCaseRefresh((value) => value + 1);
      setInspectorOpen(false);
      setInspectorItem(null);
    } catch (error) {
      setOpsError(error instanceof Error ? error.message : 'Unable to update support case');
    }
  };

  const handleLearnerRequestStatus = async (id: string, status: 'in_progress' | 'resolved' | 'closed', note?: string) => {
    const finalNote = note !== undefined ? note : (inspectorNote || window.prompt(`Add a learner-visible update for ${status.replace('_', ' ')}`));
    if (!finalNote?.trim() || finalNote.trim().length < 3) return;
    setOpsError(null);
    try {
      await AdminApiClient.updateSupportCaseStatus(id, status, finalNote.trim());
      setSupportCaseRefresh((value) => value + 1);
      setInspectorOpen(false);
      setInspectorItem(null);
    } catch (error) {
      setOpsError(error instanceof Error ? error.message : 'Unable to update learner request');
    }
  };

  const handleResolveQuestionReport = async (id: string, status: 'resolved' | 'dismissed', note?: string) => {
    const finalNote = note !== undefined ? note : (inspectorNote || window.prompt(status === 'resolved' ? 'Resolution summary' : 'Reason for dismissal'));
    if (!finalNote?.trim() || finalNote.trim().length < 3) return;
    setOpsError(null);
    try {
      await AdminApiClient.resolveQuestionReport(id, status, finalNote.trim());
      setOpsData((current: any) => ({ ...current, reports: (current.reports || []).filter((report: any) => report.id !== id) }));
      setInspectorOpen(false);
      setInspectorItem(null);
    } catch (error) { setOpsError(error instanceof Error ? error.message : 'Unable to update report'); }
  };

  const handleReviewAiResponse = async (id: string, status: 'resolved' | 'dismissed', note?: string) => {
    const finalNote = note !== undefined ? note : (inspectorNote || window.prompt(status === 'resolved' ? 'Resolution note' : 'Reason for dismissal'));
    if (!finalNote?.trim() || finalNote.trim().length < 3) return;
    setOpsError(null);
    try {
      await AdminApiClient.reviewAiResponseReport(id, status, finalNote.trim());
      setAiReportRefresh((value) => value + 1);
      setInspectorOpen(false);
      setInspectorItem(null);
    } catch (error) {
      setOpsError(error instanceof Error ? error.message : 'Unable to update tutor response report');
    }
  };

  const handleReviewBattleReport = async (id: string, status: 'in_review' | 'resolved' | 'dismissed', note?: string) => {
    const finalNote = note !== undefined ? note : (inspectorNote || window.prompt(status === 'in_review' ? 'Add an investigation note' : status === 'resolved' ? 'Add a resolution summary' : 'Reason for dismissal'));
    if (!finalNote?.trim() || finalNote.trim().length < 3) return;
    setOpsError(null);
    try {
      await AdminApiClient.reviewBattleReport(id, status, finalNote.trim());
      setBattleReportRefresh((value) => value + 1);
      setInspectorOpen(false);
      setInspectorItem(null);
    } catch (error) { setOpsError(error instanceof Error ? error.message : 'Unable to review battle report'); }
  };

  const handleReportIncident = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!incidentExamId) return;
    setIncidentSaving(true);
    setOpsError(null);
    try {
      await AdminApiClient.reportExamIncident(incidentExamId, {
        severity: incidentSeverity,
        category: incidentCategory,
        summary: incidentSummary,
      });
      setIncidentSummary('');
      setIncidentRefresh((value) => value + 1);
    } catch (error) {
      setOpsError(error instanceof Error ? error.message : 'Unable to record incident');
    } finally { setIncidentSaving(false); }
  };

  const handleIncidentStatus = async (id: number, status: 'acknowledged' | 'resolved', note?: string) => {
    const finalNote = note !== undefined ? note : (inspectorNote || window.prompt(status === 'acknowledged' ? 'Add an acknowledgement note' : 'Add a resolution summary'));
    if (!finalNote?.trim() || finalNote.trim().length < 3) return;
    setOpsError(null);
    try {
      await AdminApiClient.updateExamIncidentStatus(id, status, finalNote.trim());
      setIncidentRefresh((value) => value + 1);
      setInspectorOpen(false);
      setInspectorItem(null);
    } catch (error) {
      setOpsError(error instanceof Error ? error.message : 'Unable to update incident');
    }
  };

  if (!authReady) return (
    <main className="flex min-h-screen items-center justify-center bg-[#111827] px-4 text-slate-100">
      <div role="status" aria-live="polite" className="flex items-center gap-3 rounded-xl border border-white/[0.08] bg-[#1F2937] px-5 py-4 text-sm text-slate-200">
        <span aria-hidden="true" className="h-4 w-4 animate-spin rounded-full border-2 border-[#FF7A36]/30 border-t-[#FF7A36] motion-reduce:animate-none" />
        <span>Loading your staff workspace…</span>
      </div>
    </main>
  );
  if (!staffUser) return <StaffLoginForm onLogin={handleLogin} />;

  const pageHeading = NAV_ITEMS.find((item) => item.id === activeTab);
  const canAuthorQuestions = QUESTION_AUTHOR_ROLES.has(staffUser.role);
  const canScheduleExams = EXAM_SCHEDULER_ROLES.has(staffUser.role);
  const canViewExamResults = EXAM_SCHEDULER_ROLES.has(staffUser.role);
  const canReview = REVIEW_ROLES.has(staffUser.role);
  const isSuperAdmin = staffUser.role === 'super_admin';
  const visibleNavItems = NAV_ITEMS.filter((item) => canAccessAdminTab(staffUser.role, item.id, staffUser.permissions));
  const selectedExam = activeExams.find((exam) => exam.slug === activeExamSlug);
  const subjectRows = Object.entries(overview?.subjectCounts || {}).sort((a, b) => b[1] - a[1]);
  const maxSubjectCount = Math.max(1, ...subjectRows.map(([, count]) => count));
  const overviewIsStale = lastDataRefresh != null && clockNow - lastDataRefresh.getTime() > 5 * 60_000;

  if (!canAccessAdminTab(staffUser.role, activeTab, staffUser.permissions)) {
    const hasAnyTab = visibleNavItems.length > 0;
    const destination = defaultWorkspaceTab(staffUser.role, staffUser.permissions);
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#0B1120] px-4 text-slate-100">
        <section aria-labelledby="restricted-heading" className="w-full max-w-lg overflow-hidden rounded-3xl border border-white/[0.08] bg-[#1F2937] shadow-2xl shadow-black/30">
          <div className="flex items-center justify-between border-b border-white/[0.08] bg-[#2A1225] px-6 py-4">
            <img src="/prep404_horizontal_light_text.png" alt="Prep404" className="h-8 w-auto object-contain" />
            <span className="rounded-full bg-rose-500/20 px-3 py-1 text-[11px] font-bold text-rose-200">403 Restricted</span>
          </div>
          <div className="p-7 sm:p-9">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-amber-300/20 bg-amber-300/10 text-amber-200" aria-hidden="true">
              <svg viewBox="0 0 24 24" className="h-6 w-6 fill-none stroke-current" strokeWidth="2">
                <rect x="4" y="11" width="16" height="10" rx="2" />
                <path d="M8 11V7a4 4 0 1 1 8 0v4" />
              </svg>
            </div>
            <h1 id="restricted-heading" className="mt-5 text-xl font-semibold tracking-tight text-white">
              {hasAnyTab ? 'This section isn’t available to your role' : 'No Admin sections granted'}
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-slate-400">
              {hasAnyTab
                ? `Your ${staffUser.role.replace('_', ' ')} account doesn’t have access to ${pageHeading?.label.toLowerCase() || 'this section'}. Choose a section available in your workspace to continue.`
                : 'No admin modules are currently assigned to this account. Ask a Super Admin to grant portal access, or open staff.prep404.app.'}
            </p>
            <div className="mt-6 flex flex-wrap items-center gap-3">
              {hasAnyTab && (
                <button type="button" onClick={() => navigateToTab(destination)} className="inline-flex min-h-11 items-center justify-center rounded-xl bg-[#FF7A36] px-5 py-2.5 text-sm font-bold text-white transition-colors hover:bg-[#e66c2d] shadow-md shadow-[#FF7A36]/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[#1F2937]">
                  Return to {destination === 'support' ? 'learner support' : destination}
                </button>
              )}
              <button
                type="button"
                disabled={isLoggingOut}
                onClick={() => void handleStaffLogout()}
                className="inline-flex min-h-11 items-center justify-center rounded-xl border border-white/[0.15] bg-[#111827] px-5 py-2.5 text-sm font-semibold text-slate-200 hover:border-white/30 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]"
              >
                {isLoggingOut ? 'Signing out…' : 'Sign out'}
              </button>
            </div>
          </div>
        </section>
      </main>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-[#0B1120] text-slate-900 dark:text-slate-100 selection:bg-[#FF7A36]/30 transition-colors duration-200">
      <a href="#admin-main" className="sr-only fixed left-4 top-4 z-50 rounded-lg bg-[#FF7A36] px-4 py-3 text-sm font-bold text-white focus:not-sr-only focus:outline-none focus:ring-2 focus:ring-white">Skip to main content</a>
      <div className={`mx-auto flex min-h-screen ${isSidebarCollapsed ? 'max-w-[1920px]' : 'max-w-[1600px]'} transition-all duration-300`}>
        {/* Grouped 4-Workspace Sidebar with Frosted Glassmorphism & Collapsible Rail */}
        <aside className={`hidden ${isSidebarCollapsed ? 'w-[74px] px-2' : 'w-[270px] px-4'} shrink-0 studio-sidebar bg-[#2A1225] text-white/80 py-6 lg:sticky lg:top-0 lg:h-screen lg:flex lg:flex-col transition-all duration-300 ease-in-out`}>
          <div className={`flex items-center ${isSidebarCollapsed ? 'justify-center' : 'justify-between'} px-1`}>
            <div className="flex items-center gap-3 min-w-0">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#FFF2DF] overflow-hidden shadow-lg shadow-[#F28C28]/20 border border-[#F28C28]/20">
                <img src="/prep404_square_logo_cream.png" alt="Prep404 Logo" className="h-full w-full object-contain" />
              </div>
              {!isSidebarCollapsed && (
                <div className="min-w-0 truncate">
                  <div className="font-bold tracking-tight text-slate-900 dark:text-white truncate">Prep404</div>
                  <div className="mt-0.5 text-[10px] font-bold uppercase tracking-[0.16em] text-[#F28C28] truncate">Failure Not Found</div>
                </div>
              )}
            </div>
            {!isSidebarCollapsed && (
              <button
                type="button"
                onClick={toggleSidebar}
                title="Collapse sidebar"
                aria-label="Collapse sidebar"
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-slate-200/80 dark:border-white/[0.08] text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/60 dark:hover:bg-white/[0.06] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]"
              >
                <Icon name="panel-left-close" className="h-4 w-4" />
              </button>
            )}
          </div>

          {isSidebarCollapsed && (
            <div className="mt-3 flex justify-center">
              <button
                type="button"
                onClick={toggleSidebar}
                title="Expand sidebar"
                aria-label="Expand sidebar"
                className="flex h-11 w-11 items-center justify-center rounded-lg border border-slate-200/80 dark:border-white/[0.08] text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/60 dark:hover:bg-white/[0.06] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]"
              >
                <Icon name="panel-left-open" className="h-4 w-4" />
              </button>
            </div>
          )}

          {/* Pinned Command Center: Overview */}
          <div className="mt-6 px-1">
            {visibleNavItems.find((i) => i.id === 'overview') && (
              <Link
                href={adminPathForTab('overview')}
                prefetch={false}
                title={isSidebarCollapsed ? "Overview — Platform snapshot" : undefined}
                aria-current={activeTab === 'overview' ? 'page' : undefined}
                className={`group flex min-h-12 w-full items-center ${isSidebarCollapsed ? 'justify-center px-1' : 'gap-3 px-3'} rounded-xl text-left transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36] ${
                  activeTab === 'overview'
                    ? 'bg-[#FF7A36] text-white'
                    : 'text-white/70 hover:bg-white/[0.07] hover:text-white'
                }`}
              >
                <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${activeTab === 'overview' ? 'text-white' : 'text-white/55 group-hover:text-white'}`}>
                  <Icon name="grid" className="h-[18px] w-[18px]" />
                </span>
                {!isSidebarCollapsed && (
                  <>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[13px] font-semibold">Overview</span>
                      <span className="mt-0.5 block text-[11px] opacity-70">Platform snapshot</span>
                    </span>
                    {activeTab === 'overview' && <span className="h-1.5 w-1.5 rounded-full bg-[#FF7A36]" />}
                  </>
                )}
              </Link>
            )}
          </div>

          {/* 4 Collapsible/Labeled Workspace Groups */}
          <nav className="mt-4 flex-1 space-y-4 overflow-y-auto pr-1" aria-label="Admin navigation">
            {NAV_GROUPS.map((group) => {
              const groupItems = visibleNavItems.filter((item) => group.items.includes(item.id));
              if (groupItems.length === 0) return null;
              return (
                <div key={group.id} className="space-y-1">
                  {!isSidebarCollapsed ? (
                    <div className="px-3 pt-2 pb-1 text-[10px] font-bold uppercase tracking-[0.18em] text-white/40">
                      {group.label}
                    </div>
                  ) : (
                    <div className="mx-2 my-2 h-px bg-slate-200/60 dark:bg-white/[0.06]" />
                  )}
                  {groupItems.map((item) => {
                    const active = activeTab === item.id;
                    let countBadge: number | null = null;
                    if (opsData) {
                      if (item.id === 'review') countBadge = opsData.questions?.length ?? null;
                      else if (item.id === 'reports') countBadge = opsData.reports?.length ?? null;
                      else if (item.id === 'support') countBadge = (opsData.count ?? opsData.cases?.length) ?? null;
                      else if (item.id === 'incidents') countBadge = opsData.incidents?.length ?? null;
                      else if (item.id === 'aiReports') countBadge = opsData.reports?.length ?? null;
                      else if (item.id === 'battleReports') countBadge = opsData.reports?.length ?? null;
                    }
                    return (
                      <Link
                        key={item.id}
                        href={adminPathForTab(item.id)}
                        prefetch={false}
                        title={isSidebarCollapsed ? `${item.label}${countBadge != null && countBadge > 0 ? ` (${countBadge})` : ''}` : undefined}
                        aria-current={active ? 'page' : undefined}
                        className={`group relative flex min-h-11 w-full items-center ${isSidebarCollapsed ? 'justify-center px-1' : 'gap-2.5 px-2.5'} py-1.5 text-left transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36] ${
                          active
                            ? 'rounded-xl bg-[#FF7A36] text-white font-semibold'
                            : 'rounded-xl text-white/70 hover:bg-white/[0.07] hover:text-white'
                        }`}
                      >
                        <span className={`relative flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${active ? 'text-white' : 'text-white/55 group-hover:text-white'}`}>
                          <Icon name={item.icon} className="h-4 w-4" />
                          {isSidebarCollapsed && countBadge != null && countBadge > 0 && (
                            <span className="absolute -top-1 -right-1 h-2.5 w-2.5 rounded-full bg-[#FF7A36] ring-2 ring-[#0B1120]" />
                          )}
                        </span>
                        {!isSidebarCollapsed && (
                          <>
                            <span className="min-w-0 flex-1">
                              <span className="block truncate text-[12.5px] font-medium leading-snug">{item.label}</span>
                            </span>
                            {countBadge != null && countBadge > 0 && (
                              <span className={`rounded-full px-2 py-0.5 font-mono text-[10px] font-bold ${active ? 'bg-white text-[#FF7A36]' : 'bg-[#FF7A36] text-white'}`}>
                                {countBadge}
                              </span>
                            )}
                            
                          </>
                        )}
                      </Link>
                    );
                  })}
                </div>
              );
            })}
          </nav>

          {/* User profile & staff role */}
          {!isSidebarCollapsed ? (
            <div className="mt-auto rounded-2xl bg-white/[0.06] p-3.5">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-300">
                <span className="h-2 w-2 rounded-full bg-emerald-400" />Staff workspace
              </div>
              <p className="mt-1 text-[11px] leading-relaxed text-slate-400">Access limited by role.</p>
              <div className="mt-3 truncate text-xs font-medium text-white">{staffUser.email || 'Signed-in staff'}</div>
              <div className="mt-0.5 text-[10px] uppercase tracking-wider text-slate-400">{staffUser.role.replace('_', ' ')}</div>
            </div>
          ) : (
            <div className="mt-auto flex flex-col items-center py-2" title={`${staffUser.email || 'Staff'} (${staffUser.role.replace('_', ' ')})`}>
              <div className="relative flex h-10 w-10 items-center justify-center rounded-xl bg-[#FF7A36]/15 text-[#FF7A36] font-bold text-xs">
                {(staffUser.email?.[0] || 'S').toUpperCase()}
                <span className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full bg-emerald-400 ring-2 ring-[#0B1120]" />
              </div>
            </div>
          )}
        </aside>

        <div className="min-w-0 flex-1">
          {/* Glassmorphic Header with Theme Switcher & Collapse Toggle */}
          <header className="sticky top-0 z-30 border-b border-slate-200/80 glass-nav-header dark:border-white/[0.07]">
            <div className="flex min-h-[76px] items-center justify-between gap-4 px-4 sm:px-7 xl:px-10">
              <div className="flex items-center gap-3 min-w-0">
                <button
                  type="button"
                  onClick={toggleSidebar}
                  title={isSidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
                  aria-label={isSidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
                  className="hidden lg:flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-slate-200/80 text-slate-400 hover:text-slate-900 dark:border-white/[0.09] dark:hover:text-white hover:bg-slate-200/50 dark:hover:bg-white/[0.04] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]"
                >
                  <Icon name={isSidebarCollapsed ? "panel-left-open" : "panel-left-close"} className="h-4 w-4" />
                </button>
                <div className="min-w-0">
                  <div className="text-[11px] font-medium text-slate-400">Prep404 <span className="mx-1.5 text-slate-400">/</span> Admin</div>
                  <h1 className="mt-1 truncate text-lg font-semibold tracking-tight text-slate-900 dark:text-white">{pageHeading?.label || 'Overview'}</h1>
                </div>
              </div>
              <div className="flex items-center gap-2 sm:gap-3">
                {/* Theme Toggle Button */}
                <button
                  type="button"
                  onClick={toggleTheme}
                  className="flex h-11 w-11 min-h-11 items-center justify-center rounded-xl border border-slate-200/80 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36] dark:border-white/[0.09] dark:bg-white/[0.025] dark:hover:bg-white/[0.06] dark:hover:text-white"
                  aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
                  title={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
                >
                  <Icon name={theme === 'dark' ? 'sun' : 'moon'} className="h-5 w-5" />
                </button>

                {staffUser.role !== 'support' && (
                  <button
                    onClick={() => { void loadData(); if (activeTab === 'pool') void loadQuestionPage(); }}
                    disabled={isLoading}
                    className="inline-flex h-11 min-h-11 items-center gap-2 rounded-xl border border-slate-200/80 bg-white/60 px-3 text-xs font-semibold text-slate-300 transition-colors hover:bg-slate-100 hover:text-slate-900 disabled:cursor-wait disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36] dark:border-white/[0.09] dark:bg-white/[0.025] dark:hover:bg-white/[0.06] dark:hover:text-white"
                    aria-label="Refresh dashboard data"
                  >
                    <Icon name="refresh" className={`h-4 w-4 ${isLoading ? 'animate-spin' : ''}`} /> <span className="hidden sm:inline">{isLoading ? 'Refreshing' : 'Refresh'}</span>
                  </button>
                )}
                <div className="hidden h-9 w-px bg-slate-200 dark:bg-white/[0.08] sm:block" />
                <div className="hidden text-right sm:block">
                  <div className="max-w-40 truncate text-xs font-semibold text-slate-800 dark:text-slate-200">{staffUser.name || staffUser.email || 'Staff member'}</div>
                  <div className="mt-0.5 text-[10px] capitalize text-slate-400">{staffUser.role.replace('_', ' ')}</div>
                </div>
                <button
                  onClick={() => void handleStaffLogout()}
                  disabled={isLoggingOut}
                  className="flex h-11 w-11 min-h-11 items-center justify-center rounded-xl text-slate-400 transition-colors hover:bg-rose-400/10 hover:text-rose-400 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]"
                  aria-label="Sign out"
                  title={isLoggingOut ? 'Revoking staff session…' : 'Sign out'}
                >
                  <Icon name="logout" className="h-[18px] w-[18px]" />
                </button>
              </div>
            </div>
            <nav className="flex gap-1 overflow-x-auto border-t border-slate-200/80 px-3 py-2 dark:border-white/[0.05] lg:hidden" aria-label="Admin navigation">
              {visibleNavItems.map((item) => <Link key={item.id} href={adminPathForTab(item.id)} prefetch={false} aria-current={activeTab === item.id ? 'page' : undefined} className={`flex min-h-11 shrink-0 items-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36] ${activeTab === item.id ? 'bg-[#FF7A36]/10 text-[#FF7A36]' : 'text-slate-400 hover:text-white'}`}><Icon name={item.icon} className="h-4 w-4" />{item.label}</Link>)}
            </nav>
          </header>

          <main id="admin-main" tabIndex={-1} className="studio-main mx-auto max-w-[1360px] space-y-7 px-4 py-6 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36] sm:px-7 sm:py-8 xl:px-10">
            {authActionError && <div role="alert" className="flex items-start justify-between gap-4 rounded-xl border border-rose-300/20 bg-rose-300/[0.05] px-4 py-3 text-sm text-rose-100"><span>{authActionError}</span><button type="button" onClick={() => setAuthActionError(null)} className="min-h-11 rounded px-2 text-rose-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]" aria-label="Dismiss sign-out error">×</button></div>}
            {saveNotice && <div role="status" className="rounded-xl border border-emerald-300/20 bg-emerald-300/[0.06] px-4 py-3 text-sm text-emerald-100">{saveNotice}</div>}
            {loadError && <div role="alert" className="flex flex-col gap-3 rounded-xl border border-amber-400/20 bg-amber-300/[0.06] px-4 py-3 text-sm text-amber-100 sm:flex-row sm:items-center sm:justify-between"><span>{loadError}</span><button onClick={() => void loadData()} className="min-h-11 shrink-0 font-semibold text-amber-200 underline decoration-amber-300/40 underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]">Retry</button></div>}

            {activeTab === 'overview' && <>
              <section className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
                <div><p className="text-sm text-slate-400">A clear view of today’s learning operations.</p><p className={`mt-1 text-xs ${overviewIsStale || loadError ? 'text-amber-200' : 'text-slate-400'}`}>{overviewIsStale || loadError ? 'Data may be stale' : 'Counts reflect the latest data returned by Prep404 services'}{lastDataRefresh ? ` · last successful refresh ${new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' }).format(lastDataRefresh)}` : ' · waiting for the first successful refresh'}.</p></div>
                {canAuthorQuestions && <button onClick={() => { navigateToTab('authoring'); }} className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-[#FF7A36] px-4 text-sm font-bold text-white transition-colors hover:bg-[#e66c2d] shadow-md shadow-[#FF7A36]/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36] focus-visible:ring-offset-2 focus-visible:ring-offset-[#111827]"><Icon name="plus" className="h-4 w-4" />Create question</button>}
              </section>

              <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 2xl:grid-cols-5" aria-label="Platform metrics">
                <StatCard title="Active questions" value={overview?.totalQuestions.toLocaleString() ?? '—'} subtitle="Published in question bank" icon="book" />
                <StatCard title="Exam-ready questions" value={overview?.deployableQuestionCount?.toLocaleString() ?? '—'} subtitle="Approved and complete under exam rules" icon="exam" />
                <StatCard title="Exam submissions" value={overview?.totalSubmissions?.toLocaleString() ?? '—'} subtitle={overview?.totalSubmissions != null ? 'All-time submitted attempts' : 'Submission metrics unavailable'} icon="exam" />
                <StatCard title="Active exams" value={overview?.activeExamsCount.toLocaleString() ?? '—'} subtitle="Currently active in database" icon="chart" />
                <StatCard title="Selected exam attempts" value={selectedExam?.totalSubmissions?.toLocaleString() ?? '—'} subtitle={selectedExam?.title || 'No active exam selected'} icon="clock" />
              </section>

              <section className="grid grid-cols-1 gap-5 xl:grid-cols-[1.15fr_0.85fr]">
                <div className="overflow-hidden rounded-2xl border border-white/[0.07] bg-[#1F2937]">
                  <div className="flex items-center justify-between border-b border-white/[0.06] px-5 py-4 sm:px-6">
                    <div><h2 className="text-sm font-semibold text-white">Recent exams</h2><p className="mt-1 text-xs text-slate-400">Latest exams recorded by the platform</p></div>
                    <button onClick={() => navigateToTab('exams')} className="min-h-11 inline-flex items-center gap-1 text-xs font-semibold text-[#FF7A36] hover:text-[#FF7A36] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]">View all <Icon name="arrow" className="h-3.5 w-3.5" /></button>
                  </div>
                  {overview?.recentExams.length ? <div className="divide-y divide-white/[0.05]">
                    {overview.recentExams.slice(0, 5).map((exam) => <div key={exam.slug} className="flex items-center justify-between gap-4 px-5 py-4 sm:px-6">
                      <div className="min-w-0"><div className="truncate text-sm font-medium text-slate-200">{exam.title}</div><div className="mt-1 truncate font-mono text-[11px] text-slate-400">{exam.slug}</div></div>
                      <div className="shrink-0 text-right"><div className="text-xs text-slate-400">{formatDate(exam.deployedAt)}</div>{canViewExamResults && <button onClick={() => { activeExamSlugRef.current = exam.slug; setActiveExamSlug(exam.slug); void loadTelemetry(exam.slug); navigateToTab('telemetry'); }} className="min-h-11 mt-1 text-[11px] font-semibold text-[#FF7A36] hover:text-[#FF7A36] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]">View results</button>}</div>
                    </div>)}
                  </div> : <EmptyState title="No exam activity yet" detail="New exams will appear here after they are created." />}
                </div>

                <div className="rounded-2xl border border-white/[0.07] bg-[#1F2937]">
                  <div className="border-b border-white/[0.06] px-5 py-4 sm:px-6"><h2 className="text-sm font-semibold text-white">Question coverage</h2><p className="mt-1 text-xs text-slate-400">Published questions by subject</p></div>
                  {subjectRows.length ? <div className="space-y-4 p-5 sm:p-6">
                    {subjectRows.slice(0, 7).map(([subject, count]) => <div key={subject}>
                      <div className="mb-2 flex items-center justify-between gap-4 text-xs"><span className="truncate text-slate-300">{subject}</span><span className="shrink-0 font-mono text-slate-400">{count.toLocaleString()}</span></div>
                      <div className="h-1.5 overflow-hidden rounded-full bg-white/[0.06]"><div className="h-full rounded-full bg-gradient-to-r from-[#FF7A36] to-[#542747]" style={{ width: `${Math.max(3, (count / maxSubjectCount) * 100)}%` }} /></div>
                    </div>)}
                  </div> : <EmptyState title="Coverage data unavailable" detail="Subject counts will appear when the metrics service returns them." />}
                </div>
              </section>
            </>}

            {activeTab === 'authoring' && <section>
              <div className="mb-5 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
                <SectionIntro title="Question studio" detail="Create an admission practice question with a live student preview or bulk ingest from CSV/JSON." />
                <button
                  type="button"
                  onClick={() => setShowBulkImportModal(true)}
                  className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-white/[0.12] bg-[#1F2937] px-4 text-xs font-semibold text-slate-200 transition-colors hover:bg-white/[0.08] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]"
                >
                  <svg className="h-4 w-4 text-[#FF7A36]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                    <polyline points="17 8 12 3 7 8" />
                    <line x1="12" y1="3" x2="12" y2="15" />
                  </svg>
                  Bulk Ingest (CSV / JSON)
                </button>
              </div>
              <AiStudioPanel defaultMode="blueprint" />
              <QuestionBuilderForm onSave={handleSaveQuestion} isLoading={isSavingQuestion} />
            </section>}

            {activeTab === 'pool' && <section className="overflow-hidden rounded-2xl border border-white/[0.07] bg-[#1F2937]">
              <div className="flex flex-col gap-4 border-b border-white/[0.06] px-5 py-5 sm:flex-row sm:items-end sm:justify-between sm:px-6">
                <div><h2 className="text-base font-semibold text-white">Question bank</h2><p className="mt-1 text-xs text-slate-400">Browse approved content or filter the bank by metadata and exam readiness.</p></div>
                <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:justify-end">
                  {canAuthorQuestions && (
                    <button
                      type="button"
                      onClick={() => setShowBulkImportModal(true)}
                      className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-[#FF7A36]/30 bg-[#FF7A36]/10 px-4 text-xs font-semibold text-[#FF7A36] transition-colors hover:bg-[#FF7A36]/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]"
                    >
                      <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                        <polyline points="17 8 12 3 7 8" />
                        <line x1="12" y1="3" x2="12" y2="15" />
                      </svg>
                      Bulk Ingest
                    </button>
                  )}
                  <label className="sr-only" htmlFor="question-search">Search questions</label><input id="question-search" value={questionSearch} onChange={(event) => { setQuestionPage(0); setQuestionSearch(event.target.value); }} placeholder="Search question text or ID" className="h-11 w-full rounded-xl border border-white/[0.09] bg-[#111827] px-3 text-sm text-slate-200 outline-none placeholder:text-slate-400 focus:border-[#FF7A36] sm:w-64" />
                  <label className="sr-only" htmlFor="question-subject">Filter by subject</label><select id="question-subject" value={subjectFilter} onChange={(event) => { setQuestionPage(0); setSubjectFilter(event.target.value); setTopicFilter('all'); }} className="h-11 rounded-xl border border-white/[0.09] bg-[#111827] px-3 text-sm text-slate-300 outline-none focus:border-[#FF7A36]"><option value="all">All subjects</option>{curriculum.map((subject) => <option key={subject.id} value={subject.id}>{subject.name}</option>)}</select>
                  <label className="sr-only" htmlFor="question-topic">Filter by topic</label><select id="question-topic" value={topicFilter} onChange={(event) => { setQuestionPage(0); setTopicFilter(event.target.value); }} className="h-11 rounded-xl border border-white/[0.09] bg-[#111827] px-3 text-sm text-slate-300 outline-none focus:border-[#FF7A36]"><option value="all">All topics</option>{curriculum.filter((subject) => subjectFilter === 'all' || subject.id === subjectFilter).flatMap((subject) => subject.topics.map((topic) => <option key={topic.id} value={topic.id}>{subject.name} · {topic.name}</option>))}</select>
                  <label className="sr-only" htmlFor="question-institution">Filter by institution</label><select id="question-institution" value={questionInstitution} onChange={(event) => { setQuestionPage(0); setQuestionInstitution(event.target.value); }} className="h-11 rounded-xl border border-white/[0.09] bg-[#111827] px-3 text-sm text-slate-300 outline-none focus:border-[#FF7A36]"><option value="all">All institutions</option>{questionTargets.map((target) => <option key={target.id} value={target.id}>{target.name}</option>)}</select>
                  <label className="sr-only" htmlFor="question-language">Filter by language</label><select id="question-language" value={questionLanguage} onChange={(event) => { setQuestionPage(0); setQuestionLanguage(event.target.value); }} className="h-11 rounded-xl border border-white/[0.09] bg-[#111827] px-3 text-sm text-slate-300 outline-none focus:border-[#FF7A36]"><option value="all">All languages</option><option value="bangla">Bangla</option><option value="english">English</option><option value="mixed">Mixed / both</option></select>                  <label className="sr-only" htmlFor="question-readiness">Filter by exam readiness</label><select id="question-readiness" value={questionReadiness} onChange={(event) => { setQuestionPage(0); setQuestionReadiness(event.target.value); }} className="h-11 rounded-xl border border-white/[0.09] bg-[#111827] px-3 text-sm text-slate-300 outline-none focus:border-[#FF7A36]"><option value="all">All readiness states</option><option value="exam_ready">Exam ready</option><option value="needs_review">Needs exam review</option></select>
                  <label className="sr-only" htmlFor="question-difficulty">Filter by difficulty</label><select id="question-difficulty" value={questionDifficulty} onChange={(event) => { setQuestionPage(0); setQuestionDifficulty(event.target.value); }} className="h-11 rounded-xl border border-white/[0.09] bg-[#111827] px-3 text-sm text-slate-300 outline-none focus:border-[#FF7A36]"><option value="all">Any difficulty</option>{['0.5','1','1.5','2','2.5'].map((difficulty) => <option key={difficulty} value={difficulty}>{difficulty}</option>)}</select>
                </div>
              </div>
              {questionError && <div role="alert" className="mx-5 mt-4 rounded-xl border border-rose-400/20 bg-rose-400/[0.06] p-3 text-sm text-rose-200 sm:mx-6">{questionError}</div>}
              <div role="status" aria-live="polite" aria-atomic="true" className="flex items-center justify-between gap-3 px-5 py-3 text-xs text-slate-400 sm:px-6"><span>{questionLoading ? 'Loading questions…' : `${questionTotal ? questionPage * 50 + 1 : 0}–${Math.min(questionPage * 50 + questions.length, questionTotal)} of ${questionTotal.toLocaleString()}${questionTruncated ? '+' : ''}`}</span><span>{questionTruncated ? 'Results reflect the first 2,000 scanned questions; narrow by subject, topic, or search' : 'Searches include all pages in the selected filters'}</span></div>
              <div className="overflow-x-auto" aria-busy={questionLoading}>
                <table className="w-full min-w-[680px] text-left text-sm">
                  <thead className="bg-slate-100/60 dark:bg-white/[0.025] text-[10px] font-bold uppercase tracking-[0.14em] text-slate-400"><tr><th className="px-4 py-3">Question</th><th className="px-4 py-3">Subject / topic</th><th className="px-4 py-3">Difficulty</th><th className="px-4 py-3 text-right">Added</th></tr></thead>
                  <tbody className="divide-y divide-slate-200/80 dark:divide-white/[0.05]">
                    {questions.map((question) => <tr key={question.id} className="transition-colors hover:bg-slate-50 dark:hover:bg-white/[0.025]"><td className="max-w-[440px] px-4 py-3"><KaTeXPreview content={question.questionText} className="line-clamp-2 text-sm leading-relaxed text-slate-800 dark:text-slate-200" /><div className="mt-1 flex flex-wrap items-center gap-2"><span className="font-mono text-[10px] text-slate-400">{question.id}</span><span className={`rounded px-1.5 py-0.5 text-[9px] font-semibold ${question.isExamReady ? 'bg-emerald-300/10 text-emerald-200' : 'bg-amber-300/10 text-amber-100'}`}>{question.isExamReady ? 'Exam ready' : 'Needs exam review'}</span></div></td><td className="px-4 py-3"><div className="text-xs text-slate-300">{question.subjectName || 'Unassigned'}</div><div className="mt-0.5 text-[11px] text-slate-400">{question.topicName || 'No topic'}</div></td><td className="px-4 py-3"><span className="rounded-lg border border-slate-200 dark:border-white/[0.08] bg-slate-100/60 dark:bg-white/[0.03] px-2 py-1 font-mono text-xs tabular-nums text-slate-300">{Number(question.difficulty).toFixed(1)}</span></td><td className="px-4 py-3 text-right"><div className="text-xs text-slate-400 tabular-nums">{formatDate(question.createdAt)}</div><div className="mt-1 flex items-center justify-end gap-2"><button type="button" onClick={() => { setInspectorItem(question); setInspectorType('questionReview'); setInspectorNote(''); setInspectorOpen(true); }} className="min-h-11 px-1.5 text-[11px] font-semibold text-sky-500 hover:text-sky-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]">Inspect</button>{canAuthorQuestions && <button onClick={() => setEditingQuestion(question)} className="min-h-11 px-1.5 text-[11px] font-semibold text-[#FF7A36] hover:text-[#e66c2d] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]">Edit</button>}{canReview && <button onClick={() => void loadQuestionHistory(question.id || '')} className="min-h-11 px-1.5 text-[11px] font-semibold text-slate-400 hover:text-slate-200 dark:hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]">History</button>}</div></td></tr>)}
                    {!questions.length && !questionLoading && <tr><td colSpan={4}><EmptyState title={questionTruncated ? 'No matches in scanned questions' : questionSearch || subjectFilter !== 'all' || topicFilter !== 'all' || questionDifficulty !== 'all' || questionInstitution !== 'all' || questionLanguage !== 'all' || questionReadiness !== 'all' ? 'No matching questions' : 'Question bank is empty'} detail={questionTruncated ? 'Only the first 2,000 questions were scanned. Narrow by subject, topic, difficulty, or search.' : questionSearch || subjectFilter !== 'all' || topicFilter !== 'all' || questionDifficulty !== 'all' || questionInstitution !== 'all' || questionLanguage !== 'all' || questionReadiness !== 'all' ? 'Try another search or clear a filter.' : 'Questions will be listed here after they are added.'} /></td></tr>}
                  </tbody>
                </table>
              </div>
              {questionTotal > 50 && <div className="flex items-center justify-between border-t border-white/[0.06] px-5 py-4 sm:px-6"><span className="text-xs text-slate-400">Page {questionPage + 1} of {Math.ceil(questionTotal / 50)}</span><div className="flex gap-2"><button onClick={() => setQuestionPage((page) => Math.max(0, page - 1))} disabled={questionPage === 0 || questionLoading} className="min-h-11 min-h-10 rounded-lg border border-white/[0.09] px-3 text-xs font-semibold text-slate-300 hover:bg-white/[0.05] disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]">Previous</button><button onClick={() => setQuestionPage((page) => page + 1)} disabled={(questionPage + 1) * 50 >= questionTotal || questionLoading} className="min-h-11 min-h-10 rounded-lg border border-white/[0.09] px-3 text-xs font-semibold text-slate-300 hover:bg-white/[0.05] disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]">Next</button></div></div>}
            </section>}

            {activeTab === 'exams' && (
              showDeployModal ? (
                <section>
                  <ExamDeployModal
                    questionCount={overview?.deployableQuestionCount ?? overview?.totalQuestions ?? questions.length}
                    initialExam={editingExam}
                    curriculum={curriculum}
                    targets={questionTargets}
                    onDeploy={handleDeployExam}
                    onUpdate={handleUpdateExam}
                    onClose={() => {
                      setShowDeployModal(false);
                      setEditingExam(null);
                    }}
                  />
                </section>
              ) : (
                <section>
                  <div className="mb-5 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
                    <SectionIntro title="Exam operations" detail="Review active exam links and open their results." />
                    <div className="flex flex-wrap items-center gap-2">
                      {activeExams.length > 0 && (
                        <button
                          onClick={() => setOmrExamTarget(activeExams[0])}
                          className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-white/[0.12] bg-[#1F2937] px-4 text-xs font-semibold text-slate-200 transition-colors hover:bg-white/[0.08] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]"
                        >
                          <svg className="h-4 w-4 text-[#FF7A36]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                            <path d="M6 9V2h12v7M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2" />
                            <path d="M6 14h12v8H6z" />
                          </svg>
                          Print OMR & Paper
                        </button>
                      )}
                      {canScheduleExams && (
                        <button
                          onClick={() => setShowDeployModal(true)}
                          className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-[#FF7A36] px-4 text-sm font-bold text-white transition-colors hover:bg-[#e66c2d] shadow-md shadow-[#FF7A36]/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]"
                        >
                          <Icon name="plus" className="h-4 w-4" />Create exam
                        </button>
                      )}
                    </div>
                  </div>
                  {examActionError && <div role="alert" className="mb-4 rounded-xl border border-rose-300/20 bg-rose-300/[0.06] p-4 text-sm text-rose-100">{examActionError}</div>}
                  {activeExams.length > 0 ? (
                    <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
                      {activeExams.map((exam) => (
                        <article key={exam.slug} className="rounded-2xl border border-white/[0.07] bg-[#1F2937] p-5 sm:p-6">
                          <div className="flex items-start justify-between gap-4">
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <span className={`h-2 w-2 rounded-full ${exam.status === 'live' ? 'bg-emerald-400' : exam.status === 'scheduled' ? 'bg-[#FF7A36]' : exam.status === 'draft' ? 'bg-amber-300' : 'bg-slate-500'}`} />
                                <span className={`text-[10px] font-bold uppercase tracking-[0.16em] ${exam.status === 'live' ? 'text-emerald-300' : exam.status === 'scheduled' ? 'text-[#FF7A36]' : exam.status === 'draft' ? 'text-amber-200' : 'text-slate-400'}`}>{exam.status || 'unknown'}</span>
                              </div>
                              <h3 className="mt-3 text-base font-semibold text-white">{exam.title}</h3>
                              <p className="mt-1 font-mono text-[11px] text-slate-400">{exam.slug}</p>
                            </div>
                            <span className="rounded-lg border border-white/[0.07] px-2.5 py-1.5 text-xs text-slate-400">{exam.track || 'General'}</span>
                          </div>
                          <div className="mt-5 grid grid-cols-3 gap-3 border-y border-white/[0.06] py-4">
                            <Metric label="Questions" value={String(exam.questionCount ?? '—')} />
                            <Metric label="Duration" value={`${exam.durationMinutes || '—'} min`} />
                            <Metric label="Attempts" value={Number(exam.totalSubmissions || 0).toLocaleString()} />
                          </div>
                          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                            <span className="text-xs text-slate-400">
                              Created {formatDate(exam.deployedAt)}
                              {exam.status === 'scheduled' && exam.startsAt ? ` · Starts ${formatDate(exam.startsAt)}` : exam.status === 'live' && exam.endsAt ? ` · Ends ${formatDate(exam.endsAt)}` : exam.status === 'draft' ? ' · Private until published' : ''}
                            </span>
                            <div className="flex flex-wrap items-center gap-2">
                              <button onClick={() => setOmrExamTarget(exam)} className="inline-flex h-11 items-center gap-1.5 rounded-lg border border-white/[0.12] bg-white/[0.03] px-3 text-xs font-semibold text-slate-200 transition-colors hover:bg-white/[0.08] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]">
                                <svg className="h-3.5 w-3.5 text-[#FF7A36]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 9V2h12v7M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2" /><path d="M6 14h12v8H6z" /></svg>
                                Print OMR & Paper
                              </button>
                              {canScheduleExams && (
                                <button onClick={() => { setEditingExam(exam); setShowDeployModal(true); }} className="inline-flex h-11 items-center gap-1.5 rounded-lg border border-white/[0.12] bg-white/[0.03] px-3 text-xs font-semibold text-slate-200 transition-colors hover:bg-white/[0.08] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]">
                                  <Icon name="edit" className="h-3.5 w-3.5 text-[#FF7A36]" />Edit exam
                                </button>
                              )}
                              {canScheduleExams && exam.status === 'draft' && (
                                <button onClick={() => { setPublishingDraft(true); setRescheduleTarget(exam); setRescheduleStart(toLocalDateTimeInput(new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString())); setRescheduleEnd(toLocalDateTimeInput(new Date(Date.now() + 48 * 60 * 60 * 1000).toISOString())); }} className="inline-flex h-11 items-center rounded-lg border border-amber-300/20 px-3 text-xs font-semibold text-amber-100 transition-colors hover:bg-amber-300/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]">
                                  Publish
                                </button>
                              )}
                              {canScheduleExams && exam.status === 'scheduled' && (
                                <button onClick={() => { setPublishingDraft(false); setRescheduleTarget(exam); setRescheduleStart(toLocalDateTimeInput(exam.startsAt)); setRescheduleEnd(toLocalDateTimeInput(exam.endsAt || '')); }} className="inline-flex h-11 items-center rounded-lg border border-[#FF7A36]/30 px-3 text-xs font-semibold text-[#FF7A36] transition-colors hover:bg-[#FF7A36]/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]">
                                  Reschedule
                                </button>
                              )}
                              {canScheduleExams && ['live', 'scheduled'].includes(exam.status || '') && (
                                <button onClick={() => { if (window.confirm(`Cancel “${exam.title}”? Candidates will no longer be able to open it.`)) void handleCancelExam(exam.slug); }} className="inline-flex h-11 items-center rounded-lg border border-rose-300/20 px-3 text-xs font-semibold text-rose-200 transition-colors hover:bg-rose-300/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]">
                                  Cancel exam
                                </button>
                              )}
                              {canViewExamResults && (
                                <button onClick={() => { activeExamSlugRef.current = exam.slug; setActiveExamSlug(exam.slug); void loadTelemetry(exam.slug); navigateToTab('telemetry'); }} className="inline-flex h-11 items-center gap-2 rounded-lg border border-[#FF7A36]/30 bg-[#FF7A36]/10 px-3 text-xs font-semibold text-[#FF7A36] transition-colors hover:bg-[#FF7A36]/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]">
                                  View results <Icon name="arrow" className="h-3.5 w-3.5" />
                                </button>
                              )}
                            </div>
                          </div>
                        </article>
                      ))}
                    </div>
                  ) : (
                    <div className="rounded-2xl border border-white/[0.07] bg-[#1F2937]">
                      <EmptyState
                        title="No active exams"
                        detail={canScheduleExams ? 'Create an exam when the question bank is ready.' : 'Active exam links will appear here when scheduled.'}
                        action={canScheduleExams ? (
                          <button
                            onClick={() => setShowDeployModal(true)}
                            className="mt-4 min-h-11 rounded-lg bg-[#FF7A36] px-4 py-2 text-xs font-bold text-white hover:bg-[#e66c2d] shadow-md shadow-[#FF7A36]/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]"
                          >
                            Create exam
                          </button>
                        ) : undefined}
                      />
                    </div>
                  )}
                </section>
              )
            )}

            {activeTab === 'telemetry' && <section>
              <div className="mb-5 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between"><SectionIntro title="Exam results" detail="Review submitted attempts and the current merit order." /><label className="text-xs font-medium text-slate-400">Exam<select value={activeExamSlug} onChange={(event) => { activeExamSlugRef.current = event.target.value; setActiveExamSlug(event.target.value); void loadTelemetry(event.target.value); }} className="mt-1 block h-10 min-w-72 rounded-xl border border-white/[0.09] bg-[#1F2937] px-3 text-sm text-slate-200 outline-none focus:border-[#FF7A36]"><option value="">Select an exam</option>{activeExams.map((exam) => <option key={exam.slug} value={exam.slug}>{exam.title} {exam.totalSubmissions ? `(${exam.totalSubmissions} attempts)` : '(0 attempts)'}</option>)}</select></label></div>
              {telemetryError && <div role="alert" className="mb-4 rounded-xl border border-rose-400/20 bg-rose-400/[0.06] p-4 text-sm text-rose-200">{telemetryError}<button onClick={() => void loadTelemetry(activeExamSlug)} className="min-h-11 ml-3 font-semibold underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]">Retry</button></div>}
              {telemetryLoading ? <div className="rounded-2xl border border-white/[0.07] bg-[#1F2937] p-10 text-center text-sm text-slate-400">Loading exam results…</div> : telemetry ? <LiveLeaderboardTable entries={telemetry.leaderboard} summary={telemetry.summary} sessions={telemetry.sessions} totalMarks={telemetry.totalMarks} examTitle={activeExams.find((exam) => exam.slug === telemetry.slug)?.title || telemetry.slug} updatedAt={telemetry.generatedAt} onExport={() => AdminApiClient.exportExamResults(telemetry.slug)} /> : <div className="rounded-2xl border border-white/[0.07] bg-[#1F2937]"><EmptyState title={activeExams.length ? 'Select an exam' : 'No exams to review'} detail={activeExams.length ? 'Choose an exam above to load its submissions.' : 'Active exams will be available here when scheduled.'} /></div>}
            </section>}

            {activeTab === 'universities' && <UniversityAcademicsTab />}

            {activeTab === 'learners' && <LearnersDirectoryTab />}

            {activeTab === 'billing' && <BillingVerificationTab staffRole={staffUser.role} />}
            {activeTab === 'mentoring' && <div className="space-y-5"><AiStudioPanel defaultMode="mentor" /><MentorInboxTab /></div>}

            {activeTab === 'support' && <section className="space-y-5">
              <SectionIntro title="Learner support" detail="Search an exact phone number or user ID, then open a privacy-conscious case. Lookups and case updates are audited." />
                {opsError && <div role="alert" aria-live="assertive" className="rounded-xl border border-amber-300/20 bg-amber-300/[0.06] p-4 text-sm text-amber-100">{opsError}</div>}
              <form onSubmit={handleLearnerLookup} className="flex flex-col gap-3 rounded-2xl border border-white/[0.07] bg-[#1F2937] p-5 sm:flex-row">
                <label className="sr-only" htmlFor="learner-lookup-query">Phone number or user ID</label>
                <input id="learner-lookup-query" required minLength={7} maxLength={64} value={learnerQuery} onChange={(event) => setLearnerQuery(event.target.value)} placeholder="Exact phone number or user ID" className="h-11 min-w-0 flex-1 rounded-xl border border-white/[0.09] bg-[#111827] px-3 text-sm text-slate-200 placeholder:text-slate-400" />
                <button disabled={learnerLookupLoading} className="h-11 rounded-xl bg-[#FF7A36] px-4 text-xs font-bold text-white hover:bg-[#e66c2d] shadow-md shadow-[#FF7A36]/20 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]">{learnerLookupLoading ? 'Searching…' : 'Find learner'}</button>
              </form>
              {learnerLookupError && <div role="alert" className="rounded-xl border border-amber-300/20 bg-amber-300/[0.06] p-4 text-sm text-amber-100">{learnerLookupError}</div>}
              {learnerResult && <>
                <article className="rounded-2xl border border-white/[0.07] bg-[#1F2937] p-5 sm:p-6">
                  <div className="flex flex-wrap items-start justify-between gap-3"><div><h3 className="text-base font-semibold text-white">{learnerResult.fullName || 'Learner'}</h3><p className="mt-1 font-mono text-[11px] text-slate-400">ID {learnerResult.id}</p></div><span className="rounded-lg border border-white/[0.08] px-3 py-1.5 text-xs text-slate-300">Phone ending {learnerResult.phoneLastFour || '—'}</span></div>
                  <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{[['Track', learnerResult.track || 'Not set'], ['Joined', formatDate(learnerResult.createdAt)], ['Exam submissions', Number(learnerResult.examSubmissions).toLocaleString()], ['Topics tracked', Number(learnerResult.topicsTracked).toLocaleString()], ['Recorded topic accuracy', learnerResult.averageTopicAccuracy == null ? '—' : `${learnerResult.averageTopicAccuracy}%`], ['Last observed activity', formatDate(learnerResult.lastObservedActivityAt)], ['XP', Number(learnerResult.totalXp).toLocaleString()]].map(([label, value]) => <div key={String(label)} className="rounded-xl border border-white/[0.05] bg-white/[0.02] p-4"><div className="text-[10px] font-bold uppercase tracking-[0.12em] text-slate-400">{label}</div><div className="mt-1.5 text-sm font-semibold text-slate-200">{value}</div></div>)}</div>
                  <p className="mt-4 text-[11px] leading-relaxed text-slate-400">Activity summary uses recorded exam submissions and latest per-topic progress records; it is not a complete event timeline.</p>
                </article>
                <form onSubmit={handleCreateSupportCase} className="grid gap-4 rounded-2xl border border-white/[0.07] bg-[#1F2937] p-5 sm:grid-cols-2">
                  <div className="sm:col-span-2"><h3 className="text-sm font-semibold text-white">Open a support case</h3><p className="mt-1 text-xs text-slate-400">Include only an issue summary. Do not enter phone numbers, email addresses, passwords, or answer text.</p></div>
                  <label className="text-xs text-slate-400">Issue type<select aria-label="Support issue type" value={supportCaseCategory} onChange={(event) => setSupportCaseCategory(event.target.value)} className="mt-1 h-11 w-full rounded-lg border border-white/[0.09] bg-[#111827] px-3 text-sm text-slate-200">{[['account_access','Account access'],['profile_update','Profile update'],['learning_progress','Learning progress'],['exam_access','Exam access'],['other','Other']].map(([value,label]) => <option key={value} value={value}>{label}</option>)}</select></label>
                  <label className="text-xs text-slate-400 sm:col-span-2">Issue summary<textarea required minLength={5} maxLength={1000} value={supportCaseSummary} onChange={(event) => setSupportCaseSummary(event.target.value)} rows={3} className="mt-1 w-full rounded-lg border border-white/[0.09] bg-[#111827] p-3 text-sm text-slate-200" placeholder="Describe the account issue and what the learner needs." /></label>
                  <div className="sm:col-span-2"><button type="submit" disabled={supportCaseSaving} aria-busy={supportCaseSaving} className="h-11 rounded-lg bg-[#FF7A36] px-4 text-xs font-bold text-white hover:bg-[#e66c2d] shadow-md shadow-[#FF7A36]/20 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]">{supportCaseSaving ? 'Opening case…' : 'Open case'}</button></div>
                </form>
              </>}
              <div className="overflow-hidden rounded-2xl border border-white/[0.07] bg-[#1F2937]">
                <div className="flex flex-col gap-3 border-b border-white/[0.06] px-5 py-4 sm:flex-row sm:items-center sm:justify-between"><div><h3 className="text-sm font-semibold text-white">Support cases</h3><p className="mt-1 text-xs text-slate-400">{opsData ? `${Number(opsData.count || 0).toLocaleString()} matching cases` : 'Case activity is retained in the staff audit trail.'}</p></div><div className="flex flex-wrap items-center gap-3"><label className="text-[11px] text-slate-400">Case or learner ID<input aria-label="Search support cases by case ID or learner ID" value={supportCaseSearch} onChange={(event) => setSupportCaseSearch(event.target.value)} placeholder="Paste a UUID" className="ml-2 h-9 w-48 rounded-lg border border-white/[0.09] bg-[#111827] px-2 text-xs text-slate-200 placeholder:text-slate-400" /></label><label className="text-[11px] text-slate-400">Status<select aria-label="Filter support cases by status" value={supportCaseStatus} onChange={(event) => setSupportCaseStatus(event.target.value)} className="ml-2 h-9 rounded-lg border border-white/[0.09] bg-[#111827] px-2 text-xs text-slate-200">{['open','in_progress','resolved','closed','all'].map((status) => <option key={status} value={status}>{status.replace('_',' ')}</option>)}</select></label></div></div>
                {opsData?.cases?.length ? <div className="divide-y divide-white/[0.05]">{opsData.cases.map((supportCase: any) => <article key={supportCase.id} className="p-5"><div className="flex flex-wrap items-center justify-between gap-2"><div className="flex flex-wrap items-center gap-2"><span className="rounded-md bg-[#FF7A36]/10 px-2 py-1 text-[10px] font-bold uppercase text-[#FF7A36]">{supportCase.category.replaceAll('_',' ')}</span><span className="rounded-md bg-white/[0.05] px-2 py-1 text-[10px] font-bold uppercase text-slate-300">{supportCase.status.replaceAll('_',' ')}</span><span className="font-mono text-[10px] text-slate-400">Case {supportCase.id.slice(0,8)}</span></div><span className="text-[11px] text-slate-400">{formatDate(supportCase.createdAt)} · {supportCase.createdBy}</span></div><p className="mt-3 text-sm leading-relaxed text-slate-200">{supportCase.summary}</p><p className="mt-2 font-mono text-[10px] text-slate-400">Learner {supportCase.learnerId}</p>{supportCase.statusNote && <p className="mt-2 text-xs text-slate-400">Latest update: {supportCase.statusNote} · {supportCase.statusChangedBy}</p>}{supportCase.status !== 'closed' && <div className="mt-3 flex flex-wrap gap-2">{supportCase.status === 'open' && <button type="button" onClick={() => void handleSupportCaseStatus(supportCase.id,'in_progress')} className="min-h-11 rounded-lg border border-[#FF7A36]/30 px-3 py-2 text-xs font-semibold text-[#FF7A36] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]">Start work</button>}{['open','in_progress'].includes(supportCase.status) && <button type="button" onClick={() => void handleSupportCaseStatus(supportCase.id,'resolved')} className="min-h-11 rounded-lg bg-emerald-400 px-3 py-2 text-xs font-bold text-slate-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]">Resolve</button>}{supportCase.status === 'resolved' && <><button type="button" onClick={() => void handleSupportCaseStatus(supportCase.id,'in_progress')} className="min-h-11 rounded-lg border border-[#FF7A36]/30 px-3 py-2 text-xs font-semibold text-[#FF7A36] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]">Reopen</button><button type="button" onClick={() => void handleSupportCaseStatus(supportCase.id,'closed')} className="min-h-11 rounded-lg border border-white/[0.1] px-3 py-2 text-xs font-semibold text-slate-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]">Close case</button></>}</div>}</article>)}</div> : <div role="status" aria-live="polite" className="px-6 py-8 text-center text-xs text-slate-400">{opsData ? `No ${supportCaseStatus.replace('_',' ')} support cases.` : 'Loading support cases…'}</div>}
              </div>
              <div className="overflow-hidden rounded-2xl border border-white/[0.07] bg-[#1F2937]">
                <div className="border-b border-white/[0.06] px-5 py-4"><div className="flex flex-wrap items-start justify-between gap-3"><div><h3 className="text-sm font-semibold text-white">Learner-submitted requests</h3><p className="mt-1 text-xs text-slate-400">Private messages from signed-in learners. Staff updates are visible to the requester and recorded in the audit trail.</p></div><span className="text-xs font-semibold text-slate-300">{opsData?.supportRequestsAvailable ? `${Number(opsData.supportRequestsCount || 0).toLocaleString()} matching` : 'Not configured'}</span></div></div>
                {opsData?.supportRequestsAvailable === false ? <div role="status" className="p-5 text-xs text-amber-100">Request storage is not available yet. Apply the learner support requests migration before enabling the learner intake.</div> : opsData?.supportRequests?.length ? <div className="divide-y divide-white/[0.05]">{opsData.supportRequests.map((request: any) => <article key={`learner-request-${request.id}`} className="p-5"><div className="flex flex-wrap items-start justify-between gap-3"><div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><span className="rounded-md bg-violet-300/10 px-2 py-1 text-[10px] font-bold uppercase text-violet-100">{request.category.replaceAll('_',' ')}</span><span className="rounded-md bg-white/[0.05] px-2 py-1 text-[10px] font-bold uppercase text-slate-300">{request.status.replaceAll('_',' ')}</span><span className="font-mono text-[10px] text-slate-400">Request {request.id.slice(0,8)}</span></div><h4 className="mt-3 text-sm font-semibold text-slate-100">{request.subject}</h4></div><span className="text-[11px] text-slate-400">{formatDate(request.createdAt)}</span></div><p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed text-slate-300">{request.message}</p><p className="mt-2 font-mono text-[10px] text-slate-400">Learner {request.learnerId}</p>{request.statusNote && <p className="mt-3 rounded-lg border border-[#FF7A36]/20 bg-[#FF7A36]/10 p-3 text-xs text-[#FF7A36]">Learner-visible update: {request.statusNote} · {request.statusChangedBy || 'Support'}</p>}{request.status !== 'closed' && <div className="mt-3 flex flex-wrap gap-2">{request.status === 'open' && <button type="button" onClick={() => void handleLearnerRequestStatus(request.id,'in_progress')} className="min-h-11 rounded-lg border border-[#FF7A36]/30 px-3 py-2 text-xs font-semibold text-[#FF7A36] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]">Start work</button>}{['open','in_progress'].includes(request.status) && <button type="button" onClick={() => void handleLearnerRequestStatus(request.id,'resolved')} className="min-h-11 rounded-lg bg-emerald-400 px-3 py-2 text-xs font-bold text-slate-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]">Resolve and reply</button>}{request.status === 'resolved' && <><button type="button" onClick={() => void handleLearnerRequestStatus(request.id,'in_progress')} className="min-h-11 rounded-lg border border-[#FF7A36]/30 px-3 py-2 text-xs font-semibold text-[#FF7A36] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]">Reopen</button><button type="button" onClick={() => void handleLearnerRequestStatus(request.id,'closed')} className="min-h-11 rounded-lg border border-white/[0.1] px-3 py-2 text-xs font-semibold text-slate-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]">Close request</button></>}</div>}</article>)}</div> : <div role="status" aria-live="polite" className="px-6 py-8 text-center text-xs text-slate-400">{opsData ? `No ${supportCaseStatus.replace('_',' ')} learner requests.` : 'Loading learner requests…'}</div>}
              </div>
            </section>}

            {['review', 'analytics', 'audit', 'health', 'incidents', 'coverage', 'reports', 'aiReports', 'battleReports', 'staff'].includes(activeTab) && <section className="space-y-5">
              <SectionIntro title={pageHeading?.label || 'Operations'} detail={activeTab === 'analytics' ? 'Recorded activity and server-scored exam outcomes; these are not retention or event-based activity metrics.' : activeTab === 'review' ? 'New questions remain unpublished until a reviewer approves them.' : 'Restricted operational data for authorized staff.'} />
              {opsError && <div role="alert" className="rounded-xl border border-amber-300/20 bg-amber-300/[0.06] p-4 text-sm text-amber-100">{opsError}</div>}
              {!opsData && !opsError && <div className="rounded-2xl border border-white/[0.07] bg-[#1F2937] p-8 text-sm text-slate-400">Loading live data…</div>}
              {activeTab === 'review' && <>
                <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-7"><label className="text-[11px] text-slate-400">Status<select value={reviewStatus} onChange={(e) => setReviewStatus(e.target.value)} className="mt-1 h-10 w-full rounded-lg border border-white/[0.09] bg-[#1F2937] px-2 text-xs text-slate-200">{['under_review','draft','rejected'].map((status) => <option key={status} value={status}>{status.replace('_',' ')}</option>)}</select></label><label className="text-[11px] text-slate-400">Subject<select value={reviewSubject} onChange={(e) => { setReviewSubject(e.target.value); setReviewTopic('all'); }} className="mt-1 h-10 w-full rounded-lg border border-white/[0.09] bg-[#1F2937] px-2 text-xs text-slate-200"><option value="all">All subjects</option>{curriculum.map((subject) => <option key={subject.id} value={subject.id}>{subject.name}</option>)}</select></label><label className="text-[11px] text-slate-400">Topic<select value={reviewTopic} onChange={(e) => setReviewTopic(e.target.value)} className="mt-1 h-10 w-full rounded-lg border border-white/[0.09] bg-[#1F2937] px-2 text-xs text-slate-200"><option value="all">All topics</option>{curriculum.filter((subject) => reviewSubject === 'all' || subject.id === reviewSubject).flatMap((subject) => subject.topics.map((topic) => <option key={topic.id} value={topic.id}>{subject.name} · {topic.name}</option>))}</select></label><label className="text-[11px] text-slate-400">Institution<select value={reviewInstitution} onChange={(e) => setReviewInstitution(e.target.value)} className="mt-1 h-10 w-full rounded-lg border border-white/[0.09] bg-[#1F2937] px-2 text-xs text-slate-200"><option value="all">All institutions</option>{questionTargets.map((target) => <option key={target.id} value={target.id}>{target.name}</option>)}</select></label><label className="text-[11px] text-slate-400">Language<select value={reviewLanguage} onChange={(e) => setReviewLanguage(e.target.value)} className="mt-1 h-10 w-full rounded-lg border border-white/[0.09] bg-[#1F2937] px-2 text-xs text-slate-200"><option value="all">All languages</option><option value="bangla">Bangla</option><option value="english">English</option><option value="mixed">Mixed / both</option></select></label><label className="text-[11px] text-slate-400">Difficulty<select value={reviewDifficulty} onChange={(e) => setReviewDifficulty(e.target.value)} className="mt-1 h-10 w-full rounded-lg border border-white/[0.09] bg-[#1F2937] px-2 text-xs text-slate-200"><option value="all">Any</option>{['0.5','1','1.5','2','2.5'].map((d) => <option key={d} value={d}>{d}</option>)}</select></label><label className="text-[11px] text-slate-400">Search<input value={reviewSearch} onChange={(e) => setReviewSearch(e.target.value)} placeholder="Question or ID" className="mt-1 h-10 w-full rounded-lg border border-white/[0.09] bg-[#1F2937] px-2 text-xs text-slate-200 placeholder:text-slate-400" /></label></div>
                {opsData && <div className="space-y-3">{opsData.hasMore && <p role="status" className="rounded-xl border border-amber-300/20 bg-amber-300/[0.06] px-4 py-2.5 text-xs text-amber-100">Results reflect the scanned queue pages; more queue items exist beyond the current scan. Narrow by status or topic if needed.</p>}{opsData.questions?.length ? opsData.questions.map((q: any) => <article key={q.id} className="rounded-2xl border border-white/[0.07] bg-[#1F2937] p-5"><div className="text-xs text-[#FF7A36]">{q.subjectName} · {q.topicName} · {q.targetUniversityName || 'General institution'} · {q.language} · Difficulty {Number(q.difficulty).toFixed(1)} · {q.status.replace('_',' ')}</div><KaTeXPreview content={q.questionText} className="mt-3 text-sm leading-relaxed text-slate-200" /><p className="mt-3 text-xs text-slate-400">Submitted {formatDate(q.createdAt)}{q.reviewedBy ? ` · Reviewed by ${q.reviewedBy} on ${formatDate(q.reviewedAt)}` : ''}</p>{q.reviewNotes && <p className="mt-3 rounded-lg border border-amber-300/10 bg-amber-300/[0.04] p-3 text-xs leading-relaxed text-amber-100/80">Reviewer note: {q.reviewNotes}</p>}{reviewStatus === 'under_review' && <div className="mt-4 flex flex-wrap items-center gap-2"><button type="button" onClick={() => { setInspectorItem(q); setInspectorType('questionReview'); setInspectorNote(''); setInspectorOpen(true); }} className="min-h-11 rounded-xl bg-[#FF7A36] px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-[#e66c2d] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]">Inspect & Decide →</button><button type="button" onClick={() => void decideQuestion(q.id, 'approved')} className="min-h-11 rounded-xl bg-emerald-400 px-3.5 py-2 text-xs font-bold text-slate-950 hover:bg-emerald-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]">Quick Approve</button></div>}</article>) : <div className="rounded-2xl border border-white/[0.07] bg-[#1F2937]"><EmptyState title={opsData.hasMore ? 'No matches in scanned queue pages' : 'No matching questions'} detail={opsData.hasMore ? 'Additional queue pages were not scanned yet. Narrow your filter by status or topic.' : 'Try another filter, or the review queue may be clear.'} /></div>}</div>}
              </>}
              {activeTab === 'analytics' && opsData && <div className="space-y-5">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"><p className="text-xs text-slate-400">Compare this period with the immediately preceding period.</p><label className="text-xs font-medium text-slate-400">Window<select value={analyticsDays} onChange={(event) => setAnalyticsDays(Number(event.target.value))} className="ml-2 h-10 rounded-lg border border-white/[0.09] bg-[#1F2937] px-3 text-sm text-slate-200"><option value={7}>7 days</option><option value={30}>30 days</option><option value={90}>90 days</option></select></label></div>
                <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{([['Signups', 'signups'], ['Exam submissions', 'examSubmissions']] as const).map(([label, key]) => { const current = opsData.totals?.current?.[key] || 0; const previous = opsData.totals?.previous?.[key] || 0; const change = opsData.totals?.changePercent?.[key]; return <div key={key} className="rounded-2xl border border-white/[0.07] bg-[#1F2937] p-6"><div className="text-xs text-slate-400">{label} · {analyticsDays} days</div><div className="mt-2 flex items-end justify-between gap-3"><div className="text-3xl font-semibold text-white">{Number(current).toLocaleString()}</div><span className={`text-xs font-semibold ${change == null ? 'text-slate-400' : change >= 0 ? 'text-emerald-300' : 'text-rose-300'}`}>{change == null ? 'No baseline' : `${change > 0 ? '+' : ''}${change}% vs prior`}</span></div><div className="mt-3 text-[11px] text-slate-400">Prior period: {Number(previous).toLocaleString()}</div></div>; })}<div className="rounded-2xl border border-[#FF7A36]/30 bg-[#1F2937] p-6"><div className="text-xs text-slate-400">Server-scored practice attempts · {analyticsDays} days</div><div className="mt-2 text-3xl font-semibold text-white">{opsData.practiceTotals?.current ? Number(opsData.practiceTotals.current.attempts).toLocaleString() : '—'}</div><div className="mt-3 text-[11px] text-slate-400">{opsData.practiceTotals?.current ? `${Number(opsData.practiceTotals.current.learners).toLocaleString()} learners · ${opsData.practiceTotals.current.accuracyPercent ?? '—'}% accuracy` : 'Suppressed until at least five learners contribute'} · prior {opsData.practiceTotals?.previous ? Number(opsData.practiceTotals.previous.attempts).toLocaleString() : '—'}</div></div></div>
                <article className="rounded-2xl border border-violet-300/[0.14] bg-[#1F2937] p-5 sm:p-6"><div className="flex flex-wrap items-start justify-between gap-3"><div><h3 className="text-sm font-semibold text-white">Consent-based learner analytics</h3><p className="mt-1 text-xs text-slate-400">Explicit opt-in events only · no pre-consent backfill · 12-month retention</p></div><span className="rounded-full border border-violet-300/15 bg-violet-300/[0.05] px-3 py-1 text-[10px] text-violet-100">{opsData.consentedAnalytics?.available ? 'Live aggregate' : 'Migration pending'}</span></div>{opsData.consentedAnalytics?.available ? <><div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4"><div className="rounded-xl border border-white/[0.06] p-3"><div className="text-[11px] text-slate-400">Consented learners</div><div className="mt-1 text-lg font-semibold text-slate-200">{opsData.consentedAnalytics.enabledLearners?.toLocaleString() ?? 'Suppressed'}</div></div><div className="rounded-xl border border-white/[0.06] p-3"><div className="text-[11px] text-slate-400">Observed app-open learners</div><div className="mt-1 text-lg font-semibold text-slate-200">{opsData.consentedAnalytics.observedAppOpenLearners?.toLocaleString() ?? 'Suppressed'}</div></div>{(['dau','wau','mau'] as const).map((key) => <div key={key} className="rounded-xl border border-white/[0.06] p-3"><div className="text-[11px] text-slate-400">{key.toUpperCase()}</div><div className="mt-1 text-lg font-semibold text-slate-200">{opsData.consentedAnalytics.activeLearners?.[key]?.toLocaleString() ?? 'Suppressed'}</div><div className="text-[10px] text-slate-400">{key === 'dau' ? 'today' : key === 'wau' ? 'rolling 7 days' : 'rolling 30 days'}</div></div>)}{(['d1','d7','d30'] as const).map((key) => { const cohort = key === 'd1' ? opsData.consentedAnalytics.retention?.d1Cohort : opsData.consentedAnalytics.retention?.[`${key}Cohort`]; const returned = opsData.consentedAnalytics.retention?.[key]; return <div key={key} className="rounded-xl border border-white/[0.06] p-3"><div className="text-[11px] text-slate-400">{key.toUpperCase()} return</div><div className="mt-1 text-lg font-semibold text-slate-200">{cohort && returned != null ? `${(returned / cohort * 100).toFixed(1)}%` : 'Suppressed'}</div><div className="text-[10px] text-slate-400">{cohort && returned != null ? `${returned} of ${cohort} learners` : 'Needs 5 eligible learners'}</div></div>; })}</div><div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3"><div className="rounded-xl border border-white/[0.06] p-3"><div className="text-[11px] text-slate-400">3+ consecutive app-open days</div><div className="mt-1 text-lg font-semibold text-slate-200">{opsData.consentedAnalytics.appOpenStreaks?.threeDayLearners?.toLocaleString() ?? 'Suppressed'}</div></div><div className="rounded-xl border border-white/[0.06] p-3"><div className="text-[11px] text-slate-400">7 consecutive app-open days</div><div className="mt-1 text-lg font-semibold text-slate-200">{opsData.consentedAnalytics.appOpenStreaks?.sevenDayLearners?.toLocaleString() ?? 'Suppressed'}</div></div><div className="rounded-xl border border-white/[0.06] p-3"><div className="text-[11px] text-slate-400">Practice attempts per learner</div><div className="mt-1 text-lg font-semibold text-slate-200">{opsData.consentedAnalytics.practiceFrequency?.averageAttemptsPerLearner == null ? 'Suppressed' : Number(opsData.consentedAnalytics.practiceFrequency.averageAttemptsPerLearner).toFixed(1)}</div><div className="text-[10px] text-slate-400">{opsData.consentedAnalytics.practiceFrequency?.learners == null ? 'Needs 5 learners' : `${opsData.consentedAnalytics.practiceFrequency.attempts.toLocaleString()} attempts across ${opsData.consentedAnalytics.practiceFrequency.learners.toLocaleString()} learners`}</div></div></div><div className="mt-5 rounded-xl border border-white/[0.06] bg-black/10 p-4"><div><h4 className="text-xs font-semibold text-slate-200">Daily active learners</h4><p className="mt-1 text-[10px] text-slate-400">Selected {analyticsDays}-day window · days below five are suppressed</p></div>{opsData.consentedAnalytics.dailyActive?.length ? <div role="img" aria-label={'Daily active learners: ' + opsData.consentedAnalytics.dailyActive.map((day: any) => day.date + ' ' + (day.learners ?? 'suppressed')).join(', ')} className="mt-4 flex h-28 items-end gap-1 overflow-x-auto">{opsData.consentedAnalytics.dailyActive.map((day: any) => <div key={day.date} title={day.date + ': ' + (day.learners == null ? 'suppressed' : day.learners + ' learners')} className="flex h-full min-w-[5px] flex-1 items-end"><div className="w-full rounded-t-sm bg-violet-300/80" style={{ height: day.learners == null ? '2px' : String(Math.max(5, Number(day.learners) / Math.max(1, ...opsData.consentedAnalytics.dailyActive.map((item: any) => Number(item.learners || 0))) * 100)) + '%' }} /></div>)}</div> : <p className="mt-4 text-xs text-slate-400">No daily event rows in this window.</p>}</div>{opsData.consentedAnalytics.clientSegments?.available && <div className="mt-4 rounded-xl border border-white/[0.06] bg-black/10 p-4"><div className="mb-3"><h4 className="text-xs font-semibold text-slate-200">App client segments</h4><p className="mt-1 text-[10px] text-slate-400">Distinct consented app-open learners · selected {analyticsDays}-day window · minimum five per group</p></div><div className="grid gap-3 sm:grid-cols-3">{([['Device type', opsData.consentedAnalytics.clientSegments.deviceTypes], ['App version', opsData.consentedAnalytics.clientSegments.appVersions], ['Locale', opsData.consentedAnalytics.clientSegments.locales]] as const).map(([label, groups]) => <div key={label} className="rounded-lg border border-white/[0.05] p-3"><div className="mb-2 text-[10px] font-semibold uppercase tracking-wide text-slate-400">{label}</div>{groups.length ? groups.map((group: any) => <div key={group.track} className="flex justify-between gap-2 py-1 text-xs text-slate-300"><span>{group.track}</span><span>{group.count.toLocaleString()}</span></div>) : <p className="text-xs text-slate-400">No group has five learners yet.</p>}</div>)}</div><p className="mt-3 text-[10px] text-slate-400">{opsData.consentedAnalytics.clientSegments.definition}</p></div>}<p className="mt-3 text-[11px] leading-relaxed text-slate-400">{opsData.consentedAnalytics.definition} Withdrawing consent immediately deletes that learner’s event history. Counts under five learners are hidden.</p></> : <p className="mt-4 text-xs text-slate-400">Apply the consent analytics migration to enable this aggregate.</p>}</article>
                <article className="rounded-2xl border border-emerald-300/[0.12] bg-[#1F2937] p-5 sm:p-6"><div className="flex flex-wrap items-start justify-between gap-3"><div><h3 className="text-sm font-semibold text-white">Consented learning funnel</h3><p className="mt-1 text-xs text-slate-400">Learners granting analytics consent in the selected {analyticsDays}-day window · stages must occur in order.</p></div><span className="text-[10px] text-slate-400">n ≥ 5</span></div>{opsData.consentedAnalytics?.funnel?.cohortLearners != null ? <div className="mt-5 grid gap-3 sm:grid-cols-4">{([['Consent cohort', opsData.consentedAnalytics.funnel.cohortLearners, 100], ['Onboarding', opsData.consentedAnalytics.funnel.onboardingLearners, opsData.consentedAnalytics.funnel.onboardingPercent], ['Practice', opsData.consentedAnalytics.funnel.practiceLearners, opsData.consentedAnalytics.funnel.practicePercent], ['Exam submission', opsData.consentedAnalytics.funnel.examLearners, opsData.consentedAnalytics.funnel.examPercent]] as const).map(([label, learners, percent]) => <div key={label} className="rounded-xl border border-white/[0.06] bg-black/10 p-3"><div className="text-[11px] text-slate-400">{label}</div><div className="mt-2 text-xl font-semibold text-slate-100">{learners == null ? 'Suppressed' : Number(learners).toLocaleString()}</div><div className="mt-1 text-[10px] text-slate-400">{percent == null ? 'Fewer than 5 learners' : `${percent}% of consent cohort`}</div></div>)}</div> : <div className="mt-4 rounded-xl border border-white/[0.06] p-4 text-xs text-slate-400">No consent cohort has reached the five-learner display threshold. Signup predates consent for many learners and is intentionally not inferred.</div>}</article>
                <article className="rounded-2xl border border-white/[0.07] bg-[#1F2937] p-5 sm:p-6"><div><h3 className="text-sm font-semibold text-white">Tracked learner events</h3><p className="mt-1 text-xs text-slate-400">Selected {analyticsDays}-day window · groups below five learners are hidden.</p></div>{Object.entries(opsData.consentedAnalytics?.eventCounts || {}).length ? <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{Object.entries(opsData.consentedAnalytics?.eventCounts || {}).map(([name, raw]: [string, any]) => <div key={name} className="rounded-xl border border-white/[0.06] p-3"><div className="text-[11px] text-slate-400">{name.replaceAll('_',' ')}</div><div className="mt-1 text-lg font-semibold text-slate-200">{Number(raw.events).toLocaleString()}</div><div className="text-[10px] text-slate-400">{Number(raw.learners).toLocaleString()} learners</div></div>)}</div> : <div className="mt-4 text-xs text-slate-400">No event group has reached the five-learner display threshold yet.</div>}</article>
                <article className="rounded-2xl border border-[#FF7A36]/30 bg-[#1F2937] p-5 sm:p-6">
                  <div className="flex flex-wrap items-start justify-between gap-4"><div><h3 className="text-sm font-semibold text-white">Human duels</h3><p className="mt-1 text-xs text-slate-400">Persisted two-player battles · selected {analyticsDays}-day window</p></div>{opsData.humanBattles?.available ? <div className="text-right"><div className="text-3xl font-semibold text-[#FF7A36]">{Number(opsData.humanBattles.current.started).toLocaleString()}</div><div className="mt-1 text-[11px] text-slate-400">started</div></div> : <span className="rounded-lg border border-amber-300/10 bg-amber-300/[0.04] px-3 py-2 text-xs text-amber-100">Storage unavailable</span>}</div>
                  {opsData.humanBattles?.available ? <div className="mt-4 grid gap-3 sm:grid-cols-3"><div className="rounded-xl border border-white/[0.06] bg-black/10 p-3"><div className="text-[11px] text-slate-400">Completed</div><div className="mt-1 text-lg font-semibold text-slate-200">{Number(opsData.humanBattles.current.completed).toLocaleString()}</div></div><div className="rounded-xl border border-white/[0.06] bg-black/10 p-3"><div className="text-[11px] text-slate-400">Still underway</div><div className="mt-1 text-lg font-semibold text-slate-200">{Number(opsData.humanBattles.current.underway).toLocaleString()}</div></div><div className="rounded-xl border border-white/[0.06] bg-black/10 p-3"><div className="text-[11px] text-slate-400">Starts vs prior period</div><div className="mt-1 text-lg font-semibold text-slate-200">{opsData.humanBattles.changePercent == null ? '—' : `${opsData.humanBattles.changePercent > 0 ? '+' : ''}${Number(opsData.humanBattles.changePercent).toFixed(1)}%`}</div><div className="mt-1 text-[10px] text-slate-400">Prior: {Number(opsData.humanBattles.previous.started).toLocaleString()}</div></div></div> : <p className="mt-4 text-xs text-slate-400">Apply the battle moderation migration to enable durable human-duel counts.</p>}
                  <p className="mt-3 text-[11px] leading-relaxed text-slate-400">These are match records, not concurrent sessions, unique daily learners, or retention. Automated bot matches are excluded.</p>
                </article>
                <article className="rounded-2xl border border-white/[0.07] bg-[#1F2937] p-5 sm:p-6"><div className="flex flex-wrap items-start justify-between gap-3"><div><h3 className="text-sm font-semibold text-white">Onboarding profile snapshot</h3><p className="mt-1 text-xs text-slate-400">Current saved profiles; this is not an event-based conversion funnel.</p></div><span className="text-2xl font-semibold text-white">{opsData.onboardingProfileSnapshot?.completionPercent == null ? '—' : `${opsData.onboardingProfileSnapshot.completionPercent}%`}</span></div><div className="mt-4 h-2 overflow-hidden rounded-full bg-white/[0.06]" role="img" aria-label={`${opsData.onboardingProfileSnapshot?.profilesComplete ?? 0} of ${opsData.onboardingProfileSnapshot?.eligibleAccounts ?? 0} profiles meet the completion definition`}><div className="h-full rounded-full bg-[#FF7A36]" style={{ width: `${Math.max(0, Math.min(100, Number(opsData.onboardingProfileSnapshot?.completionPercent || 0)))}%` }} /></div><div className="mt-3 grid gap-3 text-xs sm:grid-cols-3"><div><span className="text-slate-400">Profiles complete</span><div className="mt-1 font-semibold text-slate-200">{Number(opsData.onboardingProfileSnapshot?.profilesComplete || 0).toLocaleString()}</div></div><div><span className="text-slate-400">Incomplete</span><div className="mt-1 font-semibold text-slate-200">{Number(opsData.onboardingProfileSnapshot?.profilesIncomplete || 0).toLocaleString()}</div></div><div><span className="text-slate-400">Accounts counted</span><div className="mt-1 font-semibold text-slate-200">{Number(opsData.onboardingProfileSnapshot?.eligibleAccounts || 0).toLocaleString()}</div></div></div><p className="mt-3 text-[11px] text-slate-400">Complete means medium, academic batch, institution name, and at least one target university are saved.</p></article>
                <div className="grid gap-4 lg:grid-cols-2">
                  {([['Signups by track', opsData.signupTracks], ['Exam submissions by track', opsData.examSubmissionTracks]] as const).map(([title, groups]) => {
                    const rows = Array.isArray(groups) ? groups : [];
                    const max = Math.max(1, ...rows.map((row: any) => Number(row.count || 0)));
                    return <article key={title} className="rounded-2xl border border-white/[0.07] bg-[#1F2937] p-5 sm:p-6">
                      <div className="flex items-start justify-between gap-3"><div><h3 className="text-sm font-semibold text-white">{title}</h3><p className="mt-1 text-xs text-slate-400">Selected {analyticsDays}-day window · stored records</p></div><span className="text-[10px] text-slate-400">n ≥ 5</span></div>
                      {rows.length ? <div className="mt-5 space-y-3">{rows.map((row: any) => <div key={row.track} className="grid grid-cols-[minmax(90px,1fr)_2fr_44px] items-center gap-3 text-xs"><span className="truncate text-slate-400" title={row.track}>{row.track}</span><div className="h-2 overflow-hidden rounded-full bg-white/[0.04]"><div className="h-full rounded-full bg-[#FF7A36]" style={{ width: `${Math.max(2, Number(row.count || 0) / max * 100)}%` }} /></div><span className="text-right font-medium text-slate-300">{Number(row.count || 0).toLocaleString()}</span></div>)}</div> : <div className="mt-5 text-xs text-slate-400">No records in this window.</div>}
                      <p className="mt-4 text-[11px] text-slate-400">Categories below five are combined; the combined row is hidden if its total is still below five.</p>
                    </article>;
                  })}
                </div>
                <article className="rounded-2xl border border-emerald-300/[0.13] bg-[#1F2937] p-5 sm:p-6">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div><h3 className="text-sm font-semibold text-white">Observed topic progress</h3><p className="mt-1 text-xs text-slate-400">Learning signal, shown separately from activity volume · {analyticsDays}-day period</p></div>
                    <div className="text-right"><div className="text-3xl font-semibold text-emerald-200">{opsData.observedTopicProgress?.current ? `${Number(opsData.observedTopicProgress.current.averageAccuracy).toFixed(1)}%` : '—'}</div><div className="mt-1 text-[11px] text-slate-400">average stored topic accuracy</div></div>
                  </div>
                  <div className="mt-4 grid gap-3 sm:grid-cols-3">
                    <div className="rounded-xl border border-white/[0.06] bg-black/10 p-3"><div className="text-[11px] text-slate-400">Learners with updated topics</div><div className="mt-1 text-lg font-semibold text-slate-200">{opsData.observedTopicProgress?.current?.learners?.toLocaleString() ?? '—'}</div></div>
                    <div className="rounded-xl border border-white/[0.06] bg-black/10 p-3"><div className="text-[11px] text-slate-400">Topic records updated</div><div className="mt-1 text-lg font-semibold text-slate-200">{opsData.observedTopicProgress?.current?.topicUpdates?.toLocaleString() ?? '—'}</div></div>
                    <div className="rounded-xl border border-white/[0.06] bg-black/10 p-3"><div className="text-[11px] text-slate-400">Difference vs prior period</div><div className="mt-1 text-lg font-semibold text-slate-200">{opsData.observedTopicProgress?.changePoints == null ? '—' : `${opsData.observedTopicProgress.changePoints > 0 ? '+' : ''}${Number(opsData.observedTopicProgress.changePoints).toFixed(1)} pp`}</div></div>
                  </div>
                  <p className="mt-3 text-[11px] leading-relaxed text-slate-400">Average of saved user-topic accuracy rates updated in this period. The comparison uses each period’s updated records and is not a matched learner cohort or a causal learning gain. Values are hidden when either period has fewer than five distinct learners.</p>
                </article>
                <article className="rounded-2xl border border-[#FF7A36]/30 bg-[#1F2937] p-5 sm:p-6"><div className="flex flex-wrap items-start justify-between gap-3"><div><h3 className="text-sm font-semibold text-white">Matched exam-topic progress</h3><p className="mt-1 text-xs text-slate-400">Same learners in the prior and current {analyticsDays}-day windows · at least five answered exam questions per learner in each period</p></div><span className="text-[10px] text-slate-400">5+ matched learners</span></div>{opsData.matchedTopicGains?.length ? <div className="mt-4 overflow-x-auto"><table className="w-full min-w-[680px] text-left text-xs"><thead className="text-[10px] uppercase tracking-wide text-slate-400"><tr><th className="pb-2 font-medium">Subject / topic</th><th className="pb-2 text-right font-medium">Matched learners</th><th className="pb-2 text-right font-medium">Prior accuracy</th><th className="pb-2 text-right font-medium">Current accuracy</th><th className="pb-2 text-right font-medium">Average change</th></tr></thead><tbody>{opsData.matchedTopicGains.map((row: any) => <tr key={row.topicId} className="border-t border-white/[0.05]"><td className="py-3 pr-4"><div className="font-medium text-slate-200">{row.topicName}</div><div className="mt-1 text-[10px] text-slate-400">{row.subjectName}</div></td><td className="py-3 text-right text-slate-400">{Number(row.matchedLearners).toLocaleString()}</td><td className="py-3 text-right text-slate-400">{Number(row.previousAccuracy).toFixed(1)}%</td><td className="py-3 text-right text-slate-200">{Number(row.currentAccuracy).toFixed(1)}%</td><td className={`py-3 text-right font-semibold ${Number(row.averageChangePoints)>0 ? 'text-emerald-200' : Number(row.averageChangePoints)<0 ? 'text-rose-200' : 'text-slate-300'}`}>{Number(row.averageChangePoints)>0?'+':''}{Number(row.averageChangePoints).toFixed(1)} pp</td></tr>)}</tbody></table></div> : <p className="mt-4 rounded-xl border border-white/[0.06] p-4 text-xs text-slate-400">No topic has enough matched learners with repeated exam answers in both periods yet.</p>}<p className="mt-3 text-[11px] leading-relaxed text-slate-400">For each learner and topic, accuracy is calculated separately in both periods; the displayed change is the average of matched learner differences. This is an observed exam-outcome change, not a causal learning effect or a practice score. Topic rows require at least five matched learners, each with five answered exam questions in both periods.</p></article>
                <div className="rounded-2xl border border-white/[0.07] bg-[#1F2937] p-5 sm:p-6">
                  <h3 className="text-sm font-semibold text-white">Daily activity and recorded learning</h3>
                  <p className="mt-1 text-xs text-slate-400">Daily signups, submitted exams, unique learners with saved activity, and stored topic accuracy.</p>
                  {opsData.daily?.length ? <div className="mt-5 max-h-[420px] space-y-2 overflow-y-auto pr-2">
                    {opsData.daily.map((day: any) => {
                      const maxSignups = Math.max(1, ...opsData.daily.map((item: any) => item.signups));
                      const maxSubmissions = Math.max(1, ...opsData.daily.map((item: any) => item.examSubmissions));
                      const maxRecordedAccounts = Math.max(1, ...opsData.daily.map((item: any) => item.recordedAccountIds || 0));
                      const topicAccuracy = day.averageRecordedTopicAccuracy;
                      return <div key={String(day.date)} className="grid grid-cols-[82px_1fr] gap-3 text-[11px] sm:grid-cols-[100px_1fr]">
                        <span className="pt-1 text-slate-400">{new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' }).format(new Date(day.date))}</span>
                        <div className="space-y-1.5">
                          <div className="flex items-center gap-2"><span className="w-20 shrink-0 text-right text-slate-400">New users</span><div className="h-2 flex-1 overflow-hidden rounded-full bg-white/[0.04]"><div className="h-full rounded-full bg-[#FF7A36]" style={{ width: `${day.signups ? Math.max(2, day.signups / maxSignups * 100) : 0}%` }} /></div><span className="w-8 text-right text-slate-400">{day.signups}</span></div>
                          <div className="flex items-center gap-2"><span className="w-20 shrink-0 text-right text-slate-400">Submissions</span><div className="h-2 flex-1 overflow-hidden rounded-full bg-white/[0.04]"><div className="h-full rounded-full bg-violet-300" style={{ width: `${day.examSubmissions ? Math.max(2, day.examSubmissions / maxSubmissions * 100) : 0}%` }} /></div><span className="w-8 text-right text-slate-400">{day.examSubmissions}</span></div>
                          <div className="flex items-center gap-2"><span className="w-20 shrink-0 text-right text-slate-400">Recorded account IDs</span><div className="h-2 flex-1 overflow-hidden rounded-full bg-white/[0.04]"><div className="h-full rounded-full bg-sky-300" style={{ width: `${day.recordedAccountIds ? Math.max(2, day.recordedAccountIds / maxRecordedAccounts * 100) : 0}%` }} /></div><span className="w-8 text-right text-slate-400">{day.recordedAccountIds || 0}</span></div>
                          <div className="flex items-center gap-2"><span className="w-20 shrink-0 text-right text-slate-400">Topic accuracy</span><div className="h-2 flex-1 overflow-hidden rounded-full bg-white/[0.04]"><div className="h-full rounded-full bg-emerald-300" style={{ width: `${topicAccuracy == null ? 0 : Math.max(2, Math.min(100, Number(topicAccuracy)))}%` }} /></div><span className="w-8 text-right text-slate-400">{topicAccuracy == null ? '—' : `${Number(topicAccuracy).toFixed(1)}%`}</span></div>
                        </div>
                      </div>;
                    })}
                  </div> : <EmptyState title="No activity in this window" detail="Counts are based on signup and submitted exam records." />}
                  <p className="mt-4 text-[11px] text-slate-400">Recorded account IDs count distinct user IDs attached to a topic-progress update or submitted non-practice exam that day. They are not DAU; historical IDs and saved topic-progress writes predate the current exam identity check. Topic accuracy is an unweighted average of stored user-topic accuracy rates updated that day; it is not an answer-level, attempt-weighted measure.</p>
                </div>
                <article className="overflow-hidden rounded-2xl border border-white/[0.07] bg-[#1F2937]">
                  <div className="border-b border-white/[0.06] px-5 py-4 sm:px-6"><h3 className="text-sm font-semibold text-white">Question accuracy by topic</h3><p className="mt-1 text-xs text-slate-400">Server-scored answers in the selected {analyticsDays}-day window · weakest visible topics first</p></div>
                  {opsData.topicOutcomes?.length ? <div className="overflow-x-auto"><table className="w-full min-w-[700px] text-left text-xs"><thead className="bg-white/[0.02] text-[10px] uppercase tracking-wider text-slate-400"><tr><th className="px-5 py-3 font-semibold">Subject / topic</th><th className="px-4 py-3 text-right font-semibold">Answered</th><th className="px-4 py-3 text-right font-semibold">Correct</th><th className="px-4 py-3 text-right font-semibold">Skipped</th><th className="px-5 py-3 text-right font-semibold">Accuracy</th></tr></thead><tbody className="divide-y divide-white/[0.05]">{opsData.topicOutcomes.map((row: any) => <tr key={`${row.subjectId}:${row.topicId}`}><td className="px-5 py-3"><div className="font-medium text-slate-200">{row.topicName}</div><div className="mt-1 text-[10px] text-slate-400">{row.subjectName}</div></td><td className="px-4 py-3 text-right text-slate-300">{Number(row.answeredAttempts).toLocaleString()}</td><td className="px-4 py-3 text-right text-emerald-200">{Number(row.correctAttempts).toLocaleString()}</td><td className="px-4 py-3 text-right text-slate-400">{Number(row.skippedAttempts).toLocaleString()}</td><td className="px-5 py-3 text-right font-semibold text-[#FF7A36]">{Number(row.accuracyPercent).toFixed(1)}%</td></tr>)}</tbody></table></div> : <EmptyState title="Question-level outcomes are not available yet" detail="Apply the exam question outcomes migration and collect enough submissions from at least five learners per topic." />}
                  <p className="border-t border-white/[0.05] px-5 py-3 text-[11px] text-slate-400">Accuracy is correct ÷ (correct + wrong); skips are excluded. Each row requires at least five answered attempts and five distinct learners. Snapshots use server-scored outcomes, so shuffled option labels do not change the result.</p>
                </article>
                <article className="overflow-hidden rounded-2xl border border-[#FF7A36]/30 bg-[#1F2937]">
                  <div className="border-b border-white/[0.06] px-5 py-4 sm:px-6"><h3 className="text-sm font-semibold text-white">Practice accuracy by topic</h3><p className="mt-1 text-xs text-slate-400">Standalone server-scored practice attempts in the selected {analyticsDays}-day window · weakest visible topics first</p></div>
                  {opsData.practiceOutcomes?.length ? <div className="overflow-x-auto"><table className="w-full min-w-[760px] text-left text-xs"><thead className="bg-white/[0.02] text-[10px] uppercase tracking-wider text-slate-400"><tr><th className="px-5 py-3 font-semibold">Subject / topic</th><th className="px-4 py-3 text-right font-semibold">Attempts</th><th className="px-4 py-3 text-right font-semibold">Learners</th><th className="px-4 py-3 text-right font-semibold">Correct</th><th className="px-4 py-3 text-right font-semibold">Incorrect</th><th className="px-5 py-3 text-right font-semibold">Accuracy</th></tr></thead><tbody className="divide-y divide-white/[0.05]">{opsData.practiceOutcomes.map((row: any) => <tr key={`${row.subjectId}:${row.topicId}`}><td className="px-5 py-3"><div className="font-medium text-slate-200">{row.topicName}</div><div className="mt-1 text-[10px] text-slate-400">{row.subjectName}</div></td><td className="px-4 py-3 text-right text-slate-300">{Number(row.attempts).toLocaleString()}</td><td className="px-4 py-3 text-right text-slate-300">{Number(row.learners).toLocaleString()}</td><td className="px-4 py-3 text-right text-emerald-200">{Number(row.correctAttempts).toLocaleString()}</td><td className="px-4 py-3 text-right text-rose-200">{Number(row.wrongAttempts).toLocaleString()}</td><td className="px-5 py-3 text-right font-semibold text-[#FF7A36]">{Number(row.accuracyPercent).toFixed(1)}%</td></tr>)}</tbody></table></div> : <EmptyState title="No reportable practice outcomes yet" detail="Topic accuracy appears when at least five learners have made five or more server-scored attempts for a topic in this window." />}
                  <p className="border-t border-white/[0.05] px-5 py-3 text-[11px] text-slate-400">Standalone practice is reported separately from submitted exams. Each topic requires at least five attempts and five distinct learners; no learner identities are shown.</p>
                </article>                <article className="overflow-hidden rounded-2xl border border-white/[0.07] bg-[#1F2937]">
                  <div className="border-b border-white/[0.06] px-5 py-4 sm:px-6"><h3 className="text-sm font-semibold text-white">Submitted exam outcomes by track</h3><p className="mt-1 text-xs text-slate-400">Server-scored non-practice submissions in the selected {analyticsDays}-day window.</p></div>
                  {opsData.learningOutcomes?.length ? <div className="overflow-x-auto"><table className="w-full min-w-[720px] text-left text-xs"><thead className="bg-white/[0.02] text-[10px] uppercase tracking-wider text-slate-400"><tr><th className="px-5 py-3 font-semibold">Exam track</th><th className="px-4 py-3 text-right font-semibold">Submissions</th><th className="px-4 py-3 text-right font-semibold">Answered</th><th className="px-4 py-3 text-right font-semibold">Correct</th><th className="px-4 py-3 text-right font-semibold">Skipped</th><th className="px-5 py-3 text-right font-semibold">Accuracy</th></tr></thead><tbody className="divide-y divide-white/[0.05]">{opsData.learningOutcomes.map((row: any) => <tr key={row.track}><td className="px-5 py-3 font-medium text-slate-200">{row.track}</td><td className="px-4 py-3 text-right text-slate-300">{Number(row.submissions).toLocaleString()}</td><td className="px-4 py-3 text-right text-slate-300">{Number(row.answeredAttempts).toLocaleString()}</td><td className="px-4 py-3 text-right text-emerald-200">{Number(row.correctAttempts).toLocaleString()}</td><td className="px-4 py-3 text-right text-slate-400">{Number(row.skippedAttempts).toLocaleString()}</td><td className="px-5 py-3 text-right font-semibold text-[#FF7A36]">{Number(row.accuracyPercent).toFixed(1)}%</td></tr>)}</tbody></table></div> : <EmptyState title="No reportable exam outcomes yet" detail="Track accuracy appears after at least five answered question attempts in a track during this window." />}
                  <p className="border-t border-white/[0.05] px-5 py-3 text-[11px] text-slate-400">Accuracy denominator: correct plus wrong attempts; skips are excluded. Groups with fewer than five answered attempts are suppressed. Results measure submitted exam performance by exam track, not topic mastery or long-term learning progress.</p>
                </article>
                <p className="text-xs leading-relaxed text-slate-400">{opsData.caveat}</p>
              </div>}
              {activeTab === 'audit' && opsData && <div className="overflow-hidden rounded-2xl border border-white/[0.07] bg-[#1F2937]">{opsData.entries?.length ? opsData.entries.map((e: any) => <div key={e.id} className="flex flex-wrap justify-between gap-3 border-b border-white/[0.05] px-5 py-4 text-sm"><span className="text-slate-200">{e.action} · {e.entityType} {e.entityId}</span><span className="text-xs text-slate-400">{e.actorEmail} · {formatDate(e.createdAt)}</span>{e.metadata?.reason && <span className="text-xs text-amber-100">Reason: {String(e.metadata.reason).replaceAll('_' , ' ')}</span>}</div>) : <EmptyState title="No audit entries" detail="Staff changes will be recorded here after the migration is applied." />}</div>}
            {activeTab === 'staff' && isSuperAdmin && <StaffDirectory currentEmail={staffUser.email} />}
              {activeTab === 'health' && (
                <article className="space-y-4 rounded-2xl border border-emerald-300/[0.14] bg-[#1F2937] p-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h3 className="text-sm font-semibold text-white">Prometheus &amp; Grafana Live Observability</h3>
                      <p className="mt-1 text-xs text-slate-400">Live gateway health and AI harness metrics (error rate, failure rate, handover rate, p50/p95 latency) embedded directly in Admin Studio.</p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <a
                        href={process.env.NEXT_PUBLIC_GRAFANA_URL || `${(process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4140').replace(/\/$/, '')}/grafana/d/prep404-ai-gateway-overview?orgId=1&theme=dark&refresh=15s`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-h-11 items-center rounded-lg border border-white/[0.12] px-3.5 py-2 text-xs font-semibold text-slate-200 hover:bg-white/[0.05] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]"
                      >
                        Full Screen ↗
                      </a>
                      <a
                        href={`${(process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4140').replace(/\/$/, '')}/api/v2/management/ai/prometheus`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-h-11 items-center rounded-lg border border-white/[0.12] px-3.5 py-2 text-xs font-semibold text-slate-200 hover:bg-white/[0.05] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]"
                      >
                        Prometheus Metrics ↗
                      </a>
                    </div>
                  </div>
                  <div className="overflow-hidden rounded-xl border border-white/[0.08] bg-[#111827]">
                    <iframe
                      title="Prep404 Grafana Observability Dashboard"
                      src={process.env.NEXT_PUBLIC_GRAFANA_URL || `${(process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4140').replace(/\/$/, '')}/grafana/d/prep404-ai-gateway-overview?orgId=1&kiosk&theme=dark&refresh=15s`}
                      className="h-[540px] w-full border-0"
                      loading="lazy"
                    />
                  </div>
                </article>
              )}
              {activeTab === 'health' && opsData && <div className="space-y-4">
                <section className="rounded-2xl border border-white/[0.07] bg-[#1F2937] p-5 sm:p-6">
                  <div className="flex flex-wrap items-center justify-between gap-3"><div><h3 className="text-sm font-semibold text-white">Service readiness</h3><p className="mt-1 text-xs text-slate-400">Read-only dependency checks · {formatDate(opsData.checkedAt)}</p></div><span className={`rounded-full px-3 py-1.5 text-xs font-bold uppercase ${opsData.status === 'operational' ? 'bg-emerald-300/10 text-emerald-200' : 'bg-amber-300/10 text-amber-100'}`}>{opsData.status || 'unknown'}</span></div>
                  <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{Object.entries(opsData.services || {}).map(([name, status]) => { const value = String(status); const tone = ['healthy', 'reachable', 'ready'].includes(value) ? 'text-emerald-200' : value.includes('degraded') || value === 'not_configured' ? 'text-amber-100' : 'text-rose-200'; return <div key={name} className="flex min-w-0 items-center justify-between gap-3 rounded-xl border border-white/[0.07] bg-[#111827] p-4"><span className="text-sm capitalize text-slate-300">{name.replaceAll('_', ' ')}</span><span className={`text-right text-xs font-semibold uppercase ${tone}`}>{value.replaceAll('_', ' ')}</span></div>; })}</div>
                  <div className="mt-4 rounded-xl border border-white/[0.07] bg-white/[0.02] p-4"><div className="flex flex-wrap items-center justify-between gap-2"><h4 className="text-xs font-semibold uppercase tracking-wide text-slate-300">Exam submission dependency probe</h4><span className={`text-xs font-bold uppercase ${opsData.submissionReadiness?.status === 'ready' ? 'text-emerald-200' : opsData.submissionReadiness?.status === 'degraded' ? 'text-amber-100' : 'text-rose-200'}`}>{opsData.submissionReadiness?.status || 'unknown'}</span></div><p className="mt-2 text-xs leading-relaxed text-slate-400">{opsData.submissionReadiness?.note || 'Submission dependency details are unavailable.'}</p><div className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-[11px] text-slate-400"><span>Database response: {opsData.submissionReadiness?.databaseLatencyMs == null ? 'unavailable' : `${opsData.submissionReadiness.databaseLatencyMs} ms`}</span><span>Redis response: {opsData.submissionReadiness?.redisLatencyMs == null ? 'unavailable' : opsData.submissionReadiness.redisLatencyMs + ' ms'}</span><span>Idempotency index: {opsData.submissionReadiness?.idempotencyIndex || 'unknown'}</span></div>{opsData.submissionReadiness?.missingColumns?.length > 0 && <p className="mt-3 break-words font-mono text-[11px] text-rose-200">Missing columns: {opsData.submissionReadiness.missingColumns.join(', ')}</p>}</div>
                </section>
                <article className="rounded-xl border border-white/[0.07] bg-[#1F2937] p-4"><div className="flex flex-wrap items-center justify-between gap-2"><h3 className="text-sm font-semibold text-slate-200">Telemetry retention</h3><span className="text-xs font-semibold uppercase text-slate-300">{opsData.retentionJob?.status || "unknown"}</span></div><p className="mt-2 text-xs text-slate-400">Exam session records expire after {opsData.retentionJob?.retentionDays ?? 30} days. Cleanup is scheduled every six hours.</p><p className="mt-2 text-[11px] text-slate-400">Last successful run: {opsData.retentionJob?.lastSuccessAt ? formatDate(opsData.retentionJob.lastSuccessAt) : "No successful run recorded"} · {opsData.retentionJob?.lastDeleted ?? "—"} deleted</p></article><article className="rounded-xl border border-violet-300/[0.12] bg-[#1F2937] p-4"><div className="flex flex-wrap items-center justify-between gap-2"><h3 className="text-sm font-semibold text-slate-200">Learner analytics &amp; AI usage cleanup</h3><span className="text-xs font-semibold uppercase text-slate-300">{opsData.learnerAnalyticsRetentionJob?.status || "unknown"}</span></div><p className="mt-2 text-xs text-slate-400">Consented events and non-identifying AI usage aggregates expire after {opsData.learnerAnalyticsRetentionJob?.retentionMonths ?? 12} months. Cleanup is scheduled every six hours.</p><p className="mt-2 text-[11px] text-slate-400">Last successful run: {opsData.learnerAnalyticsRetentionJob?.lastSuccessAt ? formatDate(opsData.learnerAnalyticsRetentionJob.lastSuccessAt) : "No successful run recorded"} · {opsData.learnerAnalyticsRetentionJob?.lastDeleted ?? "—"} deleted</p></article><div className="grid gap-3 sm:grid-cols-2"><article className="rounded-xl border border-amber-300/10 bg-amber-300/[0.04] p-4"><div className="flex flex-wrap items-center justify-between gap-2"><h3 className="text-sm font-semibold text-amber-100">AI tutor oversight</h3><span className="text-xs font-semibold uppercase text-amber-200">{opsData.aiTutor?.mode?.replaceAll('_', ' ') || 'status unavailable'}</span></div>{opsData.aiTutorUsage?.available ? <><p className="mt-2 text-xs leading-relaxed text-slate-400">No model provider is connected; the tutor serves authored hints. These non-identifying totals cover the last 30 days.</p><div className="mt-3 grid grid-cols-2 gap-2 text-[11px] sm:grid-cols-3"><div className="rounded-lg border border-white/[0.06] p-2"><span className="text-slate-400">Requests</span><div className="mt-1 font-semibold text-slate-200">{Number(opsData.aiTutorUsage.requests).toLocaleString()}</div></div><div className="rounded-lg border border-white/[0.06] p-2"><span className="text-slate-400">Success</span><div className="mt-1 font-semibold text-emerald-200">{Number(opsData.aiTutorUsage.successes).toLocaleString()}</div></div><div className="rounded-lg border border-white/[0.06] p-2"><span className="text-slate-400">Failure rate</span><div className="mt-1 font-semibold text-slate-200">{opsData.aiTutorUsage.failureRatePercent == null ? '—' : `${opsData.aiTutorUsage.failureRatePercent}%`}</div></div><div className="rounded-lg border border-white/[0.06] p-2"><span className="text-slate-400">Average latency</span><div className="mt-1 font-semibold text-slate-200">{opsData.aiTutorUsage.averageLatencyMs == null ? '—' : `${opsData.aiTutorUsage.averageLatencyMs} ms`}</div></div><div className="rounded-lg border border-white/[0.06] p-2"><span className="text-slate-400">Feedback reports</span><div className="mt-1 font-semibold text-slate-200">{Number(opsData.aiTutorUsage.feedbackReports).toLocaleString()}</div></div><div className="rounded-lg border border-white/[0.06] p-2"><span className="text-slate-400">Model API cost</span><div className="mt-1 font-semibold text-slate-200">${Number(opsData.aiTutorUsage.providerCostUsd).toFixed(4)}</div></div></div><p className="mt-2 text-[10px] text-slate-400">No prompt, answer, learner ID, or question ID is stored. Aggregates expire after {opsData.aiTutorUsage.retentionMonths} months. Rate-limited requests: {Number(opsData.aiTutorUsage.rateLimited).toLocaleString()}.</p></> : <p className="mt-2 text-xs leading-relaxed text-slate-400">Usage metrics are unavailable until the telemetry migration is applied. No model provider is connected.</p>}</article><div className="rounded-xl border border-white/[0.07] bg-[#1F2937] p-4 text-xs text-slate-400">Database pool: {opsData.databasePool?.idle ?? '—'} idle / {opsData.databasePool?.total ?? '—'} total · {opsData.databasePool?.waiting ?? '—'} waiting</div></div>
              </div>}
              {activeTab === 'incidents' && <section aria-labelledby="session-alert-heading" className="mb-5 rounded-2xl border border-amber-300/15 bg-amber-300/[0.035] p-5"><div className="flex flex-wrap items-start justify-between gap-3"><div><h3 id="session-alert-heading" className="text-sm font-semibold text-amber-100">Automated exam signals</h3><p className="mt-1 text-xs text-slate-400">Rule-based checks for live exams over the last 15 minutes. Signals are advisory and do not open incidents automatically.</p></div><span className="rounded-full border border-amber-200/10 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-amber-100">15 min window</span></div>{opsData?.signalsAvailable === false ? <p role="status" className="mt-4 text-xs text-amber-100">Session signal data is unavailable. Check the telemetry migration and database connection.</p> : opsData?.signalsAvailable ? opsData.detectedSignals?.length ? <div className="mt-4 grid gap-3 md:grid-cols-2">{opsData.detectedSignals.map((signal: any) => <article key={signal.examId} className="rounded-xl border border-rose-300/15 bg-rose-300/[0.04] p-4"><div className="flex items-start justify-between gap-3"><div className="text-sm font-semibold text-slate-100">{signal.examTitle}</div><span className="shrink-0 rounded-md bg-rose-300/10 px-2 py-1 text-[10px] font-bold uppercase tracking-wide text-rose-200">Review</span></div><div className="mt-3 grid grid-cols-3 gap-2 text-xs"><div><div className="text-[10px] uppercase text-slate-400">Starts</div><div className="mt-1 font-semibold text-slate-200">{signal.starts}</div></div><div><div className="text-[10px] uppercase text-slate-400">Failures</div><div className="mt-1 font-semibold text-slate-200">{signal.failureAttempts}</div></div><div><div className="text-[10px] uppercase text-slate-400">Failures/start</div><div className="mt-1 font-semibold text-slate-200">{Number(signal.failureAttemptsPerStart).toFixed(2)}</div></div></div><p className="mt-3 text-[11px] leading-relaxed text-slate-400">Triggered at 10 or more starts, 3 or more failed submissions, and at least 0.20 failure attempts per start. Repeated retries may push the ratio above 1.</p></article>)}</div> : <p className="mt-4 text-xs text-slate-400">No elevated submission failure signals for live exams in this window.</p> : <p role="status" className="mt-4 text-xs text-slate-400">Loading live exam signals…</p>}</section>}
              {activeTab === 'incidents' && <div className="grid gap-5 xl:grid-cols-[0.8fr_1.2fr]">
                <form onSubmit={handleReportIncident} className="space-y-4 rounded-2xl border border-white/[0.07] bg-[#1F2937] p-5"><h3 className="text-sm font-semibold text-white">Record an incident</h3><label className="block text-xs text-slate-400">Exam<select required value={incidentExamId} onChange={(e) => setIncidentExamId(e.target.value)} className="mt-1 h-11 w-full rounded-lg border border-white/[0.09] bg-[#111827] px-3 text-sm text-slate-200"><option value="">Choose exam</option>{activeExams.map((exam) => <option key={exam.slug} value={exam.slug}>{exam.title} · {exam.status}</option>)}</select></label><div className="grid grid-cols-2 gap-3"><label className="text-xs text-slate-400">Severity<select value={incidentSeverity} onChange={(e) => setIncidentSeverity(e.target.value)} className="mt-1 h-11 w-full rounded-lg border border-white/[0.09] bg-[#111827] px-2 text-sm text-slate-200">{['info','minor','major','critical'].map((x) => <option key={x}>{x}</option>)}</select></label><label className="text-xs text-slate-400">Category<select value={incidentCategory} onChange={(e) => setIncidentCategory(e.target.value)} className="mt-1 h-11 w-full rounded-lg border border-white/[0.09] bg-[#111827] px-2 text-sm text-slate-200">{['access','submission','content','scoring','other'].map((x) => <option key={x}>{x}</option>)}</select></label></div><label className="block text-xs text-slate-400">Summary<textarea required minLength={5} maxLength={1000} value={incidentSummary} onChange={(e) => setIncidentSummary(e.target.value)} rows={4} placeholder="Describe the impact and what needs follow-up. Avoid learner names or answer text." className="mt-1 w-full rounded-lg border border-white/[0.09] bg-[#111827] p-3 text-sm text-slate-200 placeholder:text-slate-400" /></label><button disabled={incidentSaving || !incidentExamId} className="h-11 rounded-lg bg-[#FF7A36] px-4 text-xs font-bold text-white hover:bg-[#e66c2d] shadow-md shadow-[#FF7A36]/20 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]">{incidentSaving ? 'Saving…' : 'Record incident'}</button></form>
                <article className="rounded-2xl border border-amber-300/[0.14] bg-[#1F2937] p-5 sm:p-6">
                <div className="flex flex-wrap items-start justify-between gap-3"><div><h3 className="text-sm font-semibold text-white">Published exam integrity</h3><p className="mt-1 text-xs text-slate-400">Read-only audit of active, non-draft exams against current publishing rules.</p></div><span className="text-[10px] text-slate-400">Updated {opsData?.generatedAt ? formatDate(opsData.generatedAt) : '—'}</span></div>
                {Number(opsData?.examIntegrity?.withNonReadyQuestions || 0) + Number(opsData?.examIntegrity?.withoutQuestions || 0) + Number(opsData?.examIntegrity?.overQuestionLimit || 0) > 0 ? <p role="status" aria-live="polite" className="mt-4 rounded-xl border border-amber-300/15 bg-amber-300/[0.05] p-3 text-xs leading-relaxed text-amber-100">Some published exams have no linked questions, exceed the 200-question creation limit, or link questions that no longer meet the current exam-ready rules. Review the source exams before changing their question links.</p> : <p role="status" className="mt-4 rounded-xl border border-emerald-300/15 bg-emerald-300/[0.04] p-3 text-xs text-emerald-100">All active, non-draft exams currently meet the listed integrity checks.</p>}
                <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{([['Active published exams', opsData?.examIntegrity?.publishedExams], ['Within schedule window', opsData?.examIntegrity?.withinScheduleWindow], ['Exams with non-ready links', opsData?.examIntegrity?.withNonReadyQuestions], ['Non-ready question links', opsData?.examIntegrity?.nonReadyQuestionLinks], ['In-window affected exams', opsData?.examIntegrity?.inWindowWithNonReadyQuestions], ['In-window non-ready links', opsData?.examIntegrity?.inWindowNonReadyQuestionLinks], ['Over 200 linked questions', opsData?.examIntegrity?.overQuestionLimit], ['Missing start time', opsData?.examIntegrity?.missingStartTime]] as const).map(([label, value]) => <div key={label} className="rounded-xl border border-white/[0.06] bg-black/10 p-3"><div className="text-[11px] text-slate-400">{label}</div><div className="mt-1 text-lg font-semibold text-slate-200">{value == null ? '—' : Number(value).toLocaleString()}</div></div>)}</div>
                <ExamIntegrityIssueList data={opsData?.examIntegrity} />
                <p className="mt-4 text-[11px] leading-relaxed text-slate-400">A question is exam-ready when it is active and approved, has a topic and explanation, has at least two options, and has exactly one correct option. This audit flags existing records; it does not modify exams or question links.</p>
              </article>              <div className="overflow-hidden rounded-2xl border border-white/[0.07] bg-[#1F2937]"><div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.06] px-5 py-4"><div><h3 className="text-sm font-semibold text-white">Exam incidents</h3><p className="mt-1 text-xs text-slate-400">Staff-recorded issues, newest first</p></div><label className="text-[11px] text-slate-400">Status<select value={incidentStatus} onChange={(event) => setIncidentStatus(event.target.value)} className="ml-2 h-9 rounded-lg border border-white/[0.09] bg-[#111827] px-2 text-xs text-slate-200">{['open','acknowledged','resolved','all'].map((status) => <option key={status} value={status}>{status}</option>)}</select></label></div>{opsData?.incidents?.length ? opsData.incidents.map((incident: any) => <article key={incident.id} className="border-b border-white/[0.05] p-5"><div className="flex flex-wrap items-center justify-between gap-2"><div className="flex items-center gap-2"><span className={`rounded-md px-2 py-1 text-[10px] font-bold uppercase ${incident.metadata?.severity === 'critical' || incident.metadata?.severity === 'major' ? 'bg-rose-300/10 text-rose-200' : 'bg-amber-300/10 text-amber-100'}`}>{incident.metadata?.severity}</span><span className="text-xs capitalize text-slate-400">{incident.metadata?.category}</span><span className={`rounded-md px-2 py-1 text-[10px] font-bold uppercase ${incident.status === 'resolved' ? 'bg-emerald-300/10 text-emerald-200' : incident.status === 'acknowledged' ? 'bg-[#FF7A36]/10 text-[#FF7A36]' : 'bg-amber-300/10 text-amber-100'}`}>{incident.status || 'open'}</span></div><span className="text-[11px] text-slate-400">{formatDate(incident.reportedAt)}</span></div><p className="mt-3 text-sm leading-relaxed text-slate-200">{incident.metadata?.summary}</p><p className="mt-2 font-mono text-[10px] text-slate-400">Exam {incident.examId} · {incident.reportedBy}</p>{incident.statusNote && <p className="mt-2 text-xs text-slate-400">Latest update: {incident.statusNote}{incident.statusChangedBy ? ` · ${incident.statusChangedBy}` : ''}</p>}{incident.status !== 'resolved' && <div className="mt-3 flex gap-2"><button type="button" onClick={() => { setInspectorItem(incident); setInspectorType('incident'); setInspectorNote(''); setInspectorOpen(true); }} className="min-h-11 rounded-lg bg-[#FF7A36] px-3 py-2 text-xs font-bold text-white hover:bg-[#e66c2d] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]">Triage in Drawer →</button>{incident.status !== 'acknowledged' && <button onClick={() => void handleIncidentStatus(incident.id, 'acknowledged')} className="min-h-11 rounded-lg border border-[#FF7A36]/30 px-3 py-2 text-xs font-semibold text-[#FF7A36] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]">Acknowledge</button>}<button onClick={() => void handleIncidentStatus(incident.id, 'resolved')} className="min-h-11 rounded-lg bg-emerald-400 px-3 py-2 text-xs font-bold text-slate-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]">Resolve</button></div>}</article>) : <EmptyState title={`No ${incidentStatus} incidents`} detail="Change the status filter or record a new incident when an exam issue needs follow-up." />}</div>
              </div>}
              {activeTab === 'coverage' && opsData && <div className="space-y-5"><div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-6">{[['Topics in curriculum', opsData.totalTopics], ['No approved questions', opsData.zeroCoverage], ['Short question text', opsData.qualitySignals?.shortStems], ['Missing explanations', opsData.qualitySignals?.missingExplanations], ['Invalid option sets', opsData.qualitySignals?.invalidOptionSets], ['Multiple correct options', opsData.qualitySignals?.multipleCorrectOptionSets]].map(([label, value]) => <div key={String(label)} className="rounded-2xl border border-white/[0.07] bg-[#1F2937] p-5"><div className="text-xs text-slate-400">{label}</div><div className="mt-2 text-2xl font-semibold text-white">{Number(value || 0).toLocaleString()}</div></div>)}</div><div className="overflow-hidden rounded-2xl border border-white/[0.07] bg-[#1F2937]"><div className="border-b border-white/[0.06] px-5 py-4"><h3 className="text-sm font-semibold text-white">Topic coverage gaps</h3><p className="mt-1 text-xs text-slate-400">Topics with the fewest approved, active questions appear first. Zero means none; 1–4 is highlighted as low coverage.</p></div><div className="divide-y divide-white/[0.05]">{opsData.topics?.map((topic: any) => <div key={topic.topicId} className="flex items-center justify-between gap-4 px-5 py-3"><div className="min-w-0"><div className="truncate text-sm text-slate-200">{topic.topicName}</div><div className="mt-0.5 truncate text-[11px] text-slate-400">{topic.subjectName}</div></div><span className={`shrink-0 rounded-lg px-2.5 py-1.5 text-xs font-semibold ${topic.approvedQuestions === 0 ? 'bg-rose-300/10 text-rose-200' : topic.approvedQuestions < 5 ? 'bg-amber-300/10 text-amber-100' : 'bg-white/[0.04] text-slate-300'}`}>{topic.approvedQuestions} approved</span></div>)}{!opsData.topics?.length && <EmptyState title="No curriculum topics" detail="Topic coverage appears after the curriculum catalog is available." />}</div></div><p className="text-xs leading-relaxed text-slate-400">Quality signals count all approved active questions. Short stems, missing explanations, and option sets with fewer than two choices are reported for review; these checks do not automatically remove questions.</p></div>}
              {activeTab === 'coverage' && opsData && <PerformanceReviewSignals data={opsData.performanceReview} />}{activeTab === 'reports' && <><label className="block max-w-xs text-xs text-slate-400">Report status<select value={reportStatus} onChange={(event) => setReportStatus(event.target.value)} className="mt-1 h-10 w-full rounded-lg border border-white/[0.09] bg-[#1F2937] px-3 text-sm text-slate-200">{['open','in_review','resolved','dismissed'].map((status) => <option key={status} value={status}>{status.replace('_',' ')}</option>)}</select></label>{opsData && (opsData.reports?.length ? <div className="space-y-3">{opsData.reports.map((report: any) => <article key={report.id} className="rounded-2xl border border-white/[0.07] bg-[#1F2937] p-5"><div className="flex flex-wrap items-center justify-between gap-2"><div className="flex items-center gap-2"><span className="rounded-md bg-amber-300/10 px-2 py-1 text-[10px] font-bold uppercase text-amber-100">{report.category.replaceAll('_',' ')}</span><span className="text-xs text-slate-400">{report.subjectName} · {report.topicName}</span></div><span className="text-[11px] text-slate-400">{formatDate(report.createdAt)}</span></div><p className="mt-3 text-sm leading-relaxed text-slate-200">{report.description}</p><details className="mt-3"><summary className="cursor-pointer text-xs text-slate-400">Question context</summary><p className="mt-2 rounded-lg bg-black/20 p-3 text-xs leading-relaxed text-slate-300">{report.questionText}</p></details>{report.resolutionNote && <p className="mt-3 text-xs text-slate-400">Staff note: {report.resolutionNote}</p>}{['open','in_review'].includes(report.status) && <div className="mt-4 flex flex-wrap items-center gap-2"><button type="button" onClick={() => { setInspectorItem(report); setInspectorType('questionReport'); setInspectorNote(''); setInspectorOpen(true); }} className="min-h-11 rounded-xl bg-[#FF7A36] px-4 py-2 text-xs font-bold text-white hover:bg-[#e66c2d] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]">Moderate in Drawer →</button><button onClick={() => void handleResolveQuestionReport(report.id, 'resolved')} className="min-h-11 rounded-xl bg-emerald-400 px-3.5 py-2 text-xs font-bold text-slate-950 hover:bg-emerald-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]">Resolve</button><button onClick={() => void handleResolveQuestionReport(report.id, 'dismissed')} className="min-h-11 rounded-xl border border-white/[0.1] px-3.5 py-2 text-xs font-semibold text-slate-300 hover:bg-white/[0.05] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]">Dismiss</button></div>}</article>)}</div> : <div className="rounded-2xl border border-white/[0.07] bg-[#1F2937]"><EmptyState title={`No ${reportStatus.replace('_',' ')} reports`} detail="Learner-submitted content reports will appear here." /></div>)}</>}
              {activeTab === 'aiReports' && <><SectionIntro title="Tutor response reports" detail="Review learner-reported tutor output. Response text is stored with direct contact details redacted; learner identity and unrelated prompt context are not shown." /><SafetyTrendBanner data={opsData?.safetyTrend} />{opsData?.summary && <div className="grid gap-3 sm:grid-cols-3">{[['Open', opsData.summary.open, 'text-rose-200'], ['Unsafe reports', opsData.summary.unsafe, 'text-orange-200'], ['Incorrect reports', opsData.summary.incorrect, 'text-[#FF7A36]']].map(([label, value, tone]) => <div key={String(label)} className="rounded-xl border border-white/[0.07] bg-[#1F2937] p-4"><div className="text-[10px] font-bold uppercase tracking-wide text-slate-400">{label}</div><div className={`mt-1 text-2xl font-semibold ${tone}`}>{Number(value).toLocaleString()}</div><div className="mt-1 text-[10px] text-slate-400">All recorded reports · {formatDate(opsData.generatedAt)}</div></div>)}</div>}<label className="block max-w-xs text-xs text-slate-400">Report status<select value={reportStatus === 'in_review' ? 'open' : reportStatus} onChange={(event) => setReportStatus(event.target.value)} className="mt-1 h-10 w-full rounded-lg border border-white/[0.09] bg-[#1F2937] px-3 text-sm text-slate-200">{['open','resolved','dismissed'].map((status) => <option key={status} value={status}>{status.replace('_',' ')}</option>)}</select></label>{opsError && <div role="alert" className="rounded-xl border border-rose-300/20 bg-rose-300/[0.05] p-4 text-sm text-rose-100">{opsError}</div>}{opsData && (opsData.reports?.length ? <div className="space-y-3">{opsData.reports.map((report: any) => <article key={report.id} className="rounded-2xl border border-white/[0.07] bg-[#1F2937] p-5"><div className="flex flex-wrap items-start justify-between gap-3"><div className="flex flex-wrap items-center gap-2"><span className="rounded-md bg-rose-300/10 px-2 py-1 text-[10px] font-bold uppercase text-rose-100">{report.category}</span><span className="rounded-md bg-white/[0.05] px-2 py-1 text-[10px] font-bold uppercase text-slate-300">{report.status.replace('_',' ')}</span><span className="font-mono text-[10px] text-slate-400">Report {report.id.slice(0,8)}</span></div><span className="text-[11px] text-slate-400">{formatDate(report.createdAt)}</span></div><p className="mt-4 whitespace-pre-wrap rounded-xl bg-black/20 p-4 text-sm leading-relaxed text-slate-200">{report.responseText}</p>{report.questionId && <details className="mt-3"><summary className="cursor-pointer text-xs text-slate-400">Question context · {report.questionId}</summary><p className="mt-2 rounded-lg bg-black/20 p-3 text-xs leading-relaxed text-slate-300">{report.questionText || 'The source question is no longer available.'}</p></details>}{report.resolutionNote && <p className="mt-3 text-xs text-slate-400">Moderator note: {report.resolutionNote}</p>}{report.status === 'open' && <div className="mt-4 flex flex-wrap items-center gap-2"><button type="button" onClick={() => { setInspectorItem(report); setInspectorType('aiReport'); setInspectorNote(''); setInspectorOpen(true); }} className="min-h-11 rounded-xl bg-[#FF7A36] px-4 py-2 text-xs font-bold text-white hover:bg-[#e66c2d] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]">Inspect in Drawer →</button><button onClick={() => void handleReviewAiResponse(report.id, 'resolved')} className="min-h-11 rounded-xl bg-emerald-400 px-3.5 py-2 text-xs font-bold text-slate-950 hover:bg-emerald-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]">Resolve</button><button onClick={() => void handleReviewAiResponse(report.id, 'dismissed')} className="min-h-11 rounded-xl border border-white/[0.1] px-3.5 py-2 text-xs font-semibold text-slate-300 hover:bg-white/[0.05] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]">Dismiss</button></div>}</article>)}</div> : <div className="rounded-2xl border border-white/[0.07] bg-[#1F2937]"><EmptyState title={`No ${(reportStatus === 'in_review' ? 'open' : reportStatus).replace('_',' ')} tutor reports`} detail="Learner-reported response quality and safety issues will appear here." /></div>)}</>}
              {activeTab === 'battleReports' && <><SectionIntro title="Battle conduct reports" detail="Review reports from authenticated learners who participated in the duel. Participant identities are minimized to short references." /><label className="block max-w-xs text-xs text-slate-400">Report status<select value={battleReportStatus} onChange={(event) => setBattleReportStatus(event.target.value)} className="mt-1 h-10 w-full rounded-lg border border-white/[0.09] bg-[#1F2937] px-3 text-sm text-slate-200">{['open','in_review','resolved','dismissed','all'].map((status) => <option key={status} value={status}>{status.replace('_',' ')}</option>)}</select></label>{opsData?.available === false ? <p role="status" className="rounded-xl border border-amber-300/15 bg-amber-300/[0.04] p-4 text-sm text-amber-100">Battle report storage is not available. Apply the battle moderation migration.</p> : opsData && (opsData.reports?.length ? <div className="space-y-3">{opsData.reports.map((report: any) => <article key={report.id} className="rounded-2xl border border-white/[0.07] bg-[#1F2937] p-5"><div className="flex flex-wrap items-center justify-between gap-2"><div className="flex flex-wrap items-center gap-2"><span className="rounded-md bg-amber-300/10 px-2 py-1 text-[10px] font-bold uppercase text-amber-100">{report.category.replaceAll('_',' ')}</span><span className="rounded-md bg-white/[0.05] px-2 py-1 text-[10px] font-bold uppercase text-slate-300">{report.status.replace('_',' ')}</span><span className="font-mono text-[10px] text-slate-400">Battle {String(report.battleId).slice(0,8)} · {report.track}</span></div><span className="text-[11px] text-slate-400">{formatDate(report.createdAt)}</span></div><p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed text-slate-200">{report.details || 'No additional details provided.'}</p><p className="mt-2 font-mono text-[10px] text-slate-400">Reporter {report.reporterRef} · Reported player {report.reportedPlayerRef || 'deleted'}</p>{report.reviewNote && <p className="mt-3 text-xs text-slate-400">Staff note: {report.reviewNote} · {report.reviewedBy}</p>}{['open','in_review'].includes(report.status) && <div className="mt-4 flex flex-wrap items-center gap-2"><button type="button" onClick={() => { setInspectorItem(report); setInspectorType('battleReport'); setInspectorNote(''); setInspectorOpen(true); }} className="min-h-11 rounded-xl bg-[#FF7A36] px-4 py-2 text-xs font-bold text-white hover:bg-[#e66c2d] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]">Inspect in Drawer →</button>{report.status === 'open' && <button type="button" onClick={() => void handleReviewBattleReport(report.id,'in_review')} className="min-h-11 rounded-xl border border-[#FF7A36]/30 px-3 py-2 text-xs font-semibold text-[#FF7A36] hover:bg-[#FF7A36]/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]">Start review</button>}<button type="button" onClick={() => void handleReviewBattleReport(report.id,'resolved')} className="min-h-11 rounded-xl bg-emerald-400 px-3.5 py-2 text-xs font-bold text-slate-950 hover:bg-emerald-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]">Resolve</button><button type="button" onClick={() => void handleReviewBattleReport(report.id,'dismissed')} className="min-h-11 rounded-xl border border-white/[0.1] px-3.5 py-2 text-xs font-semibold text-slate-300 hover:bg-white/[0.05] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]">Dismiss</button></div>}</article>)}</div> : <div role="status" aria-live="polite" className="rounded-2xl border border-white/[0.07] bg-[#1F2937]"><EmptyState title={`No ${battleReportStatus.replace('_',' ')} battle reports`} detail="Reports from completed authenticated human duels will appear here." /></div>)}</>}
            </section>}
            {activeTab === 'ingestion' && (
              <DataIngestionTab onStartImport={() => setShowBulkImportModal(true)} lastImportNotice={lastImportNotice} />
            )}
            {activeTab === 'roles' && <RolesPermissionsTab currentRole={staffUser.role} />}
            {activeTab === 'notifications' && <NotificationStudio />}
          </main>
        </div>
      </div>

      {editingQuestion && <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/75 p-3 backdrop-blur-sm sm:p-6" role="dialog" aria-modal="true" aria-label="Revise question"><div className="relative my-4 w-full max-w-[1280px] rounded-2xl border border-white/[0.09] bg-[#111827] p-3 shadow-2xl sm:p-5"><button onClick={() => setEditingQuestion(null)} disabled={isSavingQuestion} className="min-h-11 absolute right-5 top-5 z-10 rounded-lg border border-white/[0.1] px-3 py-2 text-xs font-semibold text-slate-300 hover:bg-white/[0.06] disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]">Close</button><QuestionBuilderForm key={editingQuestion.id} initialDraft={editingQuestion} onSave={handleUpdateQuestion} isLoading={isSavingQuestion} /></div></div>}
      {questionHistory && <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 backdrop-blur-sm sm:p-6" role="dialog" aria-modal="true" aria-label="Question revision history"><div className="w-full max-w-4xl overflow-hidden rounded-2xl border border-white/[0.09] bg-[#1F2937] shadow-2xl"><div className="flex items-center justify-between border-b border-white/[0.07] px-5 py-4"><div><h2 className="text-base font-semibold text-white">Revision history</h2><p className="mt-1 text-xs text-slate-400">Question versions and review decisions</p></div><button onClick={() => setQuestionHistory(null)} className="min-h-11 rounded-lg border border-white/[0.1] px-3 py-2 text-xs font-semibold text-slate-300 hover:bg-white/[0.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]">Close</button></div><div className="max-h-[70vh] space-y-3 overflow-y-auto p-5">{historyLoading && <p className="text-sm text-slate-400">Loading history…</p>}{historyError && <p role="alert" className="text-sm text-rose-200">{historyError}</p>}{!historyLoading && !historyError && questionHistory.length === 0 && <p className="py-8 text-center text-sm text-slate-400">No revision history available for this question yet.</p>}{questionHistory.map((entry) => <article key={entry.id} className="rounded-xl border border-white/[0.07] bg-white/[0.02] p-4"><div className="flex flex-wrap justify-between gap-2"><span className="text-xs font-semibold text-[#FF7A36]">{entry.action.replace('question.','').replace('_',' ')}</span><span className="text-[11px] text-slate-400">{entry.actorEmail} · {formatDate(entry.createdAt)}</span></div>{entry.metadata?.notes && <p className="mt-2 text-xs text-amber-100">Reviewer note: {entry.metadata.notes}</p>}{entry.metadata?.before && <details className="mt-3"><summary className="cursor-pointer text-xs text-slate-400">View before and after versions</summary><div className="mt-3 grid gap-3 md:grid-cols-2"><RevisionSnapshot label="Before" value={entry.metadata.before} /><RevisionSnapshot label="After" value={entry.metadata.after} /></div></details>}</article>)}</div></div></div>}

      {rescheduleTarget && <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm" role="dialog" aria-modal="true" aria-label={publishingDraft ? 'Publish exam draft' : 'Reschedule exam'}><form onSubmit={handleRescheduleExam} className="w-full max-w-lg space-y-4 rounded-2xl border border-white/[0.09] bg-[#1F2937] p-6 shadow-2xl"><div><h2 className="text-base font-semibold text-white">{publishingDraft ? 'Publish exam draft' : 'Reschedule exam'}</h2><p className="mt-1 text-xs text-slate-400">{rescheduleTarget.title}. {publishingDraft ? 'Questions are revalidated before the exam becomes available.' : 'Only future exams with no submissions can be moved.'}</p></div><label className="block text-xs text-slate-400">New start time<input required type="datetime-local" value={rescheduleStart} onChange={(e) => setRescheduleStart(e.target.value)} className="mt-1 h-11 w-full rounded-lg border border-white/[0.09] bg-[#111827] px-3 text-sm text-slate-200" /></label><label className="block text-xs text-slate-400">New end time<input required type="datetime-local" value={rescheduleEnd} onChange={(e) => setRescheduleEnd(e.target.value)} className="mt-1 h-11 w-full rounded-lg border border-white/[0.09] bg-[#111827] px-3 text-sm text-slate-200" /></label>{examActionError && <p role="alert" className="text-xs text-rose-200">{examActionError}</p>}<div className="flex justify-end gap-2"><button type="button" onClick={() => { setRescheduleTarget(null); setPublishingDraft(false); }} disabled={rescheduleSaving} className="h-11 rounded-lg border border-white/[0.1] px-3 text-xs font-semibold text-slate-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]">Close</button><button disabled={rescheduleSaving} className="h-11 rounded-lg bg-[#FF7A36] px-4 text-xs font-bold text-white hover:bg-[#e66c2d] shadow-md shadow-[#FF7A36]/20 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]">{rescheduleSaving ? 'Saving…' : publishingDraft ? 'Publish exam' : 'Save schedule'}</button></div></form></div>}

      {omrExamTarget && (
        <OMRPrintModal
          exam={omrExamTarget}
          onClose={() => setOmrExamTarget(null)}
        />
      )}

      <AccessBar theme={theme} onToggleTheme={toggleTheme} />

      {showBulkImportModal && (
        <BulkImportModal
          curriculum={curriculum}
          targets={questionTargets}
          onClose={() => setShowBulkImportModal(false)}
          onSuccess={({ successful, failed }) => {
            if (failed === 0) {
              setShowBulkImportModal(false);
            }
            const msg = failed === 0
              ? `Imported ${successful} question${successful === 1 ? '' : 's'} and queued for review.`
              : `Imported ${successful} question${successful === 1 ? '' : 's'}; ${failed} failed. Review the modal progress before closing.`;
            setSaveNotice(msg);
            setLastImportNotice(msg);
            void loadQuestionPage();
          }}
        />
      )}

      {/* Slide-over Inspector Drawer */}
      <InspectorSheet
        isOpen={inspectorOpen}
        title={
          inspectorType === 'questionReview'
            ? (inspectorItem?.status === 'under_review' ? 'Question Review & Decision' : 'Question Details')
            : inspectorType === 'questionReport'
            ? 'Question Report Moderation'
            : inspectorType === 'aiReport'
            ? 'AI Tutor Report Moderation'
            : inspectorType === 'battleReport'
            ? 'Battle Conduct Report Moderation'
            : inspectorType === 'incident'
            ? 'Live Exam Incident Triage'
            : inspectorType === 'supportCase'
            ? 'Learner Support Case'
            : 'Inspector'
        }
        subtitle={
          inspectorItem?.id
            ? `Reference ID: ${String(inspectorItem.id).slice(0, 16)}`
            : inspectorItem?.examId
            ? `Exam: ${inspectorItem.examId}`
            : undefined
        }
        badge={
          inspectorType === 'questionReview'
            ? {
                label: inspectorItem?.status || 'under review',
                variant: inspectorItem?.status === 'approved' ? 'emerald' : inspectorItem?.status === 'rejected' ? 'rose' : 'amber',
              }
            : inspectorType === 'questionReport'
            ? { label: inspectorItem?.category || 'report', variant: 'rose' }
            : inspectorType === 'incident'
            ? { label: inspectorItem?.metadata?.severity || 'incident', variant: 'rose' }
            : undefined
        }
        onClose={() => {
          setInspectorOpen(false);
          setInspectorItem(null);
          setInspectorNote('');
        }}
        footerActions={
          inspectorType === 'questionReview' && (inspectorItem?.status === 'under_review' || inspectorItem?.reviewStatus === 'under_review') ? (
            <>
              <button
                type="button"
                disabled={inspectorSaving}
                onClick={() => {
                  if (!inspectorNote.trim()) {
                    setOpsError('A rejection reason note is required.');
                    return;
                  }
                  void decideQuestion(inspectorItem.id, 'rejected', inspectorNote.trim());
                  setInspectorOpen(false);
                  setInspectorItem(null);
                  setInspectorNote('');
                }}
                className="h-11 min-h-11 rounded-xl border border-rose-400/30 bg-rose-400/10 px-4 text-xs font-bold text-rose-300 hover:bg-rose-400/20 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]"
              >
                Reject Question
              </button>
              <button
                type="button"
                disabled={inspectorSaving}
                onClick={() => {
                  void decideQuestion(inspectorItem.id, 'approved', inspectorNote.trim() || undefined);
                  setInspectorOpen(false);
                  setInspectorItem(null);
                  setInspectorNote('');
                }}
                className="h-11 min-h-11 rounded-xl bg-emerald-400 px-5 text-xs font-bold text-slate-950 hover:bg-emerald-300 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]"
              >
                Approve & Publish
              </button>
            </>
          ) : inspectorType === 'questionReport' ? (
            <>
              <button
                type="button"
                onClick={() => void handleResolveQuestionReport(inspectorItem.id, 'dismissed', inspectorNote.trim() || 'Dismissed by moderator')}
                className="h-11 min-h-11 rounded-xl border border-slate-200 dark:border-white/[0.1] px-4 text-xs font-semibold text-slate-300 hover:bg-slate-100 dark:hover:bg-white/[0.05] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]"
              >
                Dismiss Report
              </button>
              <button
                type="button"
                onClick={() => void handleResolveQuestionReport(inspectorItem.id, 'resolved', inspectorNote.trim() || 'Resolved and corrected')}
                className="h-11 min-h-11 rounded-xl bg-emerald-400 px-4 text-xs font-bold text-slate-950 hover:bg-emerald-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]"
              >
                Mark Resolved
              </button>
            </>
          ) : inspectorType === 'aiReport' ? (
            <>
              <button
                type="button"
                onClick={() => void handleReviewAiResponse(inspectorItem.id, 'dismissed', inspectorNote.trim() || 'Dismissed')}
                className="h-11 min-h-11 rounded-xl border border-slate-200 dark:border-white/[0.1] px-4 text-xs font-semibold text-slate-300 hover:bg-slate-100 dark:hover:bg-white/[0.05] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]"
              >
                Dismiss
              </button>
              <button
                type="button"
                onClick={() => void handleReviewAiResponse(inspectorItem.id, 'resolved', inspectorNote.trim() || 'Resolved')}
                className="h-11 min-h-11 rounded-xl bg-emerald-400 px-4 text-xs font-bold text-slate-950 hover:bg-emerald-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]"
              >
                Resolve & Correct
              </button>
            </>
          ) : inspectorType === 'battleReport' ? (
            <>
              <button
                type="button"
                onClick={() => void handleReviewBattleReport(inspectorItem.id, 'dismissed', inspectorNote.trim() || 'Dismissed')}
                className="h-11 min-h-11 rounded-xl border border-slate-200 dark:border-white/[0.1] px-4 text-xs font-semibold text-slate-300 hover:bg-slate-100 dark:hover:bg-white/[0.05] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]"
              >
                Dismiss
              </button>
              <button
                type="button"
                onClick={() => void handleReviewBattleReport(inspectorItem.id, 'resolved', inspectorNote.trim() || 'Action taken')}
                className="h-11 min-h-11 rounded-xl bg-emerald-400 px-4 text-xs font-bold text-slate-950 hover:bg-emerald-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]"
              >
                Resolve Battle Report
              </button>
            </>
          ) : inspectorType === 'incident' ? (
            <>
              {inspectorItem?.status !== 'acknowledged' && (
                <button
                  type="button"
                  onClick={() => void handleIncidentStatus(inspectorItem.id, 'acknowledged', inspectorNote.trim() || 'Acknowledged by ops')}
                  className="h-11 min-h-11 rounded-xl border border-[#FF7A36]/30 bg-[#FF7A36]/10 px-4 text-xs font-bold text-[#FF7A36] hover:bg-[#FF7A36]/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]"
                >
                  Acknowledge Incident
                </button>
              )}
              <button
                type="button"
                onClick={() => void handleIncidentStatus(inspectorItem.id, 'resolved', inspectorNote.trim() || 'Resolved')}
                className="h-11 min-h-11 rounded-xl bg-emerald-400 px-4 text-xs font-bold text-slate-950 hover:bg-emerald-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]"
              >
                Mark Resolved
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => {
                setInspectorOpen(false);
                setInspectorItem(null);
                setInspectorNote('');
              }}
              className="h-11 min-h-11 rounded-xl border border-slate-200 dark:border-white/[0.1] px-4 text-xs font-semibold text-slate-300 hover:bg-slate-100 dark:hover:bg-white/[0.05] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]"
            >
              Close
            </button>
          )
        }
      >
        {inspectorItem && (
          <div className="space-y-4">
            {inspectorType === 'questionReview' && (
              <>
                <div className="flex flex-wrap gap-2 text-xs">
                  {inspectorItem.subjectName && (
                    <span className="rounded-md border border-slate-200 dark:border-white/[0.08] bg-slate-100 dark:bg-white/[0.04] px-2.5 py-1 text-slate-300 font-semibold">
                      {inspectorItem.subjectName}
                    </span>
                  )}
                  {inspectorItem.topicName && (
                    <span className="rounded-md border border-slate-200 dark:border-white/[0.08] bg-slate-100 dark:bg-white/[0.04] px-2.5 py-1 text-slate-300 font-semibold">
                      {inspectorItem.topicName}
                    </span>
                  )}
                  {inspectorItem.targetTrack && (
                    <span className="rounded-md border border-[#FF7A36]/30 bg-[#FF7A36]/10 px-2.5 py-1 text-[#FF7A36] font-semibold uppercase text-[10px]">
                      {inspectorItem.targetTrack}
                    </span>
                  )}
                  {inspectorItem.difficulty != null && (
                    <span className="rounded-md border border-slate-200 dark:border-white/[0.08] bg-slate-100 dark:bg-white/[0.04] px-2.5 py-1 font-mono text-slate-300">
                      Difficulty: {Number(inspectorItem.difficulty).toFixed(1)}
                    </span>
                  )}
                </div>

                <div className="rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-black/20 p-5 space-y-2">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Question Stem</div>
                  <KaTeXPreview content={inspectorItem.questionText} className="text-sm leading-relaxed text-slate-800 dark:text-slate-200" />
                </div>

                <div className="space-y-2">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Options</div>
                  {(inspectorItem.options || []).map((opt: any, idx: number) => {
                    const isCorrect = opt.id === inspectorItem.correctOption || opt.is_correct || opt.isCorrect;
                    return (
                      <div
                        key={opt.id || idx}
                        className={`flex items-start gap-3 rounded-xl border p-3 ${
                          isCorrect
                            ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                            : 'border-slate-200 dark:border-white/[0.08] bg-white dark:bg-black/20'
                        }`}
                      >
                        <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                          isCorrect ? 'bg-emerald-500 text-white' : 'bg-slate-200 dark:bg-white/[0.1] text-slate-300'
                        }`}>
                          {opt.id || String.fromCharCode(65 + idx)}
                        </span>
                        <div className="flex-1 text-xs text-slate-800 dark:text-slate-200">
                          <KaTeXPreview content={opt.text} />
                        </div>
                        {isCorrect && (
                          <span className="text-[10px] font-bold uppercase text-emerald-500">Correct Answer</span>
                        )}
                      </div>
                    );
                  })}
                </div>

                {inspectorItem.explanation && (
                  <div className="rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-black/20 p-4 space-y-1">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Explanation</div>
                    <KaTeXPreview content={inspectorItem.explanation} className="text-xs leading-relaxed text-slate-300" />
                  </div>
                )}

                {(inspectorItem.status === 'under_review' || inspectorItem.reviewStatus === 'under_review') && (
                  <div className="space-y-1.5 pt-2">
                    <label htmlFor="inspector-note-textarea" className="block text-xs font-semibold text-slate-300">
                      Reviewer Feedback / Rejection Reason (Required if Rejecting)
                    </label>
                    <textarea
                      id="inspector-note-textarea"
                      rows={3}
                      value={inspectorNote}
                      onChange={(e) => setInspectorNote(e.target.value)}
                      placeholder="Specify rationale for approval or required corrections..."
                      className="w-full rounded-xl border border-slate-300 dark:border-white/[0.09] bg-white dark:bg-[#111827] p-3 text-xs text-slate-800 dark:text-slate-200 outline-none focus:border-[#FF7A36]"
                    />
                  </div>
                )}
              </>
            )}

            {inspectorType === 'questionReport' && (
              <>
                <div className="rounded-xl border border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-black/20 p-4 space-y-2">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Learner Report Reason</div>
                  <p className="text-xs text-slate-800 dark:text-slate-200">{inspectorItem.description || 'No description provided'}</p>
                </div>
                {inspectorItem.questionText && (
                  <div className="rounded-xl border border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-black/20 p-4 space-y-2">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Question Content</div>
                    <KaTeXPreview content={inspectorItem.questionText} className="text-xs text-slate-800 dark:text-slate-200" />
                  </div>
                )}
                <div className="space-y-1.5">
                  <label htmlFor="report-resolution-note" className="block text-xs font-semibold text-slate-300">
                    Resolution Note
                  </label>
                  <textarea
                    id="report-resolution-note"
                    rows={3}
                    value={inspectorNote}
                    onChange={(e) => setInspectorNote(e.target.value)}
                    placeholder="Document resolution action taken..."
                    className="w-full rounded-xl border border-slate-300 dark:border-white/[0.09] bg-white dark:bg-[#111827] p-3 text-xs text-slate-800 dark:text-slate-200 outline-none focus:border-[#FF7A36]"
                  />
                </div>
              </>
            )}

            {inspectorType === 'aiReport' && (
              <>
                <div className="rounded-xl border border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-black/20 p-4 space-y-2">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Tutor Response Text</div>
                  <p className="whitespace-pre-wrap text-xs text-slate-800 dark:text-slate-200">{inspectorItem.responseText}</p>
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="ai-review-note" className="block text-xs font-semibold text-slate-300">
                    Moderator Note
                  </label>
                  <textarea
                    id="ai-review-note"
                    rows={3}
                    value={inspectorNote}
                    onChange={(e) => setInspectorNote(e.target.value)}
                    placeholder="Review notes..."
                    className="w-full rounded-xl border border-slate-300 dark:border-white/[0.09] bg-white dark:bg-[#111827] p-3 text-xs text-slate-800 dark:text-slate-200 outline-none focus:border-[#FF7A36]"
                  />
                </div>
              </>
            )}

            {inspectorType === 'battleReport' && (
              <>
                <div className="rounded-xl border border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-black/20 p-4 space-y-2">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Conduct Report Details</div>
                  <p className="text-xs text-slate-800 dark:text-slate-200">{inspectorItem.details || 'No additional details provided.'}</p>
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="battle-review-note" className="block text-xs font-semibold text-slate-300">
                    Staff Review Note
                  </label>
                  <textarea
                    id="battle-review-note"
                    rows={3}
                    value={inspectorNote}
                    onChange={(e) => setInspectorNote(e.target.value)}
                    placeholder="Enter investigation outcome..."
                    className="w-full rounded-xl border border-slate-300 dark:border-white/[0.09] bg-white dark:bg-[#111827] p-3 text-xs text-slate-800 dark:text-slate-200 outline-none focus:border-[#FF7A36]"
                  />
                </div>
              </>
            )}

            {inspectorType === 'incident' && (
              <>
                <div className="rounded-xl border border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-black/20 p-4 space-y-2">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Incident Summary</div>
                  <p className="text-xs text-slate-800 dark:text-slate-200">{inspectorItem.metadata?.summary}</p>
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="incident-status-note" className="block text-xs font-semibold text-slate-300">
                    Status Update Note
                  </label>
                  <textarea
                    id="incident-status-note"
                    rows={3}
                    value={inspectorNote}
                    onChange={(e) => setInspectorNote(e.target.value)}
                    placeholder="Add operational update note..."
                    className="w-full rounded-xl border border-slate-300 dark:border-white/[0.09] bg-white dark:bg-[#111827] p-3 text-xs text-slate-800 dark:text-slate-200 outline-none focus:border-[#FF7A36]"
                  />
                </div>
              </>
            )}
          </div>
        )}
      </InspectorSheet>
    </div>
  );

  async function decideQuestion(id: string, decision: 'approved' | 'rejected', notes?: string) {
    try {
      const currentItem = opsData?.questions?.find((q: any) => q.id === id);
      await AdminApiClient.reviewQuestion(id, decision, notes, currentItem?.version);
      setOpsData((current: any) => ({ ...current, questions: (current?.questions || []).filter((q: any) => q.id !== id) }));
    } catch (error) {
      setOpsError(error instanceof Error ? error.message : 'Unable to save review decision');
    }
  }
}

function ExamIntegrityIssueList({ data }: { data: any }) {
  const issues = Array.isArray(data?.issues) ? data.issues : [];
  if (issues.length === 0) return null;
  const issueLabels: Record<string, string> = {
    empty_exam: 'No linked questions',
    over_question_limit: 'Over 200 questions',
    non_ready_question_links: 'Questions fail readiness',
    missing_start_time: 'Missing start time',
    invalid_schedule_window: 'End time is not after start',
  };
  const total = Number(data?.issueCount || issues.length);

  return (
    <section className="mt-4 overflow-hidden rounded-xl border border-amber-300/[0.12] bg-black/10">
      <div className="border-b border-white/[0.06] px-4 py-3">
        <h4 className="text-xs font-semibold text-amber-100">Exams to review</h4>
        <p className="mt-1 text-[11px] text-slate-400">
          Showing {issues.length} of {total} flagged exams (up to 250). This list is read-only; review source records before changing question links.
        </p>
      </div>
      <div className="divide-y divide-white/[0.05]">
        {issues.map((issue: any) => {
          const reasons = Array.isArray(issue.reasons) ? issue.reasons : [];
          const questionIds = Array.isArray(issue.nonReadyQuestionIds) ? issue.nonReadyQuestionIds : [];
          return (
            <article key={issue.examId} className="space-y-3 px-4 py-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <h5 className="text-sm font-medium text-slate-100">{issue.title || 'Untitled exam'}</h5>
                  <p className="mt-1 break-all font-mono text-[10px] text-slate-400">{issue.examId} · {issue.track}</p>
                </div>
                <div className="text-right text-[10px] text-slate-400">
                  <div>{Number(issue.questionCount || 0)} linked questions</div>
                  <div>{Number(issue.nonReadyQuestionLinks || 0)} non-ready links</div>
                </div>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {reasons.map((reason: string) => (
                  <span key={reason} className="rounded-md bg-amber-300/[0.08] px-2 py-1 text-[10px] font-medium text-amber-100">
                    {issueLabels[reason] || reason.replaceAll('_', ' ')}
                  </span>
                ))}
                <span className="rounded-md bg-white/[0.04] px-2 py-1 text-[10px] text-slate-400">
                  Starts {issue.startsAt ? formatDate(issue.startsAt) : 'not scheduled'}
                  {issue.endsAt ? ` · ends ${formatDate(issue.endsAt)}` : ''}
                </span>
              </div>
              {questionIds.length > 0 && (
                <details>
                  <summary className="cursor-pointer text-[11px] text-slate-400">Affected question IDs ({questionIds.length})</summary>
                  <p className="mt-2 break-all rounded-lg bg-black/20 p-3 font-mono text-[10px] leading-relaxed text-slate-400">
                    {questionIds.join(' · ')}
                  </p>
                </details>
              )}
            </article>
          );
        })}
      </div>
    </section>
  );
}

function SafetyTrendBanner({ data }: { data: any }) {
  if (!data) return null;
  const alertTriggered = data.alertTriggered === true;
  const currentReports = Number(data.currentUnsafeReports || 0);
  const currentReporters = Number(data.currentDistinctReporters || 0);
  const previousReports = Number(data.previousUnsafeReports || 0);
  const previousReporters = Number(data.previousDistinctReporters || 0);
  const reviewOutcomes = [
    ['Open', data.currentOpen],
    ['In review', data.currentInReview],
    ['Resolved', data.currentResolved],
    ['Dismissed', data.currentDismissed],
  ].map(([label, value]) => `${Number(value || 0)} ${label.toLowerCase()}`).join(' · ');

  return (
    <section
      role={alertTriggered ? 'alert' : 'status'}
      aria-live="polite"
      className={`rounded-xl border p-4 ${alertTriggered ? 'border-rose-300/20 bg-rose-300/[0.06]' : 'border-white/[0.07] bg-[#1F2937]'}`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className={`text-sm font-semibold ${alertTriggered ? 'text-rose-100' : 'text-slate-200'}`}>
            {alertTriggered ? 'Unsafe report volume needs review' : 'No unsafe report volume threshold reached'}
          </h3>
          <p className="mt-1 max-w-3xl text-xs leading-relaxed text-slate-400">
            A signal appears at {Number(data.thresholdReports || 3)} or more unsafe-category reports from {Number(data.thresholdReporters || 2)} or more learners in a rolling {Number(data.windowHours || 24)}-hour window. Counts include reports regardless of later review outcome; learner reports are flags, not verified unsafe responses.
          </p>
        </div>
        <div className="flex gap-4 text-right text-xs">
          <div><div className="font-semibold text-slate-200">{currentReports} · {currentReporters}</div><div className="text-[10px] text-slate-400">reports · learners, latest 24h</div></div>
          <div><div className="font-semibold text-slate-300">{previousReports} · {previousReporters}</div><div className="text-[10px] text-slate-400">reports · learners, prior 24h</div></div>
        </div>
      </div>
      <p className="mt-3 border-t border-white/[0.06] pt-3 text-xs text-slate-400">
        Current status of unsafe reports received in the latest 24h: <span className="font-medium text-slate-200">{reviewOutcomes}</span>
      </p>
      <p className="mt-2 text-[10px] text-slate-400">This monitor reflects learner-submitted reports only. It does not scan tutor output or establish that a response violated policy.</p>
    </section>
  );
}

function PerformanceReviewSignals({ data }: { data: any }) {
  const flags = Array.isArray(data?.flags) ? data.flags : [];
  return (
    <section className="overflow-hidden rounded-2xl border border-white/[0.07] bg-[#1F2937]">
      <div className="border-b border-white/[0.06] px-5 py-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-white">Low-accuracy review signals</h3>
          <span className="text-[11px] text-slate-400">{data?.generatedAt ? `Updated ${formatDate(data.generatedAt)}` : 'Not available'}</span>
        </div>
        <p className="mt-1 text-xs leading-relaxed text-slate-400">
          Approved active questions from the last {Number(data?.windowDays || 90)} days. A signal needs at least {Number(data?.minAnsweredAttempts || 20)} answered attempts from {Number(data?.minLearners || 10)} learners and accuracy at or below {Number(data?.accuracyThresholdPercent || 40)}%. These are review prompts; question difficulty can explain low accuracy.
        </p>
      </div>
      {!data?.available ? (
        <p role="status" className="p-5 text-sm text-amber-100">Question outcome snapshots are unavailable. Apply the exam question outcomes migration and collect enough verified submissions.</p>
      ) : flags.length === 0 ? (
        <div className="p-5"><EmptyState title="No questions met the review threshold" detail="This does not imply that every question is error-free; only questions with enough answered attempts and learners are considered." /></div>
      ) : (
        <div className="divide-y divide-white/[0.05]">
          {flags.map((flag: any) => (
            <article key={flag.questionId} className="flex flex-wrap items-center justify-between gap-4 px-5 py-4">
              <div className="min-w-0">
                <div className="text-sm font-medium text-slate-200">{flag.subjectName || 'Uncategorized question'}</div>
                <div className="mt-1 font-mono text-[10px] text-slate-400">Question {String(flag.questionId).slice(0, 8)}</div>
              </div>
              <div className="flex items-center gap-4 text-right">
                <div><div className="text-sm font-semibold text-rose-200">{Number(flag.accuracyPercent).toFixed(1)}%</div><div className="text-[10px] text-slate-400">accuracy</div></div>
                <div><div className="text-sm font-semibold text-slate-200">{Number(flag.answeredAttempts).toLocaleString()}</div><div className="text-[10px] text-slate-400">answers</div></div>
                <div><div className="text-sm font-semibold text-slate-200">{Number(flag.learnerCount).toLocaleString()}</div><div className="text-[10px] text-slate-400">learners</div></div>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}

function SectionIntro({ title, detail }: { title: string; detail: string }) {
  return <div><h2 className="text-lg font-semibold tracking-tight text-white">{title}</h2><p className="mt-1 text-sm text-slate-400">{detail}</p></div>;
}

function RevisionSnapshot({ label, value }: { label: string; value: any }) {
  const options = Array.isArray(value.options) ? value.options : [];
  return <div className="rounded-lg bg-black/20 p-3"><div className="mb-2 text-[10px] font-bold uppercase text-slate-400">{label} · {value.reviewStatus || 'under review'}</div><p className="whitespace-pre-wrap text-xs leading-relaxed text-slate-200">{value.questionText}</p><div className="mt-3 space-y-1">{options.map((option: any, index: number) => <div key={option.id || option.key_original || index} className={`text-[11px] ${option.is_correct ? 'text-emerald-200' : 'text-slate-400'}`}>{option.key_original || String.fromCharCode(65 + index)}. {option.text}{option.is_correct ? ' · correct' : ''}</div>)}</div><p className="mt-3 whitespace-pre-wrap text-[11px] leading-relaxed text-slate-400">{value.explanation}</p><p className="mt-2 text-[10px] text-slate-400">Difficulty {value.difficulty} · topic {value.topicId}</p></div>;
}

function Metric({ label, value }: { label: string; value: string }) {
  return <div><div className="text-[10px] font-bold uppercase tracking-[0.13em] text-slate-400">{label}</div><div className="mt-1.5 text-sm font-semibold text-slate-200">{value}</div></div>;
}

function EmptyState({ title, detail, action }: { title: string; detail: string; action?: ReactNode }) {
  return <div className="px-6 py-12 text-center"><div className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl border border-white/[0.08] bg-white/[0.025] text-slate-400"><Icon name="book" className="h-5 w-5" /></div><h3 className="mt-4 text-sm font-semibold text-slate-200">{title}</h3><p className="mx-auto mt-1 max-w-sm text-xs leading-relaxed text-slate-400">{detail}</p>{action}</div>;
}
