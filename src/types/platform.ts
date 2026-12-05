import type { Timestamp } from 'firebase/firestore';

export const BOOTSTRAP_ADMIN_EMAIL = 'prajwal.gkvk@gmail.com';

export const LIMITS = {
  siteTitleMin: 2,
  siteTitleMax: 60,
  heroHeadlineMin: 5,
  heroHeadlineMax: 160,
  heroSubtitleMin: 10,
  heroSubtitleMax: 400,
  announcementMax: 240,
  planNameMin: 2,
  planNameMax: 80,
  planDescMin: 5,
  planDescMax: 260,
  examNameMin: 2,
  examNameMax: 100,
  examCodeMin: 2,
  examCodeMax: 24,
  examDescMin: 5,
  examDescMax: 360,
  subjectNameMin: 2,
  subjectNameMax: 100,
  testTitleMin: 3,
  testTitleMax: 140,
  testDescMin: 5,
  testDescMax: 400,
  topicMin: 2,
  topicMax: 80,
  promptMin: 5,
  promptMax: 900,
  optionMin: 1,
  optionMax: 300,
  explanationMin: 5,
  explanationMax: 900,
} as const;

export type TestType = 'full' | 'sectional' | 'subject';
export type ExamMode = 'timed' | 'practice';
export type PaymentProvider = 'razorpay' | 'demo' | 'admin_grant';

export interface SiteSettings {
  siteTitle: string;
  heroHeadline: string;
  heroSubtitle: string;
  announcementText: string;
  showAnnouncement: boolean;
  freeTrialLimit: number;
  maintenanceMode: boolean;
  updatedAt?: Timestamp;
}

export interface PassPlan {
  id: string;
  name: string;
  description: string;
  priceInr: number;
  durationDays: number;
  isActive: boolean;
  isPopular: boolean;
  sortOrder: number;
  highlights: string[];
  updatedAt?: Timestamp;
}

export interface Exam {
  id: string;
  name: string;
  shortCode: string;
  description: string;
  badgeText: string;
  coverKey: string;
  isActive: boolean;
  sortOrder: number;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface Subject {
  id: string;
  examId: string; // examId or 'global'
  name: string;
  description: string;
  sortOrder: number;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface MockTest {
  id: string;
  examId: string;
  subjectId: string; // '' for full-length
  title: string;
  description: string;
  testType: TestType;
  sectionLabel: string;
  durationMinutes: number;
  positiveMarks: number;
  negativeMarks: number;
  questionCount: number;
  isFreeSample: boolean;
  isPublished: boolean;
  benchmarkAvgScore: number;
  benchmarkTopperScore: number;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface TestQuestion {
  id: string;
  testId: string;
  examId: string;
  subjectId: string;
  topic: string;
  prompt: string;
  options: [string, string, string, string];
  correctIndex: number;
  explanation: string;
  orderIndex: number;
  isFreeSample: boolean;
  isPublished: boolean;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface SanitizedQuestion {
  id: string;
  topic: string;
  prompt: string;
  options: [string, string, string, string];
}

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  photoUrl: string;
  activePassPlanId: string;
  activePassName: string;
  validUntil: Timestamp | null;
  lastPassId: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface PassPurchase {
  id: string;
  userId: string;
  userEmail: string;
  planId: string;
  planName: string;
  amountInr: number;
  durationDays: number;
  paymentProvider: PaymentProvider;
  razorpayOrderId: string;
  razorpayPaymentId: string;
  status: 'active';
  purchasedAt?: Timestamp;
  validUntil?: Timestamp;
}

export interface TestAttempt {
  id: string;
  userId: string;
  testId: string;
  examId: string;
  testTitle: string;
  examName: string;
  mode: ExamMode;
  score: number;
  maxScore: number;
  correctCount: number;
  incorrectCount: number;
  skippedCount: number;
  accuracyPct: number;
  percentile: number;
  durationSeconds: number;
  status: 'completed';
  completedAt?: Timestamp;
}

export interface TopicMetric {
  topic: string;
  total: number;
  correct: number;
  incorrect: number;
  skipped: number;
  accuracyPct: number;
}

export interface WeakAreaItem {
  topic: string;
  accuracyPct: number;
  correct: number;
  total: number;
  advice: string;
}

export interface GradedSolution {
  id: string;
  topic: string;
  prompt: string;
  options: [string, string, string, string];
  selectedOption: number | null;
  correctIndex: number;
  explanation: string;
  outcome: 'correct' | 'incorrect' | 'skipped';
}

export interface GradedResult {
  score: number;
  maxScore: number;
  positiveMarks: number;
  negativeMarks: number;
  correctCount: number;
  incorrectCount: number;
  skippedCount: number;
  accuracyPct: number;
  durationSeconds: number;
  rank: number;
  totalCandidates: number;
  percentile: number;
  averageScore: number;
  topperScore: number;
  usesLiveBenchmarks: boolean;
  topicPerformance: TopicMetric[];
  weakAreas: WeakAreaItem[];
  solutions: GradedSolution[];
}

export type AppRoute =
  | { view: 'home' }
  | { view: 'exam'; examId: string }
  | { view: 'passes' }
  | { view: 'history' }
  | { view: 'admin' }
  | { view: 'runner'; testId: string; mode: ExamMode }
  | { view: 'analysis'; testId: string };

export function hasActivePass(profile: UserProfile | null): boolean {
  if (!profile || !profile.validUntil) return false;
  return profile.validUntil.toMillis() > Date.now();
}

export function getDaysRemaining(profile: UserProfile | null): number {
  if (!profile || !profile.validUntil) return 0;
  const diff = profile.validUntil.toMillis() - Date.now();
  if (diff <= 0) return 0;
  return Math.ceil(diff / (24 * 60 * 60 * 1000));
}

export function formatDateShort(ts: Timestamp | null | undefined): string {
  if (!ts || typeof ts.toDate !== 'function') return '—';
  return ts.toDate().toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}
