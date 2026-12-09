import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
import { AlertTriangle, CheckCircle2, Loader2, XCircle } from 'lucide-react';
import { AuthModal } from './components/AuthModal';
import { BroadcastBannerRenderer } from './components/BroadcastBannerRenderer';
import { EdTechSidebar } from './components/EdTechSidebar';
import { ErrorBoundary } from './components/ErrorBoundary';
import type { ExamSubmissionPayload } from './components/ExamRunner';
import { HomePage } from './components/HomePage';
import { Navbar } from './components/Navbar';
import { PermissionsPreferencesModal } from './components/PermissionsPreferencesModal';
import { PreTestModal } from './components/PreTestModal';
import { PWAInstallBanner } from './components/PWAInstallBanner';
import { DEFAULT_SITE_SETTINGS } from './data/seedPlatform';
import { usePWAInstall } from './hooks/usePWAInstall';
import { auth } from './lib/firebase';
import { lazyWithRetry } from './lib/lazyWithRetry';
import {
  buildEmptyAdminContext,
  ensureRootHierarchyDoc,
  ensureUserProfile,
  fetchQuestionsForTest,
  gradeExamOnServer,
  prepareServerExamSession,
  requestServerTestStart,
  saveTestAttemptAndScore,
  saveUserLastSessionState,
  seedFullPlatformData,
  setActiveAdminAuditContext,
  subscribeToAdminAuditLogs,
  subscribeToAdminHierarchyTree,
  subscribeToAllAttemptsAdmin,
  subscribeToAllCommentsAdmin,
  subscribeToAllPassesAdmin,
  subscribeToAllReferralsAdmin,
  subscribeToAllUsersAdmin,
  subscribeToBroadcastBanners,
  subscribeToCoupons,
  subscribeToExams,
  subscribeToMyAdminAccess,
  subscribeToPassPlans,
  subscribeToPublicLeaderboardScores,
  subscribeToPublicTestAttemptCounts,
  subscribeToSiteSettings,
  subscribeToSubjects,
  subscribeToTests,
  subscribeToUserAttempts,
  subscribeToUserPasses,
  subscribeToUserProfile,
  subscribeToUserReferrals,
  type PublicBenchmarkScore,
  type UserReferralSummary,
} from './lib/platformService';
import { getNextRecommendedTest } from './lib/gamification';
import {
  clearInProgressResume,
  loadResumeSnapshot,
  resolveResumeTarget,
  saveResumeSnapshot,
  serializeRoute,
} from './lib/sessionRestore';
import {
  cacheSubmittedResultSnapshot,
  clearAllExamDraftsForTest,
  getLockedAttemptIdForSession,
  loadSubmittedResultSnapshot,
  markAttemptSessionLocked,
  recordResultToStudyVault,
} from './lib/studyVault';
import {
  adaptUpscTestNodeToMockTest,
  seedDefaultUpscTree,
  subscribeToUpscTree,
} from './lib/upscTreeService';
import { saveMistakesToErrorNotebook } from './lib/errorNotebookService';
import {
  applyThemeToDocument,
  loadUserPreferences,
  resolveEffectiveTheme,
  saveUserPreferences,
  type UserPreferences,
} from './lib/userPreferences';
import {
  EXAM_CATEGORY_LABELS,
  hasActivePass,
  hasPassAccessForExam,
  resolveExamCategory,
  type AdminAccessContext,
  type AdminAuditLog,
  type AdminHierarchyMember,
  type AppRoute,
  type BannerCtaAction,
  type BroadcastBanner,
  type CouponCode,
  type Exam,
  type ExamCategory,
  type ExamHallStyle,
  type ExamMode,
  type GradedResult,
  type LegalSectionId,
  type MockTest,
  type PassPlan,
  type PassPurchase,
  type ReferralRecord,
  type SanitizedQuestion,
  type SiteSettings,
  type Subject,
  type TestAttempt,
  type TestComment,
  type TestQuestion,
  type UpscTreeNode,
  type UserProfile,
} from './types/platform';

const SettingsPage = lazyWithRetry(() => import('./components/SettingsPage'));
const DuelChallengePage = lazyWithRetry(() => import('./components/DuelChallengePage'));
const AdminControlPanel = lazyWithRetry(() =>
  import('./components/AdminControlPanel').then((m) => ({ default: m.AdminControlPanel }))
);
const AiDoubtSolverPage = lazyWithRetry(() =>
  import('./components/AiDoubtSolverPage').then((m) => ({ default: m.AiDoubtSolverPage }))
);
const AttemptHistoryPage = lazyWithRetry(() =>
  import('./components/AttemptHistoryPage').then((m) => ({ default: m.AttemptHistoryPage }))
);
const CommandSearchModal = lazyWithRetry(() =>
  import('./components/CommandSearchModal').then((m) => ({ default: m.CommandSearchModal }))
);
const ExamDashboard = lazyWithRetry(() =>
  import('./components/ExamDashboard').then((m) => ({ default: m.ExamDashboard }))
);
const ExamRunner = lazyWithRetry(() =>
  import('./components/ExamRunner').then((m) => ({ default: m.ExamRunner }))
);
const FormulaSheetModal = lazyWithRetry(() =>
  import('./components/FormulaSheetModal').then((m) => ({ default: m.FormulaSheetModal }))
);
const GamifiedQuizRunner = lazyWithRetry(() =>
  import('./components/GamifiedQuizRunner').then((m) => ({ default: m.GamifiedQuizRunner }))
);
const LeaderboardPage = lazyWithRetry(() =>
  import('./components/LeaderboardPage').then((m) => ({ default: m.LeaderboardPage }))
);
const LegalCompliancePage = lazyWithRetry(() =>
  import('./components/LegalCompliancePage').then((m) => ({ default: m.LegalCompliancePage }))
);
const PassesPage = lazyWithRetry(() =>
  import('./components/PassesPage').then((m) => ({ default: m.PassesPage }))
);
const ProfilePage = lazyWithRetry(() =>
  import('./components/ProfilePage').then((m) => ({ default: m.ProfilePage }))
);
const RazorpayCheckoutModal = lazyWithRetry(() =>
  import('./components/RazorpayCheckoutModal').then((m) => ({ default: m.RazorpayCheckoutModal }))
);
const ReferAndEarnPage = lazyWithRetry(() =>
  import('./components/ReferAndEarnPage').then((m) => ({ default: m.ReferAndEarnPage }))
);
const ResultAnalysisDashboard = lazyWithRetry(() =>
  import('./components/ResultAnalysisDashboard').then((m) => ({
    default: m.ResultAnalysisDashboard,
  }))
);
const RevisionVaultPage = lazyWithRetry(() =>
  import('./components/RevisionVaultPage').then((m) => ({ default: m.RevisionVaultPage }))
);
const StudyPlannerPage = lazyWithRetry(() =>
  import('./components/StudyPlannerPage').then((m) => ({ default: m.StudyPlannerPage }))
);
const SupportChatbot = lazyWithRetry(() =>
  import('./components/SupportChatbot').then((m) => ({ default: m.SupportChatbot }))
);

const FALLBACK_DAILY_SPRINT_QUESTIONS: TestQuestion[] = [
  {
    id: 'sprint_upsc_1',
    testId: 'daily_prelims_sprint',
    examId: 'exam_upsc',
    subjectId: '',
    topic: 'Indian Polity',
    prompt:
      'Which Article of the Constitution of India empowers the President to promulgate ordinances during the recess of Parliament?',
    options: ['Article 110', 'Article 123', 'Article 213', 'Article 356'],
    correctIndex: 1,
    explanation:
      'Article 123 grants ordinance-making power to the President of India, while Article 213 grants a similar power to State Governors.',
    orderIndex: 0,
    isFreeSample: true,
    isPublished: true,
  },
  {
    id: 'sprint_upsc_2',
    testId: 'daily_prelims_sprint',
    examId: 'exam_upsc',
    subjectId: '',
    topic: 'Indian Economy',
    prompt:
      'When the Reserve Bank of India reduces the Cash Reserve Ratio (CRR), what is the most likely immediate effect on the banking system?',
    options: [
      'Decrease in bank lendable liquidity',
      'Increase in bank lendable liquidity',
      'Automatic rise in sovereign bond yields',
      'Mandatory reduction in fiscal deficit',
    ],
    correctIndex: 1,
    explanation:
      'A lower CRR requires commercial banks to park less cash with the RBI, immediately expanding funds available for lending.',
    orderIndex: 1,
    isFreeSample: true,
    isPublished: true,
  },
  {
    id: 'sprint_upsc_3',
    testId: 'daily_prelims_sprint',
    examId: 'exam_upsc',
    subjectId: '',
    topic: 'Environment & Ecology',
    prompt:
      'The Montreux Record is a register of wetland sites of international importance maintained under which international convention?',
    options: [
      'Convention on Biological Diversity (CBD)',
      'Ramsar Convention on Wetlands',
      'Bonn Convention (CMS)',
      'Stockholm Convention',
    ],
    correctIndex: 1,
    explanation:
      'The Montreux Record under the Ramsar Convention lists wetlands where changes in ecological character have occurred or are likely due to human interference.',
    orderIndex: 2,
    isFreeSample: true,
    isPublished: true,
  },
  {
    id: 'sprint_upsc_4',
    testId: 'daily_prelims_sprint',
    examId: 'exam_upsc',
    subjectId: '',
    topic: 'Modern Indian History',
    prompt:
      'Who among the following founded the "Servants of India Society" in 1905 to train national missionaries for the service of India?',
    options: [
      'Bal Gangadhar Tilak',
      'Gopal Krishna Gokhale',
      'Lala Lajpat Rai',
      'Dadabhai Naoroji',
    ],
    correctIndex: 1,
    explanation:
      'Gopal Krishna Gokhale founded the Servants of India Society in Pune in 1905 with M.G. Ranade’s inspiration.',
    orderIndex: 3,
    isFreeSample: true,
    isPublished: true,
  },
  {
    id: 'sprint_upsc_5',
    testId: 'daily_prelims_sprint',
    examId: 'exam_upsc',
    subjectId: '',
    topic: 'Geography',
    prompt:
      'Which of the following rivers flows through a rift valley between the Vindhya and Satpura ranges before emptying into the Arabian Sea?',
    options: ['Godavari', 'Mahanadi', 'Narmada', 'Kaveri'],
    correctIndex: 2,
    explanation:
      'The Narmada flows westward through a structural rift valley bounded by the Vindhyas to the north and Satpuras to the south.',
    orderIndex: 4,
    isFreeSample: true,
    isPublished: true,
  },
];

