import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
import { AlertTriangle, CheckCircle2, XCircle } from 'lucide-react';
import { AdminControlPanel } from './components/AdminControlPanel';
import { AiDoubtSolverPage } from './components/AiDoubtSolverPage';
import { AttemptHistoryPage } from './components/AttemptHistoryPage';
import { AuthModal } from './components/AuthModal';
import { BroadcastBannerRenderer } from './components/BroadcastBannerRenderer';
import { CommandSearchModal } from './components/CommandSearchModal';
import { CookieConsentBar } from './components/CookieConsentBar';
import { EdTechSidebar } from './components/EdTechSidebar';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ExamDashboard } from './components/ExamDashboard';
import { ExamRunner, type ExamSubmissionPayload } from './components/ExamRunner';
import { FormulaSheetModal } from './components/FormulaSheetModal';
import { GamifiedQuizRunner } from './components/GamifiedQuizRunner';
import { HomePage } from './components/HomePage';
import { LeaderboardPage } from './components/LeaderboardPage';
import { LegalCompliancePage } from './components/LegalCompliancePage';
import { Navbar } from './components/Navbar';
import { PassesPage } from './components/PassesPage';
import { PermissionsPreferencesModal } from './components/PermissionsPreferencesModal';
import { PreTestModal } from './components/PreTestModal';
import { ProfilePage } from './components/ProfilePage';
import { PWAInstallBanner } from './components/PWAInstallBanner';
import { RazorpayCheckoutModal } from './components/RazorpayCheckoutModal';
import { ReferAndEarnPage } from './components/ReferAndEarnPage';
import { ResultAnalysisDashboard } from './components/ResultAnalysisDashboard';
import { RevisionVaultPage } from './components/RevisionVaultPage';
import { StudyPlannerPage } from './components/StudyPlannerPage';
import { SupportChatbot } from './components/SupportChatbot';
import { DEFAULT_SITE_SETTINGS } from './data/seedPlatform';
import { usePWAInstall } from './hooks/usePWAInstall';
import { auth } from './lib/firebase';
import {
  buildEmptyAdminContext,
  ensureRootHierarchyDoc,
  ensureUserProfile,
  fetchQuestionsForTest,
  gradeExamOnServer,
  prepareServerExamSession,
  requestServerTestStart,
  resetCatalogToBankHierarchy,
  saveTestAttemptAndScore,
  saveUserLastSessionState,
  seedAllSixFlagshipCategories,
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
import { recordResultToStudyVault } from './lib/studyVault';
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
  type UserProfile,
} from './types/platform';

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
  if (clean === '/legal') return { view: 'legal', section: 'terms' };
  if (clean.startsWith('/legal/')) {
    const sec = clean.slice('/legal/'.length) as LegalSectionId;
    return {
      view: 'legal',
      section: VALID_LEGAL_SECTIONS.includes(sec) ? sec : 'terms',
    };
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
  const [catalogLoaded, setCatalogLoaded] = useState(false);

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
  const legacyMigrationAttemptedRef = useRef(false);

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

  // Browser back/forward sync
  useEffect(() => {
    const onPopState = () => {
      setRoute(parsePathToRoute(window.location.pathname));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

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

  // Public + Permission-aware live subscriptions
  useEffect(() => {
    const unsubSettings = subscribeToSiteSettings(setSiteSettings);
    const unsubPlans = subscribeToPassPlans(canSeeInactivePlans, setPassPlans);
    const unsubCoupons = subscribeToCoupons(canSeeInactiveCoupons, setCoupons);
    const unsubBanners = subscribeToBroadcastBanners(canSeeInactiveBanners, setBroadcastBanners);
    const unsubExams = subscribeToExams(canSeeDraftCurriculum, (list) => {
      setExams(list);
      setCatalogLoaded(true);
    });
    const unsubSubjects = subscribeToSubjects(setSubjects);
    const unsubTests = subscribeToTests(canSeeDraftCurriculum, setTests);
    const unsubAttemptCounts = subscribeToPublicTestAttemptCounts(setAttemptCountsByTest);
    const unsubLeaderboard = subscribeToPublicLeaderboardScores(setLeaderboardScores);

    return () => {
      unsubSettings();
      unsubPlans();
      unsubCoupons();
      unsubBanners();
      unsubExams();
      unsubSubjects();
      unsubTests();
      unsubAttemptCounts();
      unsubLeaderboard();
    };
  }, [
    canSeeInactivePlans,
    canSeeInactiveCoupons,
    canSeeInactiveBanners,
    canSeeDraftCurriculum,
  ]);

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

  useEffect(() => {
    if (!canReadAdminUsers) {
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
  }, [canReadAdminUsers]);

  useEffect(() => {
    if (!canReadAdminReferrals) {
      setAllReferrals([]);
      return;
    }
    return subscribeToAllReferralsAdmin(setAllReferrals);
  }, [canReadAdminReferrals]);

  useEffect(() => {
    if (!canModerateComments) {
      setAllComments([]);
      return;
    }
    return subscribeToAllCommentsAdmin(setAllComments);
  }, [canModerateComments]);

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
    if (!canReadAdminHierarchy || !adminAccess.email) {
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
  }, [canReadAdminHierarchy, adminAccess.isRootOwner, adminAccess.email]);

  // Sync document.title with live siteSettings.siteTitle
  useEffect(() => {
    if (siteSettings.siteTitle) {
      document.title = `${siteSettings.siteTitle} — Multi-Exam Mock Tests`;
    }
  }, [siteSettings.siteTitle]);

  // Auto-seed demo platform data once when admin logs into a fresh database
  const handleSeedDemoData = useCallback(async () => {
    setSeeding(true);
    try {
      const wrote = await seedFullPlatformData();
      showNotice(
        wrote
          ? 'Bank Exam → SBI Exam → Clerk Exam hierarchy, tests & pass plans seeded.'
          : 'Default exam hierarchy is already present in Firestore.'
      );
    } catch (err) {
      showNotice(err instanceof Error ? err.message : 'Seeding failed.', 'error');
    } finally {
      setSeeding(false);
    }
  }, [showNotice]);

  const handleSeedAllSixCategories = useCallback(async () => {
    setSeeding(true);
    try {
      const result = await seedAllSixFlagshipCategories();
      showNotice(
        `Seeded ${result.examsAdded} official exam nodes and ${result.testsAdded} ready-to-play mocks across all 6 categories!`
      );
    } catch (err) {
      showNotice(err instanceof Error ? err.message : 'Category seeding failed.', 'error');
    } finally {
      setSeeding(false);
    }
  }, [showNotice]);

  const handleResetToBankHierarchy = useCallback(async () => {
    setSeeding(true);
    try {
      await resetCatalogToBankHierarchy();
      if (route.view === 'exam') {
        navigate({ view: 'home' });
      }
      showNotice('Catalog updated to Bank Exam → SBI Exam → Clerk Exam.');
    } catch (err) {
      showNotice(err instanceof Error ? err.message : 'Catalog reset failed.', 'error');
    } finally {
      setSeeding(false);
    }
  }, [navigate, route.view, showNotice]);

  useEffect(() => {
    if (
      isAdmin &&
      catalogLoaded &&
      exams.length === 0 &&
      passPlans.length === 0 &&
      !autoSeedAttemptedRef.current
    ) {
      autoSeedAttemptedRef.current = true;
      void handleSeedDemoData();
    }
  }, [isAdmin, catalogLoaded, exams.length, passPlans.length, handleSeedDemoData]);

  // One-time clean migration if legacy UPSC demo exams exist without the new Bank hierarchy
  useEffect(() => {
    if (
      isAdmin &&
      catalogLoaded &&
      !legacyMigrationAttemptedRef.current &&
      exams.some((e) => e.id === 'upsc_cse') &&
      !exams.some((e) => e.id === 'bank_exam')
    ) {
      legacyMigrationAttemptedRef.current = true;
      void handleResetToBankHierarchy();
    }
  }, [isAdmin, catalogLoaded, exams, handleResetToBankHierarchy]);

  // Auth actions (opens unified Phone OTP + Google Registration/Login modal)
  const openAuthModal = useCallback((mode: 'login' | 'register' | 'complete_profile' = 'register') => {
    setAuthModalMode(mode);
    setAuthModalOpen(true);
  }, []);

  const handleSignIn = useCallback(async () => {
    openAuthModal('register');
  }, [openAuthModal]);

  // Prompt newly registered non-admin learners to complete their 1-step coaching profile (no Phone OTP required)
  useEffect(() => {
    if (
      user &&
      profile &&
      !isAdmin &&
      !authLoading &&
      profile.registrationCompleted === false &&
      !authModalOpen &&
      !profilePromptDismissed
    ) {
      setAuthModalMode('complete_profile');
      setAuthModalOpen(true);
    }
  }, [user, profile, isAdmin, authLoading, authModalOpen, profilePromptDismissed]);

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

  // Begin Test after choosing Timed vs Practice Mode (enforces course-scope & freePreviewCount lock)
  const handleBeginTest = useCallback(
    async (test: MockTest, mode: ExamMode, forceFullAccess = false) => {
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

      // Strict server-side exam-category pass verification for authenticated non-free launches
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

      setRoute({ view: 'runner', testId: test.id, mode });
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
          navigate({ view: 'exam', examId: test.examId });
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
        navigate({ view: 'exam', examId: test.examId });
      } finally {
        setRunnerLoading(false);
      }
    },
    [exams, isAdmin, profile, userPasses, user, openCheckoutForPlan, navigate, showNotice]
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
          tabSwitches: payload.tabSwitches,
          fallbackQuestions: runnerFallbackRaw,
        });

        const examName = examsById.get(test.examId)?.name || 'Mock Exam';

        // Auto-capture wrong answers & exam bookmarks into Mistake Notebook / Revision Vault
        recordResultToStudyVault({
          uid: user?.uid,
          test,
          examName,
          result,
          bookmarkedQuestionIds: payload.bookmarkedIds,
        });

        if (user) {
          await saveTestAttemptAndScore({
            userId: user.uid,
            test,
            examName,
            mode,
            result,
          });
        }

        clearInProgressResume(user?.uid);
        setLatestResult({ test, result });
        setRoute({ view: 'analysis', testId: test.id });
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
    [activeSessionId, runnerFallbackRaw, examsById, user, showNotice]
  );

  // Active exam/test lookups for current route
  const currentExam = route.view === 'exam' ? examsById.get(route.examId) ?? null : null;
  const runnerTest = route.view === 'runner' ? testsById.get(route.testId) ?? null : null;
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
      <div className="min-h-screen bg-[#FFFDF7] text-[#0F172A] flex flex-col">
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
          />
        )}

        {/* Segregated Top Announcement Bar & Urgent User Alert Strip (hidden on clean Explore Exams & Exam Names pages) */}
        {route.view !== 'runner' &&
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

        {/* Modern EdTech Shell: Sticky Left Sidebar + Main Content Canvas (hidden in dedicated full-bleed Admin Console) */}
        <div className="flex-1 flex items-start min-w-0">
          {route.view !== 'runner' &&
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
              hasDailyQuiz={Boolean(dailyQuizTest)}
              onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
              onCloseMobile={() => setMobileSidebarOpen(false)}
              onNavigate={navigate}
              onLaunchDailyQuiz={() => {
                if (dailyQuizTest) handleRequestStartTest(dailyQuizTest);
              }}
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
            <>
              {route.view === 'home' && (
                <HomePage
                    siteSettings={siteSettings}
                    exams={exams}
                    subjects={subjects}
                    tests={tests}
                    passPlans={passPlans}
                    userAttempts={userAttempts}
                    userPasses={userPasses}
                    attemptCountsByTest={attemptCountsByTest}
                    resumeTarget={resumeTarget}
                    loading={!catalogLoaded}
                    user={user}
                    profile={profile}
                    isAdmin={isAdmin}
                    seeding={seeding}
                    onSignIn={() => void handleSignIn()}
                    onOpenExam={(examId, initialTab) =>
                      navigate({ view: 'exam', examId, initialTab })
                    }
                    onStartTest={handleRequestStartTest}
                    onStartBlitz={(t) => void handleStartBlitz(t)}
                    onResumeDraft={(test, mode) => void handleBeginTest(test, mode)}
                    onDismissResumeTarget={() => {
                      clearInProgressResume(user?.uid);
                      setResumeDismissed(true);
                    }}
                    onOpenFormulaSheet={() => setFormulaSheetOpen(true)}
                    onOpenDoubtSolver={() => navigate({ view: 'doubt_solver' })}
                    onOpenStudyCoach={() => navigate({ view: 'planner' })}
                    onBuyPlan={(plan) => openCheckoutForPlan(plan)}
                    onNavigatePasses={() => navigate({ view: 'passes' })}
                    onOpenSearch={() => setSearchOpen(true)}
                    onSeedDemoData={() => void handleSeedDemoData()}
                    onSeedAllSixCategories={() => void handleSeedAllSixCategories()}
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
                  onBrowseExams={() => navigate({ view: 'home' })}
                  onOpenFormulaSheet={() => setFormulaSheetOpen(true)}
                />
              )}

              {route.view === 'runner' && runnerTest && (
                <ExamRunner
                  userId={user?.uid}
                  test={runnerTest}
                  examName={examsById.get(runnerTest.examId)?.name || 'Mock Exam'}
                  mode={route.mode}
                  questions={runnerQuestions}
                  totalTestQuestions={runnerTest.questionCount}
                  isPreviewLocked={runnerPreviewLocked}
                  loading={runnerLoading}
                  submitting={runnerSubmitting}
                  onExit={() => navigate({ view: 'exam', examId: runnerTest.examId })}
                  onUnlockPass={() =>
                    openCheckoutForPlan(
                      undefined,
                      runnerTest.title,
                      resolveExamCategory(examsById.get(runnerTest.examId), exams)
                    )
                  }
                  onSubmit={(payload) => handleSubmitExam(runnerTest, route.mode, payload)}
                />
              )}

              {route.view === 'blitz' && (
                <GamifiedQuizRunner
                  title={route.customTitle || blitzTest?.title || 'Speed Blitz Sprint'}
                  subtitle={
                    route.customQuestions
                      ? 'Personalized AI Weak-Area Remedial Booster'
                      : blitzTest?.sectionLabel
                  }
                  questions={route.customQuestions || blitzQuestions}
                  test={blitzTest}
                  loading={!route.customQuestions && blitzLoading}
                  onExit={() =>
                    latestResult && route.customQuestions
                      ? setRoute({ view: 'analysis', testId: latestResult.test.id })
                      : blitzTest
                      ? navigate({ view: 'exam', examId: blitzTest.examId })
                      : navigate({ view: 'home' })
                  }
                  onCompleteSummary={(summary) => {
                    showNotice(
                      `Sprint complete! ${summary.correctCount}/${summary.totalCount} correct · +${summary.earnedXp} XP · ${summary.maxCombo}x combo!`
                    );
                  }}
                />
              )}

              {route.view === 'analysis' && latestResult && (
                <ResultAnalysisDashboard
                  user={user}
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
                  examName={examsById.get(latestResult.test.examId)?.name || 'Mock Exam'}
                  result={latestResult.result}
                  isGuest={!user}
                  canUseAi={isAdmin || hasActivePass(profile)}
                  onRetake={() => setPreTestTarget(latestResult.test)}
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
                  onBackToExam={() => navigate({ view: 'exam', examId: latestResult.test.examId })}
                  onOpenRevision={() => navigate({ view: 'revision' })}
                  onAskAiDoubt={(prompt) =>
                    navigate({
                      view: 'doubt_solver',
                      initialPrompt: prompt,
                      focusCategory: resolveExamCategory(
                        examsById.get(latestResult.test.examId),
                        exams
                      ),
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
                  users={allUsers}
                  passes={allPasses}
                  attempts={allAttempts}
                  seeding={seeding}
                  onExitAdmin={() => navigate({ view: 'home' })}
                  onSeedDemoData={() => void handleSeedDemoData()}
                  onResetToBankHierarchy={() => void handleResetToBankHierarchy()}
                />
              )}
            </>
          )}
        </div>

          {/* Modern Indian EdTech Footer with Legal & Compliance Links (hidden on minimal Explore Exams, Exam Names, runner & admin views) */}
          {route.view !== 'runner' &&
            route.view !== 'home' &&
            route.view !== 'exam' &&
            !(route.view === 'admin' && isAdmin) && (
            <footer className="border-t border-slate-200 bg-white mt-12">
              <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
                <div className="grid grid-cols-1 md:grid-cols-12 gap-6 text-xs text-slate-600">
                  <div className="md:col-span-5 space-y-2">
                    <p className="text-sm">
                      <span className="font-display font-bold text-slate-900">
                        {siteSettings.siteTitle || 'ScoreVault'}
                      </span>{' '}
                      <span className="font-mono text-xs text-slate-400">
                        ({siteSettings.domain || 'scorevault.in'})
                      </span>
                    </p>
                    <p className="leading-relaxed text-slate-500">
                      Independent competitive exam preparation &amp; mock test platform. Not
                      affiliated with IBPS, SBI, RBI, SSC, UPSC, RRB, or any government body.
                    </p>
                    <p className="text-[11px] text-slate-400">
                      Support &amp; Grievance Desk:{' '}
                      <span className="font-mono text-slate-600">
                        {siteSettings.supportEmail || 'support@scorevault.in'}
                      </span>
                      {' · '}
                      {siteSettings.supportHours || 'Mon–Sat, 9 AM – 8 PM IST'}
                    </p>
                  </div>

                  <div className="md:col-span-3 space-y-2">
                    <p className="font-semibold text-slate-900">Learning Hub</p>
                    <div className="flex flex-col items-start gap-1.5">
                      <button
                        type="button"
                        onClick={() => navigate({ view: 'home' })}
                        className="hover:text-[#1D4ED8] cursor-pointer"
                      >
                        Exams &amp; Mock Tests
                      </button>
                      <button
                        type="button"
                        onClick={() => navigate({ view: 'passes' })}
                        className="hover:text-[#1D4ED8] cursor-pointer"
                      >
                        Unlimited Passes
                      </button>
                      <button
                        type="button"
                        onClick={() => navigate({ view: 'refer' })}
                        className="hover:text-[#1D4ED8] cursor-pointer"
                      >
                        Refer &amp; Earn
                      </button>
                      <button
                        type="button"
                        onClick={() => navigate({ view: 'profile' })}
                        className="hover:text-[#1D4ED8] cursor-pointer"
                      >
                        My Profile
                      </button>
                      <button
                        type="button"
                        onClick={() => navigate({ view: 'leaderboard' })}
                        className="hover:text-[#1D4ED8] cursor-pointer"
                      >
                        All-India Leaderboard
                      </button>
                    </div>
                  </div>

                  <div className="md:col-span-4 space-y-2">
                    <p className="font-semibold text-slate-900">Legal &amp; Compliance (India)</p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={() => navigate({ view: 'legal', section: 'terms' })}
                        className="text-left hover:text-[#1D4ED8] cursor-pointer"
                      >
                        Terms &amp; Conditions
                      </button>
                      <button
                        type="button"
                        onClick={() => navigate({ view: 'legal', section: 'privacy' })}
                        className="text-left hover:text-[#1D4ED8] cursor-pointer"
                      >
                        Privacy Policy (DPDP Act)
                      </button>
                      <button
                        type="button"
                        onClick={() => navigate({ view: 'legal', section: 'refund' })}
                        className="text-left hover:text-[#1D4ED8] cursor-pointer"
                      >
                        Refund &amp; Cancellation
                      </button>
                      <button
                        type="button"
                        onClick={() => navigate({ view: 'legal', section: 'grievance' })}
                        className="text-left hover:text-[#1D4ED8] cursor-pointer"
                      >
                        Grievance Officer
                      </button>
                      <button
                        type="button"
                        onClick={() => navigate({ view: 'legal', section: 'disclaimer' })}
                        className="text-left hover:text-[#1D4ED8] cursor-pointer"
                      >
                        Exam Disclaimer
                      </button>
                    </div>
                  </div>
                </div>

                <div className="pt-4 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between gap-2 text-[11px] text-slate-400">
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

        {/* Global Command Search Modal (Ctrl+K) */}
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

        {/* Rapid Quant & Reasoning Formula Reference Sheet */}
        <FormulaSheetModal
          isOpen={formulaSheetOpen}
          onClose={() => setFormulaSheetOpen(false)}
        />

        {/* Structured Device Permissions Center */}
        <PermissionsPreferencesModal
          open={permissionsModalOpen}
          voiceInputEnabled={siteSettings.voiceInputEnabled !== false}
          onClose={() => setPermissionsModalOpen(false)}
        />

        {/* Pre-Test Mode Selection Modal */}
        <PreTestModal
          test={preTestTarget}
          examName={preTestTarget ? examsById.get(preTestTarget.examId)?.name || 'Mock Exam' : ''}
          onClose={() => setPreTestTarget(null)}
          onBegin={(t, mode) => void handleBeginTest(t, mode)}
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

        {/* Razorpay / Demo Pass Checkout Modal (with Course Scope, Coupons, Referral Wallet & Legal Terms) */}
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

        {/* Segregated New-User Entry Ad Popup & Bottom-Left Floating Offer Card */}
        {route.view !== 'runner' &&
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

        {/* Non-Intrusive Indian DPDP Act Cookie & Privacy Consent Bar */}
        {route.view !== 'runner' && route.view !== 'admin' && !isMaintenanceBlocked && (
          <CookieConsentBar onOpenLegal={(section) => navigate({ view: 'legal', section })} />
        )}

        {/* Floating Human-Like AI Support & Study Assistant (hidden during live timed exam runner & admin console) */}
        {route.view !== 'runner' && !(route.view === 'admin' && isAdmin) && (
          <SupportChatbot
            siteSettings={siteSettings}
            passPlans={passPlans}
            exams={exams}
            tests={tests}
            user={user}
            profile={profile}
            onOpenPermissions={() => setPermissionsModalOpen(true)}
          />
        )}

        {/* Chrome Mobile Installable Web App Banner & iOS Add-to-Home-Screen Guide */}
        <PWAInstallBanner
          visible={
            pwaInstall.canInstall &&
            !pwaInstall.bannerDismissed &&
            route.view !== 'runner' &&
            route.view !== 'admin' &&
            !isMaintenanceBlocked
          }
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
