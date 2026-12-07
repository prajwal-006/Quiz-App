import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Bookmark,
  BookMarked,
  BrainCircuit,
  CheckCircle2,
  Clock,
  Crown,
  Eye,
  EyeOff,
  Flame,
  Loader2,
  MinusCircle,
  Play,
  Printer,
  RotateCcw,
  Search,
  Share2,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  StickyNote,
  Timer,
  Trophy,
  XCircle,
  Zap,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  calculateGradedResultXp,
  computeGamificationProfile,
  estimateTestRewardXp,
} from '../lib/gamification';
import {
  generateAiStudyCoachPlan,
  generateWeakAreaRemedialDrill,
  type AiStudyCoachPlan,
} from '../lib/platformService';
import {
  loadStudyVault,
  saveSolutionNoteToVault,
  toggleBookmarkSolutionInVault,
} from '../lib/studyVault';
import type { User } from 'firebase/auth';
import type {
  GradedResult,
  GradedSolution,
  LegalSectionId,
  MockTest,
  SiteSettings,
  TestAttempt,
  TestQuestion,
} from '../types/platform';
import { GamifiedJourneyTrack } from './GamifiedJourneyTrack';
import { ShareScorecardModal } from './ShareScorecardModal';
import { TestCommentsSection } from './TestCommentsSection';

const LEVEL_EMBLEM_SRC = '/src/assets/images/gamify_level_emblem_1796569290912.jpg';

interface ResultAnalysisDashboardProps {
  user?: User | null;
  displayName?: string;
  userId?: string | null;
  userAttempts?: TestAttempt[];
  nextRecommendedTest?: MockTest | null;
  siteSettings?: SiteSettings;
  siteTitle: string;
  domain: string;
  test: MockTest;
  examName: string;
  result: GradedResult;
  isGuest: boolean;
  canUseAi?: boolean;
  onRetake: () => void;
  onReattemptWrong: () => void;
  onStartNextTest?: (nextTest: MockTest) => void;
  onBackToExam: () => void;
  onOpenRevision: () => void;
  onAskAiDoubt?: (prompt: string) => void;
  onOpenAiPlanner?: () => void;
  onLaunchWeakAreaDrill?: (drillTitle: string, questions: TestQuestion[]) => void;
  onSignInToSave: () => void;
  onOpenLegal?: (section: LegalSectionId) => void;
}

const OPTION_LETTERS = ['A', 'B', 'C', 'D'] as const;

