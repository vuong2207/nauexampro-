export type UserRole = 'ADMIN' | 'TEACHER' | 'STUDENT';

export type QuestionType = 'SINGLE_CHOICE' | 'MULTI_CHOICE' | 'TRUE_FALSE' | 'ESSAY';

export type ExamType = 'MCQ' | 'ESSAY' | 'MIXED';

export type AttemptStatus = 'IN_PROGRESS' | 'SUBMITTED' | 'GRADED' | 'PUBLISHED';

export type CalendarEventType = 'CLASS' | 'EXAM' | 'REVIEW' | 'EVENT';

export type ViolationType =
  | 'TAB_SWITCH'
  | 'WINDOW_BLUR'
  | 'COPY_PASTE'
  | 'CONTEXT_MENU'
  | 'EXIT_FULLSCREEN'
  | 'DEVTOOLS_SHORTCUT';

export interface UserDTO {
  id: number;
  name: string;
  email: string;
  role: UserRole;
  studentCode: string | null;
  department: string | null;
  phone: string | null;
  bio: string | null;
  isLocked: boolean;
  createdAt: string;
}

export interface ClassItem {
  id: number;
  code: string;
  name: string;
  description: string;
  color: string;
  semester: string;
  teacherId: number;
  teacherName: string;
  studentCount: number;
  isEnrolled?: boolean;
  createdAt: string;
}

export interface QuestionOption {
  id: string;
  text: string;
}

export interface QuestionDTO {
  id: number;
  examId: number;
  orderIndex: number;
  type: QuestionType;
  prompt: string;
  options: QuestionOption[];
  correctAnswer?: string | string[];
  points: number;
  explanation?: string;
}

export interface ExamSummary {
  id: number;
  title: string;
  description: string;
  classId: number;
  className: string;
  classColor: string;
  teacherId: number;
  teacherName: string;
  examType: ExamType;
  durationMinutes: number;
  passScore: number;
  maxAttempts: number;
  shuffleQuestions: boolean;
  shuffleOptions: boolean;
  maxViolations: number;
  isPublished: boolean;
  questionCount: number;
  totalPoints: number;
  myAttemptsCount: number;
  myBestScore10: number | null;
  createdAt: string;
}

export interface AttemptAnswerDTO {
  questionId: number;
  answer: string | string[];
  isFlagged: boolean;
  autoPoints: number;
  manualPoints: number | null;
  finalPoints: number;
  teacherComment: string;
}

export interface ViolationItem {
  id: number;
  attemptId: number;
  type: ViolationType;
  detail: string;
  createdAt: string;
}

export interface AttemptDTO {
  id: number;
  examId: number;
  examTitle: string;
  examDescription?: string;
  examType: ExamType;
  classCode?: string;
  className: string;
  semester?: string;
  teacherName?: string;
  studentId: number;
  studentName: string;
  studentEmail: string;
  studentCode: string | null;
  studentDepartment?: string | null;
  studentPhone?: string | null;
  status: AttemptStatus;
  startedAt: string;
  submittedAt: string | null;
  durationSeconds: number;
  durationLimitMinutes: number;
  autoScore: number;
  manualScore: number;
  totalScore: number;
  maxScore: number;
  score10: number;
  passScore: number;
  passed: boolean;
  violationCount: number;
  maxViolations: number;
  autoSubmittedByViolation: boolean;
  teacherSummaryFeedback: string;
  questions?: QuestionDTO[];
  answers?: AttemptAnswerDTO[];
  violations?: ViolationItem[];
}

export interface AssignmentItem {
  id: number;
  title: string;
  description: string;
  classId: number;
  className: string;
  classColor: string;
  teacherId: number;
  teacherName: string;
  dueAt: string;
  maxScore: number;
  createdAt: string;
  submissionCount?: number;
  mySubmission?: AssignmentSubmissionItem | null;
}

export interface AssignmentSubmissionItem {
  id: number;
  assignmentId: number;
  studentId: number;
  studentName: string;
  studentCode: string | null;
  content: string;
  attachmentName: string;
  submittedAt: string;
  score: number | null;
  feedback: string;
  gradedAt: string | null;
}

export interface CalendarEventItem {
  id: number;
  title: string;
  description: string;
  eventType: CalendarEventType;
  classId: number | null;
  className: string | null;
  classColor: string | null;
  startAt: string;
  endAt: string;
  location: string;
  createdBy: number;
}

export interface StudyGroupItem {
  id: number;
  name: string;
  description: string;
  classId: number | null;
  className: string | null;
  isPrivate: boolean;
  joinCode: string;
  createdBy: number;
  creatorName: string;
  memberCount: number;
  isMember: boolean;
  createdAt: string;
}

export interface StudyMessageItem {
  id: number;
  groupId: number;
  userId: number;
  userName: string;
  userRole: UserRole;
  content: string;
  createdAt: string;
}

export interface NotificationItem {
  id: number;
  userId: number;
  title: string;
  message: string;
  linkTab: string;
  isRead: boolean;
  createdAt: string;
}

export interface SystemSettingsDTO {
  siteName: string;
  defaultMaxViolations: number;
  defaultPassScore: number;
  allowSelfRegistration: boolean;
  requireFullscreenExam: boolean;
}

export interface AuditLogItem {
  id: number;
  actorId: number | null;
  actorEmail: string;
  action: string;
  targetType: string;
  targetId: string;
  details: string;
  createdAt: string;
}

export interface ExamBreakdownItem {
  examId: number;
  title: string;
  classCode: string;
  className: string;
  teacherName: string;
  examType: ExamType;
  attemptsCount: number;
  avgScore10: number;
  passRate: number;
  violationCount: number;
}

export interface AnalyticsOverview {
  totalExams: number;
  totalAttempts: number;
  passedCount: number;
  averageScore10: number;
  passRate: number;
  pendingGradingCount: number;
  totalViolations: number;
  activeClasses: number;
  scoreDistribution: { label: string; count: number }[];
  trendSeries: { label: string; avgScore: number; attempts: number }[];
  topStudents: {
    studentId: number;
    name: string;
    studentCode: string | null;
    avgScore10: number;
    attemptsCount: number;
  }[];
  violationBreakdown: { type: ViolationType; label: string; count: number }[];
  examBreakdown: ExamBreakdownItem[];
}
