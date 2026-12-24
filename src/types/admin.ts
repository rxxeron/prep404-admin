export type StaffRole =
  | 'super_admin'
  | 'admin'
  | 'content_lead'
  | 'question_setter'
  | 'reviewer'
  | 'support'
  | 'finance'
  | 'analyst'
  // Legacy aliases retained for backward-compatible type checks
  | 'setter'
  | 'moderator'
  | 'scheduler';

export interface BillingReviewItem {
  id: string;
  userId: string;
  planCode: string;
  provider: string;
  wallet: string | null;
  providerTxnId: string | null;
  amountBdt: number;
  payerPhone: string | null;
  reviewReason: string | null;
  createdAt: string;
  expiresAt: string | null;
  smsAmountBdt: number | null;
  smsChainOk: boolean | null;
  smsSender: string | null;
  smsReceivedAt: string | null;
  smsSenderMatches: boolean;
  decisionId: string | null;
  decisionAction: 'approve' | 'reject' | 'link_sms' | null;
  decisionSmsId: string | null;
  decisionNote: string | null;
  decisionProposedBy: string | null;
  decisionProposedAt: string | null;
}

export type StaffModulePermission =
  | 'questions'
  | 'blueprints'
  | 'exams'
  | 'stats'
  | 'classrooms'
  | 'learners'
  | 'support'
  | 'billing'
  | 'audit'
  | 'staff_admin';

export type Portal = 'admin' | 'staff' | 'mentor';

export type PortalAccess = Partial<Record<Portal, string[]>>;

export type PortalAccessChoice = 'full' | PortalAccess;

export interface StaffUser {
  userId: string;
  email: string;
  name: string;
  role: StaffRole;
  permissions?: StaffModulePermission[] | null;
  effectivePermissions?: StaffModulePermission[];
  access?: PortalAccess | null;
  /** Set when the access could not be read, so no section is shown. */
  accessUnchecked?: boolean;
  token?: string;
}

export interface ProfileDetails {
  displayName: string | null;
  email: string | null;
  phone: string | null;
  whatsapp: string | null;
  avatarUrl: string | null;
  university: string | null;
  subjects: string[];
  dateOfBirth: string | null;
  studentId: string | null;
  address: string | null;
  /** Fields still empty. */
  missing: string[];
}

export interface StaffDirectoryEntry {
  id: string;
  email: string;
  username: string;
  fullName: string;
  avatarUrl?: string | null;
  university?: string | null;
  subjects?: string[];
  role: StaffRole;
  isActive: boolean;
  permissions?: StaffModulePermission[] | null;
  effectivePermissions?: StaffModulePermission[];
  access?: PortalAccess | null;
  invitedAt?: string | null;
  acceptedAt?: string | null;
  lastActionAt?: string | null;
  createdAt: string;
}

export interface QuestionOption {
  id: string;
  text: string;
  isCorrect?: boolean;
}

export interface CurriculumTopic {
  id: string;
  slug: string;
  name: string;
  chapterId?: string;
  chapterName?: string;
  paper?: number | null;
}

export interface CurriculumSubject {
  id: string;
  slug: string;
  name: string;
  topics: CurriculumTopic[];
}

export interface QuestionDraft {
  id?: string;
  subjectId: string;
  subjectName?: string;
  topicId: string;
  topicName?: string;
  questionText: string;
  hasMath: boolean;
  options: QuestionOption[];
  correctOption: string;
  explanation: string;
  hints: string[];
  difficulty: number;
  passageId?: string | null;
  sources?: Array<{ institutionCode: string; unitCode?: string | null; examYear?: number | null; bookRef?: string | null }>;
  targetUniversityId?: string | null;
  targetUniversityName?: string | null;
  targetTrack?: 'engineering' | 'humanities' | 'business' | 'sciences' | 'pharmacy' | 'architecture' | 'law' | null;
  language?: 'bangla' | 'english' | 'mixed';
  optionCount?: number;
  correctOptionCount?: number;
  isExamReady?: boolean;
  setterName: string;
  status?: 'draft' | 'under_review' | 'approved' | 'rejected';
  examAppearances?: QuestionExamAppearance[];
  createdAt?: string;
  /** The last note a reviewer or a clean-up left on it. */
  reviewNotes?: string;
}

export interface QuestionExamAppearance {
  examId: string;
  examTitle: string;
  track?: string;
  status: 'draft' | 'scheduled' | 'live' | 'ended';
  startsAt?: string | null;
  endsAt?: string | null;
  isUpcoming: boolean;
}

export interface QuestionTargetOption { id: string; name: string; code: string }

export interface QuestionBankPage {
  questions: QuestionDraft[];
  total: number;
  truncated?: boolean;
}

export interface DeployedExamMetadata {
  id: string;
  slug: string;
  title: string;
  track: string;
  durationMinutes: number;
  totalMarks: number;
  negativeMark: number;
  questionCount: number;
  totalSubmissions?: number;
  shareableUrl: string;
  startsAt: string;
  endsAt?: string | null;
  status?: 'draft' | 'scheduled' | 'live' | 'completed' | 'cancelled';
  isActive?: boolean;
  isDraft?: boolean;
  targetUniversityId?: string | null;
  deployedAt: string;
}

