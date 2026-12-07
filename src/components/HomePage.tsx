import { useEffect, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  ArrowRight,
  Award,
  BookOpen,
  Building2,
  Calendar,
  CheckCircle2,
  ChevronRight,
  Clock,
  Crown,
  Flag,
  Flame,
  Landmark,
  MapPin,
  Pencil,
  Play,
  Search,
  Shield,
  Sparkles,
  Target,
  Train,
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
import type { ResolvedResumeTarget } from '../lib/sessionRestore';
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
  PRIMARY_EXAM_CATEGORIES,
  type Exam,
  type ExamCategory,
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

const HERO_CALM_IMG = '/src/assets/images/hero_edtech_calm_1796569291753.jpg';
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
  resumeTarget?: ResolvedResumeTarget | null;
  loading: boolean;
  user: User | null;
  profile: UserProfile | null;
  isAdmin: boolean;
  seeding: boolean;
  onSignIn: () => void;
  onOpenExam: (examId: string, initialTab?: TestType) => void;
  onStartTest: (test: MockTest) => void;
  onStartBlitz: (test: MockTest) => void;
  onResumeDraft: (test: MockTest, mode: ExamMode) => void;
  onDismissResumeTarget?: () => void;
  onOpenFormulaSheet: () => void;
  onOpenDoubtSolver: () => void;
  onOpenStudyCoach: () => void;
  onBuyPlan: (plan: PassPlan) => void;
  onNavigatePasses: () => void;
  onOpenSearch: () => void;
  onSeedDemoData: () => void;
  onSeedAllSixCategories?: () => void;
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

function CategoryGlyph({ category, className }: { category: ExamCategory; className?: string }) {
  switch (category) {
    case 'banking':
      return <Landmark className={className} />;
    case 'ssc':
      return <Building2 className={className} />;
    case 'upsc_psc':
      return <BookOpen className={className} />;
    case 'capf_ac':
      return <Shield className={className} />;
    case 'state_psc':
      return <MapPin className={className} />;
    case 'railways_insurance':
      return <Train className={className} />;
    default:
      return <BookOpen className={className} />;
  }
}

export function HomePage({
  siteSettings,
  exams,
  tests,
  passPlans,
  userAttempts,
  userPasses,
  resumeTarget,
  loading,
  user,
  profile,
  isAdmin,
  seeding,
  onOpenExam,
  onStartTest,
  onStartBlitz,
  onResumeDraft,
  onDismissResumeTarget,
  onOpenFormulaSheet,
  onOpenDoubtSolver,
  onOpenStudyCoach,
  onNavigatePasses,
  onOpenSearch,
  onSeedDemoData,
  onSeedAllSixCategories,
}: HomePageProps) {
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [emblemImgFailed, setEmblemImgFailed] = useState(false);
  const [heroQuery, setHeroQuery] = useState('');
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

  const completedTestIds = useMemo(
    () => new Set(userAttempts.map((a) => a.testId)),
    [userAttempts]
  );

  // Featured Bank Exam -> SBI Exam -> Clerk Exam path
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

  // 6 Flagship Indian Exam Categories mapped to live Firestore roots
  const categoryCards = useMemo(() => {
    const metaByCategory: Record<
      ExamCategory,
      { title: string; subtitle: string; markingSummary: string }
    > = {
      banking: {
        title: 'Bank Exam',
        subtitle: 'SBI Clerk, IBPS PO, RBI Grade B',
        markingSummary: '+1 / -0.25',
      },
      ssc: {
        title: 'SSC',
        subtitle: 'CGL Tier 1 & 2, CHSL, CPO',
        markingSummary: '+2 / -0.50',
      },
      upsc_psc: {
        title: 'UPSC CSE',
        subtitle: 'GS Paper I, CSAT & Current Affairs',
        markingSummary: '+2 / -0.66',
      },
      capf_ac: {
        title: 'CAPF AC',
        subtitle: 'Paper I General Ability & Intelligence',
        markingSummary: '+2 / -0.66',
      },
      state_psc: {
        title: 'State PSCs',
        subtitle: 'UPPCS, BPSC, MPSC, KPSC Prelims',
        markingSummary: '+1 / -0.33',
      },
      railways_insurance: {
        title: 'Railways & Insurance',
        subtitle: 'RRB NTPC, Group D, LIC AAO',
        markingSummary: '+1 / -0.33',
      },
      defence: {
        title: 'Defence Exams',
        subtitle: 'CDS, AFCAT & NDA',
        markingSummary: '+1 / -0.33',
      },
      other: {
        title: 'Other Exams',
        subtitle: 'General Aptitude & Competitive Tests',
        markingSummary: '+1 / -0.25',
      },
    };

    return PRIMARY_EXAM_CATEGORIES.map((catId) => {
      const meta = metaByCategory[catId];
      const matchedRoot =
        rootExams.find((r) => r.category === catId) ??
        rootExams.find((r) => r.name.toLowerCase().includes(meta.title.toLowerCase().split(' ')[0]));
      const subtreeIds = matchedRoot
        ? getDescendantExamIds(activeExams, matchedRoot.id)
        : new Set<string>();
      const catTests = matchedRoot
        ? publishedTests.filter((t) => subtreeIds.has(t.examId))
        : [];
      const freeCount = catTests.filter((t) => t.isFreeSample || t.isDailyDose).length;
      return {
        id: catId,
        ...meta,
        rootExam: matchedRoot || null,
        testCount: catTests.length,
        freeCount,
      };
    });
  }, [rootExams, activeExams, publishedTests]);

  const missingCategoryCount = useMemo(
    () => categoryCards.filter((c) => !c.rootExam).length,
    [categoryCards]
  );

  // Live Hero Search Matches
  const isSearching = heroQuery.trim().length > 0;
  const searchResults = useMemo(() => {
    const q = heroQuery.trim().toLowerCase();
    if (!q) return { exams: [] as Exam[], tests: [] as MockTest[] };
    const matchedExams = activeExams
      .filter((exam) => {
        const fullPath = getFullExamPathLabel(activeExams, exam.id).toLowerCase();
        return (
          exam.name.toLowerCase().includes(q) ||
          exam.shortCode.toLowerCase().includes(q) ||
          fullPath.includes(q)
        );
      })
      .slice(0, 6);
    const matchedTests = publishedTests
      .filter(
        (t) =>
          t.title.toLowerCase().includes(q) ||
          t.sectionLabel.toLowerCase().includes(q) ||
          (t.topicLabel?.toLowerCase().includes(q) ?? false)
      )
      .slice(0, 6);
    return { exams: matchedExams, tests: matchedTests };
  }, [heroQuery, activeExams, publishedTests]);

  const activePlans = useMemo(() => passPlans.filter((p) => p.isActive), [passPlans]);
  const lowestPlan = useMemo(() => {
    if (activePlans.length === 0) return null;
    return activePlans.reduce((best, p) => (p.priceInr < best.priceInr ? p : best), activePlans[0]);
  }, [activePlans]);

  const speedBlitzTest = useMemo(
    () =>
      publishedTests.find((t) => t.testType === 'gamified_sprint' && t.questionCount > 0) ??
      publishedTests.find((t) => (t.isDailyDose || t.isFreeSample) && t.questionCount > 0) ??
      publishedTests.find((t) => t.questionCount > 0) ??
      null,
    [publishedTests]
  );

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

  const primaryLaunchTest = useMemo(() => {
    const unattemptedFeatured = featuredLeafTests.find(
      (t) => !completedTestIds.has(t.id) && t.questionCount > 0
    );
    if (unattemptedFeatured) return unattemptedFeatured;
    if (dailyDoseTest && dailyDoseTest.questionCount > 0) return dailyDoseTest;
    return publishedTests.find((t) => t.questionCount > 0) ?? null;
  }, [featuredLeafTests, completedTestIds, dailyDoseTest, publishedTests]);

  const latestDraftItem = useMemo(() => {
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
  const ringCircumference = 2 * Math.PI * 18;
  const ringOffset = ringCircumference * (1 - dailyGoalPct / 100);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-7 sm:py-9 space-y-9">
      {/* 1. FLAGSHIP YELLOW & CHARCOAL HERO WITH LIVE SEARCH BAR */}
      <section className="relative overflow-hidden rounded-3xl sv-hero-wash border border-[#FDE68A] shadow-[0_8px_30px_-14px_rgba(234,179,8,0.28)]">
        <div className="relative grid grid-cols-1 lg:grid-cols-12 items-stretch">
          <div className="lg:col-span-7 p-6 sm:p-9 flex flex-col justify-between gap-6">
            <div className="space-y-3.5">
              <p className="text-xs font-mono font-bold text-[#0F172A]/75 tracking-wide">
                {(siteSettings.domain || 'scorevault.in').toUpperCase()} · BANKING · SSC · UPSC CSE · CAPF · STATE PSC
              </p>
              <h1 className="text-3xl sm:text-[2.65rem] font-extrabold tracking-tight text-[#0F172A] leading-[1.08] [text-wrap:balance]">
                {siteSettings.heroHeadline}
              </h1>
              <p className="text-sm sm:text-base text-slate-700 leading-relaxed max-w-xl">
                {siteSettings.heroSubtitle}
              </p>
            </div>

            {/* Hero Instant Search Bar */}
            <div className="space-y-3">
              <div className="relative">
                <Search className="w-4.5 h-4.5 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={heroQuery}
                  onChange={(e) => setHeroQuery(e.target.value)}
                  placeholder="Search exams, tests, or topics like SBI Clerk, IBPS PO, UPSC Prelims, SSC CGL..."
                  className="w-full pl-11 pr-20 py-3.5 text-sm bg-white border-2 border-[#FDE68A] focus:border-[#0F172A] rounded-2xl text-[#0F172A] placeholder:text-slate-400 shadow-2xs focus:outline-none transition-colors"
                />
                {heroQuery ? (
                  <button
                    type="button"
                    onClick={() => setHeroQuery('')}
                    className="absolute right-3 top-1/2 -translate-y-1/2 p-1.5 text-slate-400 hover:text-[#0F172A] cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={onOpenSearch}
                    className="hidden sm:inline-flex items-center gap-1 absolute right-3 top-1/2 -translate-y-1/2 px-2 py-1 text-[11px] font-mono font-semibold text-slate-500 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
                  >
                    ⌘K
                  </button>
                )}
              </div>

              {/* Instant Search Results Dropdown Panel */}
              {isSearching && (
                <div className="bg-white border border-[#FDE68A] rounded-2xl p-4 shadow-lg space-y-3">
                  {searchResults.exams.length === 0 && searchResults.tests.length === 0 ? (
                    <p className="text-xs text-slate-500 text-center py-2">
                      No exams or mock tests matched &ldquo;{heroQuery}&rdquo;.
                    </p>
                  ) : (
                    <>
                      {searchResults.exams.length > 0 && (
                        <div className="space-y-1.5">
                          <p className="text-[11px] font-mono font-bold text-slate-400 uppercase">
                            Exam Tracks
                          </p>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                            {searchResults.exams.map((ex) => (
                              <button
                                key={ex.id}
                                type="button"
                                onClick={() => {
                                  setHeroQuery('');
                                  onOpenExam(ex.id);
                                }}
                                className="text-left px-3 py-2 rounded-xl hover:bg-[#FEF9C3] transition-colors flex items-center justify-between gap-2 cursor-pointer"
                              >
                                <span className="text-xs font-bold text-[#0F172A] truncate">
                                  {getFullExamPathLabel(activeExams, ex.id)}
                                </span>
                                <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                      {searchResults.tests.length > 0 && (
                        <div className="space-y-1.5 pt-2 border-t border-slate-100">
                          <p className="text-[11px] font-mono font-bold text-slate-400 uppercase">
                            Mock Tests
                          </p>
                          <div className="space-y-1">
                            {searchResults.tests.map((t) => (
                              <button
                                key={t.id}
                                type="button"
                                onClick={() => {
                                  setHeroQuery('');
                                  onStartTest(t);
                                }}
                                className="w-full text-left px-3 py-2 rounded-xl hover:bg-[#FEF9C3] transition-colors flex items-center justify-between gap-2 cursor-pointer"
                              >
                                <span className="text-xs font-semibold text-[#0F172A] truncate">
                                  {t.title}
                                </span>
                                <span className="font-mono text-[11px] text-slate-500 shrink-0">
                                  {t.questionCount} Qs · {t.durationMinutes}m
                                </span>
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                    </>
                  )}
                </div>
              )}

              {/* Primary Hero CTAs */}
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    if (primaryLaunchTest) {
                      onStartTest(primaryLaunchTest);
                    } else {
                      document.getElementById('categories-section')?.scrollIntoView({ behavior: 'smooth' });
                    }
                  }}
                  className="inline-flex items-center gap-2 px-5 py-3 text-sm font-bold text-[#0F172A] bg-[#FACC15] hover:bg-[#EAB308] rounded-xl shadow-xs transition-colors whitespace-nowrap cursor-pointer"
                >
                  <Play className="w-4 h-4 fill-current" />
                  {userAttempts.length > 0 ? 'Play Next Mock Stage' : 'Start Free Mock Test'}
                </button>

                {speedBlitzTest && (
                  <button
                    type="button"
                    onClick={() => onStartBlitz(speedBlitzTest)}
                    className="inline-flex items-center gap-1.5 px-4 py-3 text-sm font-bold text-white bg-[#0F172A] hover:bg-slate-800 rounded-xl transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <Zap className="w-4 h-4 text-[#FACC15]" />
                    Play Speed Blitz
                  </button>
                )}

                <button
                  type="button"
                  onClick={() =>
                    document.getElementById('categories-section')?.scrollIntoView({ behavior: 'smooth' })
                  }
                  className="inline-flex items-center gap-1.5 px-4 py-3 text-sm font-semibold text-[#0F172A] bg-white hover:bg-[#FEF9C3] border border-[#FDE68A] rounded-xl transition-colors whitespace-nowrap cursor-pointer"
                >
                  All 6 Exam Categories
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Compact Gamified Player Engagement Strip (Rank Tier, XP, Daily Micro-Goal Ring, Streak Shield) */}
            <div className="pt-4 border-t border-[#FDE68A]/80 flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-11 h-11 rounded-xl overflow-hidden border border-[#FACC15] bg-[#0F172A] shrink-0">
                  {!emblemImgFailed ? (
                    <img
                      src={LEVEL_EMBLEM_IMG}
                      alt={`Level ${gameProfile.level} ${gameProfile.title}`}
                      referrerPolicy="no-referrer"
                      onError={() => setEmblemImgFailed(true)}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-[#FACC15]">
                      <Crown className="w-5 h-5" />
                    </div>
                  )}
                </div>
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2 text-xs">
                    <span className="font-bold text-[#0F172A]">
                      Lv.{gameProfile.level} · {gameProfile.title}
                    </span>
                    <span aria-hidden="true" className="text-slate-300">
                      ·
                    </span>
                    <span className="font-mono font-bold text-[#CA8A04] tabular-nums">
                      {gameProfile.totalXp} XP
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="w-32 sm:w-40 h-2 bg-[#FEF08A] rounded-full overflow-hidden">
                      <div
                        className="h-full bg-[#0F172A] rounded-full transition-all duration-300"
                        style={{ width: `${Math.max(8, gameProfile.levelProgressPct)}%` }}
                      />
                    </div>
                    <span className="text-[11px] text-slate-600 font-mono tabular-nums whitespace-nowrap">
                      {gameProfile.nextLevelTitle
                        ? `${gameProfile.xpNeededForNext} XP → ${gameProfile.nextLevelTitle}`
                        : 'Topper Tier'}
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-3 text-xs">
                {/* Daily Micro-Goal Ring */}
                <button
                  type="button"
                  onClick={() => {
                    setGoalDraft(studyGoal);
                    setGoalModalOpen(true);
                  }}
                  title="Edit daily question goal"
                  className="inline-flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-white border border-[#FDE68A] hover:border-[#0F172A] transition-colors cursor-pointer"
                >
                  <svg className="w-7 h-7 -rotate-90" viewBox="0 0 44 44">
                    <circle cx="22" cy="22" r="18" stroke="#FEF08A" strokeWidth="4" fill="none" />
                    <circle
                      cx="22"
                      cy="22"
                      r="18"
                      stroke="#0F172A"
                      strokeWidth="4"
                      strokeDasharray={ringCircumference}
                      strokeDashoffset={ringOffset}
                      strokeLinecap="round"
                      fill="none"
                    />
                  </svg>
                  <span className="font-mono font-bold text-[#0F172A] tabular-nums">
                    {todayQuestionsSolved}/{studyGoal.dailyQuestionGoal} Qs
                  </span>
                </button>

                <span className="inline-flex items-center gap-1 font-mono font-bold text-[#0F172A] tabular-nums">
                  <Flame className="w-4 h-4 text-[#EAB308]" />
                  {gameProfile.currentStreakDays}d
                </span>

                <span
                  title="Streak Shields protect your streak if you miss 1 day"
                  className="hidden sm:inline-flex items-center gap-1 font-mono font-semibold text-slate-600 tabular-nums"
                >
                  <Shield className="w-3.5 h-3.5 text-[#CA8A04]" />
                  {gameProfile.streakShields}
                </span>

                <button
                  type="button"
                  onClick={() => setBadgesModalOpen(true)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold text-[#0F172A] bg-[#FEF9C3] hover:bg-[#FEF08A] border border-[#FACC15] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Award className="w-3.5 h-3.5" />
                  {gameProfile.unlockedBadgeCount}/{gameProfile.badges.length}
                </button>
              </div>
            </div>
          </div>

          <div className="lg:col-span-5 relative min-h-[240px] lg:min-h-full overflow-hidden border-t lg:border-t-0 lg:border-l border-[#FDE68A] bg-[#FEF9C3]/40">
            {!heroImgFailed ? (
              <img
                src={HERO_CALM_IMG}
                alt="Focused competitive exam preparation workspace"
                referrerPolicy="no-referrer"
                onError={() => setHeroImgFailed(true)}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full bg-gradient-to-br from-[#FEF9C3] via-[#FFFDF7] to-[#FEF08A] flex items-center justify-center p-8 text-[#0F172A] font-display text-2xl font-bold">
                {siteSettings.siteTitle || 'ScoreVault'}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* 1.2 INSTANT RETURNING-USER "RESUME WHERE YOU LEFT OFF" CARD */}
      {(latestDraftItem || resumeTarget) && (
        <section className="bg-[#0F172A] text-white border border-slate-800 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm">
          {latestDraftItem ? (
            <>
              <div className="space-y-0.5 min-w-0">
                <p className="text-xs font-mono font-bold text-[#FACC15] flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5" />
                  RESUME WHERE YOU LEFT OFF · SAVED ATTEMPT ({latestDraftItem.draft.mode.toUpperCase()})
                </p>
                <h2 className="text-sm sm:text-base font-bold text-white truncate">
                  {latestDraftItem.test.title}
                </h2>
                <p className="text-xs text-slate-300 font-mono tabular-nums">
                  {Object.keys(latestDraftItem.draft.answers || {}).length} /{' '}
                  {latestDraftItem.test.questionCount} questions answered · Auto-saved locally
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    clearExamDraft(user?.uid, latestDraftItem.draft.testId, latestDraftItem.draft.mode);
                    setActiveDrafts(listActiveExamDrafts(user?.uid));
                    onDismissResumeTarget?.();
                  }}
                  className="inline-flex items-center gap-1 px-3 py-2 text-xs font-semibold text-slate-300 hover:text-white bg-slate-800 rounded-xl cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Discard
                </button>
                <button
                  type="button"
                  onClick={() => onResumeDraft(latestDraftItem.test, latestDraftItem.draft.mode)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-bold text-[#0F172A] bg-[#FACC15] hover:bg-[#EAB308] rounded-xl cursor-pointer whitespace-nowrap"
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  Resume Attempt
                </button>
              </div>
            </>
          ) : resumeTarget ? (
            <>
              <div className="space-y-0.5 min-w-0">
                <p className="text-xs font-mono font-bold text-[#FACC15] flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5" />
                  WELCOME BACK · RESUME WHERE YOU LEFT OFF
                </p>
                <h2 className="text-sm sm:text-base font-bold text-white truncate">
                  {resumeTarget.title}
                </h2>
                <p className="text-xs text-slate-300">{resumeTarget.subtitle}</p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {onDismissResumeTarget && (
                  <button
                    type="button"
                    onClick={onDismissResumeTarget}
                    className="px-3 py-2 text-xs font-semibold text-slate-300 hover:text-white bg-slate-800 rounded-xl cursor-pointer"
                  >
                    Dismiss
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    if (resumeTarget.kind === 'in_progress_test' && resumeTarget.testId) {
                      const found = publishedTests.find((t) => t.id === resumeTarget.testId);
                      if (found) {
                        onResumeDraft(found, resumeTarget.mode || 'timed');
                        return;
                      }
                    }
                    if (resumeTarget.examId) {
                      onOpenExam(resumeTarget.examId);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-bold text-[#0F172A] bg-[#FACC15] hover:bg-[#EAB308] rounded-xl cursor-pointer whitespace-nowrap"
                >
                  Continue
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </>
          ) : null}
        </section>
      )}

      {/* 2. 6-CATEGORY FLAGSHIP INDIAN EXAM GRID */}
      <section id="categories-section" className="space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div>
            <h2 className="text-2xl font-bold text-[#0F172A]">Choose Your Exam Goal</h2>
            <p className="text-sm text-slate-600 mt-1">
              Authentic Indian CBT mock tests with official marking schemes, sectional timers, and AI analytics.
            </p>
          </div>
          {isAdmin && (missingCategoryCount > 0 || activeExams.length === 0) && (
            <button
              type="button"
              disabled={seeding}
              onClick={onSeedAllSixCategories || onSeedDemoData}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-bold text-[#0F172A] bg-[#FACC15] hover:bg-[#EAB308] disabled:opacity-60 rounded-xl cursor-pointer whitespace-nowrap"
            >
              <Sparkles className="w-4 h-4" />
              {seeding
                ? 'Seeding Exam Categories...'
                : activeExams.length === 0
                ? '1-Click Seed All 6 Exam Categories'
                : `Seed Missing ${missingCategoryCount} Official Categories`}
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {categoryCards.map((cat, idx) => (
            <motion.article
              key={cat.id}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.16, delay: idx * 0.03 }}
              onClick={() => {
                if (cat.rootExam) {
                  onOpenExam(cat.rootExam.id);
                } else if (isAdmin && onSeedAllSixCategories) {
                  onSeedAllSixCategories();
                } else {
                  onOpenSearch();
                }
              }}
              className="group sv-card hover:border-[#EAB308] rounded-2xl p-5 flex flex-col justify-between gap-4 cursor-pointer transition-all"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-11 h-11 rounded-2xl bg-[#FEF9C3] border border-[#FDE68A] text-[#0F172A] group-hover:bg-[#FACC15] transition-colors flex items-center justify-center shrink-0">
                    <CategoryGlyph category={cat.id} className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-base font-bold text-[#0F172A] truncate">{cat.title}</h3>
                    <p className="text-xs text-slate-500 truncate">{cat.subtitle}</p>
                  </div>
                </div>
                <span className="font-mono text-[11px] font-bold text-slate-500 tabular-nums shrink-0">
                  {cat.markingSummary}
                </span>
              </div>

              <div className="flex items-center justify-between pt-3 border-t border-slate-100 text-xs">
                <span className="font-mono text-slate-600 tabular-nums">
                  {cat.testCount > 0
                    ? `${cat.testCount} Tests · ${cat.freeCount} Free`
                    : cat.rootExam
                    ? 'Tests coming soon'
                    : isAdmin
                    ? 'Click to 1-click seed'
                    : 'Launching soon'}
                </span>
                <span className="inline-flex items-center gap-1 font-bold text-[#0F172A] group-hover:text-[#CA8A04] transition-colors">
                  Explore
                  <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
                </span>
              </div>
            </motion.article>
          ))}
        </div>
      </section>

      {/* 3. GAMIFIED JOURNEY TRACK */}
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
          onActionCta={primaryLaunchTest ? () => onStartTest(primaryLaunchTest) : undefined}
          actionCtaLabel={
            primaryLaunchTest
              ? `Advance to Lv.${Math.min(gameProfile.totalTrackLevels, gameProfile.trackStage + 1)}`
              : undefined
          }
        />
      )}

      {/* 4. FEATURED BANKING-FIRST TRACK (Bank Exam -> SBI Exam -> Clerk Exam) */}
      {!loading && featuredBankingPath && (
        <section className="sv-card rounded-3xl overflow-hidden">
          <div className="p-6 sm:p-7 bg-gradient-to-r from-[#FEF9C3]/80 via-[#FFFDF7] to-white border-b border-[#FDE68A] flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-1.5 text-xs font-semibold text-slate-600">
                <button
                  type="button"
                  onClick={() => onOpenExam(featuredBankingPath.root.id)}
                  className="hover:text-[#0F172A] hover:underline cursor-pointer"
                >
                  {featuredBankingPath.root.name}
                </button>
                {featuredBankingPath.org && (
                  <>
                    <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                    <button
                      type="button"
                      onClick={() => onOpenExam(featuredBankingPath.org!.id)}
                      className="hover:text-[#0F172A] hover:underline cursor-pointer"
                    >
                      {featuredBankingPath.org.name}
                    </button>
                  </>
                )}
                {featuredBankingPath.leaf && (
                  <>
                    <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                    <span className="text-[#0F172A] font-bold">{featuredBankingPath.leaf.name}</span>
                  </>
                )}
              </div>
              <h2 className="text-xl sm:text-2xl font-bold text-[#0F172A]">
                {featuredBankingPath.org && featuredBankingPath.leaf
                  ? `${featuredBankingPath.org.name} · ${featuredBankingPath.leaf.name}`
                  : featuredBankingPath.root.name}
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {otherBankingOrgs.length > 1 &&
                otherBankingOrgs.slice(0, 4).map((org) => (
                  <button
                    key={org.id}
                    type="button"
                    onClick={() => onOpenExam(org.id)}
                    className="px-3 py-1.5 text-xs font-semibold text-[#0F172A] bg-white hover:bg-[#FEF9C3] border border-[#FDE68A] rounded-xl transition-colors cursor-pointer whitespace-nowrap"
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
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-[#0F172A] bg-[#FACC15] hover:bg-[#EAB308] rounded-xl transition-colors cursor-pointer whitespace-nowrap"
              >
                Open Full Track
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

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
                  className={`px-4 py-2.5 text-xs sm:text-sm font-bold border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    isActive
                      ? 'border-[#EAB308] text-[#0F172A]'
                      : 'border-transparent text-slate-500 hover:text-[#0F172A]'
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

          <div className="p-5 sm:p-7 bg-white">
            {featuredTabTests.length === 0 ? (
              <p className="text-xs text-slate-500 py-3">
                No tests published in this tab yet. Open the full track to explore other tabs.
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {featuredTabTests.slice(0, 6).map((test, idx) => {
                  const isDone = completedTestIds.has(test.id);
                  const rewardXp = estimateTestRewardXp(test, siteSettings);
                  return (
                    <article
                      key={test.id}
                      className={`rounded-2xl p-5 border flex flex-col justify-between gap-4 transition-all ${
                        isDone
                          ? 'bg-emerald-50/35 border-emerald-200/80'
                          : 'bg-[#FFFDF7] border-slate-200/90 hover:border-[#EAB308]'
                      }`}
                    >
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-mono font-semibold text-slate-500 tabular-nums truncate">
                            Stage {idx + 1} · {test.topicLabel || test.sectionLabel}
                          </span>
                          <span className="font-mono text-[11px] font-bold text-[#CA8A04] tabular-nums shrink-0">
                            +{rewardXp} XP
                          </span>
                        </div>
                        <h3 className="text-sm font-bold text-[#0F172A] line-clamp-2 leading-snug">
                          {test.title}
                        </h3>
                        <p className="text-[11px] font-mono tabular-nums text-slate-500">
                          {test.questionCount} Qs · {test.durationMinutes}m · +{test.positiveMarks}/-{test.negativeMarks}
                        </p>
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-3 border-t border-slate-200/60">
                        <span
                          className={`inline-flex items-center gap-1 text-[11px] font-semibold ${
                            isDone ? 'text-emerald-700' : 'text-slate-500'
                          }`}
                        >
                          {isDone ? (
                            <>
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Cleared
                            </>
                          ) : test.isFreeSample ? (
                            'Free Mock'
                          ) : (
                            'Exam Pass'
                          )}
                        </span>

                        <button
                          type="button"
                          onClick={() => onStartTest(test)}
                          className={`inline-flex items-center gap-1 px-3.5 py-1.5 text-xs font-bold rounded-xl transition-colors cursor-pointer whitespace-nowrap ${
                            isDone
                              ? 'text-[#0F172A] bg-white hover:bg-[#FEF9C3] border border-slate-200'
                              : 'text-[#0F172A] bg-[#FACC15] hover:bg-[#EAB308]'
                          }`}
                        >
                          {isDone ? 'Replay' : 'Start Test'}
                          <ArrowRight className="w-3 h-3" />
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        </section>
      )}

      {/* 5. DAILY SPEED QUEST & PASS / AI COMPANION SPLIT */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-7 sv-card-warm rounded-3xl p-6 sm:p-7 flex flex-col justify-between gap-5">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="inline-flex items-center gap-1.5 font-bold text-[#0F172A]">
                <Flame className="w-4 h-4 text-[#EAB308]" />
                Daily Speed Quest · +75 Bonus XP
              </span>
              <button
                type="button"
                onClick={() => {
                  setGoalDraft(studyGoal);
                  setGoalModalOpen(true);
                }}
                className="inline-flex items-center gap-1 text-slate-600 hover:text-[#0F172A] cursor-pointer"
              >
                <Calendar className="w-3.5 h-3.5" />
                <span className="font-mono tabular-nums">
                  {studyGoal.targetExamName} · {daysToTargetExam}d left
                </span>
                <Pencil className="w-3 h-3" />
              </button>
            </div>
            <h2 className="text-xl font-bold text-[#0F172A]">
              {dailyDoseTest?.title || siteSettings.dailyQuizTitle || 'Daily 10-Min Free Speed Blitz'}
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
              {dailyDoseTest?.description ||
                'Protect your daily streak and sharpen calculation reflexes with instant exam-hall shortcuts.'}
            </p>
          </div>

          <div className="space-y-4">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-600 font-medium">Today&apos;s Micro-Goal</span>
                <span className="font-mono font-bold text-[#0F172A] tabular-nums">
                  {todayQuestionsSolved} / {studyGoal.dailyQuestionGoal} Qs ({dailyGoalPct}%)
                </span>
              </div>
              <div className="h-2 w-full bg-[#FEF08A] rounded-full overflow-hidden">
                <div
                  className="h-full bg-[#0F172A] rounded-full transition-all duration-300"
                  style={{ width: `${Math.max(todayQuestionsSolved > 0 ? 6 : 0, dailyGoalPct)}%` }}
                />
              </div>
            </div>

            {dailyDoseTest && (
              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <span className="text-xs font-mono text-slate-500 tabular-nums">
                  {dailyDoseTest.questionCount} Qs · {dailyDoseTest.durationMinutes}m · Free
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={dailyDoseTest.questionCount === 0}
                    onClick={() => onStartBlitz(dailyDoseTest)}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-bold text-white bg-[#0F172A] hover:bg-slate-800 rounded-xl cursor-pointer whitespace-nowrap"
                  >
                    <Zap className="w-3.5 h-3.5 text-[#FACC15]" />
                    Speed Blitz
                  </button>
                  <button
                    type="button"
                    disabled={dailyDoseTest.questionCount === 0}
                    onClick={() => onStartTest(dailyDoseTest)}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-bold text-[#0F172A] bg-[#FACC15] hover:bg-[#EAB308] rounded-xl cursor-pointer whitespace-nowrap"
                  >
                    CBT Mode
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="lg:col-span-5 sv-card rounded-3xl p-6 sm:p-7 flex flex-col justify-between gap-5">
          {hasCourseAccess ? (
            <>
              <div className="space-y-2">
                <p className="inline-flex items-center gap-1.5 text-xs font-bold text-[#CA8A04]">
                  <Sparkles className="w-4 h-4" />
                  AI Study Companion
                </p>
                <h2 className="text-xl font-bold text-[#0F172A]">
                  Course-Scoped AI Doubts &amp; Timetable
                </h2>
                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                  Ask instant doubts scoped to your enrolled exams or build a weakness-driven 7-day study plan.
                </p>
              </div>
              <div className="space-y-2.5">
                <button
                  type="button"
                  onClick={onOpenDoubtSolver}
                  className="w-full py-2.5 px-4 text-xs sm:text-sm font-bold text-[#0F172A] bg-[#FACC15] hover:bg-[#EAB308] rounded-xl transition-colors cursor-pointer"
                >
                  Open AI Doubt Solver
                </button>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={onOpenStudyCoach}
                    className="flex-1 py-2 px-3 text-xs font-bold text-white bg-[#0F172A] hover:bg-slate-800 rounded-xl transition-colors cursor-pointer"
                  >
                    AI 7-Day Plan
                  </button>
                  {hasBankingAccess && (
                    <button
                      type="button"
                      onClick={onOpenFormulaSheet}
                      className="flex-1 py-2 px-3 text-xs font-bold text-[#0F172A] bg-[#FEF9C3] hover:bg-[#FEF08A] border border-[#FDE68A] rounded-xl transition-colors cursor-pointer"
                    >
                      Formula Sheet
                    </button>
                  )}
                </div>
                {activePass && (
                  <p className="text-[11px] font-mono text-emerald-700 tabular-nums text-center pt-1">
                    Active Pass · {daysLeft} days left (until {formatDateShort(profile?.validUntil)})
                  </p>
                )}
              </div>
            </>
          ) : (
            <>
              <div className="space-y-2">
                <p className="inline-flex items-center gap-1.5 text-xs font-bold text-[#CA8A04]">
                  <BookOpen className="w-4 h-4" />
                  Exam-Specific Passes
                </p>
                <h2 className="text-xl font-bold text-[#0F172A]">
                  Unlock Your Exact Exam Series
                </h2>
                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                  Pick a dedicated Bank, SSC, UPSC CSE, CAPF, or State PSC pass — or unlock everything with All-Access Pro.
                </p>
              </div>
              <div className="space-y-3">
                {lowestPlan && (
                  <div className="flex items-baseline justify-between px-4 py-3 rounded-2xl bg-[#FEF9C3] border border-[#FDE68A]">
                    <span className="text-xs font-semibold text-[#0F172A]">Passes starting at</span>
                    <span className="font-mono text-lg font-bold text-[#0F172A] tabular-nums">
                      ₹{lowestPlan.priceInr}{' '}
                      <span className="text-xs font-normal text-slate-600">
                        / {lowestPlan.durationDays}d
                      </span>
                    </span>
                  </div>
                )}
                <button
                  type="button"
                  onClick={onNavigatePasses}
                  className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 text-xs sm:text-sm font-bold text-[#0F172A] bg-[#FACC15] hover:bg-[#EAB308] rounded-xl transition-colors cursor-pointer"
                >
                  Explore Exam Passes
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </>
          )}
        </div>
      </section>

      {/* Badges Modal */}
      {badgesModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/50 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          onClick={() => setBadgesModalOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg bg-white border border-[#FDE68A] rounded-3xl shadow-2xl p-6 space-y-5"
          >
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-[#0F172A]">
                  Rank Tier: {gameProfile.title} (Level {gameProfile.level})
                </h2>
                <p className="text-xs text-slate-500 font-mono tabular-nums">
                  {gameProfile.totalXp} XP · {gameProfile.testsCompleted} tests ·{' '}
                  {gameProfile.currentStreakDays}d streak · {gameProfile.streakShields} shield(s)
                </p>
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
                      ? 'bg-[#FEF9C3]/70 border-[#FACC15]'
                      : 'bg-slate-50 border-slate-200 opacity-70'
                  }`}
                >
                  <div
                    className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                      badge.unlocked
                        ? 'bg-[#0F172A] text-[#FACC15]'
                        : 'bg-slate-200 text-slate-500'
                    }`}
                  >
                    <BadgeIcon iconKey={badge.iconKey} className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-[#0F172A]">{badge.title}</p>
                    <p className="text-[11px] text-slate-600 mt-0.5">{badge.requirement}</p>
                    <p
                      className={`text-[10px] font-bold mt-1 ${
                        badge.unlocked ? 'text-emerald-700' : 'text-slate-400'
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

      {/* Study Goal Modal */}
      {goalModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/50 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          onClick={() => setGoalModalOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-white border border-[#FDE68A] rounded-2xl shadow-xl p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-[#0F172A]">Edit Exam Target &amp; Daily Goal</h2>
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
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl focus:outline-none focus:border-[#0F172A]"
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
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl focus:outline-none focus:border-[#0F172A]"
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
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl focus:outline-none focus:border-[#0F172A] font-mono"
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
                className="px-4 py-2 text-xs font-bold text-[#0F172A] bg-[#FACC15] hover:bg-[#EAB308] rounded-xl cursor-pointer"
              >
                Save Goal
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