function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}m ${String(rem).padStart(2, '0')}s`;
}

export function ResultAnalysisDashboard({
  user,
  displayName,
  userId,
  userAttempts = [],
  nextRecommendedTest,
  siteSettings,
  siteTitle,
  domain,
  test,
  examName,
  result,
  isGuest,
  canUseAi,
  onRetake,
  onReattemptWrong,
  onStartNextTest,
  onBackToExam,
  onOpenRevision,
  onAskAiDoubt,
  onOpenAiPlanner,
  onLaunchWeakAreaDrill,
  onSignInToSave,
  onOpenLegal,
}: ResultAnalysisDashboardProps) {
  const [solutionFilter, setSolutionFilter] = useState<
    'all' | 'incorrect' | 'skipped' | 'correct' | 'bookmarked'
  >('all');
  const [solutionTopicFilter, setSolutionTopicFilter] = useState<string>('all');
  const [solutionSearch, setSolutionSearch] = useState('');
  const [spoilerFreeMode, setSpoilerFreeMode] = useState(false);
  const [revealedIds, setRevealedIds] = useState<Set<string>>(new Set());
  const [topicChartMode, setTopicChartMode] = useState<'bar' | 'radar'>('bar');
  const [shareOpen, setShareOpen] = useState(false);

  const earnedXp = useMemo(
    () => calculateGradedResultXp(result, siteSettings),
    [result, siteSettings]
  );
  const gameProfile = useMemo(
    () => computeGamificationProfile(userAttempts, siteSettings),
    [userAttempts, siteSettings]
  );

  // Ensure post-test track shows the fresh move even for guest attempts not persisted in userAttempts
  const effectiveTrackStage = useMemo(() => {
    if (!earnedXp.advancedTrack) return gameProfile.trackStage;
    const minAfterThisTest = Math.min(gameProfile.totalTrackLevels, Math.max(2, gameProfile.trackStage));
    return minAfterThisTest;
  }, [earnedXp.advancedTrack, gameProfile.trackStage, gameProfile.totalTrackLevels]);

  const animateFromStage = earnedXp.advancedTrack
    ? Math.max(1, effectiveTrackStage - 1)
    : effectiveTrackStage;

  // On-demand Gemini AI Post-Test Weakness Debrief & 5-Question AI Remedial Drill
  const [aiDebrief, setAiDebrief] = useState<AiStudyCoachPlan | null>(null);
  const [loadingDebrief, setLoadingDebrief] = useState(false);
  const [debriefError, setDebriefError] = useState<string | null>(null);
  const [loadingWeakDrill, setLoadingWeakDrill] = useState(false);
  const [weakDrillError, setWeakDrillError] = useState<string | null>(null);

  const handleLaunchWeakAreaDrill = async () => {
    if (!onLaunchWeakAreaDrill) return;
    if (isGuest) {
      onSignInToSave();
      return;
    }
    setLoadingWeakDrill(true);
    setWeakDrillError(null);
    try {
      const weakTopics =
        result.weakAreas.length > 0
          ? result.weakAreas.map((w) => w.topic)
          : Array.from(
              new Set(
                result.solutions
                  .filter((s) => s.outcome !== 'correct')
                  .map((s) => s.topic)
              )
            ).slice(0, 4);
      const recentWrongPrompts = result.solutions
        .filter((s) => s.outcome !== 'correct')
        .slice(0, 5)
        .map((s) => `[${s.topic}] ${s.prompt.slice(0, 200)}`);

      const targetTopics = weakTopics.length > 0 ? weakTopics : [test.title];
      const questions = await generateWeakAreaRemedialDrill({
        examName,
        weakTopics: targetTopics,
        recentWrongPrompts,
        count: 5,
      });
      const drillTitle = `AI Weak-Area Practice · ${targetTopics.slice(0, 2).join(', ')}`;
      onLaunchWeakAreaDrill(drillTitle, questions);
    } catch (err) {
      setWeakDrillError(
        err instanceof Error ? err.message : 'Could not generate AI weak-area practice right now.'
      );
    } finally {
      setLoadingWeakDrill(false);
    }
  };

  const handleGenerateDebrief = async () => {
    setLoadingDebrief(true);
    setDebriefError(null);
    try {
      const resp = await generateAiStudyCoachPlan({
        mode: 'test_debrief',
        targetExamName: examName,
        attemptSummary: {
          totalAttempts: 1,
          avgAccuracyPct: result.accuracyPct,
          recentTests: [
            {
              title: test.title,
              score: result.score,
              maxScore: result.maxScore,
              accuracyPct: result.accuracyPct,
              durationSeconds: result.durationSeconds,
            },
          ],
          topicStats: result.topicPerformance.map((tp) => ({
            topic: tp.topic,
            accuracyPct: tp.accuracyPct,
            correct: tp.correct,
            total: tp.total,
          })),
        },
      });
      setAiDebrief(resp.plan);
    } catch (err) {
      setDebriefError(err instanceof Error ? err.message : 'Could not analyze test performance.');
    } finally {
      setLoadingDebrief(false);
    }
  };

  // Interactive What-If Score Simulator slider state
  const [simExtraConverted, setSimExtraConverted] = useState<number>(() =>
    Math.min(2, result.incorrectCount + result.skippedCount)
  );

  // Saved bookmarks & personal notes from studyVault
  const [bookmarkedIds, setBookmarkedIds] = useState<Set<string>>(() => {
    const items = loadStudyVault(userId);
    return new Set(items.filter((i) => i.isBookmarked).map((i) => i.id));
  });
  const [notesById, setNotesById] = useState<Record<string, string>>(() => {
    const map: Record<string, string> = {};
    loadStudyVault(userId).forEach((item) => {
      if (item.note) map[item.id] = item.note;
    });
    return map;
  });
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState('');

  const comparisonData = useMemo(
    () => [
      { label: 'Your Score', score: Math.max(0, result.score), fill: '#EAB308' },
      { label: 'Average Score', score: result.averageScore, fill: '#64748B' },
      { label: 'Topper Score', score: result.topperScore, fill: '#059669' },
    ],
    [result]
  );

  const topicChartData = useMemo(
    () =>
      result.topicPerformance.map((t) => ({
        topic: t.topic,
        accuracy: t.accuracyPct,
        detail: `${t.correct}/${t.total} correct`,
        fill: t.accuracyPct < 50 ? '#DC2626' : t.accuracyPct < 75 ? '#EAB308' : '#059669',
      })),
    [result.topicPerformance]
  );

  const questionTimeData = useMemo(
    () =>
      result.solutions.map((s, idx) => ({
        label: `Q${idx + 1}`,
        seconds: s.timeSpentSeconds ?? 0,
        topic: s.topic,
        outcome: s.outcome,
        fill:
          s.outcome === 'correct'
            ? '#059669'
            : s.outcome === 'incorrect'
            ? '#DC2626'
            : '#94A3B8',
      })),
    [result.solutions]
  );

  // Section-wise Breakdown Table (server-provided or computed fallback)
  const sectionRows = useMemo(() => {
    if (result.sectionBreakdown && result.sectionBreakdown.length > 0) {
      return result.sectionBreakdown;
    }
    const grouped = new Map<
      string,
      {
        section: string;
        total: number;
        attempted: number;
        correct: number;
        incorrect: number;
        skipped: number;
        timeSpentSeconds: number;
      }
    >();
    result.solutions.forEach((s) => {
      const key = s.topic || 'General';
      const cur = grouped.get(key) || {
        section: key,
        total: 0,
        attempted: 0,
        correct: 0,
        incorrect: 0,
        skipped: 0,
        timeSpentSeconds: 0,
      };
      cur.total += 1;
      cur.timeSpentSeconds += s.timeSpentSeconds ?? 0;
      if (s.outcome === 'correct') {
        cur.attempted += 1;
        cur.correct += 1;
      } else if (s.outcome === 'incorrect') {
        cur.attempted += 1;
        cur.incorrect += 1;
      } else {
        cur.skipped += 1;
      }
      grouped.set(key, cur);
    });
    return Array.from(grouped.values()).map((row) => ({
      section: row.section,
      total: row.total,
      attempted: row.attempted,
      correct: row.correct,
      incorrect: row.incorrect,
      skipped: row.skipped,
      score: Number((row.correct * result.positiveMarks - row.incorrect * result.negativeMarks).toFixed(2)),
      maxScore: Number((row.total * result.positiveMarks).toFixed(2)),
      accuracyPct: row.attempted > 0 ? Math.round((row.correct / row.attempted) * 100) : 0,
      avgTimeSeconds: row.total > 0 ? Math.round(row.timeSpentSeconds / row.total) : 0,
    }));
  }, [result]);

  // 4-Quadrant Behavioral Breakdown (server-provided or computed fallback)
  const quadrants = useMemo(() => {
    if (result.behavioralQuadrants) return result.behavioralQuadrants;
    const threshold = Math.max(20, result.topperAvgTimePerQuestion ?? 38);
    let fastAccurate = 0;
    let slowAccurate = 0;
    let fastWrong = 0;
    let slowWrong = 0;
    result.solutions.forEach((s) => {
      const sec = s.timeSpentSeconds ?? 0;
      if (s.outcome === 'correct') {
        if (sec <= threshold) fastAccurate += 1;
        else slowAccurate += 1;
      } else if (s.outcome === 'incorrect') {
        if (sec <= threshold) fastWrong += 1;
        else slowWrong += 1;
      }
    });
    return { fastAccurate, slowAccurate, fastWrong, slowWrong, thresholdSeconds: threshold };
  }, [result]);

  const solutionTopics = useMemo(() => {
    const set = new Set<string>();
    result.solutions.forEach((s) => set.add(s.topic));
    return Array.from(set).sort();
  }, [result.solutions]);

  const bookmarkedSolutionsCount = useMemo(
    () => result.solutions.filter((s) => bookmarkedIds.has(s.id)).length,
    [result.solutions, bookmarkedIds]
  );

  const filteredSolutions = useMemo(() => {
    const q = solutionSearch.trim().toLowerCase();
    return result.solutions.filter((s) => {
      if (solutionFilter === 'bookmarked') {
        if (!bookmarkedIds.has(s.id)) return false;
      } else if (solutionFilter !== 'all' && s.outcome !== solutionFilter) {
        return false;
      }
      if (solutionTopicFilter !== 'all' && s.topic !== solutionTopicFilter) return false;
      if (
        q &&
        !s.prompt.toLowerCase().includes(q) &&
        !s.explanation.toLowerCase().includes(q) &&
        !s.topic.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [result.solutions, solutionFilter, solutionTopicFilter, solutionSearch, bookmarkedIds]);

  const handleToggleBookmark = (sol: GradedSolution) => {
    const updated = toggleBookmarkSolutionInVault({
      uid: userId,
      test,
      examName,
      solution: sol,
    });
    setBookmarkedIds(new Set(updated.filter((i) => i.isBookmarked).map((i) => i.id)));
  };

  const handleSaveNote = (sol: GradedSolution) => {
    const updated = saveSolutionNoteToVault({
      uid: userId,
      test,
      examName,
      solution: sol,
      note: noteDraft,
    });
    const nextNotes: Record<string, string> = {};
    updated.forEach((i) => {
      if (i.note) nextNotes[i.id] = i.note;
    });
    setNotesById(nextNotes);
    setBookmarkedIds(new Set(updated.filter((i) => i.isBookmarked).map((i) => i.id)));
    setEditingNoteId(null);
    setNoteDraft('');
  };

  const negativeDeducted = Number((result.incorrectCount * result.negativeMarks).toFixed(2));
  const canUseRadar = topicChartData.length >= 3;
  const timeTraps = result.timeTraps ?? [];

  // What-If Score Simulator calculations
  const maxConvertible = result.incorrectCount + result.skippedCount;
  const clampedConverted = Math.min(maxConvertible, Math.max(0, simExtraConverted));
  const scoreIfZeroNegative = Number((result.score + negativeDeducted).toFixed(2));
  // Converting wrong answers first gains (positive + negative), then skipped gains (positive)
  const wrongConverted = Math.min(result.incorrectCount, clampedConverted);
  const skippedConverted = Math.max(0, clampedConverted - wrongConverted);
  const simulatedScore = Number(
    Math.min(
      result.maxScore,
      result.score +
        wrongConverted * (result.positiveMarks + result.negativeMarks) +
        skippedConverted * result.positiveMarks
    ).toFixed(2)
  );
  const simulatedClearsCutoff =
    result.expectedCutoff > 0 ? simulatedScore >= result.expectedCutoff : true;

  const getStrategyTag = (sol: GradedSolution): { label: string; cls: string } | null => {
    const sec = sol.timeSpentSeconds ?? 0;
    if (sol.outcome === 'correct' && sec > 0 && sec <= 25) {
      return { label: 'Superfast Correct', cls: 'text-[#059669] bg-emerald-50 border-emerald-200' };
    }
    if (sol.outcome === 'correct' && sec >= 60) {
      return { label: 'Overtime Correct', cls: 'text-[#1D4ED8] bg-blue-50 border-blue-200' };
    }
    if (sol.outcome === 'incorrect' && sec > 0 && sec <= 18) {
      return { label: 'Silly Mistake', cls: 'text-[#DC2626] bg-red-50 border-red-200' };
    }
    if (sol.outcome !== 'correct' && sec >= 35) {
      return { label: 'Time Trap', cls: 'text-[#B45309] bg-amber-50 border-amber-200' };
    }
    if (sol.outcome === 'skipped' && sec < 20) {
      return { label: 'Smart Skip', cls: 'text-slate-600 bg-slate-100 border-slate-200' };
    }
    return null;
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-8">
      {/* Top Action & Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <button
            type="button"
            onClick={onBackToExam}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900 mb-2 cursor-pointer print:hidden"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to {examName}
          </button>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900">{test.title}</h1>
          <p className="text-sm text-slate-600 mt-1">
            Performance Analysis · +{result.positiveMarks} correct /{' '}
            {result.negativeMarks > 0 ? `-${result.negativeMarks}` : '0'} wrong
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 print:hidden">
          {isGuest && (
            <button
              type="button"
              onClick={onSignInToSave}
              className="px-3.5 py-2 text-xs sm:text-sm font-medium text-[#1D4ED8] bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg cursor-pointer"
            >
              Sign in to Save History
            </button>
          )}
          {result.incorrectCount + result.skippedCount > 0 && (
            <button
              type="button"
              onClick={onReattemptWrong}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-semibold text-[#B45309] bg-amber-50 hover:bg-amber-100 border border-amber-200 rounded-lg cursor-pointer whitespace-nowrap"
            >
              <Zap className="w-4 h-4" />
              Re-Attempt Wrong &amp; Skipped ({result.incorrectCount + result.skippedCount})
            </button>
          )}
          <button
            type="button"
            onClick={() => setShareOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-semibold text-slate-800 bg-white hover:bg-slate-50 border border-slate-200 rounded-lg cursor-pointer whitespace-nowrap"
          >
            <Share2 className="w-4 h-4 text-[#1D4ED8]" />
            Share My Scorecard
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-medium text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-lg cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            Print
          </button>
          <button
            type="button"
            onClick={onOpenRevision}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-medium text-slate-800 bg-white hover:bg-slate-50 border border-slate-200 rounded-lg cursor-pointer"
          >
            <BookMarked className="w-4 h-4 text-[#1D4ED8]" />
            Revision Notebook
          </button>
          <button
            type="button"
            onClick={onRetake}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-bold text-[#0F172A] bg-[#FACC15] hover:bg-[#EAB308] rounded-xl transition-colors whitespace-nowrap cursor-pointer shadow-xs"
          >
            <RotateCcw className="w-4 h-4" />
            Retake Test
          </button>
        </div>
      </div>

      {/* Gamified XP Earned + Level Progression & Instant "Next Stage" Loop */}
      <section className="rounded-3xl border border-amber-200 bg-gradient-to-r from-[#FEF9C3]/75 via-white to-[#FFFDF7] p-5 sm:p-6 shadow-xs grid grid-cols-1 lg:grid-cols-12 gap-5 items-center print:hidden">
        <div className="lg:col-span-7 flex items-start sm:items-center gap-4">
          <div className="w-14 h-14 rounded-2xl overflow-hidden border border-amber-300 bg-white shrink-0 shadow-xs">
            <img
              src={LEVEL_EMBLEM_SRC}
              alt={`Level ${gameProfile.level} mastery emblem`}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </div>
          <div className="min-w-0 flex-1 space-y-2">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="inline-flex items-center gap-1 font-bold text-[#0F172A]">
                <Crown className="w-3.5 h-3.5 text-[#CA8A04]" />
                +{earnedXp.totalEarnedXp} XP Earned
              </span>
              <span aria-hidden="true" className="text-slate-300">
                ·
              </span>
              <span className="font-semibold text-slate-800">
                Level {gameProfile.level} · {gameProfile.title}
              </span>
              {gameProfile.currentStreakDays > 0 && (
                <>
                  <span aria-hidden="true" className="text-slate-300">
                    ·
                  </span>
                  <span className="inline-flex items-center gap-1 font-mono font-semibold text-amber-800 tabular-nums">
                    <Flame className="w-3.5 h-3.5 text-[#EAB308]" />
                    {gameProfile.currentStreakDays}d streak
                  </span>
                </>
              )}
            </div>

            <div className="space-y-1">
              <div className="h-2.5 w-full bg-amber-100 rounded-full overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-[#EAB308] to-[#0F172A] rounded-full transition-all duration-500"
                  style={{ width: `${Math.max(8, gameProfile.levelProgressPct)}%` }}
                />
              </div>
              <p className="text-[11px] font-mono text-slate-600 tabular-nums">
                Base +{earnedXp.baseXp} · Accuracy +{earnedXp.correctXp + earnedXp.accuracyBonusXp}
                {earnedXp.cutoffBonusXp > 0 ? ` · Cutoff Bonus +${earnedXp.cutoffBonusXp}` : ''} ·{' '}
                {gameProfile.nextLevelTitle
                  ? `${gameProfile.xpNeededForNext} XP to ${gameProfile.nextLevelTitle}`
                  : 'Top Tier Reached'}
              </p>
            </div>
          </div>
        </div>

        {nextRecommendedTest && onStartNextTest && (
          <div className="lg:col-span-5 lg:border-l lg:border-amber-200 lg:pl-5 flex flex-col sm:flex-row lg:flex-col xl:flex-row sm:items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[11px] font-bold text-[#B45309]">
                Next Stage Ready · +{estimateTestRewardXp(nextRecommendedTest, siteSettings)} XP
              </p>
              <p className="text-sm font-bold text-slate-900 truncate mt-0.5">
                {nextRecommendedTest.title}
              </p>
              <p className="text-[11px] font-mono text-slate-500 tabular-nums">
                {nextRecommendedTest.questionCount} Qs · {nextRecommendedTest.durationMinutes} min
              </p>
            </div>
            <button
              type="button"
              onClick={() => onStartNextTest(nextRecommendedTest)}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs sm:text-sm font-bold text-[#0F172A] bg-[#FACC15] hover:bg-[#EAB308] rounded-xl shadow-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              Play Next Test
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </section>

      {/* Live Animated Track Drive Celebrating Stage Advancement (With OR Without Passing Min Marks) */}
      {gameProfile.config.enabled && (
        <div className="print:hidden">
          <GamifiedJourneyTrack
            trackTitle={gameProfile.config.trackTitle}
            moverStyle={gameProfile.config.trackMoverStyle}
            totalLevels={gameProfile.totalTrackLevels}
            currentStage={effectiveTrackStage}
            animateFromStage={animateFromStage}
            passedStages={
              earnedXp.passedMinMarks
                ? Array.from(new Set([...gameProfile.passedStageNumbers, animateFromStage]))
                : gameProfile.passedStageNumbers
            }
            completedStages={
              earnedXp.advancedTrack
                ? Array.from(new Set([...gameProfile.completedStageNumbers, animateFromStage]))
                : gameProfile.completedStageNumbers
            }
            totalXp={
              isGuest ? gameProfile.totalXp + earnedXp.totalEarnedXp : gameProfile.totalXp
            }
            streakDays={gameProfile.currentStreakDays}
            advanceWithoutPassing={gameProfile.config.advanceWithoutPassing}
            compact
            celebrationLabel={
              earnedXp.passedMinMarks
                ? `Gold Star Pass! You advanced from Stage ${animateFromStage} to Stage ${effectiveTrackStage} (+${earnedXp.totalEarnedXp} pts including +${earnedXp.cutoffBonusXp} Pass Bonus).`
                : earnedXp.advancedTrack
                ? `Stage Cleared! Even below minimum pass marks (${gameProfile.config.minPassPercentage}%), your mover advanced from Stage ${animateFromStage} to Stage ${effectiveTrackStage} (+${earnedXp.totalEarnedXp} pts). Keep climbing!`
                : `Completed (+${earnedXp.totalEarnedXp} pts). Reach ${gameProfile.config.minPassPercentage}% accuracy to unlock the next stage.`
            }
            onActionCta={
              nextRecommendedTest && onStartNextTest
                ? () => onStartNextTest(nextRecommendedTest)
                : undefined
            }
            actionCtaLabel={nextRecommendedTest ? 'Next Test' : undefined}
          />
        </div>
      )}

      {/* Cutoff Status Bar */}
      {result.expectedCutoff > 0 && (
        <section
          className={`border rounded-xl p-5 space-y-3 ${
            result.clearedCutoff
              ? 'bg-emerald-50/60 border-emerald-200'
              : 'bg-amber-50/60 border-amber-200'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              {result.clearedCutoff ? (
                <CheckCircle2 className="w-5 h-5 text-[#059669]" />
              ) : (
                <AlertTriangle className="w-5 h-5 text-[#D97706]" />
              )}
              <h2 className="text-sm sm:text-base font-bold text-slate-900">
                {result.clearedCutoff
                  ? 'Cleared Expected Cutoff'
                  : `Below Expected Cutoff (${Number(
                      Math.max(0, result.expectedCutoff - result.score).toFixed(2)
                    )} marks short)`}
              </h2>
            </div>
            <span className="font-mono text-xs font-semibold tabular-nums text-slate-700">
              Your Score: {result.score} · Expected Cutoff: {result.expectedCutoff} / {result.maxScore}
            </span>
          </div>

          <div className="relative h-3 bg-white/90 border border-slate-200 rounded-full overflow-hidden">
            <div
              className={`h-full rounded-full transition-all ${
                result.clearedCutoff ? 'bg-[#059669]' : 'bg-[#D97706]'
              }`}
              style={{
                width: `${Math.max(
                  2,
                  Math.min(100, (Math.max(0, result.score) / Math.max(1, result.maxScore)) * 100)
                )}%`,
              }}
            />
            <div
              title={`Expected Cutoff: ${result.expectedCutoff}`}
              className="absolute top-0 bottom-0 w-0.5 bg-slate-900"
              style={{
                left: `${Math.min(
                  98,
                  (result.expectedCutoff / Math.max(1, result.maxScore)) * 100
                )}%`,
              }}
            />
          </div>
        </section>
      )}

      {/* Top KPI Summary Cards */}
      <section className="grid grid-cols-2 lg:grid-cols-5 bg-white border border-slate-200 rounded-xl divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
        <div className="p-5">
          <p className="text-xs text-slate-500">Final Score</p>
          <p className="mt-1.5 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {result.score}{' '}
            <span className="text-sm font-normal text-slate-400">/ {result.maxScore}</span>
          </p>
          {negativeDeducted > 0 && (
            <p className="text-[11px] font-mono text-[#DC2626] tabular-nums mt-1">
              -{negativeDeducted} negative marks
            </p>
          )}
        </div>

        <div className="p-5">
          <p className="text-xs text-slate-500">Rank & Percentile</p>
          <p className="mt-1.5 font-mono text-2xl font-bold text-[#1D4ED8] tabular-nums">
            {result.percentile}%ile
          </p>
          <p className="text-[11px] font-mono text-slate-500 tabular-nums mt-1">
            Rank #{result.rank} of {result.totalCandidates}
          </p>
        </div>

        <div className="p-5">
          <p className="text-xs text-slate-500">Accuracy</p>
          <p className="mt-1.5 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {result.accuracyPct}%
          </p>
          <p className="text-[11px] text-slate-500 mt-1">Of attempted questions</p>
        </div>

        <div className="p-5">
          <p className="text-xs text-slate-500">Response Split</p>
          <div className="mt-2 flex items-center gap-3 font-mono text-sm font-semibold tabular-nums">
            <span className="text-[#059669]" title="Correct">
              {result.correctCount}C
            </span>
            <span className="text-[#DC2626]" title="Incorrect">
              {result.incorrectCount}W
            </span>
            <span className="text-slate-500" title="Skipped">
              {result.skippedCount}S
            </span>
          </div>
          <p className="text-[11px] text-slate-500 mt-1">Correct · Wrong · Skipped</p>
        </div>

        <div className="p-5 col-span-2 lg:col-span-1">
          <p className="text-xs text-slate-500">Time & Pace</p>
          <p className="mt-1.5 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {formatDuration(result.durationSeconds)}
          </p>
          <p className="text-[11px] font-mono text-slate-500 tabular-nums mt-1">
            Avg {result.avgTimePerQuestion ?? 0}s / Q · Limit {test.durationMinutes}m
          </p>
        </div>
      </section>

      {/* Section-Wise Breakdown Table + 4-Quadrant Behavioral Analysis */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between gap-2">
            <div>
              <h2 className="text-base sm:text-lg font-bold text-slate-900">
                Section-Wise Breakdown
              </h2>
              <p className="text-xs text-slate-500">
                Score, accuracy, and time spent per section or subject area
              </p>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-500">
                <tr>
                  <th className="py-2.5 px-4 font-semibold">Section</th>
                  <th className="py-2.5 px-3 font-semibold text-right">Score</th>
                  <th className="py-2.5 px-3 font-semibold text-right">C / W / S</th>
                  <th className="py-2.5 px-3 font-semibold text-right">Accuracy</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {sectionRows.map((row) => (
                  <tr key={row.section} className="hover:bg-amber-50/30">
                    <td className="py-3 px-4 font-semibold text-slate-900">{row.section}</td>
                    <td className="py-3 px-3 text-right font-mono font-bold text-slate-900 tabular-nums">
                      {row.score}
                      <span className="font-normal text-slate-400">/{row.maxScore}</span>
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                      <span className="text-[#059669] font-semibold">{row.correct}</span>
                      {' / '}
                      <span className="text-[#DC2626] font-semibold">{row.incorrect}</span>
                      {' / '}
                      <span className="text-slate-500">{row.skipped}</span>
                    </td>
                    <td className="py-3 px-3 text-right font-mono font-semibold tabular-nums">
                      <span
                        className={
                          row.accuracyPct >= 75
                            ? 'text-[#059669]'
                            : row.accuracyPct >= 50
                            ? 'text-[#B45309]'
                            : 'text-[#DC2626]'
                        }
                      >
                        {row.accuracyPct}%
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-slate-600 tabular-nums whitespace-nowrap">
                      {row.avgTimeSeconds}s / Q
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div>
            <h2 className="text-base sm:text-lg font-bold text-slate-900">
              4-Quadrant Behavioral Matrix
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Pacing threshold: <strong className="font-mono">{quadrants.thresholdSeconds}s</strong> / question
            </p>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="p-3.5 rounded-xl border border-emerald-200 bg-emerald-50/50 space-y-1">
              <p className="text-[11px] font-bold text-[#059669]">Fast &amp; Accurate</p>
              <p className="font-mono text-2xl font-bold text-slate-900 tabular-nums">
                {quadrants.fastAccurate}
              </p>
              <p className="text-[11px] text-slate-600">Exam-ready mastery</p>
            </div>
            <div className="p-3.5 rounded-xl border border-amber-200 bg-amber-50/50 space-y-1">
              <p className="text-[11px] font-bold text-[#B45309]">Slow &amp; Accurate</p>
              <p className="font-mono text-2xl font-bold text-slate-900 tabular-nums">
                {quadrants.slowAccurate}
              </p>
              <p className="text-[11px] text-slate-600">Needs shortcut drills</p>
            </div>
            <div className="p-3.5 rounded-xl border border-red-200 bg-red-50/50 space-y-1">
              <p className="text-[11px] font-bold text-[#DC2626]">Fast &amp; Wrong</p>
              <p className="font-mono text-2xl font-bold text-slate-900 tabular-nums">
                {quadrants.fastWrong}
              </p>
              <p className="text-[11px] text-slate-600">Silly mistakes / rushed guesses</p>
            </div>
            <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50 space-y-1">
              <p className="text-[11px] font-bold text-slate-700">Slow &amp; Wrong</p>
              <p className="font-mono text-2xl font-bold text-slate-900 tabular-nums">
                {quadrants.slowWrong}
              </p>
              <p className="text-[11px] text-slate-600">Concept gaps &amp; time traps</p>
            </div>
          </div>
        </div>
      </section>

      {/* AI Weakness Diagnosis & 3-Day Recovery Plan (Enrolled Learners) */}
      {canUseAi && (
        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden print:hidden">
          <div className="px-5 py-4 bg-slate-900 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <p className="text-xs font-bold inline-flex items-center gap-1.5 text-blue-300">
                <Sparkles className="w-3.5 h-3.5" />
                Gemini AI Post-Test Coach
              </p>
              <p className="text-xs text-slate-300 mt-0.5">
                Instant weakness diagnosis, root-cause check, and a 3-day recovery plan based on
                this paper.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {onOpenAiPlanner && (
                <button
                  type="button"
                  onClick={onOpenAiPlanner}
                  className="px-3 py-1.5 text-xs font-semibold text-slate-200 bg-white/10 hover:bg-white/20 rounded-lg cursor-pointer whitespace-nowrap"
                >
                  7-Day Timetable
                </button>
              )}
              <button
                type="button"
                disabled={loadingDebrief}
                onClick={() => void handleGenerateDebrief()}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-[#1D4ED8] hover:bg-[#2563EB] disabled:opacity-60 rounded-lg cursor-pointer whitespace-nowrap"
              >
                {loadingDebrief ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    Diagnosing...
                  </>
                ) : (
                  <>
                    <Sparkles className="w-3.5 h-3.5" />
                    {aiDebrief ? 'Refresh AI Diagnosis' : 'Analyze My Weaknesses'}
                  </>
                )}
              </button>
            </div>
          </div>

          {debriefError && (
            <div className="p-4 text-xs text-[#DC2626] bg-red-50 border-t border-red-100">
              {debriefError}
            </div>
          )}

          {aiDebrief && (
            <div className="p-5 space-y-4">
              <p className="text-sm text-slate-800 bg-blue-50/70 border border-blue-200 rounded-lg p-3.5">
                {aiDebrief.readinessSummary}
              </p>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {aiDebrief.weaknesses.slice(0, 3).map((w, i) => (
                  <div
                    key={i}
                    className="border border-amber-200 bg-amber-50/40 rounded-lg p-3.5 space-y-1.5"
                  >
                    <div className="flex items-center justify-between text-xs font-bold text-slate-900">
                      <span>{w.topic}</span>
                      <span className="font-mono text-[#DC2626]">{w.accuracyPct}%</span>
                    </div>
                    <p className="text-[11px] text-slate-600">{w.rootCause}</p>
                    <p className="text-[11px] font-medium text-slate-800">{w.actionStep}</p>
                  </div>
                ))}
              </div>
              {aiDebrief.smartTips.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {aiDebrief.smartTips.slice(0, 3).map((tip, idx) => (
                    <span
                      key={idx}
                      className="text-[11px] text-slate-700 bg-slate-100 px-3 py-1.5 rounded-lg"
                    >
                      {tip}
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {/* Recharts Visual Comparison + Topic Performance Grid (with Radar Toggle) */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Score Comparison Bar Chart */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="text-lg font-bold text-slate-900">Score Comparison</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {result.usesLiveBenchmarks
                  ? 'Computed from live learner attempts on this test'
                  : 'Benchmarked against target exam average & topper scores'}
              </p>
            </div>
            <Trophy className="w-4 h-4 text-[#059669] shrink-0 mt-1" />
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={comparisonData} margin={{ top: 12, right: 16, left: -12, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fill: '#475569', fontSize: 12 }}
                  axisLine={{ stroke: '#CBD5E1' }}
                  tickLine={false}
                />
                <YAxis
                  domain={[0, Math.max(result.maxScore, result.topperScore)]}
                  tick={{ fill: '#64748B', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  cursor={{ fill: '#F1F5F9' }}
                  contentStyle={{
                    borderRadius: '8px',
                    border: '1px solid #E2E8F0',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="score" radius={[6, 6, 0, 0]} maxBarSize={56}>
                  {comparisonData.map((entry, idx) => (
                    <Cell key={idx} fill={entry.fill} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Topic Performance Chart (Bar / Radar Switch) */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold text-slate-900">Topic-Wise Mastery</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Accuracy percentage across each topic tag tested in this paper
              </p>
            </div>
            {canUseRadar && (
              <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg text-xs print:hidden">
                <button
                  type="button"
                  onClick={() => setTopicChartMode('bar')}
                  className={`px-2.5 py-1 rounded-md font-semibold cursor-pointer ${
                    topicChartMode === 'bar'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600'
                  }`}
                >
                  Bar View
                </button>
                <button
                  type="button"
                  onClick={() => setTopicChartMode('radar')}
                  className={`px-2.5 py-1 rounded-md font-semibold cursor-pointer ${
                    topicChartMode === 'radar'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600'
                  }`}
                >
                  Radar View
                </button>
              </div>
            )}
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              {topicChartMode === 'radar' && canUseRadar ? (
                <RadarChart data={topicChartData} outerRadius="74%">
                  <PolarGrid stroke="#CBD5E1" />
                  <PolarAngleAxis dataKey="topic" tick={{ fill: '#334155', fontSize: 11 }} />
                  <PolarRadiusAxis
                    angle={30}
                    domain={[0, 100]}
                    tick={{ fill: '#64748B', fontSize: 10 }}
                  />
                  <Tooltip
                    formatter={(value: unknown) => [`${value}%`, 'Accuracy']}
                    contentStyle={{
                      borderRadius: '8px',
                      border: '1px solid #E2E8F0',
                      fontSize: '12px',
                    }}
                  />
                  <Radar
                    name="Accuracy %"
                    dataKey="accuracy"
                    stroke="#1D4ED8"
                    fill="#1D4ED8"
                    fillOpacity={0.22}
                  />
                </RadarChart>
              ) : (
                <BarChart
                  data={topicChartData}
                  layout="vertical"
                  margin={{ top: 8, right: 24, left: 16, bottom: 8 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" horizontal={false} />
                  <XAxis
                    type="number"
                    domain={[0, 100]}
                    unit="%"
                    tick={{ fill: '#64748B', fontSize: 11 }}
                    axisLine={{ stroke: '#CBD5E1' }}
                    tickLine={false}
                  />
                  <YAxis
                    type="category"
                    dataKey="topic"
                    width={110}
                    tick={{ fill: '#334155', fontSize: 12 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    cursor={{ fill: '#F1F5F9' }}
                    formatter={(value: unknown) => [`${value}%`, 'Accuracy']}
                    contentStyle={{
                      borderRadius: '8px',
                      border: '1px solid #E2E8F0',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="accuracy" radius={[0, 6, 6, 0]} maxBarSize={26}>
                    {topicChartData.map((entry, idx) => (
                      <Cell key={idx} fill={entry.fill} />
                    ))}
                  </Bar>
                </BarChart>
              )}
            </ResponsiveContainer>
          </div>
        </div>
      </section>

      {/* Per-Question Speed vs Accuracy & Time-Trap Diagnostics */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold text-slate-900">Speed &amp; Time Analysis</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Seconds spent per question vs Topper Benchmark ({result.topperAvgTimePerQuestion ?? 38}s/Q dashed line)
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3 text-xs font-mono tabular-nums text-slate-600">
              <span>
                Your avg: <strong className="text-slate-900">{result.avgTimePerQuestion ?? 0}s</strong>
              </span>
              <span>
                Topper: <strong className="text-[#1D4ED8]">{result.topperAvgTimePerQuestion ?? 38}s</strong>
              </span>
              <span>
                Wrong avg: <strong className="text-[#DC2626]">{result.avgTimeIncorrect ?? 0}s</strong>
              </span>
            </div>
          </div>

          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={questionTimeData} margin={{ top: 10, right: 12, left: -14, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fill: '#475569', fontSize: 11 }}
                  axisLine={{ stroke: '#CBD5E1' }}
                  tickLine={false}
                />
                <YAxis
                  unit="s"
                  tick={{ fill: '#64748B', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  cursor={{ fill: '#F1F5F9' }}
                  formatter={(value: unknown) => [`${value}s`, 'Time Spent']}
                  contentStyle={{
                    borderRadius: '8px',
                    border: '1px solid #E2E8F0',
                    fontSize: '12px',
                  }}
                />
                <ReferenceLine
                  y={result.topperAvgTimePerQuestion ?? 38}
                  stroke="#1D4ED8"
                  strokeDasharray="4 4"
                  label={{
                    value: `Topper ${result.topperAvgTimePerQuestion ?? 38}s`,
                    position: 'insideTopRight',
                    fill: '#1D4ED8',
                    fontSize: 10,
                  }}
                />
                <Bar dataKey="seconds" radius={[5, 5, 0, 0]} maxBarSize={36}>
                  {questionTimeData.map((entry, idx) => (
                    <Cell key={idx} fill={entry.fill} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Time-Trap Detector + Focus Integrity */}
        <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between space-y-5">
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <Timer className="w-4 h-4 text-[#D97706]" />
              <h2 className="text-base font-bold text-slate-900">Time-Trap Diagnostics</h2>
            </div>

            {timeTraps.length === 0 ? (
              <p className="text-xs text-slate-600 leading-relaxed">
                No time traps detected—you avoided spending 35+ seconds on incorrect or skipped
                questions. Great exam pacing.
              </p>
            ) : (
              <div className="space-y-2.5">
                <p className="text-xs text-slate-600">
                  Questions where you spent 35+ seconds without earning marks—practice skipping
                  faster:
                </p>
                <ul className="space-y-2">
                  {timeTraps.slice(0, 4).map((trap) => (
                    <li
                      key={trap.questionId}
                      className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-amber-50/70 border border-amber-200 text-xs"
                    >
                      <span className="font-semibold text-slate-900 truncate">
                        Q{trap.questionNumber} · {trap.topic}
                      </span>
                      <span className="font-mono text-[#B45309] tabular-nums shrink-0">
                        {trap.timeSpentSeconds}s ({trap.outcome})
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          <div className="pt-4 border-t border-slate-100 space-y-2 text-xs">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-slate-600">
                <ShieldCheck className="w-4 h-4 text-[#059669]" />
                Exam Focus Discipline
              </span>
              <span
                className={`font-mono font-semibold tabular-nums ${
                  (result.tabSwitches ?? 0) === 0 ? 'text-[#059669]' : 'text-[#D97706]'
                }`}
              >
                {(result.tabSwitches ?? 0) === 0
                  ? 'Zero tab switches'
                  : `${result.tabSwitches} tab switch(es)`}
              </span>
            </div>
            {result.incorrectCount > 0 && (
              <div className="flex items-center justify-between pt-1">
                <span className="text-slate-600">Mistake Notebook Sync</span>
                <button
                  type="button"
                  onClick={onOpenRevision}
                  className="font-semibold text-[#1D4ED8] hover:underline cursor-pointer print:hidden"
                >
                  {result.incorrectCount} saved to Revision Vault
                </button>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Weak Areas to Revise + Fix My Weak Areas (AI Practice) CTA */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            {result.weakAreas.length > 0 ? (
              <AlertTriangle className="w-5 h-5 text-[#DC2626] shrink-0" />
            ) : (
              <CheckCircle2 className="w-5 h-5 text-[#059669] shrink-0" />
            )}
            <div>
              <h2 className="text-lg font-bold text-slate-900">
                {result.weakAreas.length > 0
                  ? 'Weak Areas to Revise (Below 50% Accuracy)'
                  : 'Balanced Performance Across All Topics'}
              </h2>
              <p className="text-xs text-slate-500">
                {result.weakAreas.length > 0
                  ? 'Prioritize these topics before your next timed mock test.'
                  : 'Every topic tested in this paper scored 50% or above. Focus on speed optimization.'}
              </p>
            </div>
          </div>

          {onLaunchWeakAreaDrill && (
            <button
              type="button"
              disabled={loadingWeakDrill}
              onClick={() => void handleLaunchWeakAreaDrill()}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs sm:text-sm font-bold text-[#0F172A] bg-[#FACC15] hover:bg-[#EAB308] disabled:opacity-60 rounded-xl shadow-xs transition-colors whitespace-nowrap cursor-pointer print:hidden"
            >
              {loadingWeakDrill ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Generating 5 Fresh Questions...
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  Fix My Weak Areas (AI Practice)
                </>
              )}
            </button>
          )}
        </div>

        {weakDrillError && (
          <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-[#DC2626]">
            {weakDrillError}
          </div>
        )}

        {result.weakAreas.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
            {result.weakAreas.map((weak) => (
              <div
                key={weak.topic}
                className="p-4 rounded-xl bg-red-50/50 border border-red-200 space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-bold text-slate-900">{weak.topic}</span>
                  <span className="font-mono text-xs font-semibold text-[#DC2626] tabular-nums">
                    {weak.accuracyPct}% ({weak.correct}/{weak.total} correct)
                  </span>
                </div>
                <p className="text-xs text-slate-700 leading-relaxed">{weak.advice}</p>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Interactive What-If Score Simulator */}
      {maxConvertible > 0 && (
        <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5 print:hidden">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <SlidersHorizontal className="w-5 h-5 text-[#1D4ED8] shrink-0" />
              <div>
                <h2 className="text-base sm:text-lg font-bold text-slate-900">
                  Interactive &ldquo;What-If&rdquo; Score Simulator
                </h2>
                <p className="text-xs text-slate-500">
                  See how eliminating negative guesses or converting borderline questions impacts your score and cutoff clearance.
                </p>
              </div>
            </div>
            {result.expectedCutoff > 0 && (
              <span
                className={`text-xs font-semibold font-mono tabular-nums ${
                  simulatedClearsCutoff ? 'text-[#059669]' : 'text-[#D97706]'
                }`}
              >
                {simulatedClearsCutoff
                  ? `Clears Cutoff (${result.expectedCutoff}) by +${Number(
                      (simulatedScore - result.expectedCutoff).toFixed(2)
                    )}`
                  : `${Number((result.expectedCutoff - simulatedScore).toFixed(2))} short of Cutoff (${
                      result.expectedCutoff
                    })`}
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/70">
              <p className="text-xs text-slate-500">Your Actual Score</p>
              <p className="mt-1 font-mono text-2xl font-bold text-slate-900 tabular-nums">
                {result.score}{' '}
                <span className="text-xs font-normal text-slate-500">/ {result.maxScore}</span>
              </p>
              <p className="text-[11px] text-slate-500 mt-1">
                {result.incorrectCount} wrong · {result.skippedCount} skipped
              </p>
            </div>

            <div className="p-4 rounded-xl border border-blue-200 bg-blue-50/40">
              <p className="text-xs text-slate-600">If Wrong Guesses Were Skipped</p>
              <p className="mt-1 font-mono text-2xl font-bold text-[#1D4ED8] tabular-nums">
                {scoreIfZeroNegative}{' '}
                <span className="text-xs font-semibold text-[#059669]">
                  (+{negativeDeducted})
                </span>
              </p>
              <p className="text-[11px] text-slate-600 mt-1">
                Zero negative marks lost to guesswork
              </p>
            </div>

            <div className="p-4 rounded-xl border border-emerald-200 bg-emerald-50/40">
              <p className="text-xs text-slate-600">
                If You Converted {clampedConverted} More Q{clampedConverted === 1 ? '' : 's'}
              </p>
              <p className="mt-1 font-mono text-2xl font-bold text-[#059669] tabular-nums">
                {simulatedScore}{' '}
                <span className="text-xs font-semibold text-[#059669]">
                  (+{Number((simulatedScore - result.score).toFixed(2))})
                </span>
              </p>
              <p className="text-[11px] text-slate-600 mt-1">
                Prioritizing wrong guesses first, then skipped Qs
              </p>
            </div>
          </div>

          <div className="pt-1 flex flex-col sm:flex-row sm:items-center gap-3 text-xs">
            <label htmlFor="what-if-slider" className="font-semibold text-slate-700 shrink-0">
              Simulate converting wrong/skipped questions ({clampedConverted} / {maxConvertible}):
            </label>
            <input
              id="what-if-slider"
              type="range"
              min={0}
              max={maxConvertible}
              value={clampedConverted}
              onChange={(e) => setSimExtraConverted(Number(e.target.value))}
              className="flex-1 accent-[#1D4ED8] cursor-pointer"
            />
          </div>
        </section>
      )}

      {/* Detailed Solutions Section with Strategy Tags, Spoiler-Free Mode & Personal Notes */}
      <section className="space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold text-slate-900">Detailed Solutions</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Inspect pacing strategy tags, add personal revision notes, or enable Spoiler-Free Re-Read mode.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 print:hidden">
            <button
              type="button"
              onClick={() => {
                setSpoilerFreeMode((p) => !p);
                setRevealedIds(new Set());
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors cursor-pointer whitespace-nowrap ${
                spoilerFreeMode
                  ? 'bg-[#1D4ED8] text-white border-[#1D4ED8]'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
            >
              {spoilerFreeMode ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              {spoilerFreeMode ? 'Spoiler-Free ON' : 'Hide Answers'}
            </button>

            <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg w-fit">
              {(
                [
                  { id: 'all', label: `All (${result.solutions.length})` },
                  { id: 'incorrect', label: `Incorrect (${result.incorrectCount})` },
                  { id: 'skipped', label: `Skipped (${result.skippedCount})` },
                  { id: 'correct', label: `Correct (${result.correctCount})` },
                  { id: 'bookmarked', label: `Bookmarked (${bookmarkedSolutionsCount})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setSolutionFilter(tab.id)}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    solutionFilter === tab.id
                      ? 'bg-[#FACC15] text-[#0F172A] shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Search & Topic Filter Row */}
        <div className="flex flex-col sm:flex-row sm:items-center gap-3 print:hidden">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={solutionSearch}
              onChange={(e) => setSolutionSearch(e.target.value)}
              placeholder="Search questions or explanations..."
              className="w-full pl-9 pr-3 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#1D4ED8]"
            />
          </div>
          {solutionTopics.length > 1 && (
            <select
              value={solutionTopicFilter}
              onChange={(e) => setSolutionTopicFilter(e.target.value)}
              className="px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg w-fit"
            >
              <option value="all">All Topics ({result.solutions.length})</option>
              {solutionTopics.map((topic) => (
                <option key={topic} value={topic}>
                  {topic}
                </option>
              ))}
            </select>
          )}
        </div>

        {filteredSolutions.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-sm text-slate-600">
            No questions match your current filter.
          </div>
        ) : (
          <div className="space-y-4">
            {filteredSolutions.map((sol, idx) => {
              const isBookmarked = bookmarkedIds.has(sol.id);
              const strategyTag = getStrategyTag(sol);
              const isHidden = spoilerFreeMode && !revealedIds.has(sol.id);
              const savedNote = notesById[sol.id];
              const isEditingNote = editingNoteId === sol.id;

              return (
                <div
                  key={sol.id}
                  className="bg-white border border-slate-200 rounded-xl p-6 space-y-4"
                >
                  <div className="flex items-start justify-between gap-4">
                    <div className="space-y-1.5">
                      <div className="text-xs text-slate-500 flex flex-wrap items-center gap-2">
                        <span className="font-mono font-semibold text-slate-800">Q{idx + 1}</span>
                        <span aria-hidden="true">·</span>
                        <span>{sol.topic}</span>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                          <Clock className="w-3 h-3" />
                          {sol.timeSpentSeconds ?? 0}s
                        </span>
                        {strategyTag && (
                          <span
                            className={`px-2 py-0.5 text-[11px] font-semibold rounded border ${strategyTag.cls}`}
                          >
                            {strategyTag.label}
                          </span>
                        )}
                      </div>
                      <p className="text-sm sm:text-base font-semibold text-slate-900 leading-relaxed whitespace-pre-line">
                        {sol.prompt}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <span
                        className={`inline-flex items-center gap-1 text-xs font-semibold ${
                          sol.outcome === 'correct'
                            ? 'text-[#059669]'
                            : sol.outcome === 'incorrect'
                            ? 'text-[#DC2626]'
                            : 'text-slate-500'
                        }`}
                      >
                        {sol.outcome === 'correct' ? (
                          <>
                            <CheckCircle2 className="w-4 h-4" />
                            Correct (+{result.positiveMarks})
                          </>
                        ) : sol.outcome === 'incorrect' ? (
                          <>
                            <XCircle className="w-4 h-4" />
                            Incorrect (-{result.negativeMarks})
                          </>
                        ) : (
                          <>
                            <MinusCircle className="w-4 h-4" />
                            Skipped (0)
                          </>
                        )}
                      </span>

                      {canUseAi && onAskAiDoubt && (
                        <button
                          type="button"
                          onClick={() =>
                            onAskAiDoubt(
                              `Explain this ${examName} (${sol.topic}) question step-by-step with a fast exam shortcut:\n\n${sol.prompt}\n\nOptions:\n(A) ${sol.options[0]}\n(B) ${sol.options[1]}\n(C) ${sol.options[2]}\n(D) ${sol.options[3]}`
                            )
                          }
                          title="Ask Gemini AI Doubt Solver about this question"
                          className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-[#1D4ED8] bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg transition-colors cursor-pointer print:hidden"
                        >
                          <BrainCircuit className="w-3.5 h-3.5" />
                          <span className="hidden sm:inline">Ask AI</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => {
                          setEditingNoteId(isEditingNote ? null : sol.id);
                          setNoteDraft(savedNote || '');
                        }}
                        title="Add personal study note"
                        className={`p-1.5 rounded-lg border transition-colors cursor-pointer print:hidden ${
                          savedNote
                            ? 'border-amber-300 bg-amber-50 text-[#B45309]'
                            : 'border-slate-200 text-slate-500 hover:bg-slate-50'
                        }`}
                      >
                        <StickyNote className="w-3.5 h-3.5" />
                      </button>

                      <button
                        type="button"
                        onClick={() => handleToggleBookmark(sol)}
                        title={isBookmarked ? 'Remove bookmark' : 'Bookmark to Revision Vault'}
                        className={`p-1.5 rounded-lg border transition-colors cursor-pointer print:hidden ${
                          isBookmarked
                            ? 'border-[#1D4ED8] bg-blue-50 text-[#1D4ED8]'
                            : 'border-slate-200 text-slate-500 hover:bg-slate-50'
                        }`}
                      >
                        <Bookmark className={`w-3.5 h-3.5 ${isBookmarked ? 'fill-current' : ''}`} />
                      </button>
                    </div>
                  </div>

                  {sol.passageOrSetData && (
                    <div className="p-3.5 rounded-lg bg-[#FFFDF7] border border-amber-200/80 text-xs text-slate-700 leading-relaxed whitespace-pre-line">
                      <strong className="text-[#B45309] block mb-1">Passage / Data Set:</strong>
                      {sol.passageOrSetData}
                    </div>
                  )}

                  {sol.statements && sol.statements.length > 0 && (
                    <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 space-y-1 text-xs text-slate-800">
                      {sol.statements.map((stmt, stIdx) => (
                        <p key={stIdx}>
                          <strong className="font-mono text-[#B45309] mr-1.5">{stIdx + 1}.</strong>
                          {stmt}
                        </p>
                      ))}
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                    {sol.options.map((opt, optIdx) => {
                      const isCorrect = optIdx === sol.correctIndex;
                      const isPicked = optIdx === sol.selectedOption;
                      let cls = 'border-slate-100 bg-slate-50/60 text-slate-700';
                      if (!isHidden) {
                        if (isCorrect) {
                          cls = 'border-emerald-200 bg-emerald-50/70 text-[#059669] font-medium';
                        } else if (isPicked && !isCorrect) {
                          cls = 'border-red-200 bg-red-50/70 text-[#DC2626] font-medium';
                        }
                      }
                      return (
                        <div
                          key={optIdx}
                          className={`px-3.5 py-2.5 rounded-lg border flex items-start gap-2 ${cls}`}
                        >
                          <span className="font-mono font-semibold shrink-0">
                            {OPTION_LETTERS[optIdx]}.
                          </span>
                          <span className="flex-1">{opt}</span>
                        </div>
                      );
                    })}
                  </div>

                  {isHidden ? (
                    <button
                      type="button"
                      onClick={() => setRevealedIds((prev) => new Set(prev).add(sol.id))}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-[#0F172A] bg-[#FEF9C3] hover:bg-[#FACC15] border border-amber-300 rounded-lg cursor-pointer print:hidden"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      Reveal Answer &amp; Explanation
                    </button>
                  ) : (
                    <div className="space-y-2.5">
                      <div className="p-4 rounded-lg bg-slate-50 border border-slate-100 text-xs text-slate-700 leading-relaxed">
                        <strong className="text-slate-900">Explanation:</strong> {sol.explanation}
                      </div>
                      {sol.shortcutTip && (
                        <div className="p-3.5 rounded-lg bg-[#FEF9C3]/75 border border-amber-300 text-xs text-[#0F172A] leading-relaxed flex items-start gap-2">
                          <Zap className="w-4 h-4 text-[#B45309] shrink-0 mt-0.5" />
                          <div>
                            <strong className="font-bold">Exam Shortcut Tip:</strong> {sol.shortcutTip}
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Personal Revision Note Display / Editor */}
                  {savedNote && !isEditingNote && (
                    <div className="p-3.5 rounded-lg bg-amber-50/70 border border-amber-200 text-xs text-amber-950 flex items-start justify-between gap-3">
                      <div>
                        <strong className="text-[#B45309]">My Revision Note:</strong> {savedNote}
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingNoteId(sol.id);
                          setNoteDraft(savedNote);
                        }}
                        className="text-[11px] font-semibold text-[#1D4ED8] hover:underline shrink-0 cursor-pointer print:hidden"
                      >
                        Edit
                      </button>
                    </div>
                  )}

                  {isEditingNote && (
                    <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 space-y-2.5 print:hidden">
                      <textarea
                        rows={2}
                        value={noteDraft}
                        onChange={(e) => setNoteDraft(e.target.value)}
                        placeholder="Write a shortcut formula, trap reminder, or personal note (syncs to Revision Notebook)..."
                        className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#1D4ED8] resize-none"
                      />
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setEditingNoteId(null)}
                          className="px-3 py-1.5 text-xs font-medium text-slate-600 cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSaveNote(sol)}
                          className="px-3.5 py-1.5 text-xs font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg cursor-pointer"
                        >
                          Save Note
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Post-Test Learner Discussion & Question Doubt Comments */}
      <TestCommentsSection
        scopeType="test"
        scopeId={test.id}
        scopeTitle={test.title}
        user={user ?? null}
        displayName={displayName}
        onSignIn={onSignInToSave}
        onOpenLegal={onOpenLegal}
      />

      <ShareScorecardModal
        isOpen={shareOpen}
        siteTitle={siteTitle}
        domain={domain}
        examName={examName}
        test={test}
        result={result}
        onClose={() => setShareOpen(false)}
      />
    </div>
  );
}