const VALID_LEGAL_SECTIONS: LegalSectionId[] = [
  'terms',
  'privacy',
  'refund',
  'grievance',
  'disclaimer',
];

function parsePathToRoute(pathname: string): AppRoute {
  const clean = pathname.replace(/\/+$/, '') || '/';
  if (clean === '/admin') return { view: 'admin' };
  if (clean === '/doubt-solver') return { view: 'doubt_solver' };
  if (clean === '/revision') return { view: 'revision' };
  if (clean === '/passes') return { view: 'passes' };
  if (clean === '/history') return { view: 'history' };
  if (clean === '/refer') return { view: 'refer' };
  if (clean === '/leaderboard') return { view: 'leaderboard' };
  if (clean === '/planner') return { view: 'planner' };
  if (clean === '/profile') return { view: 'profile' };
  if (clean === '/settings') return { view: 'settings' };
  if (clean.startsWith('/duel/')) {
    const attemptId = decodeURIComponent(clean.slice('/duel/'.length));
    if (attemptId) return { view: 'duel', attemptId };
  }
  if (clean === '/legal') return { view: 'legal', section: 'terms' };
  if (clean.startsWith('/legal/')) {
    const sec = clean.slice('/legal/'.length) as LegalSectionId;
    return {
      view: 'legal',
      section: VALID_LEGAL_SECTIONS.includes(sec) ? sec : 'terms',
    };
  }
  if (clean.startsWith('/results/')) {
    const attemptId = decodeURIComponent(clean.slice('/results/'.length));
    if (attemptId) return { view: 'analysis', testId: attemptId, attemptId };
  }
  if (clean.startsWith('/test/') || clean.startsWith('/runner/')) {
    // Direct URL entry to a test runner route is never permitted after submission; send to home/history
    return { view: 'history' };
  }
  if (clean.startsWith('/exam/')) {
    const examId = decodeURIComponent(clean.slice('/exam/'.length));
    if (examId) return { view: 'exam', examId };
  }
  return { view: 'home' };
}

function routeToPath(route: AppRoute): string | null {
  switch (route.view) {
    case 'home':
      return '/';
    case 'exam':
      return `/exam/${encodeURIComponent(route.examId)}`;
    case 'doubt_solver':
      return '/doubt-solver';
    case 'revision':
      return '/revision';
    case 'passes':
      return '/passes';
    case 'history':
      return '/history';
    case 'refer':
      return '/refer';
    case 'leaderboard':
      return '/leaderboard';
    case 'planner':
      return '/planner';
    case 'profile':
      return '/profile';
    case 'settings':
      return '/settings';
    case 'duel':
      return `/duel/${encodeURIComponent(route.attemptId)}`;
    case 'analysis':
      return route.attemptId ? `/results/${encodeURIComponent(route.attemptId)}` : null;
    case 'legal':
      return `/legal/${route.section || 'terms'}`;
    case 'admin':
      return '/admin';
    default:
      return null;
  }
}

