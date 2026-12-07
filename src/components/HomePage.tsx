import { useEffect, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  ArrowRight,
  Award,
  BookOpen,
  Calendar,
  CheckCircle2,
  ChevronRight,
  Clock,
  Crown,
  Flag,
  Flame,
  Pencil,
  Play,
  Search,
  Sparkles,
  Target,
  Trash2,
  X,
  Zap,
} from 'lucide-react';
import { motion } from 'motion/react';
import {
  getChildExams,
  getDescendantExamIds,
  getFullExamPathLabel,
  getRootExams,
  sortExams,
} from '../lib/examTree';
import {
  computeGamificationProfile,
  estimateTestRewardXp,
  type MilestoneBadge,
} from '../lib/gamification';
import {
  clearExamDraft,
  listActiveExamDrafts,
  loadStudyGoal,
  saveStudyGoal,
  type ExamSessionDraft,
  type StudyGoalConfig,
} from '../lib/studyVault';
import {
  formatDateShort,
  getActivePassScopes,
  getDaysRemaining,
  hasActivePass,
  type Exam,
  type ExamMode,
  type MockTest,
  type PassPlan,
  type PassPurchase,
  type SiteSettings,
  type Subject,
  type TestAttempt,
  type TestType,
  type UserProfile,
} from '../types/platform';
import { GamifiedJourneyTrack } from './GamifiedJourneyTrack';
import { QuizCover } from './QuizCover';

const HERO_CALM_IMG = '/src/assets/images/hero_edtech_calm_1796569291753.jpg';
const BANKING_TRACK_IMG = '/src/assets/images/track_banking_exam_1796569290190.jpg';
const LEVEL_EMBLEM_IMG = '/src/assets/images/gamify_level_emblem_1796569290912.jpg';

interface HomePageProps {
  siteSettings: SiteSettings;
  exams: Exam[];
  subjects: Subject[];
  tests: MockTest[];
  passPlans: PassPlan[];
  userAttempts: TestAttempt[];
  userPasses: PassPurchase[];
  attemptCountsByTest: Record<string, number>;
  loading: boolean;
  user: User | null;
  profile: UserProfile | null;
  isAdmin: boolean;
  seeding: boolean;
  onSignIn: () => void;
  onOpenExam: (examId: string, initialTab?: TestType) => void;
  onStartTest: (test: MockTest) => void;
  onResumeDraft: (test: MockTest, mode: ExamMode) => void;
  onOpenFormulaSheet: () => void;
  onOpenDoubtSolver: () => void;
  onOpenStudyCoach: () => void;
  onBuyPlan: (plan: PassPlan) => void;
  onNavigatePasses: () => void;
  onOpenSearch: () => void;
  onSeedDemoData: () => void;
}

function BadgeIcon({ iconKey, className }: { iconKey: MilestoneBadge['iconKey']; className?: string }) {
  switch (iconKey) {
    case 'flame':
      return <Flame className={className} />;
    case 'target':
      return <Target className={className} />;
    case 'award':
      return <Award className={className} />;
    case 'zap':
      return <Zap className={className} />;
    case 'crown':
      return <Crown className={className} />;
    default:
      return <Flag className={className} />;
  }
}

