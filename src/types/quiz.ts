import type { Timestamp } from 'firebase/firestore';

export const BOOTSTRAP_ADMIN_EMAIL = 'prajwal.gkvk@gmail.com';
export const MAX_FREE_QUIZZES = 2;

export const SCHEMA_LIMITS = {
  idRegex: /^[a-zA-Z0-9_\-]+$/,
  idMaxLength: 128,
  displayNameMaxLength: 100,
  photoUrlMaxLength: 500,
  quizTitleMin: 3,
  quizTitleMax: 120,
  quizDescMin: 10,
  quizDescMax: 400,
  questionPromptMin: 5,
  questionPromptMax: 600,
  optionMin: 1,
  optionMax: 250,
  explanationMin: 5,
  explanationMax: 600,
} as const;

export type QuizCategory =
  | 'History'
  | 'Science'
  | 'Economics'
  | 'Engineering'
  | 'Geography'
  | 'Aptitude'
  | 'General';

export const QUIZ_CATEGORIES: QuizCategory[] = [
  'History',
  'Science',
  'Economics',
  'Engineering',
  'Geography',
  'Aptitude',
  'General',
];

export type QuizDifficulty = 'Beginner' | 'Intermediate' | 'Advanced';
export const QUIZ_DIFFICULTIES: QuizDifficulty[] = ['Beginner', 'Intermediate', 'Advanced'];

export type QuestionDifficulty = 'Easy' | 'Medium' | 'Hard';
export const QUESTION_DIFFICULTIES: QuestionDifficulty[] = ['Easy', 'Medium', 'Hard'];

export type PassPlanId = 'pass_15d' | 'pass_30d';
export type PaymentMethod = 'upi' | 'card' | 'netbanking';

export interface PassPlan {
  id: PassPlanId;
  name: string;
  priceInr: number;
  durationDays: number;
  dailyRateLabel: string;
  summary: string;
  recommended?: boolean;
  highlights: string[];
}

export const PASS_PLANS: Record<PassPlanId, PassPlan> = {
  pass_15d: {
    id: 'pass_15d',
    name: '15-Day Sprint Pass',
    priceInr: 100,
    durationDays: 15,
    dailyRateLabel: '₹6.67 / day',
    summary: 'Ideal for focused exam revision or two-week topic mastery.',
    highlights: [
      'Unlimited access to every published quiz',
      'Instant access to new admin-added questions',
      'Full explanations & attempt score history',
      '15 full days from activation — no auto-renewal',
    ],
  },
  pass_30d: {
    id: 'pass_30d',
    name: '30-Day Mastery Pass',
    priceInr: 200,
    durationDays: 30,
    dailyRateLabel: '₹6.67 / day',
    summary: 'Complete month-long access across all subjects and retakes.',
    recommended: true,
    highlights: [
      'Unlimited access to every published quiz',
      'Instant access to all newly published quizzes',
      'Detailed answer explanations & performance log',
      '30 full days from activation — stacks on active passes',
    ],
  },
};

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  photoUrl: string;
  freeQuizIds: string[];
  activePassType: 'none' | PassPlanId;
  passExpiresAt: Timestamp | null;
  lastPassId: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface Quiz {
  id: string;
  title: string;
  description: string;
  category: QuizCategory;
  difficulty: QuizDifficulty;
  durationMinutes: number;
  questionCount: number;
  coverKey: string;
  isPublished: boolean;
  createdBy: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface QuizQuestion {
  id: string;
  quizId: string;
  prompt: string;
  options: [string, string, string, string];
  correctIndex: number;
  explanation: string;
  difficulty: QuestionDifficulty;
  orderIndex: number;
  isPublished: boolean;
  createdBy: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface PassPurchase {
  id: string;
  userId: string;
  planId: PassPlanId;
  planName: string;
  amountInr: number;
  durationDays: number;
  paymentMethod: PaymentMethod;
  status: 'active';
  purchasedAt: Timestamp;
  expiresAt: Timestamp;
}

export interface QuizAttempt {
  id: string;
  userId: string;
  quizId: string;
  quizTitle: string;
  category: string;
  score: number;
  totalQuestions: number;
  durationSeconds: number;
  status: 'completed';
  completedAt: Timestamp;
}

export type AppView = 'catalog' | 'passes' | 'history' | 'admin' | 'player';

export function hasActivePass(profile: UserProfile | null): boolean {
  if (!profile || !profile.passExpiresAt) return false;
  return profile.passExpiresAt.toMillis() > Date.now();
}

export function getPassDaysRemaining(profile: UserProfile | null): number {
  if (!profile || !profile.passExpiresAt) return 0;
  const diffMs = profile.passExpiresAt.toMillis() - Date.now();
  if (diffMs <= 0) return 0;
  return Math.ceil(diffMs / (24 * 60 * 60 * 1000));
}

export function getFreeQuizzesRemaining(profile: UserProfile | null): number {
  if (!profile) return MAX_FREE_QUIZZES;
  return Math.max(0, MAX_FREE_QUIZZES - profile.freeQuizIds.length);
}