export interface TelemetryData {
  slug: string;
  totalSubmissions: number;
  totalMarks: number;
  summary?: {
    totalSubmissions: number;
    averageScore: number | null;
    medianScore: number | null;
    lowestScore: number | null;
    highestScore: number | null;
    averageTimeSeconds: number | null;
    scoreDistribution: Array<{ label: string; count: number }>;
  };
  sessions?: { available: boolean; starts: number; completions: number; failures: number; completionRate: number | null };
  leaderboard: Array<{
    rank: number;
    candidateName: string;
    score: number;
    timeTaken?: number;
  }>;
  generatedAt: string;
}

export interface AdminOverviewStats {
  totalQuestions: number;
  deployableQuestionCount?: number;
  activeExamsCount: number;
  totalSubmissions: number | null;
  subjectCounts: Record<string, number>;
  recentExams: Array<{
    slug: string;
    title: string;
    deployedAt: string;
    shareableUrl: string;
  }>;
}

export interface NotificationHistoryItem {
  title: string;
  body: string;
  imageUrl?: string;
  eventType: string;
  actionType: string;
  targetRoute?: string;
  recipientCount: number;
  readCount: number;
  createdAt: string;
}

export interface NotificationTelemetryCount {
  event: string;
  count: number;
}

export interface ActiveDeviceCount {
  platform: string;
  count: number;
}

export interface NotificationHistoryResponse {
  success: boolean;
  history: NotificationHistoryItem[];
  telemetry: NotificationTelemetryCount[];
  activeDevices: ActiveDeviceCount[];
}

export interface BroadcastNotificationPayload {
  audience: 'all' | 'university' | 'user';
  universityCode?: string;
  userId?: string;
  title: string;
  body: string;
  imageUrl?: string;
  eventType?: string;
  actionType?: 'app_open' | 'deep_link' | 'web_link';
  targetRoute?: string;
  externalUrl?: string;
}

export interface BillingTransactionItem {
  id: string;
  invoiceNumber: string;
  userId: string;
  userName?: string | null;
  userEmail?: string | null;
  userPhone?: string | null;
  planSlug: string;
  planName?: string | null;
  amountBdt: number;
  paymentMethod: string;
  payerAccount?: string | null;
  providerTrxId?: string | null;
  status: 'pending' | 'verified' | 'failed' | 'refunded';
  reviewedByEmail?: string | null;
  reviewedAt?: string | null;
  reviewNote?: string | null;
  createdAt: string;
  /** Result of matching the learner's TrxID against forwarded wallet SMS. */
  smsMatch?: 'matched' | 'found' | 'amount_short' | 'suspicious' | 'duplicate' | 'none';
  smsId?: string | null;
}

export interface SmsCandidate {
  id: string;
  wallet: 'bKash' | 'Nagad';
  trxId: string;
  amountBdt: number;
  senderNumber?: string | null;
  balanceChainOk?: boolean | null;
  receivedAt: string;
  rawText: string;
  trxDistance: number;
  amountOk: boolean;
  senderOk: boolean;
  score: number;
}

export interface MentorRequestItem {
  id: string;
  subject: string;
  status: 'open' | 'claimed' | 'answered' | 'closed';
  questionId?: string | null;
  questionText?: string | null;
  questionSubject?: string | null;
  language: 'bn' | 'en';
  context: { myAttempt?: string | null; hintsSeen?: number };
  learnerName: string;
  mentorName?: string | null;
  claimedByEmail?: string | null;
  rating?: number | null;
  messageCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface MentorMessage {
  id: string;
  authorType: 'learner' | 'mentor';
  authorName: string;
  body: string;
  createdAt: string;
}

export interface MentorStats {
  open: number;
  claimed: number;
  answered: number;
  avgRating: number | null;
  medianHoursToAnswer: number | null;
}

export interface BillingSummary {
  pendingCount: number;
  verifiedCount: number;
  rejectedCount: number;
  verifiedRevenueBdt: number;
}

export interface BillingSettings {
  checkoutMode: 'manual_trxid' | 'sandbox' | 'live_gateway';
  bkashNumber: string;
  bkashAccountType: string;
  nagadNumber: string;
  nagadAccountType: string;
  instructions: string;
}

// ---------- private-university question sets ----------
export type QuestionSourceKind = 'past_paper' | 'model_test' | 'book' | 'original';
export type PassageKind = 'cloze' | 'reading' | 'word_box' | 'data_table' | 'figure';

export interface QuestionSetSummary {
  code: string;
  title: string;
  institutionCode: string;
  sourceKind: QuestionSourceKind;
  examYear: number | null;
  session: 'spring' | 'summer' | 'fall' | null;
  edition: string | null;
  blueprintCode: string | null;
  status: 'draft' | 'ready' | 'retired';
  questionCount: number;
  approvedCount: number;
}

export interface QuestionSetInput {
  title: string;
  institutionCode: string;
  sourceKind: QuestionSourceKind;
  examYear?: number | null;
  session?: 'spring' | 'summer' | 'fall' | null;
  edition?: string | null;
  blueprintCode?: string | null;
  status: 'draft' | 'ready' | 'retired';
  sections: Array<{ code: string; title: string; subjectCode?: string | null; questionIds: string[] }>;
}