export function HomePage({
  siteSettings,
  exams,
  subjects,
  tests,
  passPlans,
  userAttempts,
  userPasses,
  loading,
  user,
  profile,
  isAdmin,
  seeding,
  onOpenExam,
  onStartTest,
  onResumeDraft,
  onOpenFormulaSheet,
  onOpenDoubtSolver,
  onOpenStudyCoach,
  onNavigatePasses,
  onOpenSearch,
  onSeedDemoData,
}: HomePageProps) {
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [bankingImgFailed, setBankingImgFailed] = useState(false);
  const [emblemImgFailed, setEmblemImgFailed] = useState(false);
  const [inlineSearch, setInlineSearch] = useState('');
  const [featuredClerkTab, setFeaturedClerkTab] = useState<'subject' | 'sectional' | 'full'>('subject');
  const [activeDrafts, setActiveDrafts] = useState<ExamSessionDraft[]>(() =>
    listActiveExamDrafts(user?.uid)
  );
  const [studyGoal, setStudyGoal] = useState<StudyGoalConfig>(() => loadStudyGoal(user?.uid));
  const [goalModalOpen, setGoalModalOpen] = useState(false);
  const [badgesModalOpen, setBadgesModalOpen] = useState(false);
  const [goalDraft, setGoalDraft] = useState<StudyGoalConfig>(() => loadStudyGoal(user?.uid));

  useEffect(() => {
    setActiveDrafts(listActiveExamDrafts(user?.uid));
    const loaded = loadStudyGoal(user?.uid);
    setStudyGoal(loaded);
    setGoalDraft(loaded);
  }, [user?.uid]);

  const activePass = hasActivePass(profile);
  const daysLeft = getDaysRemaining(profile);
  const passScopes = useMemo(
    () => getActivePassScopes(profile, userPasses),
    [profile, userPasses]
  );
  const hasCourseAccess = isAdmin || passScopes.hasAnyActive;
  const hasBankingAccess =
    isAdmin || passScopes.hasAllAccess || passScopes.categories.includes('banking');

  // Authentic Gamification Profile derived from real user attempts & live Admin gamification settings
  const gameProfile = useMemo(
    () => computeGamificationProfile(userAttempts, siteSettings),
    [userAttempts, siteSettings]
  );

  const activeExams = useMemo(() => sortExams(exams.filter((e) => e.isActive)), [exams]);
  const rootExams = useMemo(() => {
    const roots = getRootExams(activeExams);
    return [...roots].sort((a, b) => {
      const aBank = a.category === 'banking' || a.name.toLowerCase().includes('bank') ? 0 : 1;
      const bBank = b.category === 'banking' || b.name.toLowerCase().includes('bank') ? 0 : 1;
      if (aBank !== bBank) return aBank - bBank;
      return a.sortOrder - b.sortOrder;
    });
  }, [activeExams]);
  const publishedTests = useMemo(() => tests.filter((t) => t.isPublished), [tests]);

  // Primary Banking-first hierarchy (Bank Exam -> SBI Exam -> Clerk Exam)
  const featuredBankingPath = useMemo(() => {
    const bankRoot =
      rootExams.find((e) => e.category === 'banking' || e.name.toLowerCase().includes('bank')) ??
      rootExams[0];
    if (!bankRoot) return null;

    const orgChildren = getChildExams(activeExams, bankRoot.id);
    const sbiOrg =
      orgChildren.find((e) => e.name.toLowerCase().includes('sbi')) ?? orgChildren[0] ?? null;
    if (!sbiOrg) return { root: bankRoot, org: null as Exam | null, leaf: null as Exam | null };

    const leafChildren = getChildExams(activeExams, sbiOrg.id);
    const clerkLeaf =
      leafChildren.find((e) => e.name.toLowerCase().includes('clerk')) ?? leafChildren[0] ?? null;

    return { root: bankRoot, org: sbiOrg, leaf: clerkLeaf };
  }, [rootExams, activeExams]);

  // Sibling organizations inside Bank Exam (e.g. IBPS, RBI) so users can hop cleanly without duplicating cards
  const otherBankingOrgs = useMemo(() => {
    if (!featuredBankingPath) return [];
    return getChildExams(activeExams, featuredBankingPath.root.id);
  }, [activeExams, featuredBankingPath]);

  const featuredLeafTests = useMemo(() => {
    const targetId =
      featuredBankingPath?.leaf?.id ||
      featuredBankingPath?.org?.id ||
      featuredBankingPath?.root?.id;
    if (!targetId) return [];
    const targetIds = featuredBankingPath?.leaf
      ? new Set([featuredBankingPath.leaf.id])
      : getDescendantExamIds(activeExams, targetId);
    return publishedTests.filter((t) => targetIds.has(t.examId));
  }, [featuredBankingPath, activeExams, publishedTests]);

  const featuredTabCounts = useMemo(
    () => ({
      subject: featuredLeafTests.filter((t) => t.testType === 'subject').length,
      sectional: featuredLeafTests.filter((t) => t.testType === 'sectional').length,
      full: featuredLeafTests.filter((t) => t.testType === 'full').length,
    }),
    [featuredLeafTests]
  );

  const featuredTabTests = useMemo(
    () => featuredLeafTests.filter((t) => t.testType === featuredClerkTab),
    [featuredLeafTests, featuredClerkTab]
  );

  // Other root categories ONLY (zero duplication of the Bank Exam already featured above!)
  const otherRootCategories = useMemo(() => {
    if (!featuredBankingPath) return rootExams;
    return rootExams.filter((r) => r.id !== featuredBankingPath.root.id);
  }, [rootExams, featuredBankingPath]);

  const completedTestIds = useMemo(
    () => new Set(userAttempts.map((a) => a.testId)),
    [userAttempts]
  );

  const isSearching = inlineSearch.trim().length > 0;
  const searchMatchedExams = useMemo(() => {
    const q = inlineSearch.trim().toLowerCase();
    if (!q) return [];
    return activeExams.filter((exam) => {
      const subtreeIds = getDescendantExamIds(activeExams, exam.id);
      const matchingTest = publishedTests.some(
        (t) =>
          subtreeIds.has(t.examId) &&
          (t.title.toLowerCase().includes(q) ||
            t.sectionLabel.toLowerCase().includes(q) ||
            (t.topicLabel?.toLowerCase().includes(q) ?? false))
      );
      const fullPath = getFullExamPathLabel(activeExams, exam.id).toLowerCase();
      return (
        exam.name.toLowerCase().includes(q) ||
        exam.shortCode.toLowerCase().includes(q) ||
        exam.description.toLowerCase().includes(q) ||
        fullPath.includes(q) ||
        matchingTest
      );
    });
  }, [inlineSearch, activeExams, publishedTests]);

  const activePlans = useMemo(() => passPlans.filter((p) => p.isActive), [passPlans]);
  const lowestPlan = useMemo(() => {
    if (activePlans.length === 0) return null;
    return activePlans.reduce((best, p) => (p.priceInr < best.priceInr ? p : best), activePlans[0]);
  }, [activePlans]);

  // Daily Quest / Free Speed Drill
  const dailyDoseTest = useMemo(() => {
    if (siteSettings.dailyQuizTestId) {
      const configured = publishedTests.find((t) => t.id === siteSettings.dailyQuizTestId);
      if (configured) return configured;
    }
    return (
      publishedTests.find((t) => t.isDailyDose) ??
      publishedTests.find((t) => t.isFreeSample) ??
      null
    );
  }, [publishedTests, siteSettings.dailyQuizTestId]);

  // Next unattempted test for the primary Hero CTA ("Play Next Stage")
  const primaryLaunchTest = useMemo(() => {
    const unattemptedFeatured = featuredLeafTests.find(
      (t) => !completedTestIds.has(t.id) && t.questionCount > 0
    );
    if (unattemptedFeatured) return unattemptedFeatured;
    if (dailyDoseTest && dailyDoseTest.questionCount > 0) return dailyDoseTest;
    return publishedTests.find((t) => t.questionCount > 0) ?? null;
  }, [featuredLeafTests, completedTestIds, dailyDoseTest, publishedTests]);

  const latestResumeItem = useMemo(() => {
    for (const draft of activeDrafts) {
      const matched = publishedTests.find((t) => t.id === draft.testId);
      if (matched) return { draft, test: matched };
    }
    return null;
  }, [activeDrafts, publishedTests]);

  const todayQuestionsSolved = useMemo(() => {
    const today = new Date();
    const y = today.getFullYear();
    const m = today.getMonth();
    const d = today.getDate();
    return userAttempts.reduce((sum, a) => {
      const dt = a.completedAt?.toDate?.();
      if (!dt) return sum;
      if (dt.getFullYear() === y && dt.getMonth() === m && dt.getDate() === d) {
        return sum + a.correctCount + a.incorrectCount;
      }
      return sum;
    }, 0);
  }, [userAttempts]);

  const daysToTargetExam = useMemo(() => {
    const targetMs = new Date(`${studyGoal.targetExamDateIso}T00:00:00`).getTime();
    if (!Number.isFinite(targetMs)) return 0;
    const nowStart = new Date();
    nowStart.setHours(0, 0, 0, 0);
    return Math.max(0, Math.ceil((targetMs - nowStart.getTime()) / (24 * 60 * 60 * 1000)));
  }, [studyGoal.targetExamDateIso]);

  const dailyGoalPct = Math.min(
    100,
    Math.round((todayQuestionsSolved / Math.max(1, studyGoal.dailyQuestionGoal)) * 100)
  );

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-10">
      {/* 1. SERENE HERO + INTEGRATED GAMIFIED LEVEL BAR */}
      <section className="relative overflow-hidden rounded-3xl sv-hero-wash border border-indigo-100/80 shadow-[0_6px_28px_-10px_rgba(79,70,229,0.12)]">
        {/* Soft decorative geometric shapes (gentle, never distracting) */}
        <svg
          aria-hidden="true"
          className="pointer-events-none absolute -right-12 -top-12 w-72 h-72 text-indigo-200/35"
          viewBox="0 0 200 200"
          fill="none"
        >
          <circle cx="100" cy="100" r="88" stroke="currentColor" strokeWidth="1.5" />
          <circle cx="100" cy="100" r="60" stroke="currentColor" strokeWidth="1" strokeDasharray="4 6" />
        </svg>

        <div className="relative grid grid-cols-1 lg:grid-cols-12 items-stretch">
          <div className="lg:col-span-7 p-7 sm:p-10 flex flex-col justify-between gap-7">
            <div className="space-y-4">
              <p className="text-xs font-medium text-indigo-700/80">
                {siteSettings.domain || 'scorevault.in'} · Gamified Mock Tests · Instant Analytics
              </p>
              <h1 className="text-3xl sm:text-[2.75rem] font-bold tracking-tight text-slate-900 leading-[1.09] [text-wrap:balance]">
                {siteSettings.heroHeadline}
              </h1>
              <p className="text-sm sm:text-base text-slate-600 leading-relaxed max-w-xl">
                {siteSettings.heroSubtitle}
              </p>
            </div>

            <div className="space-y-5">
              <div className="flex flex-wrap items-center gap-3.5">
                <button
                  type="button"
                  onClick={() => {
                    if (primaryLaunchTest) {
                      onStartTest(primaryLaunchTest);
                    } else {
                      document.getElementById('exams-section')?.scrollIntoView({ behavior: 'smooth' });
                    }
                  }}
                  className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-[#4F46E5] hover:bg-[#4338CA] rounded-xl shadow-sm transition-colors whitespace-nowrap cursor-pointer"
                >
                  <Play className="w-4 h-4 fill-current" />
                  {userAttempts.length > 0 ? 'Play Next Stage' : 'Start Free Practice'}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    document.getElementById('exams-section')?.scrollIntoView({ behavior: 'smooth' });
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-3 text-sm font-semibold text-slate-700 hover:text-[#4F46E5] bg-white/80 hover:bg-white border border-slate-200/80 rounded-xl transition-colors whitespace-nowrap cursor-pointer"
                >
                  Browse Exam Tracks
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>

              {/* Clean Gamified Player Strip (Compact & Motivating, Zero Clutter) */}
              {(user || userAttempts.length > 0) && (
                <div className="pt-4 border-t border-indigo-100/80 flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-11 h-11 rounded-xl overflow-hidden border border-amber-200/80 bg-white shrink-0 shadow-2xs">
                      {!emblemImgFailed ? (
                        <img
                          src={LEVEL_EMBLEM_IMG}
                          alt={`Level ${gameProfile.level} ${gameProfile.title} emblem`}
                          referrerPolicy="no-referrer"
                          onError={() => setEmblemImgFailed(true)}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center bg-indigo-50 text-[#4F46E5]">
                          <Crown className="w-5 h-5" />
                        </div>
                      )}
                    </div>
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2 text-xs">
                        <span className="font-bold text-slate-900">
                          Level {gameProfile.level} · {gameProfile.title}
                        </span>
                        <span aria-hidden="true" className="text-slate-300">
                          ·
                        </span>
                        <span className="font-mono font-semibold text-[#4F46E5] tabular-nums">
                          {gameProfile.totalXp} XP
                        </span>
                      </div>
                      <div className="flex items-center gap-2.5">
                        <div className="w-36 sm:w-44 h-2 bg-indigo-100/90 rounded-full overflow-hidden">
                          <div
                            className="h-full bg-gradient-to-r from-[#4F46E5] to-[#0D9488] rounded-full transition-all duration-300"
                            style={{ width: `${Math.max(6, gameProfile.levelProgressPct)}%` }}
                          />
                        </div>
                        <span className="text-[11px] text-slate-500 font-mono tabular-nums whitespace-nowrap">
                          {gameProfile.nextLevelTitle
                            ? `${gameProfile.xpNeededForNext} XP to ${gameProfile.nextLevelTitle}`
                            : 'Max Tier'}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 text-xs">
                    <span className="inline-flex items-center gap-1 font-mono font-semibold text-amber-700 tabular-nums">
                      <Flame className="w-4 h-4 text-amber-500" />
                      {gameProfile.currentStreakDays}d streak
                    </span>
                    <button
                      type="button"
                      onClick={() => setBadgesModalOpen(true)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-indigo-700 bg-white hover:bg-indigo-50 border border-indigo-200/80 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <Award className="w-3.5 h-3.5" />
                      {gameProfile.unlockedBadgeCount}/{gameProfile.badges.length} Badges
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="lg:col-span-5 relative min-h-[250px] lg:min-h-full overflow-hidden border-t lg:border-t-0 lg:border-l border-indigo-100/70 bg-indigo-50/40">
            {!heroImgFailed ? (
              <img
                src={HERO_CALM_IMG}
                alt="Calm sunlit study desk designed for focused competitive exam mock tests"
                referrerPolicy="no-referrer"
                onError={() => setHeroImgFailed(true)}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full bg-gradient-to-br from-indigo-100 via-slate-50 to-teal-50 flex items-center justify-center p-8 text-indigo-900 font-display text-2xl font-bold">
                {siteSettings.siteTitle || 'ScoreVault'}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Optional Auto-Saved In-Progress Test Recovery Bar (Shown ONLY when a draft exists) */}
      {latestResumeItem && (
        <section className="bg-indigo-50/70 border border-indigo-200/80 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-0.5">
            <p className="text-xs font-semibold text-[#4F46E5] flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5" />
              Continue Your Saved Attempt ({latestResumeItem.draft.mode === 'timed' ? 'Timed' : 'Practice'})
            </p>
            <h2 className="text-sm sm:text-base font-bold text-slate-900">
              {latestResumeItem.test.title}
            </h2>
            <p className="text-xs text-slate-600 font-mono tabular-nums">
              {Object.keys(latestResumeItem.draft.answers || {}).length} /{' '}
              {latestResumeItem.test.questionCount} answered
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                clearExamDraft(user?.uid, latestResumeItem.draft.testId, latestResumeItem.draft.mode);
                setActiveDrafts(listActiveExamDrafts(user?.uid));
              }}
              className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium text-slate-600 hover:text-[#DC2626] bg-white border border-slate-200 rounded-xl cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Discard
            </button>
            <button
              type="button"
              onClick={() => onResumeDraft(latestResumeItem.test, latestResumeItem.draft.mode)}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-[#4F46E5] hover:bg-[#4338CA] rounded-xl cursor-pointer whitespace-nowrap"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              Resume Test
            </button>
          </div>
        </section>
      )}

      {/* 1.5 ANIMATED GAMIFIED JOURNEY TRACK (Owner/Admin configurable) */}
      {gameProfile.config.enabled && (
        <GamifiedJourneyTrack
          trackTitle={gameProfile.config.trackTitle}
          moverStyle={gameProfile.config.trackMoverStyle}
          totalLevels={gameProfile.totalTrackLevels}
          currentStage={gameProfile.trackStage}
          animateFromStage={Math.max(1, gameProfile.trackStage - 1)}
          passedStages={gameProfile.passedStageNumbers}
          completedStages={gameProfile.completedStageNumbers}
          totalXp={gameProfile.totalXp}
          streakDays={gameProfile.currentStreakDays}
          advanceWithoutPassing={gameProfile.config.advanceWithoutPassing}
          onActionCta={
            primaryLaunchTest ? () => onStartTest(primaryLaunchTest) : undefined
          }
          actionCtaLabel={
            primaryLaunchTest
              ? `Advance to Lv.${Math.min(gameProfile.totalTrackLevels, gameProfile.trackStage + 1)}`
              : undefined
          }
        />
      )}

      {/* 2. UNIFIED EXAM HUB (Clean Banking-First Stages + Other Tracks — Zero Repetition!) */}
      <section id="exams-section" className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h2 className="text-2xl font-bold text-slate-900">Exam Practice Hub</h2>
            <p className="text-sm text-slate-600 mt-1">
              Clear stages one by one to earn XP, unlock badges, and build real exam-day speed.
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            <div className="relative w-full sm:w-64">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={inlineSearch}
                onChange={(e) => setInlineSearch(e.target.value)}
                placeholder="Search SBI Clerk, UPSC, tests..."
                className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm bg-white border border-slate-200/90 rounded-xl focus:outline-none focus:border-[#4F46E5]"
              />
            </div>

            <button
              type="button"
              onClick={onOpenSearch}
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-600 bg-white hover:bg-slate-50 border border-slate-200/90 rounded-xl transition-colors cursor-pointer whitespace-nowrap"
            >
              <span>Jump</span>
              <kbd className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-500">
                ⌘K
              </kbd>
            </button>

            {isAdmin && activeExams.length === 0 && (
              <button
                type="button"
                disabled={seeding}
                onClick={onSeedDemoData}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-[#4F46E5] hover:bg-[#4338CA] disabled:opacity-60 rounded-xl cursor-pointer whitespace-nowrap"
              >
                <Sparkles className="w-4 h-4" />
                {seeding ? 'Seeding...' : 'Seed Bank Exams'}
              </button>
            )}
          </div>
        </div>

        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {[1, 2, 3].map((n) => (
              <div key={n} className="sv-card rounded-2xl p-6 space-y-3 animate-pulse">
                <div className="h-4 w-28 bg-slate-100 rounded" />
                <div className="h-6 w-3/4 bg-slate-100 rounded" />
                <div className="h-12 w-full bg-slate-100 rounded" />
              </div>
            ))}
          </div>
        ) : isSearching ? (
          searchMatchedExams.length === 0 ? (
            <div className="sv-card rounded-2xl p-10 text-center space-y-3">
              <h3 className="text-base font-bold text-slate-900">No exams matched &ldquo;{inlineSearch}&rdquo;</h3>
              <button
                type="button"
                onClick={() => setInlineSearch('')}
                className="px-4 py-2 text-xs font-semibold text-[#4F46E5] bg-indigo-50 rounded-xl cursor-pointer"
              >
                Clear Search
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {searchMatchedExams.map((exam) => {
                const subIds = getDescendantExamIds(activeExams, exam.id);
                const subTests = publishedTests.filter((t) => subIds.has(t.examId));
                return (
                  <article
                    key={exam.id}
                    onClick={() => onOpenExam(exam.id)}
                    className="group sv-card hover:border-indigo-300 rounded-2xl p-5 flex flex-col justify-between gap-4 cursor-pointer transition-all"
                  >
                    <div>
                      <p className="text-xs text-slate-500">
                        {getFullExamPathLabel(activeExams, exam.id)}
                      </p>
                      <h3 className="mt-1.5 text-lg font-bold text-slate-900 group-hover:text-[#4F46E5] transition-colors">
                        {exam.name}
                      </h3>
                      <p className="mt-1 text-xs text-slate-600 line-clamp-2">{exam.description}</p>
                    </div>
                    <div className="flex items-center justify-between pt-3 border-t border-slate-100 text-xs">
                      <span className="font-mono text-slate-500 tabular-nums">
                        {subTests.length} Tests
                      </span>
                      <span className="font-semibold text-[#4F46E5] inline-flex items-center gap-1">
                        Open Track <ArrowRight className="w-3.5 h-3.5" />
                      </span>
                    </div>
                  </article>
                );
              })}
            </div>
          )
        ) : activeExams.length === 0 ? (
          <div className="sv-card rounded-2xl p-10 text-center space-y-2">
            <h3 className="text-base font-bold text-slate-900">Exam library is being prepared</h3>
            <p className="text-xs text-slate-500">
              {isAdmin
                ? 'Click "Seed Bank Exams" above or open Admin Panel to create categories.'
                : 'Practice tracks will appear here shortly.'}
            </p>
          </div>
        ) : (
          <div className="space-y-6">
            {/* Primary Banking-First Track (Bank Exam -> SBI Exam -> Clerk Exam) */}
            {featuredBankingPath && (
              <div className="sv-card rounded-3xl overflow-hidden">
                {/* Soft Illustrated Track Header */}
                <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch bg-gradient-to-r from-[#EEF2FF] via-[#F5F7FF] to-[#ECFEFF]/70 border-b border-indigo-100/80">
                  <div className="lg:col-span-8 p-6 sm:p-7 flex flex-col justify-between gap-4">
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center gap-1.5 text-xs font-semibold text-indigo-700">
                        <button
                          type="button"
                          onClick={() => onOpenExam(featuredBankingPath.root.id)}
                          className="hover:underline cursor-pointer"
                        >
                          {featuredBankingPath.root.name}
                        </button>
                        {featuredBankingPath.org && (
                          <>
                            <ChevronRight className="w-3.5 h-3.5 text-indigo-300" />
                            <button
                              type="button"
                              onClick={() => onOpenExam(featuredBankingPath.org!.id)}
                              className="hover:underline cursor-pointer"
                            >
                              {featuredBankingPath.org.name}
                            </button>
                          </>
                        )}
                        {featuredBankingPath.leaf && (
                          <>
                            <ChevronRight className="w-3.5 h-3.5 text-indigo-300" />
                            <span className="text-slate-900 font-bold">
                              {featuredBankingPath.leaf.name}
                            </span>
                          </>
                        )}
                      </div>

                      <h3 className="text-xl sm:text-2xl font-bold text-slate-900">
                        {featuredBankingPath.org && featuredBankingPath.leaf
                          ? `${featuredBankingPath.org.name} · ${featuredBankingPath.leaf.name}`
                          : featuredBankingPath.root.name}
                      </h3>

                      <p className="text-xs sm:text-sm text-slate-600 max-w-xl">
                        {featuredBankingPath.leaf?.description ||
                          featuredBankingPath.root.description}
                      </p>
                    </div>

                    {/* Quick Org Switchers inside Bank Exam (if SBI + IBPS + RBI exist) */}
                    <div className="flex flex-wrap items-center gap-2">
                      {otherBankingOrgs.length > 1 &&
                        otherBankingOrgs.slice(0, 5).map((org) => (
                          <button
                            key={org.id}
                            type="button"
                            onClick={() => onOpenExam(org.id)}
                            className="px-3 py-1.5 text-xs font-semibold text-slate-700 hover:text-[#4F46E5] bg-white/90 hover:bg-white border border-indigo-100 rounded-xl transition-colors cursor-pointer whitespace-nowrap"
                          >
                            {org.name}
                          </button>
                        ))}
                      <button
                        type="button"
                        onClick={() =>
                          onOpenExam(
                            (
                              featuredBankingPath.leaf ||
                              featuredBankingPath.org ||
                              featuredBankingPath.root
                            ).id,
                            featuredClerkTab
                          )
                        }
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-[#4F46E5] hover:bg-[#4338CA] rounded-xl transition-colors cursor-pointer whitespace-nowrap"
                      >
                        Open Full Track
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="hidden lg:block lg:col-span-4 relative overflow-hidden border-l border-indigo-100/70">
                    {!bankingImgFailed ? (
                      <img
                        src={BANKING_TRACK_IMG}
                        alt="Banking and finance exam preparation illustration"
                        referrerPolicy="no-referrer"
                        onError={() => setBankingImgFailed(true)}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full bg-indigo-100/60" />
                    )}
                  </div>
                </div>

                {/* 3 Organized Tabs Inside Clerk Exam */}
                <div className="px-5 sm:px-7 pt-3 border-b border-slate-100 flex items-center gap-2 overflow-x-auto bg-white">
                  {(
                    [
                      { id: 'subject', label: 'Topic-Wise Tests', count: featuredTabCounts.subject },
                      { id: 'sectional', label: 'Sectional Tests', count: featuredTabCounts.sectional },
                      { id: 'full', label: 'Full-Length Tests', count: featuredTabCounts.full },
                    ] as const
                  ).map((tab) => {
                    const isActive = featuredClerkTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setFeaturedClerkTab(tab.id)}
                        className={`px-4 py-2.5 text-xs sm:text-sm font-semibold border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          isActive
                            ? 'border-[#4F46E5] text-[#4F46E5]'
                            : 'border-transparent text-slate-500 hover:text-slate-900'
                        }`}
                      >
                        {tab.label}
                        <span className="ml-1.5 font-mono text-[11px] text-slate-400 tabular-nums">
                          ({tab.count})
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* Gamified Stage Cards */}
                <div className="p-5 sm:p-7 bg-white">
                  {featuredTabTests.length === 0 ? (
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 py-3 text-xs text-slate-500">
                      <span>No tests published in this tab yet.</span>
                      <button
                        type="button"
                        onClick={() =>
                          onOpenExam(
                            (
                              featuredBankingPath.leaf ||
                              featuredBankingPath.org ||
                              featuredBankingPath.root
                            ).id,
                            featuredClerkTab
                          )
                        }
                        className="font-semibold text-[#4F46E5] hover:underline cursor-pointer"
                      >
                        View all track tests →
                      </button>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      {featuredTabTests.slice(0, 6).map((test, idx) => {
                        const isDone = completedTestIds.has(test.id);
                        const rewardXp = estimateTestRewardXp(test, siteSettings);
                        return (
                          <motion.article
                            key={test.id}
                            initial={{ opacity: 0, y: 8 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ duration: 0.18, delay: Math.min(idx * 0.04, 0.2) }}
                            className={`rounded-2xl p-4 sm:p-5 border flex flex-col justify-between gap-4 transition-all ${
                              isDone
                                ? 'bg-teal-50/35 border-teal-200/80 hover:border-teal-300'
                                : 'bg-[#FAFBFD] border-slate-200/80 hover:border-indigo-300 hover:bg-white'
                            }`}
                          >
                            <div className="space-y-2">
                              <div className="flex items-center justify-between gap-2 text-xs">
                                <span className="font-mono font-semibold text-slate-500 tabular-nums">
                                  Stage {idx + 1} · {test.topicLabel || test.sectionLabel}
                                </span>
                                <span className="font-mono text-[11px] font-semibold text-amber-700 tabular-nums shrink-0">
                                  +{rewardXp} XP
                                </span>
                              </div>

                              <h4 className="text-sm font-bold text-slate-900 line-clamp-2 leading-snug">
                                {test.title}
                              </h4>

                              <p className="text-[11px] font-mono tabular-nums text-slate-500">
                                {test.questionCount} Qs · {test.durationMinutes} min ·{' '}
                                {test.isFreeSample
                                  ? 'Free'
                                  : test.freePreviewCount && test.freePreviewCount > 0
                                  ? `${test.freePreviewCount} Free Qs`
                                  : 'Pass'}
                              </p>
                            </div>

                            <div className="flex items-center justify-between gap-2 pt-3 border-t border-slate-200/60">
                              <span
                                className={`inline-flex items-center gap-1 text-[11px] font-semibold ${
                                  isDone ? 'text-[#0D9488]' : 'text-slate-500'
                                }`}
                              >
                                {isDone ? (
                                  <>
                                    <CheckCircle2 className="w-3.5 h-3.5" />
                                    Cleared
                                  </>
                                ) : (
                                  'Ready'
                                )}
                              </span>

                              <button
                                type="button"
                                onClick={() => onStartTest(test)}
                                className={`inline-flex items-center gap-1 px-3.5 py-1.5 text-xs font-semibold rounded-xl transition-colors cursor-pointer whitespace-nowrap ${
                                  isDone
                                    ? 'text-[#0D9488] bg-white hover:bg-teal-50 border border-teal-200'
                                    : 'text-white bg-[#4F46E5] hover:bg-[#4338CA]'
                                }`}
                              >
                                {isDone ? 'Replay' : 'Play Stage'}
                                <ArrowRight className="w-3 h-3" />
                              </button>
                            </div>
                          </motion.article>
                        );
                      })}
                    </div>
                  )}

                  {featuredTabTests.length > 6 && (
                    <div className="mt-5 pt-3 border-t border-slate-100 flex justify-end">
                      <button
                        type="button"
                        onClick={() =>
                          onOpenExam(
                            (
                              featuredBankingPath.leaf ||
                              featuredBankingPath.org ||
                              featuredBankingPath.root
                            ).id,
                            featuredClerkTab
                          )
                        }
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#4F46E5] hover:underline cursor-pointer"
                      >
                        See all {featuredTabTests.length} tests in this track
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Additional Exam Categories (Rendered ONLY if other categories like UPSC/SSC exist — zero duplication!) */}
            {otherRootCategories.length > 0 && (
              <div className="space-y-4">
                <h3 className="text-base font-bold text-slate-900">More Exam Tracks</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                  {otherRootCategories.map((exam) => {
                    const subtreeIds = getDescendantExamIds(activeExams, exam.id);
                    const subtreeTests = publishedTests.filter((t) => subtreeIds.has(t.examId));
                    const cleared = subtreeTests.filter((t) => completedTestIds.has(t.id)).length;
                    const pct =
                      subtreeTests.length > 0
                        ? Math.round((cleared / subtreeTests.length) * 100)
                        : 0;
                    const subCount = subjects.filter(
                      (s) => subtreeIds.has(s.examId) || s.examId === 'global'
                    ).length;

                    return (
                      <article
                        key={exam.id}
                        onClick={() => onOpenExam(exam.id)}
                        className="group sv-card hover:border-indigo-300 rounded-2xl overflow-hidden flex flex-col cursor-pointer transition-all"
                      >
                        <QuizCover
                          coverKey={exam.coverKey}
                          title={exam.name}
                          category={exam.category === 'banking' ? 'Economics' : 'History'}
                        />
                        <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                          <div>
                            <p className="text-xs text-slate-500 font-mono tabular-nums">
                              {exam.shortCode} · {subtreeTests.length} Tests · {subCount} Subjects
                            </p>
                            <h4 className="mt-1.5 text-lg font-bold text-slate-900 group-hover:text-[#4F46E5] transition-colors">
                              {exam.name}
                            </h4>
                            <p className="mt-1 text-xs text-slate-600 line-clamp-2">
                              {exam.description}
                            </p>
                          </div>

                          <div className="space-y-2.5 pt-3 border-t border-slate-100">
                            <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
                              <div
                                className="h-full bg-[#0D9488] rounded-full transition-all"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                            <div className="flex items-center justify-between text-xs">
                              <span className="font-mono text-slate-500 tabular-nums">
                                {cleared}/{subtreeTests.length} cleared
                              </span>
                              <span className="font-semibold text-[#4F46E5] inline-flex items-center gap-1">
                                Explore <ArrowRight className="w-3.5 h-3.5" />
                              </span>
                            </div>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}
      </section>

      {/* 3. DAILY QUEST & STUDY COMPANION (2-Card Balanced Split — No Repeated Grids!) */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Daily Quest Card */}
        <div className="lg:col-span-7 sv-card rounded-3xl p-6 sm:p-7 flex flex-col justify-between gap-5 bg-gradient-to-br from-white via-white to-amber-50/40">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="inline-flex items-center gap-1.5 font-semibold text-amber-700">
                <Flame className="w-4 h-4 text-amber-500" />
                Daily Speed Quest · +75 Bonus XP
              </span>
              <button
                type="button"
                onClick={() => {
                  setGoalDraft(studyGoal);
                  setGoalModalOpen(true);
                }}
                className="inline-flex items-center gap-1 text-slate-500 hover:text-[#4F46E5] cursor-pointer"
              >
                <Calendar className="w-3.5 h-3.5" />
                <span className="font-mono tabular-nums">
                  {studyGoal.targetExamName} · {daysToTargetExam}d left
                </span>
                <Pencil className="w-3 h-3" />
              </button>
            </div>

            <h2 className="text-xl font-bold text-slate-900">
              {dailyDoseTest?.title || siteSettings.dailyQuizTitle || 'Daily 10-Min Free Speed Drill'}
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
              {dailyDoseTest?.description ||
                'Keep your streak alive with a crisp daily timed drill designed to sharpen speed and accuracy.'}
            </p>
          </div>

          <div className="space-y-4">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-600 font-medium">Today&apos;s Question Quest</span>
                <span className="font-mono font-semibold text-slate-900 tabular-nums">
                  {todayQuestionsSolved} / {studyGoal.dailyQuestionGoal} Qs ({dailyGoalPct}%)
                </span>
              </div>
              <div className="h-2 w-full bg-slate-100 rounded-full overflow-hidden">
                <div
                  className="h-full bg-[#0D9488] rounded-full transition-all duration-300"
                  style={{ width: `${Math.max(todayQuestionsSolved > 0 ? 6 : 0, dailyGoalPct)}%` }}
                />
              </div>
            </div>

            {dailyDoseTest && (
              <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                <span className="text-xs font-mono text-slate-500 tabular-nums">
                  {dailyDoseTest.questionCount} Qs · {dailyDoseTest.durationMinutes} min · Free for everyone
                </span>
                <button
                  type="button"
                  disabled={dailyDoseTest.questionCount === 0}
                  onClick={() => onStartTest(dailyDoseTest)}
                  className="inline-flex items-center gap-2 px-4 py-2.5 text-xs sm:text-sm font-semibold text-white bg-[#4F46E5] hover:bg-[#4338CA] disabled:bg-slate-300 rounded-xl transition-colors cursor-pointer whitespace-nowrap"
                >
                  Start Daily Quest
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Right Card: Enrolled AI Companion OR Clean Pass Overview for New Visitors */}
        <div className="lg:col-span-5 sv-card rounded-3xl p-6 sm:p-7 flex flex-col justify-between gap-5 bg-gradient-to-br from-white via-white to-indigo-50/45">
          {hasCourseAccess ? (
            <>
              <div className="space-y-2.5">
                <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#4F46E5]">
                  <Sparkles className="w-4 h-4" />
                  Your AI Study Companion
                </p>
                <h2 className="text-xl font-bold text-slate-900">
                  Faster Doubt Solving &amp; Smart Planning
                </h2>
                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                  {hasBankingAccess
                    ? 'Ask instant course-scoped Banking doubts, build a 7-day weakness-focused timetable, or open quick formulas.'
                    : 'Ask instant course-scoped doubts and generate a personalized 7-day study timetable from your mock results.'}
                </p>
              </div>

              <div className="space-y-2.5">
                <button
                  type="button"
                  onClick={onOpenDoubtSolver}
                  className="w-full py-2.5 px-4 text-xs sm:text-sm font-semibold text-white bg-[#4F46E5] hover:bg-[#4338CA] rounded-xl transition-colors cursor-pointer"
                >
                  Open AI Doubt Solver
                </button>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={onOpenStudyCoach}
                    className="flex-1 py-2 px-3 text-xs font-semibold text-[#4F46E5] bg-indigo-50 hover:bg-indigo-100 border border-indigo-200/80 rounded-xl transition-colors cursor-pointer"
                  >
                    AI 7-Day Plan
                  </button>
                  {hasBankingAccess && (
                    <button
                      type="button"
                      onClick={onOpenFormulaSheet}
                      className="flex-1 py-2 px-3 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-xl transition-colors cursor-pointer"
                    >
                      Formula Sheet
                    </button>
                  )}
                </div>
                {activePass && (
                  <p className="text-[11px] font-mono text-[#0D9488] tabular-nums text-center pt-1">
                    Active Pass · {daysLeft} days left (until {formatDateShort(profile?.validUntil)})
                  </p>
                )}
              </div>
            </>
          ) : (
            <>
              <div className="space-y-2.5">
                <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0D9488]">
                  <BookOpen className="w-4 h-4" />
                  Course Passes
                </p>
                <h2 className="text-xl font-bold text-slate-900">
                  Unlock Full Mock Series &amp; AI Tools
                </h2>
                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                  Get unlimited topic, sectional &amp; full-length tests, instant Gemini AI Doubt
                  Solver, personalized 7-day study plans, and formula sheets.
                </p>
              </div>

              <div className="space-y-3">
                {lowestPlan && (
                  <div className="flex items-baseline justify-between px-4 py-3 rounded-2xl bg-indigo-50/70 border border-indigo-100">
                    <span className="text-xs font-medium text-slate-600">Passes starting at</span>
                    <span className="font-mono text-lg font-bold text-slate-900 tabular-nums">
                      ₹{lowestPlan.priceInr}{' '}
                      <span className="text-xs font-normal text-slate-500">
                        / {lowestPlan.durationDays}d
                      </span>
                    </span>
                  </div>
                )}

                <button
                  type="button"
                  onClick={onNavigatePasses}
                  className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 text-xs sm:text-sm font-semibold text-white bg-[#4F46E5] hover:bg-[#4338CA] rounded-xl transition-colors cursor-pointer"
                >
                  Explore Course Passes
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </>
          )}
        </div>
      </section>

      {/* Gamified Milestone Badges Modal */}
      {badgesModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/45 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          onClick={() => setBadgesModalOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg bg-white border border-slate-200 rounded-3xl shadow-2xl p-6 space-y-5"
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl overflow-hidden border border-amber-200 shrink-0">
                  <img
                    src={LEVEL_EMBLEM_IMG}
                    alt="Mastery emblem"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>
                <div>
                  <h2 className="text-base font-bold text-slate-900">
                    Level {gameProfile.level} · {gameProfile.title}
                  </h2>
                  <p className="text-xs text-slate-500 font-mono tabular-nums">
                    {gameProfile.totalXp} XP · {gameProfile.testsCompleted} tests ·{' '}
                    {gameProfile.currentStreakDays}d streak
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setBadgesModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {gameProfile.badges.map((badge) => (
                <div
                  key={badge.id}
                  className={`p-3.5 rounded-2xl border flex items-start gap-3 ${
                    badge.unlocked
                      ? 'bg-indigo-50/50 border-indigo-200/80'
                      : 'bg-slate-50/70 border-slate-200/70 opacity-70'
                  }`}
                >
                  <div
                    className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                      badge.unlocked
                        ? 'bg-[#4F46E5] text-white'
                        : 'bg-slate-200/80 text-slate-500'
                    }`}
                  >
                    <BadgeIcon iconKey={badge.iconKey} className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-slate-900">{badge.title}</p>
                    <p className="text-[11px] text-slate-600 mt-0.5">{badge.requirement}</p>
                    <p
                      className={`text-[10px] font-semibold mt-1 ${
                        badge.unlocked ? 'text-[#0D9488]' : 'text-slate-400'
                      }`}
                    >
                      {badge.unlocked ? 'Unlocked' : 'Locked'}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Edit Study Target & Daily Goal Modal */}
      {goalModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/45 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          onClick={() => setGoalModalOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-white border border-slate-200 rounded-2xl shadow-xl p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900">Edit Exam Goal &amp; Target Date</h2>
              <button
                type="button"
                onClick={() => setGoalModalOpen(false)}
                className="p-1 rounded-md text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <label className="block space-y-1">
                <span className="font-semibold text-slate-700">Target Exam Name</span>
                <input
                  type="text"
                  value={goalDraft.targetExamName}
                  onChange={(e) =>
                    setGoalDraft((prev) => ({ ...prev, targetExamName: e.target.value }))
                  }
                  placeholder="e.g. SBI Clerk Prelims 2026"
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl focus:outline-none focus:border-[#4F46E5]"
                />
              </label>

              <label className="block space-y-1">
                <span className="font-semibold text-slate-700">Expected Exam Date</span>
                <input
                  type="date"
                  value={goalDraft.targetExamDateIso}
                  onChange={(e) =>
                    setGoalDraft((prev) => ({ ...prev, targetExamDateIso: e.target.value }))
                  }
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl focus:outline-none focus:border-[#4F46E5]"
                />
              </label>

              <label className="block space-y-1">
                <span className="font-semibold text-slate-700">Daily Question Target</span>
                <input
                  type="number"
                  min={5}
                  max={300}
                  value={goalDraft.dailyQuestionGoal}
                  onChange={(e) =>
                    setGoalDraft((prev) => ({
                      ...prev,
                      dailyQuestionGoal: Math.max(5, Math.min(300, Number(e.target.value) || 25)),
                    }))
                  }
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl focus:outline-none focus:border-[#4F46E5] font-mono"
                />
              </label>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setGoalModalOpen(false)}
                className="px-3.5 py-2 text-xs font-medium text-slate-600 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  const cleaned: StudyGoalConfig = {
                    targetExamName: goalDraft.targetExamName.trim() || 'SBI Clerk 2026',
                    targetExamDateIso: goalDraft.targetExamDateIso || studyGoal.targetExamDateIso,
                    dailyQuestionGoal: Math.max(5, Math.min(300, goalDraft.dailyQuestionGoal || 25)),
                  };
                  saveStudyGoal(user?.uid, cleaned);
                  setStudyGoal(cleaned);
                  setGoalModalOpen(false);
                }}
                className="px-4 py-2 text-xs font-semibold text-white bg-[#4F46E5] hover:bg-[#4338CA] rounded-xl cursor-pointer"
              >
                Save Study Goal
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
