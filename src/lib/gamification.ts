import type { Exam, GradedResult, MockTest, TestAttempt } from '../types/platform';

export interface LevelTier {
  level: number;
  title: string;
  minXp: number;
  accentText: string;
  accentBg: string;
}

export const LEVEL_TIERS: LevelTier[] = [
  { level: 1, title: 'Starter', minXp: 0, accentText: 'text-slate-700', accentBg: 'bg-slate-100' },
  { level: 2, title: 'Aspirant', minXp: 120, accentText: 'text-indigo-700', accentBg: 'bg-indigo-50' },
  { level: 3, title: 'Challenger', minXp: 280, accentText: 'text-teal-700', accentBg: 'bg-teal-50' },
  { level: 4, title: 'Tactician', minXp: 500, accentText: 'text-sky-700', accentBg: 'bg-sky-50' },
  { level: 5, title: 'Contender', minXp: 800, accentText: 'text-amber-700', accentBg: 'bg-amber-50' },
  { level: 6, title: 'Scholar', minXp: 1200, accentText: 'text-indigo-700', accentBg: 'bg-indigo-50' },
  { level: 7, title: 'Strategist', minXp: 1700, accentText: 'text-teal-700', accentBg: 'bg-teal-50' },
  { level: 8, title: 'Merit Ranker', minXp: 2300, accentText: 'text-amber-700', accentBg: 'bg-amber-50' },
  { level: 9, title: 'Officer Track', minXp: 3100, accentText: 'text-indigo-800', accentBg: 'bg-indigo-100' },
  { level: 10, title: 'Grandmaster', minXp: 4100, accentText: 'text-amber-800', accentBg: 'bg-amber-100' },
];

export interface MilestoneBadge {
  id: string;
  title: string;
  requirement: string;
  unlocked: boolean;
  iconKey: 'flag' | 'flame' | 'target' | 'award' | 'zap' | 'crown';
}

export interface GamificationProfile {
  totalXp: number;
  level: number;
  title: string;
  nextLevelTitle: string | null;
  currentLevelFloorXp: number;
  nextLevelXp: number | null;
  xpIntoLevel: number;
  xpNeededForNext: number;
  levelProgressPct: number;
  currentStreakDays: number;
  testsCompleted: number;
  uniqueTestsCleared: number;
  totalCorrectAnswers: number;
  avgAccuracyPct: number;
  badges: MilestoneBadge[];
  unlockedBadgeCount: number;
}

export interface TestXpBreakdown {
  baseXp: number;
  correctXp: number;
  accuracyBonusXp: number;
  cutoffBonusXp: number;
  totalEarnedXp: number;
}

export function calculateAttemptXp(attempt: TestAttempt): number {
  const base = 50;
  const correctXp = Math.max(0, Number(attempt.correctCount) || 0) * 4;
  const acc = Number(attempt.accuracyPct) || 0;
  const accBonus = acc >= 90 ? 90 : acc >= 80 ? 60 : acc >= 60 ? 30 : 0;
  return base + correctXp + accBonus;
}

export function calculateGradedResultXp(result: GradedResult): TestXpBreakdown {
  const baseXp = 50;
  const correctXp = Math.max(0, result.correctCount) * 4;
  const accuracyBonusXp =
    result.accuracyPct >= 90 ? 90 : result.accuracyPct >= 80 ? 60 : result.accuracyPct >= 60 ? 30 : 0;
  const cutoffBonusXp = result.clearedCutoff ? 40 : 0;
  return {
    baseXp,
    correctXp,
    accuracyBonusXp,
    cutoffBonusXp,
    totalEarnedXp: baseXp + correctXp + accuracyBonusXp + cutoffBonusXp,
  };
}

export function estimateTestRewardXp(test: MockTest): number {
  const qCount = Math.max(5, test.questionCount || 15);
  return 50 + Math.round(qCount * 2.5);
}

function toDayKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function computeStreakDays(attempts: TestAttempt[]): number {
  if (attempts.length === 0) return 0;
  const activeDayKeys = new Set<string>();
  for (const a of attempts) {
    const dt = a.completedAt?.toDate?.();
    if (dt) activeDayKeys.add(toDayKey(dt));
  }
  if (activeDayKeys.size === 0) return 0;

  const cursor = new Date();
  cursor.setHours(0, 0, 0, 0);

  // Allow streak to continue if user practiced today OR yesterday
  if (!activeDayKeys.has(toDayKey(cursor))) {
    cursor.setDate(cursor.getDate() - 1);
    if (!activeDayKeys.has(toDayKey(cursor))) return 0;
  }

  let streak = 0;
  while (activeDayKeys.has(toDayKey(cursor))) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

export function computeGamificationProfile(attempts: TestAttempt[]): GamificationProfile {
  const streakDays = computeStreakDays(attempts);
  const attemptsXp = attempts.reduce((sum, a) => sum + calculateAttemptXp(a), 0);
  const streakBonusXp = streakDays > 1 ? streakDays * 15 : 0;
  const totalXp = attemptsXp + streakBonusXp;

  let currentTier = LEVEL_TIERS[0];
  let nextTier: LevelTier | null = LEVEL_TIERS[1] ?? null;

  for (let i = 0; i < LEVEL_TIERS.length; i += 1) {
    if (totalXp >= LEVEL_TIERS[i].minXp) {
      currentTier = LEVEL_TIERS[i];
      nextTier = LEVEL_TIERS[i + 1] ?? null;
    } else {
      break;
    }
  }

  const xpIntoLevel = totalXp - currentTier.minXp;
  const span = nextTier ? nextTier.minXp - currentTier.minXp : 1000;
  const xpNeededForNext = nextTier ? Math.max(0, nextTier.minXp - totalXp) : 0;
  const levelProgressPct = nextTier
    ? Math.min(100, Math.max(0, Math.round((xpIntoLevel / Math.max(1, span)) * 100)))
    : 100;

  const uniqueTests = new Set(attempts.map((a) => a.testId)).size;
  const totalCorrect = attempts.reduce((sum, a) => sum + (Number(a.correctCount) || 0), 0);
  const avgAcc =
    attempts.length > 0
      ? Math.round(
          attempts.reduce((sum, a) => sum + (Number(a.accuracyPct) || 0), 0) / attempts.length
        )
      : 0;
  const hasHighAccuracy = attempts.some((a) => (Number(a.accuracyPct) || 0) >= 85);
  const hasTopPercentile = attempts.some((a) => (Number(a.percentile) || 0) >= 90);

  const badges: MilestoneBadge[] = [
    {
      id: 'first_victory',
      title: 'First Step',
      requirement: 'Complete your 1st mock test',
      unlocked: attempts.length >= 1,
      iconKey: 'flag',
    },
    {
      id: 'hat_trick',
      title: 'Momentum Builder',
      requirement: 'Finish 3 mock tests',
      unlocked: attempts.length >= 3,
      iconKey: 'zap',
    },
    {
      id: 'streak_3',
      title: '3-Day Streak',
      requirement: 'Practice 3 days in a row',
      unlocked: streakDays >= 3,
      iconKey: 'flame',
    },
    {
      id: 'accuracy_ace',
      title: 'Accuracy Ace',
      requirement: 'Score 85%+ accuracy in a test',
      unlocked: hasHighAccuracy,
      iconKey: 'target',
    },
    {
      id: 'centurion',
      title: 'Centurion',
      requirement: 'Solve 100+ questions correctly',
      unlocked: totalCorrect >= 100,
      iconKey: 'award',
    },
    {
      id: 'top_ranker',
      title: 'Top 10% Ranker',
      requirement: 'Reach 90+ percentile in a mock',
      unlocked: hasTopPercentile,
      iconKey: 'crown',
    },
  ];

  return {
    totalXp,
    level: currentTier.level,
    title: currentTier.title,
    nextLevelTitle: nextTier?.title ?? null,
    currentLevelFloorXp: currentTier.minXp,
    nextLevelXp: nextTier?.minXp ?? null,
    xpIntoLevel,
    xpNeededForNext,
    levelProgressPct,
    currentStreakDays: streakDays,
    testsCompleted: attempts.length,
    uniqueTestsCleared: uniqueTests,
    totalCorrectAnswers: totalCorrect,
    avgAccuracyPct: avgAcc,
    badges,
    unlockedBadgeCount: badges.filter((b) => b.unlocked).length,
  };
}

/**
 * Recommends the next engaging mock test right after a learner finishes a test,
 * keeping them in a smooth stage-by-stage progression loop.
 */
export function getNextRecommendedTest(
  currentTest: MockTest,
  allTests: MockTest[],
  userAttempts: TestAttempt[],
  exams: Exam[]
): MockTest | null {
  const published = allTests.filter((t) => t.isPublished && t.questionCount > 0 && t.id !== currentTest.id);
  if (published.length === 0) return null;

  const completedIds = new Set(userAttempts.map((a) => a.testId));
  completedIds.add(currentTest.id);

  // 1. Unattempted test in same exam & same testType (topic -> next topic, sectional -> next sectional)
  const sameTrackSameType = published.find(
    (t) => t.examId === currentTest.examId && t.testType === currentTest.testType && !completedIds.has(t.id)
  );
  if (sameTrackSameType) return sameTrackSameType;

  // 2. Unattempted test in same exam (progressing from topic -> sectional -> full)
  const sameTrackOtherType = published.find(
    (t) => t.examId === currentTest.examId && !completedIds.has(t.id)
  );
  if (sameTrackOtherType) return sameTrackOtherType;

  // 3. Unattempted test in sibling exam sharing the same parent organization
  const curExam = exams.find((e) => e.id === currentTest.examId);
  if (curExam?.parentId) {
    const siblingIds = new Set(exams.filter((e) => e.parentId === curExam.parentId).map((e) => e.id));
    const siblingNext = published.find((t) => siblingIds.has(t.examId) && !completedIds.has(t.id));
    if (siblingNext) return siblingNext;
  }

  // 4. Any unattempted published test
  const anyUnattempted = published.find((t) => !completedIds.has(t.id));
  if (anyUnattempted) return anyUnattempted;

  // 5. Fallback to another test in the same exam for mastery replay
  return published.find((t) => t.examId === currentTest.examId) ?? published[0];
}