export default function App() {
  const [route, setRoute] = useState<AppRoute>(() =>
    typeof window !== 'undefined' ? parsePathToRoute(window.location.pathname) : { view: 'home' }
  );

  // Chrome / Mobile Home-Screen Web App Install State
  const pwaInstall = usePWAInstall();

  // Light / Dark / System Theme & Paper Hall User Preferences
  const [userPrefs, setUserPrefs] = useState<UserPreferences>(() => loadUserPreferences());
  const [effectiveTheme, setEffectiveTheme] = useState<'light' | 'dark'>(() =>
    resolveEffectiveTheme(loadUserPreferences().theme)
  );
  const [todaySprintCompleted, setTodaySprintCompleted] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    try {
      const todayKey = new Date().toISOString().slice(0, 10);
      return window.localStorage.getItem('sv_daily_sprint_date') === todayKey;
    } catch {
      return false;
    }
  });

  useEffect(() => {
    applyThemeToDocument(userPrefs.theme);
    setEffectiveTheme(resolveEffectiveTheme(userPrefs.theme));
    if (userPrefs.theme !== 'system' || typeof window === 'undefined') return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = () => {
      applyThemeToDocument('system');
      setEffectiveTheme(resolveEffectiveTheme('system'));
    };
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, [userPrefs.theme]);

  const handleUpdateUserPrefs = useCallback((next: UserPreferences) => {
    setUserPrefs(next);
    saveUserPreferences(next);
    applyThemeToDocument(next.theme);
    setEffectiveTheme(resolveEffectiveTheme(next.theme));
  }, []);

  const handleToggleTheme = useCallback(() => {
    const nextTheme = effectiveTheme === 'dark' ? 'light' : 'dark';
    handleUpdateUserPrefs({ ...userPrefs, theme: nextTheme });
  }, [effectiveTheme, userPrefs, handleUpdateUserPrefs]);

  // Auth, Profile & Delegated Multi-Level Admin Context
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [adminAccess, setAdminAccess] = useState<AdminAccessContext>(() =>
    buildEmptyAdminContext(null)
  );
  const isAdmin = adminAccess.isAdmin;
  const [authLoading, setAuthLoading] = useState(true);

  // Live Database Content
  const [siteSettings, setSiteSettings] = useState<SiteSettings>(DEFAULT_SITE_SETTINGS);
  const [passPlans, setPassPlans] = useState<PassPlan[]>([]);
  const [coupons, setCoupons] = useState<CouponCode[]>([]);
  const [broadcastBanners, setBroadcastBanners] = useState<BroadcastBanner[]>([]);
  const [exams, setExams] = useState<Exam[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [tests, setTests] = useState<MockTest[]>([]);
  const [upscNodes, setUpscNodes] = useState<UpscTreeNode[]>([]);
  const [upscLoaded, setUpscLoaded] = useState(false);
  const [activeUpscBundle, setActiveUpscBundle] = useState<{
    mockTest: MockTest;
    questions: TestQuestion[];
    examName: string;
  } | null>(null);
  const [, setCatalogLoaded] = useState(false);

  // Learner-scoped state, live community attempt counts, referrals & leaderboard
  const [userAttempts, setUserAttempts] = useState<TestAttempt[]>([]);
  const [userPasses, setUserPasses] = useState<PassPurchase[]>([]);
  const [attemptCountsByTest, setAttemptCountsByTest] = useState<Record<string, number>>({});
  const [leaderboardScores, setLeaderboardScores] = useState<PublicBenchmarkScore[]>([]);
  const [referralSummary, setReferralSummary] = useState<UserReferralSummary>({
    referredFriends: [],
    claimedByMe: null,
    totalEarnedInr: 0,
  });
  const [pendingReferralCode, setPendingReferralCode] = useState<string>(() => {
    if (typeof window === 'undefined') return '';
    try {
      const fromUrl = new URLSearchParams(window.location.search).get('ref')?.trim().toUpperCase();
      if (fromUrl) {
        sessionStorage.setItem('scorevault_pending_ref', fromUrl);
        return fromUrl;
      }
      return sessionStorage.getItem('scorevault_pending_ref') || '';
    } catch {
      return '';
    }
  });

  // Admin-scoped state
  const [allUsers, setAllUsers] = useState<UserProfile[]>([]);
  const [allPasses, setAllPasses] = useState<PassPurchase[]>([]);
  const [allAttempts, setAllAttempts] = useState<TestAttempt[]>([]);
  const [allReferrals, setAllReferrals] = useState<ReferralRecord[]>([]);
  const [allComments, setAllComments] = useState<TestComment[]>([]);
  const [hierarchyMembers, setHierarchyMembers] = useState<AdminHierarchyMember[]>([]);
  const [auditLogs, setAuditLogs] = useState<AdminAuditLog[]>([]);
  const [seeding, setSeeding] = useState(false);
  const autoSeedAttemptedRef = useRef(false);

  // Sidebar & Modals
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [formulaSheetOpen, setFormulaSheetOpen] = useState(false);
  const [permissionsModalOpen, setPermissionsModalOpen] = useState(false);
  const [preTestTarget, setPreTestTarget] = useState<MockTest | null>(null);
  const [activeSessionId, setActiveSessionId] = useState<string>('');
  const [runnerQuestions, setRunnerQuestions] = useState<SanitizedQuestion[]>([]);
  const [runnerFallbackRaw, setRunnerFallbackRaw] = useState<TestQuestion[]>([]);
  const [runnerPreviewLocked, setRunnerPreviewLocked] = useState(false);
  const [runnerLoading, setRunnerLoading] = useState(false);
  const [runnerSubmitting, setRunnerSubmitting] = useState(false);
  const [blitzQuestions, setBlitzQuestions] = useState<TestQuestion[]>([]);
  const [blitzLoading, setBlitzLoading] = useState(false);
  const [resumeDismissed, setResumeDismissed] = useState(false);
  const [latestResult, setLatestResult] = useState<{
    test: MockTest;
    result: GradedResult;
  } | null>(null);

  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [checkoutPlanId, setCheckoutPlanId] = useState<string | undefined>(undefined);
  const [checkoutRequiredCategory, setCheckoutRequiredCategory] = useState<ExamCategory | null>(null);
  const [lockedTestTitle, setLockedTestTitle] = useState<string | null>(null);

  // Unified Phone OTP + Google Auth & Coaching Registration Modal
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<'login' | 'register' | 'complete_profile'>('register');
  const [profilePromptDismissed, setProfilePromptDismissed] = useState(false);

  // Global notice banner / toast
  const [notice, setNotice] = useState<{ text: string; tone: 'success' | 'error' } | null>(null);

  const showNotice = useCallback((text: string, tone: 'success' | 'error' = 'success') => {
    setNotice({ text, tone });
    window.setTimeout(() => {
      setNotice((prev) => (prev?.text === text ? null : prev));
    }, 4200);
  }, []);

  const navigate = useCallback((next: AppRoute) => {
    setRoute(next);
    const path = routeToPath(next);
    if (path && typeof window !== 'undefined' && window.location.pathname !== path) {
      window.history.pushState({}, '', path);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  // Persist lightweight returning-user session snapshot on navigation
  useEffect(() => {
    if (route.view === 'admin' || route.view === 'legal') return;
    const serialized = serializeRoute(route);
    const activeExamId = route.view === 'exam' ? route.examId : undefined;
    const partial = {
      lastVisitedRoute: serialized,
      ...(activeExamId ? { activeExamId } : {}),
    };
    saveResumeSnapshot(user?.uid, partial);
    if (user?.uid && route.view === 'exam') {
      void saveUserLastSessionState(user.uid, {
        lastVisitedRoute: serialized,
        activeExamId: route.examId,
        lastActiveAt: Date.now(),
      });
    }
  }, [route, user?.uid]);

  // Browser back/forward sync with strict lock against re-entering submitted attempts
  useEffect(() => {
    const onPopState = () => {
      const next = parsePathToRoute(window.location.pathname);
      if (next.view === 'analysis' && next.attemptId) {
        const cached = loadSubmittedResultSnapshot(next.attemptId);
        if (cached) {
          setLatestResult(cached);
          setRoute({ view: 'analysis', testId: cached.test.id, attemptId: next.attemptId });
          return;
        }
        setRoute({ view: 'history' });
        return;
      }
      setRoute(next);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Hydrate /results/:attemptId on page refresh or redirect cleanly if attempt lock triggered
  useEffect(() => {
    if (route.view === 'analysis' && !latestResult) {
      const key = route.attemptId || route.testId;
      const cached = key ? loadSubmittedResultSnapshot(key) : null;
      if (cached) {
        setLatestResult(cached);
      } else {
        setRoute({ view: 'history' });
        if (typeof window !== 'undefined') {
          window.history.replaceState({}, '', '/history');
        }
      }
    }
    if (route.view === 'runner' && route.sessionKey) {
      const lockedAttemptId = getLockedAttemptIdForSession(route.sessionKey);
      if (lockedAttemptId) {
        const cached = loadSubmittedResultSnapshot(lockedAttemptId);
        if (cached) setLatestResult(cached);
        setRoute({
          view: 'analysis',
          testId: cached?.test.id || route.testId,
          attemptId: lockedAttemptId,
        });
        if (typeof window !== 'undefined') {
          window.history.replaceState({}, '', `/results/${encodeURIComponent(lockedAttemptId)}`);
        }
        showNotice(
          'This attempt has already been submitted. Click "Re-Attempt Fresh" to start a new attempt.'
        );
      }
    }
  }, [route, latestResult, showNotice]);

  // Global Ctrl+K / Cmd+K Quick Search Shortcut (disabled inside active exam runner)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (route.view === 'runner') return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [route.view]);

  // Auth listener (Google Sign-In and Email & Password only)
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      if (!nextUser) {
        setProfile(null);
        const empty = buildEmptyAdminContext(null);
        setAdminAccess(empty);
        setActiveAdminAuditContext(null);
        setAuthLoading(false);
        return;
      }

      if (!nextUser.emailVerified) {
        setProfile(null);
        setAuthLoading(false);
        return;
      }

      try {
        const ensured = await ensureUserProfile(nextUser);
        setProfile(ensured);
      } catch (err) {
        console.error('Auth profile init failed:', err);
      } finally {
        setAuthLoading(false);
      }
    });
    return () => unsub();
  }, []);

  // Live Multi-Level Admin Access & Audit Context Subscription
  useEffect(() => {
    if (!user) {
      setAdminAccess(buildEmptyAdminContext(null));
      setActiveAdminAuditContext(null);
      return;
    }
    const unsub = subscribeToMyAdminAccess(user, (ctx) => {
      setAdminAccess(ctx);
      setActiveAdminAuditContext(ctx.isAdmin ? ctx : null);
      if (ctx.isRootOwner) {
        void ensureRootHierarchyDoc(ctx.email, ctx.displayName);
      }
    });
    return () => unsub();
  }, [user]);

  // Auto-open Refer & Earn page when someone opens a shared ?ref=CODE link on another phone
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const code = params.get('ref')?.trim().toUpperCase();
    if (code) {
      setPendingReferralCode(code);
      try {
        sessionStorage.setItem('scorevault_pending_ref', code);
      } catch {
        // Ignore storage restrictions
      }
      setRoute({ view: 'refer' });
      window.history.replaceState({}, '', '/refer');
    }
  }, []);

  const canSeeInactivePlans =
    isAdmin &&
    (adminAccess.isRootOwner ||
      adminAccess.permissions.includes('manage_plans') ||
      adminAccess.permissions.includes('view_overview'));
  const canSeeInactiveCoupons =
    isAdmin &&
    (adminAccess.isRootOwner ||
      adminAccess.permissions.includes('manage_coupons') ||
      adminAccess.permissions.includes('view_overview'));
  const canSeeInactiveBanners =
    isAdmin &&
    (adminAccess.isRootOwner ||
      adminAccess.permissions.includes('manage_banners') ||
      adminAccess.permissions.includes('view_overview'));
  const canSeeDraftCurriculum =
    isAdmin &&
    (adminAccess.isRootOwner ||
      adminAccess.permissions.includes('manage_curriculum') ||
      adminAccess.permissions.includes('manage_questions') ||
      adminAccess.permissions.includes('view_overview'));

  // Essential First-Page live subscriptions (always active: site settings + Exam Tree)
  useEffect(() => {
    const unsubSettings = subscribeToSiteSettings(setSiteSettings);
    const unsubUpscTree = subscribeToUpscTree(canSeeDraftCurriculum, (list) => {
      setUpscNodes(list);
      setUpscLoaded(true);
    });
    return () => {
      unsubSettings();
      unsubUpscTree();
    };
  }, [canSeeDraftCurriculum]);

  // Pass plans & banners — only attach when signed in or viewing passes/checkout/admin
  const needPassPlans =
    Boolean(user) || route.view === 'passes' || route.view === 'admin' || checkoutOpen;
  useEffect(() => {
    if (!needPassPlans) return;
    return subscribeToPassPlans(canSeeInactivePlans, setPassPlans);
  }, [needPassPlans, canSeeInactivePlans]);

  const needCoupons = checkoutOpen || route.view === 'passes' || route.view === 'admin';
  useEffect(() => {
    if (!needCoupons) return;
    return subscribeToCoupons(canSeeInactiveCoupons, setCoupons);
  }, [needCoupons, canSeeInactiveCoupons]);

  const needBanners = Boolean(user) || route.view === 'admin';
  useEffect(() => {
    if (!needBanners) return;
    return subscribeToBroadcastBanners(canSeeInactiveBanners, setBroadcastBanners);
  }, [needBanners, canSeeInactiveBanners]);

  // Legacy catalog & community attempt counts — only attach when signed in or opening exam/search/admin
  const needLegacyCatalog =
    Boolean(user) || route.view === 'exam' || route.view === 'admin' || searchOpen;
  useEffect(() => {
    if (!needLegacyCatalog) return;
    const unsubExams = subscribeToExams(canSeeDraftCurriculum, (list) => {
      setExams(list);
      setCatalogLoaded(true);
    });
    const unsubSubjects = subscribeToSubjects(setSubjects);
    const unsubTests = subscribeToTests(canSeeDraftCurriculum, setTests);
    const unsubAttemptCounts = subscribeToPublicTestAttemptCounts(setAttemptCountsByTest);
    return () => {
      unsubExams();
      unsubSubjects();
      unsubTests();
      unsubAttemptCounts();
    };
  }, [needLegacyCatalog, canSeeDraftCurriculum]);

  // Public leaderboard scores — only attach on the Leaderboard screen
  useEffect(() => {
    if (route.view !== 'leaderboard') return;
    return subscribeToPublicLeaderboardScores(setLeaderboardScores);
  }, [route.view]);

  // User-scoped subscriptions
  useEffect(() => {
    if (!user) {
      setUserAttempts([]);
      setUserPasses([]);
      setReferralSummary({ referredFriends: [], claimedByMe: null, totalEarnedInr: 0 });
      return;
    }

    const unsubProfile = subscribeToUserProfile(user.uid, (p) => {
      if (p) setProfile(p);
    });
    const unsubAttempts = subscribeToUserAttempts(user.uid, setUserAttempts);
    const unsubPasses = subscribeToUserPasses(user.uid, setUserPasses);
    const unsubReferrals = subscribeToUserReferrals(user.uid, setReferralSummary);

    return () => {
      unsubProfile();
      unsubAttempts();
      unsubPasses();
      unsubReferrals();
    };
  }, [user]);

  // Permission-scoped Admin subscriptions (avoids unauthorized queries for restricted sub-admins)
  const canReadAdminUsers =
    isAdmin &&
    (adminAccess.isRootOwner ||
      adminAccess.permissions.includes('manage_users') ||
      adminAccess.permissions.includes('view_overview'));
  const canReadAdminReferrals =
    isAdmin &&
    (adminAccess.isRootOwner ||
      adminAccess.permissions.includes('manage_referrals') ||
      adminAccess.permissions.includes('view_overview'));
  const canReadAdminHierarchy =
    isAdmin &&
    (adminAccess.isRootOwner || adminAccess.permissions.includes('manage_team'));
  const canModerateComments =
    isAdmin &&
    (adminAccess.isRootOwner ||
      adminAccess.permissions.includes('manage_curriculum') ||
      adminAccess.permissions.includes('manage_questions') ||
      adminAccess.permissions.includes('manage_users'));

  const inAdminView = route.view === 'admin';

  useEffect(() => {
    if (!inAdminView || !canReadAdminUsers) {
      setAllUsers([]);
      setAllPasses([]);
      setAllAttempts([]);
      return;
    }
    const unsubUsers = subscribeToAllUsersAdmin(setAllUsers);
    const unsubPasses = subscribeToAllPassesAdmin(setAllPasses);
    const unsubAttempts = subscribeToAllAttemptsAdmin(setAllAttempts);
    return () => {
      unsubUsers();
      unsubPasses();
      unsubAttempts();
    };
  }, [inAdminView, canReadAdminUsers]);

  useEffect(() => {
    if (!inAdminView || !canReadAdminReferrals) {
      setAllReferrals([]);
      return;
    }
    return subscribeToAllReferralsAdmin(setAllReferrals);
  }, [inAdminView, canReadAdminReferrals]);

  useEffect(() => {
    if (!inAdminView || !canModerateComments) {
      setAllComments([]);
      return;
    }
    return subscribeToAllCommentsAdmin(setAllComments);
  }, [inAdminView, canModerateComments]);

  // Silently redirect non-admin customers away from /admin so admin UI is never exposed to them
  useEffect(() => {
    if (!authLoading && route.view === 'admin' && !isAdmin) {
      setRoute({ view: 'home' });
      if (typeof window !== 'undefined' && window.location.pathname !== '/') {
        window.history.replaceState(null, '', '/');
      }
    }
  }, [authLoading, route.view, isAdmin]);

  useEffect(() => {
    if (!inAdminView || !canReadAdminHierarchy || !adminAccess.email) {
      setHierarchyMembers([]);
      setAuditLogs([]);
      return;
    }
    const unsubTree = subscribeToAdminHierarchyTree(
      adminAccess.isRootOwner,
      adminAccess.email,
      setHierarchyMembers
    );
    const unsubLogs = subscribeToAdminAuditLogs(
      adminAccess.isRootOwner,
      adminAccess.email,
      setAuditLogs
    );
    return () => {
      unsubTree();
      unsubLogs();
    };
  }, [inAdminView, canReadAdminHierarchy, adminAccess.isRootOwner, adminAccess.email]);

  // Sync document.title with live siteSettings.siteTitle
  useEffect(() => {
    if (siteSettings.siteTitle) {
      document.title = `${siteSettings.siteTitle} — UPSC CBT Mock Tests`;
    }
  }, [siteSettings.siteTitle]);

  const handleSeedUpscTree = useCallback(async () => {
    setSeeding(true);
    try {
      const res = await seedDefaultUpscTree();
      showNotice(
        `Exam catalog ready: ${res.examsCount} exam (UPSC), ${res.categoriesCount} categories & ${res.testsCount} playable tests!`
      );
    } catch (err) {
      showNotice(err instanceof Error ? err.message : 'Exam catalog seeding failed.', 'error');
    } finally {
      setSeeding(false);
    }
  }, [showNotice]);

  // Auto-seed demo platform data once when admin logs into a fresh database
  const handleSeedDemoData = useCallback(async () => {
    setSeeding(true);
    try {
      await seedDefaultUpscTree();
      await seedFullPlatformData();
      showNotice('Default UPSC exam & Pass Plans synced.');
    } catch (err) {
      showNotice(err instanceof Error ? err.message : 'Seeding failed.', 'error');
    } finally {
      setSeeding(false);
    }
  }, [showNotice]);

  const handleResetToBankHierarchy = useCallback(async () => {
    await handleSeedUpscTree();
  }, [handleSeedUpscTree]);

  // Auto-seed default single UPSC exam (or trim legacy multi-exam seed docs) once when Admin signs in
  useEffect(() => {
    if (!isAdmin || !upscLoaded || autoSeedAttemptedRef.current) return;
    const isEmpty = upscNodes.length === 0;
    const hasLegacyMultiSeedOnly =
      !upscNodes.some((n) => n.id === 'exam_upsc') &&
      upscNodes.some((n) => n.id === 'exam_upsc_capf' || n.id === 'exam_upsc_cds');
    if (isEmpty || hasLegacyMultiSeedOnly) {
      autoSeedAttemptedRef.current = true;
      void handleSeedUpscTree();
    }
  }, [isAdmin, upscLoaded, upscNodes, handleSeedUpscTree]);

  // Auth actions (opens streamlined Google + Email/Password modal)
  const openAuthModal = useCallback((mode: 'login' | 'register' | 'complete_profile' = 'login') => {
    setAuthModalMode(mode);
    setAuthModalOpen(true);
  }, []);

  const handleSignIn = useCallback(async () => {
    openAuthModal('login');
  }, [openAuthModal]);

  const handleSignOut = useCallback(async () => {
    try {
      await signOut(auth);
      setProfilePromptDismissed(false);
      if (route.view === 'admin') {
        navigate({ view: 'home' });
      }
      showNotice('Signed out.');
    } catch {
      showNotice('Could not sign out.', 'error');
    }
  }, [navigate, route.view, showNotice]);

  // Checkout helpers (course-category scoped)
  const openCheckoutForPlan = useCallback(
    (plan?: PassPlan, testTitleForLock?: string, requiredCategory?: ExamCategory) => {
      if (!user) {
        openAuthModal('register');
        return;
      }
      setCheckoutPlanId(plan?.id);
      setCheckoutRequiredCategory(requiredCategory ?? null);
      setLockedTestTitle(testTitleForLock ?? null);
      setCheckoutOpen(true);
    },
    [user, openAuthModal]
  );

  // Access-gated Test Launch (enforces Course-Scoped Pass Isolation + Free Preview Questions)
  const handleRequestStartTest = useCallback(
    (test: MockTest) => {
      const testExam = exams.find((e) => e.id === test.examId);
      const testCategory = resolveExamCategory(testExam, exams);
      const fullAccess =
        test.isFreeSample ||
        Boolean(test.isDailyDose) ||
        isAdmin ||
        hasPassAccessForExam(profile, userPasses, testExam, exams);
      const previewCount = !fullAccess
        ? Math.max(0, Math.floor(test.freePreviewCount ?? 0))
        : 0;
      if (!fullAccess && previewCount === 0) {
        if (!user) {
          showNotice(
            `Register or login to enroll in ${EXAM_CATEGORY_LABELS[testCategory]} and unlock this test.`,
            'error'
          );
          openAuthModal('register');
          return;
        }
        openCheckoutForPlan(undefined, test.title, testCategory);
        return;
      }
      setPreTestTarget(test);
    },
    [exams, isAdmin, profile, userPasses, user, showNotice, openAuthModal, openCheckoutForPlan]
  );

  // Direct launch handler for Level-4 UPSC Tree tests
  const handleStartUpscTest = useCallback(
    (testNode: UpscTreeNode) => {
      const hasPass =
        testNode.isFree !== false ||
        isAdmin ||
        hasActivePass(profile) ||
        userPasses.some(
          (p) => p.status === 'active' && p.validUntil && p.validUntil.toMillis() > Date.now()
        );
      if (!hasPass) {
        if (!user) {
          showNotice('Sign in to unlock UPSC Pro Pass tests.', 'error');
          openAuthModal('login');
          return;
        }
        openCheckoutForPlan(undefined, testNode.title, 'upsc_psc');
        return;
      }
      const bundle = adaptUpscTestNodeToMockTest(testNode, upscNodes);
      const isMains =
        bundle.mockTest.testStage === 'mains_qcab' &&
        (bundle.mockTest.mainsPrompts?.length ?? 0) > 0;
      if (!isMains && bundle.questions.length === 0) {
        showNotice('This UPSC test has no questions published yet.', 'error');
        return;
      }
      setActiveUpscBundle(bundle);
      setPreTestTarget(bundle.mockTest);
    },
    [isAdmin, profile, userPasses, user, upscNodes, showNotice, openAuthModal, openCheckoutForPlan]
  );

  // Begin Test after choosing Timed vs Practice Mode & Paper Hall Style
  const handleBeginTest = useCallback(
    async (
      test: MockTest,
      mode: ExamMode,
      forceFullAccess = false,
      hallStyle?: ExamHallStyle
    ) => {
      const sessionKey = `sess_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
      const resolvedHallStyle: ExamHallStyle =
        test.testStage === 'mains_qcab'
          ? 'paper_mains'
          : hallStyle ?? (userPrefs.defaultPaperHallMode ? 'paper_prelims' : 'cbt');
      const upscNode = upscNodes.find((n) => n.id === test.id && n.nodeType === 'test');
      if (upscNode) {
        const bundle = adaptUpscTestNodeToMockTest(upscNode, upscNodes);
        const isMains =
          bundle.mockTest.testStage === 'mains_qcab' &&
          (bundle.mockTest.mainsPrompts?.length ?? 0) > 0;
        setPreTestTarget(null);
        setRunnerQuestions([]);
        setRunnerFallbackRaw([]);
        setRunnerPreviewLocked(false);
        setActiveSessionId('');
        setActiveUpscBundle(bundle);
        setRoute({
          view: 'runner',
          testId: bundle.mockTest.id,
          mode,
          hallStyle: isMains ? 'paper_mains' : resolvedHallStyle,
          sessionKey,
        });
        if (isMains) {
          setRunnerLoading(false);
          return;
        }
        setRunnerLoading(true);
        saveResumeSnapshot(user?.uid, {
          inProgressAttemptId: bundle.mockTest.id,
          inProgressMode: mode,
          activeTestTitle: bundle.mockTest.title,
          activeExamId: bundle.mockTest.examId,
        });
        try {
          const prepared = await prepareServerExamSession(bundle.mockTest, bundle.questions);
          setActiveSessionId(prepared.sessionId);
          setRunnerQuestions(prepared.questions);
          setRunnerFallbackRaw(bundle.questions);
        } catch (err) {
          showNotice(
            err instanceof Error ? err.message : 'Unable to start UPSC exam session.',
            'error'
          );
          navigate({ view: 'home' });
        } finally {
          setRunnerLoading(false);
        }
        return;
      }

      const testExam = exams.find((e) => e.id === test.examId);
      const fullAccess =
        forceFullAccess ||
        test.isFreeSample ||
        Boolean(test.isDailyDose) ||
        isAdmin ||
        hasPassAccessForExam(profile, userPasses, testExam, exams);
      const previewLimit =
        !fullAccess && (test.freePreviewCount ?? 0) > 0
          ? Math.max(1, Math.floor(test.freePreviewCount!))
          : undefined;

      setPreTestTarget(null);
      setRunnerLoading(true);
      setRunnerQuestions([]);
      setRunnerFallbackRaw([]);
      setRunnerPreviewLocked(false);
      setActiveSessionId('');

      let effectiveFullAccess = fullAccess;
      let effectivePreviewLimit = previewLimit;
      if (user && !test.isFreeSample && !test.isDailyDose && !isAdmin && !forceFullAccess) {
        const lockCheck = await requestServerTestStart(test.id);
        if (!lockCheck.allowed) {
          setRunnerLoading(false);
          const reqCat = lockCheck.requiredCategory || resolveExamCategory(testExam, exams);
          showNotice(
            lockCheck.error || `Activate a ${EXAM_CATEGORY_LABELS[reqCat]} Pass to unlock this test.`,
            'error'
          );
          openCheckoutForPlan(undefined, test.title, reqCat);
          return;
        }
        if (lockCheck.previewOnly && (lockCheck.previewLimit ?? 0) > 0) {
          effectiveFullAccess = false;
          effectivePreviewLimit = lockCheck.previewLimit;
        } else {
          effectiveFullAccess = true;
          effectivePreviewLimit = undefined;
        }
      }

      setRoute({
        view: 'runner',
        testId: test.id,
        mode,
        hallStyle: resolvedHallStyle,
        sessionKey,
      });
      saveResumeSnapshot(user?.uid, {
        inProgressAttemptId: test.id,
        inProgressMode: mode,
        activeTestTitle: test.title,
        activeExamId: test.examId,
      });

      try {
        const rawQuestions = await fetchQuestionsForTest(
          test,
          effectiveFullAccess,
          effectivePreviewLimit
        );
        if (rawQuestions.length === 0) {
          showNotice(
            effectivePreviewLimit
              ? 'No free preview questions are unlocked on this test yet. Activate a Pass to unlock all questions.'
              : 'This mock test has no published questions yet.',
            'error'
          );
          navigate({ view: 'home' });
          return;
        }

        const prepared = await prepareServerExamSession(test, rawQuestions);
        setActiveSessionId(prepared.sessionId);
        setRunnerQuestions(prepared.questions);
        setRunnerFallbackRaw(rawQuestions);
        setRunnerPreviewLocked(
          Boolean(effectivePreviewLimit && test.questionCount > rawQuestions.length)
        );
      } catch (err) {
        showNotice(
          err instanceof Error ? err.message : 'Unable to start exam session.',
          'error'
        );
        navigate({ view: 'home' });
      } finally {
        setRunnerLoading(false);
      }
    },
    [
      userPrefs.defaultPaperHallMode,
      upscNodes,
      exams,
      isAdmin,
      profile,
      userPasses,
      user,
      openCheckoutForPlan,
      navigate,
      showNotice,
    ]
  );

  // Launch Gamified Speed Blitz Runner for a catalog test
  const handleStartBlitz = useCallback(
    async (test: MockTest) => {
      const testExam = exams.find((e) => e.id === test.examId);
      const testCategory = resolveExamCategory(testExam, exams);
      const fullAccess =
        test.isFreeSample ||
        Boolean(test.isDailyDose) ||
        isAdmin ||
        hasPassAccessForExam(profile, userPasses, testExam, exams);
      if (!fullAccess) {
        if (!user) {
          openAuthModal('register');
          return;
        }
        openCheckoutForPlan(undefined, test.title, testCategory);
        return;
      }

      setBlitzLoading(true);
      setBlitzQuestions([]);
      setRoute({ view: 'blitz', testId: test.id, customTitle: test.title });
      try {
        const raw = await fetchQuestionsForTest(test, true);
        setBlitzQuestions(raw);
      } catch (err) {
        showNotice(err instanceof Error ? err.message : 'Could not load Speed Blitz.', 'error');
        navigate({ view: 'home' });
      } finally {
        setBlitzLoading(false);
      }
    },
    [exams, isAdmin, profile, userPasses, user, openAuthModal, openCheckoutForPlan, navigate, showNotice]
  );

  // Re-Attempt ONLY Wrong & Skipped Questions from Latest Analysis in Practice Mode
  const handleReattemptWrong = useCallback(async () => {
    if (!latestResult) return;
    const { test, result } = latestResult;
    const wrongOrSkippedSolutions = result.solutions.filter((s) => s.outcome !== 'correct');
    if (wrongOrSkippedSolutions.length === 0) {
      showNotice('All questions were answered correctly—no mistakes left to re-attempt!');
      return;
    }

    const subsetQuestions: TestQuestion[] = wrongOrSkippedSolutions.map((sol, idx) => ({
      id: sol.id,
      testId: test.id,
      examId: test.examId,
      subjectId: test.subjectId || '',
      topic: sol.topic,
      prompt: sol.prompt,
      options: sol.options,
      correctIndex: sol.correctIndex,
      explanation: sol.explanation,
      orderIndex: idx,
      isFreeSample: test.isFreeSample,
      isPublished: true,
    }));

    setRunnerLoading(true);
    setRunnerQuestions([]);
    setRunnerFallbackRaw([]);
    setActiveSessionId('');
    setRoute({ view: 'runner', testId: test.id, mode: 'practice', focusWrongOnly: true });

    try {
      const prepared = await prepareServerExamSession(test, subsetQuestions);
      setActiveSessionId(prepared.sessionId);
      setRunnerQuestions(prepared.questions);
      setRunnerFallbackRaw(subsetQuestions);
      showNotice(
        `Focused Mistake Drill launched with ${subsetQuestions.length} wrong/skipped question(s).`
      );
    } catch (err) {
      showNotice(
        err instanceof Error ? err.message : 'Unable to start focused mistake drill.',
        'error'
      );
      setRoute({ view: 'analysis', testId: test.id });
    } finally {
      setRunnerLoading(false);
    }
  }, [latestResult, showNotice]);

  const examsById = useMemo(() => new Map(exams.map((e) => [e.id, e])), [exams]);
  const testsById = useMemo(() => new Map(tests.map((t) => [t.id, t])), [tests]);

  const handleSubmitExam = useCallback(
    async (test: MockTest, mode: ExamMode, payload: ExamSubmissionPayload) => {
      setRunnerSubmitting(true);
      try {
        const result = await gradeExamOnServer({
          sessionId: activeSessionId,
          test,
          answers: payload.answers,
          durationSeconds: payload.durationSeconds,
          questionTimes: payload.questionTimes,
          confidenceTags: payload.confidenceTags,
          tabSwitches: payload.tabSwitches,
          fallbackQuestions: runnerFallbackRaw,
        });

        const upscExamNode = upscNodes.find((n) => n.id === test.examId);
        const examName =
          activeUpscBundle?.mockTest.id === test.id
            ? activeUpscBundle.examName
            : upscExamNode?.title || examsById.get(test.examId)?.name || 'UPSC Exam';

        // Auto-capture wrong answers & exam bookmarks into Mistake Notebook / Revision Vault
        recordResultToStudyVault({
          uid: user?.uid,
          test,
          examName,
          result,
          bookmarkedQuestionIds: payload.bookmarkedIds,
        });

        let savedAttemptId: string | undefined;
        if (user) {
          savedAttemptId = await saveTestAttemptAndScore({
            userId: user.uid,
            test,
            examName,
            mode,
            result,
            confidenceTags: payload.confidenceTags,
            perQuestionSeconds: payload.questionTimes,
            paperHallMode: payload.paperHallMode,
            challengerName: profile?.displayName || user.displayName || 'UPSC Aspirant',
          });
          // Sync wrong & Guess-tagged questions to Firestore users/{uid}/errorNotebook
          void saveMistakesToErrorNotebook({
            uid: user.uid,
            examName,
            testTitle: test.title,
            solutions: result.solutions,
          }).catch(() => {
            // Local studyVault still preserves mistakes offline
          });
        }

        // Irreversible Final Submission Hard Lock:
        // 1. Clear all in-progress drafts for this test
        clearAllExamDraftsForTest(user?.uid, test.id);
        clearInProgressResume(user?.uid);

        // 2. Lock active runner session & clear test runner state so Back/Refresh can never re-enter
        const resolvedAttemptKey =
          savedAttemptId || `att_local_${Date.now().toString(36)}`;
        const currentSessionKey = route.view === 'runner' ? route.sessionKey : undefined;
        if (currentSessionKey) {
          markAttemptSessionLocked(currentSessionKey, resolvedAttemptKey);
        }
        const finalSnapshot = {
          test,
          result: { ...result, attemptId: resolvedAttemptKey },
        };
        cacheSubmittedResultSnapshot(resolvedAttemptKey, finalSnapshot);
        setActiveSessionId('');
        setRunnerQuestions([]);
        setRunnerFallbackRaw([]);

        // 3. Replace browser history with /results/:attemptId so Browser Back never re-opens the test
        setLatestResult(finalSnapshot);
        setRoute({ view: 'analysis', testId: test.id, attemptId: resolvedAttemptKey });
        if (typeof window !== 'undefined') {
          window.history.replaceState(
            {},
            '',
            `/results/${encodeURIComponent(resolvedAttemptKey)}`
          );
        }
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } catch (err) {
        showNotice(
          err instanceof Error ? err.message : 'Failed to grade test submission.',
          'error'
        );
      } finally {
        setRunnerSubmitting(false);
      }
    },
    [
      activeSessionId,
      runnerFallbackRaw,
      upscNodes,
      activeUpscBundle,
      examsById,
      user,
      profile?.displayName,
      route,
      showNotice,
    ]
  );

  // Admin-Controlled Daily Quiz (opens Admin-picked Exam Tree test, legacy test, or Auto 5-Q Daily Quiz)
  const handleLaunchDailySprint = useCallback(() => {
    const selectedId = siteSettings.dailyQuizTestId?.trim();
    if (selectedId) {
      const treeTest = upscNodes.find(
        (n) => n.id === selectedId && n.nodeType === 'test' && n.isPublished !== false
      );
      if (treeTest) {
        handleStartUpscTest(treeTest);
        return;
      }
      const legacyMatch = tests.find((t) => t.id === selectedId && t.isPublished);
      if (legacyMatch) {
        handleRequestStartTest(legacyMatch);
        return;
      }
    }

    const pool: TestQuestion[] = [];
    upscNodes
      .filter((n) => n.nodeType === 'test' && n.isPublished !== false && n.isFree !== false)
      .forEach((node) => {
        const bundle = adaptUpscTestNodeToMockTest(node, upscNodes);
        pool.push(...bundle.questions);
      });

    const selected =
      pool.length >= 5
        ? pool.slice(0, 5)
        : [...pool, ...FALLBACK_DAILY_SPRINT_QUESTIONS].slice(0, 5);

    setRoute({
      view: 'blitz',
      testId: 'daily_prelims_sprint',
      customTitle: siteSettings.dailyQuizTitle?.trim() || "Today's Daily Quiz",
      customQuestions: selected,
    });
  }, [
    siteSettings.dailyQuizTestId,
    siteSettings.dailyQuizTitle,
    upscNodes,
    tests,
    handleStartUpscTest,
    handleRequestStartTest,
  ]);

  // 1-Click Re-Attempt My Mistakes from Auto Error Notebook
  const handleReattemptErrorNotebook = useCallback((questions: TestQuestion[]) => {
    if (questions.length === 0) return;
    setRoute({
      view: 'blitz',
      testId: 'error_notebook_reattempt',
      customTitle: 'Error Notebook Re-Attempt Drill',
      customQuestions: questions,
    });
  }, []);

  // Accept Head-to-Head Duel Challenge (/duel/:attemptId)
  const handleAcceptDuel = useCallback(
    (attempt: TestAttempt) => {
      const upscTestNode = upscNodes.find(
        (n) => n.id === attempt.testId && n.nodeType === 'test'
      );
      if (upscTestNode) {
        handleStartUpscTest(upscTestNode);
        return;
      }
      const catalogTest = testsById.get(attempt.testId);
      if (catalogTest) {
        handleRequestStartTest(catalogTest);
        return;
      }
      showNotice('This challenged paper is no longer published. Pick another UPSC test to practice.', 'error');
      navigate({ view: 'home' });
    },
    [upscNodes, testsById, handleStartUpscTest, handleRequestStartTest, showNotice, navigate]
  );

  // Active exam/test lookups for current route (supports upscTree Level-4 tests seamlessly)
  const currentExam = route.view === 'exam' ? examsById.get(route.examId) ?? null : null;
  const runnerTest =
    route.view === 'runner'
      ? testsById.get(route.testId) ??
        (activeUpscBundle?.mockTest.id === route.testId ? activeUpscBundle.mockTest : null)
      : null;
  const blitzTest = route.view === 'blitz' ? testsById.get(route.testId) ?? null : null;

  const resumeTarget = useMemo(() => {
    if (resumeDismissed) return null;
    const localSnap = loadResumeSnapshot(user?.uid);
    return resolveResumeTarget({
      uid: user?.uid,
      remote: profile?.lastSessionState,
      local: localSnap,
      exams,
      tests,
    });
  }, [resumeDismissed, user?.uid, profile?.lastSessionState, exams, tests]);

  const walletBalanceInr = useMemo(() => {
    const earned = Math.max(0, Math.floor(profile?.walletEarnedInr ?? 0));
    const spent = Math.max(0, Math.floor(profile?.walletSpentInr ?? 0));
    return Math.max(0, earned - spent);
  }, [profile?.walletEarnedInr, profile?.walletSpentInr]);

  const handleBannerCtaAction = useCallback(
    (action: BannerCtaAction, couponCode?: string) => {
      if (action === 'passes') {
        if (user) {
          openCheckoutForPlan();
        } else {
          navigate({ view: 'passes' });
        }
        if (couponCode) {
          showNotice(`Use coupon code ${couponCode} at checkout for your discount!`);
        }
      } else if (action === 'refer') {
        navigate({ view: 'refer' });
      } else if (action === 'leaderboard') {
        navigate({ view: 'leaderboard' });
      } else if (action === 'planner') {
        navigate({ view: 'planner' });
      } else if (action === 'exams') {
        navigate({ view: 'home' });
      }
    },
    [user, openCheckoutForPlan, navigate, showNotice]
  );

  const dailyQuizTest = useMemo(() => {
    const published = tests.filter((t) => t.isPublished);
    if (siteSettings.dailyQuizTestId) {
      const exact = published.find((t) => t.id === siteSettings.dailyQuizTestId);
      if (exact) return exact;
    }
    return published.find((t) => t.isDailyDose || t.isFreeSample) ?? null;
  }, [tests, siteSettings.dailyQuizTestId]);

  const isMaintenanceBlocked = siteSettings.maintenanceMode && !isAdmin;

  return (
    <ErrorBoundary>
      <div className="min-h-screen bg-[#FFFDF7] dark:bg-[#0B1120] text-[#0F172A] dark:text-slate-100 flex flex-col transition-colors">
        {/* Hide global Navbar during live exam runner for distraction-free focus */}
        {route.view !== 'runner' && route.view !== 'blitz' && (
          <Navbar
            siteSettings={siteSettings}
            route={route}
            onNavigate={navigate}
            user={user}
            profile={profile}
            isAdmin={isAdmin}
            adminAccess={isAdmin ? adminAccess : undefined}
            authLoading={authLoading}
            walletBalanceInr={walletBalanceInr}
            onOpenMobileMenu={() => setMobileSidebarOpen(true)}
            onSignIn={() => void handleSignIn()}
            onSignOut={() => void handleSignOut()}
            canInstallApp={pwaInstall.canInstall}
            onInstallApp={() => {
              void pwaInstall.promptInstall().then((outcome) => {
                if (outcome === 'accepted') {
                  showNotice('ScoreVault installed to your home screen!');
                }
              });
            }}
            effectiveTheme={effectiveTheme}
            onToggleTheme={handleToggleTheme}
          />
        )}

        {/* Segregated Top Announcement Bar & Urgent User Alert Strip (only after signing in) */}
        {Boolean(user) &&
          route.view !== 'runner' &&
          route.view !== 'admin' &&
          route.view !== 'home' &&
          route.view !== 'exam' &&
          !isMaintenanceBlocked && (
          <BroadcastBannerRenderer
            banners={broadcastBanners}
            isSignedIn={Boolean(user)}
            hasPass={isAdmin || hasActivePass(profile)}
            attemptCount={userAttempts.length}
            variant="bars"
            onAction={handleBannerCtaAction}
            onNotify={(msg) => showNotice(msg)}
          />
        )}

        {/* Admin-only subtle reminder when Maintenance Mode is enabled */}
        {siteSettings.maintenanceMode && isAdmin && route.view !== 'runner' && (
          <div className="bg-amber-50 border-b border-amber-200 px-4 py-2 text-xs text-amber-900 text-center">
            Maintenance Mode is currently ON for learners. You are viewing the site as{' '}
            {adminAccess.roleTitle || 'Administrator'}.
          </div>
        )}

        {/* Modern EdTech Shell: Sticky Left Sidebar (shown ONLY after login; hidden pre-login so legal/extra links stay hidden) */}
        <div className="flex-1 flex items-start min-w-0">
          {Boolean(user) &&
            route.view !== 'runner' &&
            route.view !== 'blitz' &&
            !(route.view === 'admin' && isAdmin) &&
            !isMaintenanceBlocked && (
            <EdTechSidebar
              siteSettings={siteSettings}
              route={route}
              profile={profile}
              userPasses={userPasses}
              exams={exams}
              isAdmin={isAdmin}
              walletBalanceInr={walletBalanceInr}
              collapsed={sidebarCollapsed}
              mobileOpen={mobileSidebarOpen}
              hasDailyQuiz={siteSettings.dailyQuizEnabled !== false}
              onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
              onCloseMobile={() => setMobileSidebarOpen(false)}
              onNavigate={navigate}
              onLaunchDailyQuiz={handleLaunchDailySprint}
              onOpenFormulaSheet={() => setFormulaSheetOpen(true)}
              onOpenSearch={() => setSearchOpen(true)}
              onOpenPermissions={() => setPermissionsModalOpen(true)}
            />
          )}

          <div className="flex-1 min-w-0 flex flex-col min-h-[calc(100vh-4rem)]">
            <div className="flex-1">
          {isMaintenanceBlocked ? (
            <div className="max-w-xl mx-auto px-4 py-20">
              <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-4">
                <AlertTriangle className="w-10 h-10 text-[#D97706] mx-auto" />
                <h1 className="text-2xl font-bold text-slate-900">Scheduled Maintenance</h1>
                <p className="text-sm text-slate-600 leading-relaxed">
                  {siteSettings.siteTitle} is currently updating mock test papers and scoring
                  benchmarks. Please check back in a few minutes.
                </p>
              </div>
            </div>
          ) : (
            <Suspense
              fallback={
                <div className="max-w-3xl mx-auto px-4 py-16 text-center text-sm font-semibold text-slate-500 dark:text-slate-400 flex items-center justify-center gap-2">
                  <Loader2 className="w-4 h-4 animate-spin text-[#EAB308]" />
                  Loading...
                </div>
              }
            >
              {route.view === 'home' && (
                <HomePage
                  siteSettings={siteSettings}
                  upscNodes={upscNodes}
                  legacyTests={tests}
                  userAttempts={userAttempts}
                  userPasses={userPasses}
                  resumeTarget={resumeTarget}
                  loading={!upscLoaded}
                  user={user}
                  profile={profile}
                  isAdmin={isAdmin}
                  seeding={seeding}
                  todaySprintCompleted={todaySprintCompleted}
                  onStartUpscTest={handleStartUpscTest}
                  onStartDailySprint={handleLaunchDailySprint}
                  onResumeDraft={(test, mode) => void handleBeginTest(test, mode)}
                  onDismissResumeTarget={() => {
                    clearInProgressResume(user?.uid);
                    setResumeDismissed(true);
                  }}
                  onNavigatePasses={() => navigate({ view: 'passes' })}
                  onSeedUpscTree={() => void handleSeedUpscTree()}
                />
              )}

              {route.view === 'exam' &&
                (currentExam ? (
                  <ExamDashboard
                    exam={currentExam}
                    allExams={exams}
                    subjects={subjects}
                    tests={tests}
                    siteSettings={siteSettings}
                    userAttempts={userAttempts}
                    userPasses={userPasses}
                    attemptCountsByTest={attemptCountsByTest}
                    user={user}
                    profile={profile}
                    isAdmin={isAdmin}
                    initialTab={route.initialTab}
                    onBack={() => navigate({ view: 'home' })}
                    onOpenExam={(examId) => navigate({ view: 'exam', examId })}
                    onStartTest={handleRequestStartTest}
                    onStartBlitz={(t) => void handleStartBlitz(t)}
                    onUnlockPass={(title, cat) => openCheckoutForPlan(undefined, title, cat)}
                    onSignIn={() => void handleSignIn()}
                    onOpenLegal={(section) => navigate({ view: 'legal', section })}
                    onOpenFormulaSheet={() => setFormulaSheetOpen(true)}
                  />
                ) : (
                  <div className="max-w-2xl mx-auto px-4 py-16 text-center space-y-4">
                    <h1 className="text-2xl font-bold text-slate-900">Exam not found</h1>
                    <p className="text-sm text-slate-600">
                      This exam track may have been archived or is still loading.
                    </p>
                    <button
                      type="button"
                      onClick={() => navigate({ view: 'home' })}
                      className="px-4 py-2 text-sm font-semibold text-white bg-[#1D4ED8] rounded-lg cursor-pointer"
                    >
                      Back to All Exams
                    </button>
                  </div>
                ))}

              {route.view === 'doubt_solver' && (
                <AiDoubtSolverPage
                  user={user}
                  profile={profile}
                  userPasses={userPasses}
                  isAdmin={isAdmin}
                  initialPrompt={route.initialPrompt}
                  initialCategory={route.focusCategory}
                  onSignIn={() => void handleSignIn()}
                  onNavigatePasses={() => navigate({ view: 'passes' })}
                  onOpenLegal={(section) => navigate({ view: 'legal', section })}
                />
              )}

              {route.view === 'revision' && (
                <RevisionVaultPage
                  userId={user?.uid}
                  profile={profile}
                  isUnlimited={isAdmin || hasActivePass(profile)}
                  onSignIn={() => void handleSignIn()}
                  onUpgradePass={() => navigate({ view: 'passes' })}
                  onBrowseExams={() => navigate({ view: 'home' })}
                  onOpenFormulaSheet={() => setFormulaSheetOpen(true)}
                  onReattemptErrorNotebook={handleReattemptErrorNotebook}
                />
              )}

              {route.view === 'runner' && runnerTest && (
                <ExamRunner
                  userId={user?.uid}
                  test={runnerTest}
                  examName={
                    activeUpscBundle?.mockTest.id === runnerTest.id
                      ? activeUpscBundle.examName
                      : upscNodes.find((n) => n.id === runnerTest.examId)?.title ||
                        examsById.get(runnerTest.examId)?.name ||
                        'UPSC Exam'
                  }
                  mode={route.mode}
                  initialHallStyle={
                    route.hallStyle ?? (userPrefs.defaultPaperHallMode ? 'paper_prelims' : 'cbt')
                  }
                  userPrefs={userPrefs}
                  questions={runnerQuestions}
                  totalTestQuestions={runnerTest.questionCount}
                  isPreviewLocked={runnerPreviewLocked}
                  loading={runnerLoading}
                  submitting={runnerSubmitting}
                  onExit={() => navigate({ view: 'home' })}
                  onUnlockPass={() =>
                    openCheckoutForPlan(undefined, runnerTest.title, 'upsc_psc')
                  }
                  onSubmit={(payload) => handleSubmitExam(runnerTest, route.mode, payload)}
                />
              )}

              {route.view === 'blitz' && (
                <GamifiedQuizRunner
                  title={route.customTitle || blitzTest?.title || 'Speed Blitz Sprint'}
                  subtitle={
                    route.testId === 'daily_prelims_sprint'
                      ? '5 UPSC Prelims Qs · 3-Minute Target · +50 XP Streak Saver'
                      : route.customQuestions
                      ? 'Targeted UPSC Revision Drill'
                      : blitzTest?.sectionLabel
                  }
                  questions={route.customQuestions || blitzQuestions}
                  test={blitzTest}
                  loading={!route.customQuestions && blitzLoading}
                  onExit={() =>
                    latestResult && route.customQuestions && route.testId === 'ai_weak_remedial'
                      ? setRoute({ view: 'analysis', testId: latestResult.test.id })
                      : route.testId === 'error_notebook_reattempt'
                      ? navigate({ view: 'revision' })
                      : blitzTest
                      ? navigate({ view: 'exam', examId: blitzTest.examId })
                      : navigate({ view: 'home' })
                  }
                  onCompleteSummary={(summary) => {
                    if (route.testId === 'daily_prelims_sprint') {
                      setTodaySprintCompleted(true);
                      try {
                        window.localStorage.setItem(
                          'sv_daily_sprint_date',
                          new Date().toISOString().slice(0, 10)
                        );
                      } catch {
                        // Ignore storage errors
                      }
                      showNotice(
                        `Daily 3-Minute Sprint Complete! ${summary.correctCount}/${summary.totalCount} correct · +50 XP earned & streak preserved!`
                      );
                    } else {
                      showNotice(
                        `Sprint complete! ${summary.correctCount}/${summary.totalCount} correct · +${summary.earnedXp} XP · ${summary.maxCombo}x combo!`
                      );
                    }
                  }}
                />
              )}

              {route.view === 'analysis' && latestResult && (
                <ResultAnalysisDashboard
                  user={user}
                  profile={profile}
                  displayName={profile?.displayName}
                  userId={user?.uid}
                  userAttempts={userAttempts}
                  nextRecommendedTest={getNextRecommendedTest(
                    latestResult.test,
                    tests,
                    userAttempts,
                    exams
                  )}
                  siteTitle={siteSettings.siteTitle || 'ScoreVault'}
                  siteSettings={siteSettings}
                  domain={siteSettings.domain || 'scorevault.in'}
                  test={latestResult.test}
                  examName={
                    activeUpscBundle?.mockTest.id === latestResult.test.id
                      ? activeUpscBundle.examName
                      : upscNodes.find((n) => n.id === latestResult.test.examId)?.title ||
                        examsById.get(latestResult.test.examId)?.name ||
                        'UPSC Exam'
                  }
                  result={latestResult.result}
                  isGuest={!user}
                  canUseAi={isAdmin || hasActivePass(profile)}
                  onUpgradePass={() => navigate({ view: 'passes' })}
                  onRetake={() => {
                    clearAllExamDraftsForTest(user?.uid, latestResult.test.id);
                    setPreTestTarget(latestResult.test);
                  }}
                  onReattemptWrong={() => void handleReattemptWrong()}
                  onLaunchWeakAreaDrill={(drillTitle, questions) => {
                    setRoute({
                      view: 'blitz',
                      testId: 'ai_weak_remedial',
                      customTitle: drillTitle,
                      customQuestions: questions,
                    });
                  }}
                  onStartNextTest={(nextTest) => handleRequestStartTest(nextTest)}
                  onBackToExam={() => navigate({ view: 'home' })}
                  onOpenRevision={() => navigate({ view: 'revision' })}
                  onAskAiDoubt={(prompt) =>
                    navigate({
                      view: 'doubt_solver',
                      initialPrompt: prompt,
                      focusCategory: 'upsc_psc',
                    })
                  }
                  onOpenAiPlanner={() => navigate({ view: 'planner' })}
                  onSignInToSave={() => void handleSignIn()}
                  onOpenLegal={(section) => navigate({ view: 'legal', section })}
                />
              )}

              {route.view === 'passes' && (
                <PassesPage
                  user={user}
                  profile={profile}
                  plans={passPlans}
                  passes={userPasses}
                  onSignIn={() => void handleSignIn()}
                  onSelectPlan={(plan) => openCheckoutForPlan(plan)}
                />
              )}

              {route.view === 'history' && (
                <AttemptHistoryPage
                  user={user}
                  attempts={userAttempts}
                  tests={tests}
                  onSignIn={() => void handleSignIn()}
                  onStartTest={handleRequestStartTest}
                  onBrowseExams={() => navigate({ view: 'home' })}
                />
              )}

              {route.view === 'refer' && (
                <ReferAndEarnPage
                  user={user}
                  profile={profile}
                  siteSettings={siteSettings}
                  referralSummary={referralSummary}
                  walletBalanceInr={walletBalanceInr}
                  initialPendingCode={pendingReferralCode}
                  onSignIn={() => void handleSignIn()}
                  onOpenPasses={() => openCheckoutForPlan()}
                  onNotify={showNotice}
                  onClearPendingCode={() => {
                    setPendingReferralCode('');
                    try {
                      sessionStorage.removeItem('scorevault_pending_ref');
                    } catch {
                      // Ignore
                    }
                  }}
                />
              )}

              {route.view === 'leaderboard' && (
                <LeaderboardPage
                  user={user}
                  tests={tests}
                  scores={leaderboardScores}
                  onBrowseExams={() => navigate({ view: 'home' })}
                  onStartTest={handleRequestStartTest}
                />
              )}

              {route.view === 'planner' && (
                <StudyPlannerPage
                  user={user}
                  profile={profile}
                  userPasses={userPasses}
                  userAttempts={userAttempts}
                  isAdmin={isAdmin}
                  onOpenRevision={() => navigate({ view: 'revision' })}
                  onOpenFormulaSheet={() => setFormulaSheetOpen(true)}
                  onOpenDoubtSolver={(initialPrompt) =>
                    navigate({ view: 'doubt_solver', initialPrompt })
                  }
                  onNavigatePasses={() => navigate({ view: 'passes' })}
                  onSignIn={() => void handleSignIn()}
                  onBrowseExams={() => navigate({ view: 'home' })}
                />
              )}

              {route.view === 'profile' && (
                <ProfilePage
                  user={user}
                  profile={profile}
                  siteSettings={siteSettings}
                  userAttempts={userAttempts}
                  walletBalanceInr={walletBalanceInr}
                  isAdmin={isAdmin}
                  adminAccess={adminAccess}
                  onNavigate={navigate}
                  onOpenPermissions={() => setPermissionsModalOpen(true)}
                  onSignIn={() => void handleSignIn()}
                  onSignOut={() => void handleSignOut()}
                  onNotify={showNotice}
                />
              )}

              {route.view === 'settings' && (
                <Suspense
                  fallback={
                    <div className="max-w-3xl mx-auto px-4 py-16 text-center text-sm font-semibold text-slate-500 flex items-center justify-center gap-2">
                      <Loader2 className="w-4 h-4 animate-spin text-[#EAB308]" />
                      Loading Settings...
                    </div>
                  }
                >
                  <SettingsPage
                    prefs={userPrefs}
                    onUpdatePrefs={handleUpdateUserPrefs}
                    onNavigate={navigate}
                    onOpenPermissions={() => setPermissionsModalOpen(true)}
                    onNotify={showNotice}
                  />
                </Suspense>
              )}

              {route.view === 'duel' && (
                <Suspense
                  fallback={
                    <div className="max-w-3xl mx-auto px-4 py-16 text-center text-sm font-semibold text-slate-500 flex items-center justify-center gap-2">
                      <Loader2 className="w-4 h-4 animate-spin text-[#EAB308]" />
                      Loading Duel Challenge...
                    </div>
                  }
                >
                  <DuelChallengePage
                    attemptId={route.attemptId}
                    onAcceptChallenge={handleAcceptDuel}
                    onBackHome={() => navigate({ view: 'home' })}
                  />
                </Suspense>
              )}

              {route.view === 'legal' && (
                <LegalCompliancePage
                  siteSettings={siteSettings}
                  initialSection={route.section || 'terms'}
                  onBack={() => navigate({ view: 'home' })}
                />
              )}

              {route.view === 'admin' && isAdmin && (
                <AdminControlPanel
                  adminAccess={adminAccess}
                  siteSettings={siteSettings}
                  passPlans={passPlans}
                  coupons={coupons}
                  referrals={allReferrals}
                  banners={broadcastBanners}
                  comments={allComments}
                  hierarchyMembers={hierarchyMembers}
                  auditLogs={auditLogs}
                  exams={exams}
                  subjects={subjects}
                  tests={tests}
                  upscNodes={upscNodes}
                  users={allUsers}
                  passes={allPasses}
                  attempts={allAttempts}
                  seeding={seeding}
                  onExitAdmin={() => navigate({ view: 'home' })}
                  onSeedDemoData={() => void handleSeedDemoData()}
                  onSeedUpscTree={() => void handleSeedUpscTree()}
                  onResetToBankHierarchy={() => void handleResetToBankHierarchy()}
                />
              )}
            </Suspense>
          )}
        </div>

          {/* Legal & Compliance Footer (shown ONLY after user logs in, omitted on Home & Profile to keep them minimal) */}
          {Boolean(user) &&
            route.view !== 'runner' &&
            route.view !== 'home' &&
            route.view !== 'exam' &&
            route.view !== 'profile' &&
            !(route.view === 'admin' && isAdmin) && (
            <footer className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 mt-12">
              <div className="max-w-7xl mx-auto px-4 sm:px-6 py-7 space-y-5">
                <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-start text-xs text-slate-600 dark:text-slate-400">
                  <div className="md:col-span-7 space-y-1.5">
                    <p className="text-sm">
                      <span className="font-display font-bold text-[#0F172A] dark:text-white">
                        {siteSettings.siteTitle || 'ScoreVault'}
                      </span>{' '}
                      <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
                        ({siteSettings.domain || 'scorevault.in'})
                      </span>
                    </p>
                    <p className="leading-relaxed text-slate-500 dark:text-slate-400 max-w-xl">
                      Independent UPSC CBT exam preparation &amp; mock test platform. Not affiliated
                      with UPSC or any government body.
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Support &amp; Grievance Desk:{' '}
                      <span className="font-mono text-slate-700 dark:text-slate-200">
                        {siteSettings.supportEmail || 'support@scorevault.in'}
                      </span>
                      {' · '}
                      {siteSettings.supportHours || 'Mon–Sat, 9 AM – 8 PM IST'}
                    </p>
                  </div>

                  <div className="md:col-span-5 space-y-2">
                    <p className="font-semibold text-[#0F172A] dark:text-white">
                      Legal &amp; Compliance (India)
                    </p>
                    <div className="grid grid-cols-2 gap-x-4 gap-y-1.5">
                      <button
                        type="button"
                        onClick={() => navigate({ view: 'legal', section: 'terms' })}
                        className="text-left text-slate-600 dark:text-slate-300 hover:text-[#0F172A] dark:hover:text-[#FACC15] transition-colors cursor-pointer"
                      >
                        Terms &amp; Conditions
                      </button>
                      <button
                        type="button"
                        onClick={() => navigate({ view: 'legal', section: 'privacy' })}
                        className="text-left text-slate-600 dark:text-slate-300 hover:text-[#0F172A] dark:hover:text-[#FACC15] transition-colors cursor-pointer"
                      >
                        Privacy Policy (DPDP Act)
                      </button>
                      <button
                        type="button"
                        onClick={() => navigate({ view: 'legal', section: 'refund' })}
                        className="text-left text-slate-600 dark:text-slate-300 hover:text-[#0F172A] dark:hover:text-[#FACC15] transition-colors cursor-pointer"
                      >
                        Refund &amp; Cancellation
                      </button>
                      <button
                        type="button"
                        onClick={() => navigate({ view: 'legal', section: 'grievance' })}
                        className="text-left text-slate-600 dark:text-slate-300 hover:text-[#0F172A] dark:hover:text-[#FACC15] transition-colors cursor-pointer"
                      >
                        Grievance Officer
                      </button>
                      <button
                        type="button"
                        onClick={() => navigate({ view: 'legal', section: 'disclaimer' })}
                        className="text-left text-slate-600 dark:text-slate-300 hover:text-[#0F172A] dark:hover:text-[#FACC15] transition-colors cursor-pointer"
                      >
                        Exam Disclaimer
                      </button>
                    </div>
                  </div>
                </div>

                <div className="pt-4 border-t border-slate-100 dark:border-slate-800/80 flex flex-col sm:flex-row items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                  <p>
                    © {new Date().getFullYear()} {siteSettings.siteTitle || 'ScoreVault'}. All
                    rights reserved.
                  </p>
                  <p>
                    Compliant with IT Rules 2021 · DPDP Act 2023 · Consumer Protection E-Commerce
                    Rules
                  </p>
                </div>
              </div>
            </footer>
          )}
          </div>
        </div>

        {/* Global Command Search Modal (Ctrl+K) — lazy mounted only when open */}
        {searchOpen && (
          <Suspense fallback={null}>
            <CommandSearchModal
              isOpen={searchOpen}
              exams={exams}
              subjects={subjects}
              tests={tests}
              hasPass={isAdmin || hasActivePass(profile)}
              onClose={() => setSearchOpen(false)}
              onOpenExam={(examId) => navigate({ view: 'exam', examId })}
              onStartTest={handleRequestStartTest}
            />
          </Suspense>
        )}

        {/* Rapid Quant & Reasoning Formula Reference Sheet — lazy mounted only when open */}
        {formulaSheetOpen && (
          <Suspense fallback={null}>
            <FormulaSheetModal
              isOpen={formulaSheetOpen}
              onClose={() => setFormulaSheetOpen(false)}
            />
          </Suspense>
        )}

        {/* Structured Device Permissions Center */}
        <PermissionsPreferencesModal
          open={permissionsModalOpen}
          voiceInputEnabled={siteSettings.voiceInputEnabled !== false}
          userId={user?.uid}
          onClose={() => setPermissionsModalOpen(false)}
        />

        {/* Pre-Test Mode & Paper Hall Selection Modal */}
        <PreTestModal
          test={preTestTarget}
          examName={
            preTestTarget
              ? activeUpscBundle?.mockTest.id === preTestTarget.id
                ? activeUpscBundle.examName
                : upscNodes.find((n) => n.id === preTestTarget.examId)?.title ||
                  examsById.get(preTestTarget.examId)?.name ||
                  'UPSC Exam'
              : ''
          }
          defaultHallStyle={userPrefs.defaultPaperHallMode ? 'paper_prelims' : 'cbt'}
          onClose={() => setPreTestTarget(null)}
          onBegin={(t, mode, hallStyle) => void handleBeginTest(t, mode, false, hallStyle)}
        />

        {/* Unified Phone OTP + Google Registration & Login Modal */}
        <AuthModal
          open={authModalOpen}
          initialMode={authModalMode}
          siteTitle={siteSettings.siteTitle || 'ScoreVault'}
          siteSettings={siteSettings}
          pendingProfileUser={user}
          pendingProfile={profile}
          onClose={() => {
            if (authModalMode === 'complete_profile') {
              setProfilePromptDismissed(true);
            }
            setAuthModalOpen(false);
          }}
          onAuthComplete={(_authedUser, updatedProfile, msg) => {
            setProfile(updatedProfile);
            setAuthModalOpen(false);
            setProfilePromptDismissed(false);
            if (msg) showNotice(msg);
          }}
        />

        {/* Razorpay / Demo Pass Checkout Modal — lazy mounted only when open */}
        {checkoutOpen && (
          <Suspense fallback={null}>
            <RazorpayCheckoutModal
              isOpen={checkoutOpen}
              plans={passPlans}
              coupons={coupons}
              walletBalanceInr={walletBalanceInr}
              initialPlanId={checkoutPlanId}
              requiredCategory={checkoutRequiredCategory}
              profile={profile}
              lockedTestTitle={lockedTestTitle}
              onClose={() => setCheckoutOpen(false)}
              onOpenLegal={(section) => navigate({ view: 'legal', section })}
              onSuccess={(receipt) => {
                const coversCurrentRunner =
                  route.view === 'runner' &&
                  runnerTest &&
                  (!receipt.allowedCategories ||
                    receipt.allowedCategories.length === 0 ||
                    receipt.allowedCategories.includes(
                      resolveExamCategory(examsById.get(runnerTest.examId), exams)
                    ));
                showNotice(
                  `${receipt.planName} activated! Your enrolled course tests are now unlocked.`
                );
                // If learner unlocked a matching Pass from inside a Free Preview exam, immediately unlock all questions!
                if (coversCurrentRunner && runnerTest && runnerPreviewLocked) {
                  void handleBeginTest(runnerTest, route.mode, true);
                }
              }}
            />
          </Suspense>
        )}

        {/* Segregated New-User Entry Ad Popup & Bottom-Left Floating Offer Card (only after login) */}
        {Boolean(user) &&
          route.view !== 'runner' &&
          route.view !== 'admin' &&
          route.view !== 'home' &&
          route.view !== 'exam' &&
          !isMaintenanceBlocked && (
          <BroadcastBannerRenderer
            banners={broadcastBanners}
            isSignedIn={Boolean(user)}
            hasPass={isAdmin || hasActivePass(profile)}
            attemptCount={userAttempts.length}
            variant="overlays"
            onAction={handleBannerCtaAction}
            onNotify={(msg) => showNotice(msg)}
          />
        )}

        {/* Floating Support Assistant (shown only after login, lazy loaded & isolated) */}
        {Boolean(user) && route.view !== 'runner' && !(route.view === 'admin' && isAdmin) && (
          <ErrorBoundary silent>
            <Suspense fallback={null}>
              <SupportChatbot
                siteSettings={siteSettings}
                passPlans={passPlans}
                exams={exams}
                tests={tests}
                user={user}
                profile={profile}
                onOpenPermissions={() => setPermissionsModalOpen(true)}
              />
            </Suspense>
          </ErrorBoundary>
        )}

        {/* On-Demand Install Guide (never auto-pops on website entry; opens only when user clicks Install App) */}
        <PWAInstallBanner
          visible={false}
          isIOS={pwaInstall.isIOS}
          iosGuideOpen={pwaInstall.iosGuideOpen}
          onInstall={() => {
            void pwaInstall.promptInstall().then((outcome) => {
              if (outcome === 'accepted') {
                showNotice('ScoreVault installed to your home screen!');
              }
            });
          }}
          onDismiss={pwaInstall.dismissBanner}
          onCloseIosGuide={() => pwaInstall.setIosGuideOpen(false)}
        />

        {/* Global Toast Notification */}
        {notice && (
          <div className="fixed bottom-20 right-5 z-50 max-w-sm print:hidden">
            <div
              className={`flex items-center gap-2.5 px-4 py-3 rounded-xl border shadow-lg text-xs font-semibold ${
                notice.tone === 'error'
                  ? 'bg-red-50 border-red-200 text-[#DC2626]'
                  : 'bg-[#0F172A] border-slate-800 text-white'
              }`}
            >
              {notice.tone === 'error' ? (
                <XCircle className="w-4 h-4 shrink-0" />
              ) : (
                <CheckCircle2 className="w-4 h-4 text-[#059669] shrink-0" />
              )}
              <span>{notice.text}</span>
            </div>
          </div>
        )}
      </div>
    </ErrorBoundary>
  );
}
