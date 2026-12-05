import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { AlertTriangle, CheckCircle2, Lock, ShieldCheck, XCircle } from 'lucide-react';
import { AdminControlPanel } from './components/AdminControlPanel';
import { AttemptHistoryPage } from './components/AttemptHistoryPage';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ExamDashboard } from './components/ExamDashboard';
import { ExamRunner } from './components/ExamRunner';
import { HomePage } from './components/HomePage';
import { Navbar } from './components/Navbar';
import { PassesPage } from './components/PassesPage';
import { PreTestModal } from './components/PreTestModal';
import { RazorpayCheckoutModal } from './components/RazorpayCheckoutModal';
import { ResultAnalysisDashboard } from './components/ResultAnalysisDashboard';
import { DEFAULT_SITE_SETTINGS } from './data/seedPlatform';
import { auth, googleProvider } from './lib/firebase';
import {
  checkIsAdmin,
  ensureUserProfile,
  fetchQuestionsForTest,
  gradeExamOnServer,
  prepareServerExamSession,
  saveTestAttemptAndScore,
  seedFullPlatformData,
  subscribeToAllAttemptsAdmin,
  subscribeToAllPassesAdmin,
  subscribeToAllUsersAdmin,
  subscribeToExams,
  subscribeToPassPlans,
  subscribeToSiteSettings,
  subscribeToSubjects,
  subscribeToTests,
  subscribeToUserAttempts,
  subscribeToUserPasses,
  subscribeToUserProfile,
} from './lib/platformService';
import {
  hasActivePass,
  type AppRoute,
  type Exam,
  type ExamMode,
  type GradedResult,
  type MockTest,
  type PassPlan,
  type PassPurchase,
  type SanitizedQuestion,
  type SiteSettings,
  type Subject,
  type TestAttempt,
  type TestQuestion,
  type UserProfile,
} from './types/platform';

function parsePathToRoute(pathname: string): AppRoute {
  const clean = pathname.replace(/\/+$/, '') || '/';
  if (clean === '/admin') return { view: 'admin' };
  if (clean === '/passes') return { view: 'passes' };
  if (clean === '/history') return { view: 'history' };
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
    case 'passes':
      return '/passes';
    case 'history':
      return '/history';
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

  // Auth & Profile state
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [authLoading, setAuthLoading] = useState(true);

  // Live Database Content
  const [siteSettings, setSiteSettings] = useState<SiteSettings>(DEFAULT_SITE_SETTINGS);
  const [passPlans, setPassPlans] = useState<PassPlan[]>([]);
  const [exams, setExams] = useState<Exam[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [tests, setTests] = useState<MockTest[]>([]);
  const [catalogLoaded, setCatalogLoaded] = useState(false);

  // Learner-scoped state
  const [userAttempts, setUserAttempts] = useState<TestAttempt[]>([]);
  const [userPasses, setUserPasses] = useState<PassPurchase[]>([]);

  // Admin-scoped state
  const [allUsers, setAllUsers] = useState<UserProfile[]>([]);
  const [allPasses, setAllPasses] = useState<PassPurchase[]>([]);
  const [allAttempts, setAllAttempts] = useState<TestAttempt[]>([]);
  const [seeding, setSeeding] = useState(false);
  const autoSeedAttemptedRef = useRef(false);

  // Pre-test Modal, Exam Session, Analysis & Checkout Modals
  const [preTestTarget, setPreTestTarget] = useState<MockTest | null>(null);
  const [activeSessionId, setActiveSessionId] = useState<string>('');
  const [runnerQuestions, setRunnerQuestions] = useState<SanitizedQuestion[]>([]);
  const [runnerFallbackRaw, setRunnerFallbackRaw] = useState<TestQuestion[]>([]);
  const [runnerLoading, setRunnerLoading] = useState(false);
  const [runnerSubmitting, setRunnerSubmitting] = useState(false);
  const [latestResult, setLatestResult] = useState<{
    test: MockTest;
    result: GradedResult;
  } | null>(null);

  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [checkoutPlanId, setCheckoutPlanId] = useState<string | undefined>(undefined);
  const [lockedTestTitle, setLockedTestTitle] = useState<string | null>(null);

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

  // Browser back/forward sync
  useEffect(() => {
    const onPopState = () => {
      setRoute(parsePathToRoute(window.location.pathname));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      if (!nextUser) {
        setProfile(null);
        setIsAdmin(false);
        setAuthLoading(false);
        return;
      }

      try {
        const [ensured, adminStatus] = await Promise.all([
          ensureUserProfile(nextUser),
          checkIsAdmin(nextUser),
        ]);
        setProfile(ensured);
        setIsAdmin(adminStatus);
      } catch (err) {
        console.error('Auth profile init failed:', err);
      } finally {
        setAuthLoading(false);
      }
    });
    return () => unsub();
  }, []);

  // Public + Role-aware live subscriptions
  useEffect(() => {
    const unsubSettings = subscribeToSiteSettings(setSiteSettings);
    const unsubPlans = subscribeToPassPlans(isAdmin, setPassPlans);
    const unsubExams = subscribeToExams(isAdmin, (list) => {
      setExams(list);
      setCatalogLoaded(true);
    });
    const unsubSubjects = subscribeToSubjects(setSubjects);
    const unsubTests = subscribeToTests(isAdmin, setTests);

    return () => {
      unsubSettings();
      unsubPlans();
      unsubExams();
      unsubSubjects();
      unsubTests();
    };
  }, [isAdmin]);

  // User-scoped subscriptions
  useEffect(() => {
    if (!user) {
      setUserAttempts([]);
      setUserPasses([]);
      return;
    }

    const unsubProfile = subscribeToUserProfile(user.uid, (p) => {
      if (p) setProfile(p);
    });
    const unsubAttempts = subscribeToUserAttempts(user.uid, setUserAttempts);
    const unsubPasses = subscribeToUserPasses(user.uid, setUserPasses);

    return () => {
      unsubProfile();
      unsubAttempts();
      unsubPasses();
    };
  }, [user]);

  // Admin-scoped subscriptions
  useEffect(() => {
    if (!isAdmin) {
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
  }, [isAdmin]);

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
          ? 'Demo exams, subjects, 5 tests, 20 questions, and pass plans seeded.'
          : 'Demo data is already present in Firestore.'
      );
    } catch (err) {
      showNotice(err instanceof Error ? err.message : 'Seeding failed.', 'error');
    } finally {
      setSeeding(false);
    }
  }, [showNotice]);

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

  // Auth actions
  const handleSignIn = useCallback(async () => {
    try {
      await signInWithPopup(auth, googleProvider);
      showNotice('Signed in with Google.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sign-in cancelled.';
      if (!msg.includes('popup-closed-by-user')) {
        showNotice('Could not complete Google Sign-In. Please try again.', 'error');
      }
    }
  }, [showNotice]);

  const handleSignOut = useCallback(async () => {
    try {
      await signOut(auth);
      if (route.view === 'admin') {
        navigate({ view: 'home' });
      }
      showNotice('Signed out.');
    } catch {
      showNotice('Could not sign out.', 'error');
    }
  }, [navigate, route.view, showNotice]);

  // Checkout helpers
  const openCheckoutForPlan = useCallback(
    (plan?: PassPlan, testTitleForLock?: string) => {
      if (!user) {
        void handleSignIn();
        return;
      }
      setCheckoutPlanId(plan?.id);
      setLockedTestTitle(testTitleForLock ?? null);
      setCheckoutOpen(true);
    },
    [user, handleSignIn]
  );

  // Access-gated Test Launch
  const handleRequestStartTest = useCallback(
    (test: MockTest) => {
      const unlocked = test.isFreeSample || isAdmin || hasActivePass(profile);
      if (!unlocked) {
        if (!user) {
          showNotice('Sign in with Google to activate an Unlimited Pass for this test.', 'error');
          void handleSignIn();
          return;
        }
        openCheckoutForPlan(undefined, test.title);
        return;
      }
      setPreTestTarget(test);
    },
    [isAdmin, profile, user, showNotice, handleSignIn, openCheckoutForPlan]
  );

  // Begin Test after choosing Timed vs Practice Mode
  const handleBeginTest = useCallback(
    async (test: MockTest, mode: ExamMode) => {
      setPreTestTarget(null);
      setRunnerLoading(true);
      setRunnerQuestions([]);
      setRunnerFallbackRaw([]);
      setActiveSessionId('');
      setRoute({ view: 'runner', testId: test.id, mode });

      try {
        const rawQuestions = await fetchQuestionsForTest(test, isAdmin);
        if (rawQuestions.length === 0) {
          showNotice('This mock test has no published questions yet.', 'error');
          navigate({ view: 'exam', examId: test.examId });
          return;
        }

        const prepared = await prepareServerExamSession(test, rawQuestions);
        setActiveSessionId(prepared.sessionId);
        setRunnerQuestions(prepared.questions);
        setRunnerFallbackRaw(rawQuestions);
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
    [isAdmin, navigate, showNotice]
  );

  const examsById = useMemo(() => new Map(exams.map((e) => [e.id, e])), [exams]);
  const testsById = useMemo(() => new Map(tests.map((t) => [t.id, t])), [tests]);

  const handleSubmitExam = useCallback(
    async (test: MockTest, mode: ExamMode, answers: Record<string, number>, durationSeconds: number) => {
      setRunnerSubmitting(true);
      try {
        const result = await gradeExamOnServer({
          sessionId: activeSessionId,
          test,
          answers,
          durationSeconds,
          fallbackQuestions: runnerFallbackRaw,
        });

        const examName = examsById.get(test.examId)?.name || 'Mock Exam';

        if (user) {
          await saveTestAttemptAndScore({
            userId: user.uid,
            test,
            examName,
            mode,
            result,
          });
        }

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

  const isMaintenanceBlocked = siteSettings.maintenanceMode && !isAdmin;

  return (
    <ErrorBoundary>
      <div className="min-h-screen bg-[#F8FAFC] text-slate-900 flex flex-col">
        {/* Hide global Navbar during live exam runner for distraction-free focus */}
        {route.view !== 'runner' && (
          <Navbar
            siteSettings={siteSettings}
            route={route}
            onNavigate={navigate}
            user={user}
            profile={profile}
            isAdmin={isAdmin}
            authLoading={authLoading}
            onSignIn={() => void handleSignIn()}
            onSignOut={() => void handleSignOut()}
          />
        )}

        {/* Admin-only subtle reminder when Maintenance Mode is enabled */}
        {siteSettings.maintenanceMode && isAdmin && route.view !== 'runner' && (
          <div className="bg-amber-50 border-b border-amber-200 px-4 py-2 text-xs text-amber-900 text-center">
            Maintenance Mode is currently ON for learners. You are viewing the site as an Administrator.
          </div>
        )}

        {/* Main Content */}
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
                {!user && (
                  <button
                    type="button"
                    onClick={() => void handleSignIn()}
                    className="mt-2 px-4 py-2 text-xs font-semibold text-slate-700 hover:text-slate-900 border border-slate-200 rounded-lg cursor-pointer"
                  >
                    Administrator Sign In
                  </button>
                )}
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
                  loading={!catalogLoaded}
                  user={user}
                  profile={profile}
                  isAdmin={isAdmin}
                  seeding={seeding}
                  onSignIn={() => void handleSignIn()}
                  onOpenExam={(examId) => navigate({ view: 'exam', examId })}
                  onStartTest={handleRequestStartTest}
                  onBuyPlan={(plan) => openCheckoutForPlan(plan)}
                  onNavigatePasses={() => navigate({ view: 'passes' })}
                  onSeedDemoData={() => void handleSeedDemoData()}
                />
              )}

              {route.view === 'exam' && (
                currentExam ? (
                  <ExamDashboard
                    exam={currentExam}
                    subjects={subjects}
                    tests={tests}
                    user={user}
                    profile={profile}
                    isAdmin={isAdmin}
                    onBack={() => navigate({ view: 'home' })}
                    onStartTest={handleRequestStartTest}
                    onUnlockPass={(title) => openCheckoutForPlan(undefined, title)}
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
                )
              )}

              {route.view === 'runner' && runnerTest && (
                <ExamRunner
                  test={runnerTest}
                  examName={examsById.get(runnerTest.examId)?.name || 'Mock Exam'}
                  mode={route.mode}
                  questions={runnerQuestions}
                  loading={runnerLoading}
                  submitting={runnerSubmitting}
                  onExit={() => navigate({ view: 'exam', examId: runnerTest.examId })}
                  onSubmit={(answers, durationSeconds) =>
                    handleSubmitExam(runnerTest, route.mode, answers, durationSeconds)
                  }
                />
              )}

              {route.view === 'analysis' && latestResult && (
                <ResultAnalysisDashboard
                  test={latestResult.test}
                  examName={examsById.get(latestResult.test.examId)?.name || 'Mock Exam'}
                  result={latestResult.result}
                  isGuest={!user}
                  onRetake={() => setPreTestTarget(latestResult.test)}
                  onBackToExam={() => navigate({ view: 'exam', examId: latestResult.test.examId })}
                  onSignInToSave={() => void handleSignIn()}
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

              {route.view === 'admin' && (
                isAdmin ? (
                  <AdminControlPanel
                    siteSettings={siteSettings}
                    passPlans={passPlans}
                    exams={exams}
                    subjects={subjects}
                    tests={tests}
                    users={allUsers}
                    passes={allPasses}
                    attempts={allAttempts}
                    seeding={seeding}
                    onSeedDemoData={() => void handleSeedDemoData()}
                  />
                ) : (
                  <div className="max-w-xl mx-auto px-4 py-16">
                    <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-4">
                      {user ? (
                        <Lock className="w-9 h-9 text-slate-400 mx-auto" />
                      ) : (
                        <ShieldCheck className="w-9 h-9 text-[#1D4ED8] mx-auto" />
                      )}
                      <h1 className="text-2xl font-bold text-slate-900">Admin Access Required</h1>
                      <p className="text-sm text-slate-600 leading-relaxed">
                        {user
                          ? `Signed in as ${user.email}, which does not have administrator privileges for this platform.`
                          : 'Sign in with an authorized administrator Google account to manage exams, pricing, questions, and user passes.'}
                      </p>
                      <div className="pt-2 flex items-center justify-center gap-3">
                        {!user && (
                          <button
                            type="button"
                            onClick={() => void handleSignIn()}
                            className="px-5 py-2.5 text-sm font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg cursor-pointer"
                          >
                            Sign in with Google
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => navigate({ view: 'home' })}
                          className="px-4 py-2.5 text-sm font-semibold text-slate-700 hover:text-slate-900 cursor-pointer"
                        >
                          Back to Home
                        </button>
                      </div>
                    </div>
                  </div>
                )
              )}
            </>
          )}
        </div>

        {/* Footer (hidden during live test runner) */}
        {route.view !== 'runner' && (
          <footer className="border-t border-slate-200 bg-white mt-12">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500">
              <p>
                <span className="font-display font-bold text-slate-900">
                  {siteSettings.siteTitle}
                </span>{' '}
                · Multi-Exam Online Mock Test & Quiz Pass Platform
              </p>
              <div className="flex items-center gap-5">
                <button
                  type="button"
                  onClick={() => navigate({ view: 'home' })}
                  className="hover:text-slate-900 cursor-pointer"
                >
                  Exams
                </button>
                <button
                  type="button"
                  onClick={() => navigate({ view: 'passes' })}
                  className="hover:text-slate-900 cursor-pointer"
                >
                  Unlimited Passes
                </button>
                <button
                  type="button"
                  onClick={() => navigate({ view: 'history' })}
                  className="hover:text-slate-900 cursor-pointer"
                >
                  My History
                </button>
              </div>
            </div>
          </footer>
        )}

        {/* Pre-Test Mode Selection Modal */}
        <PreTestModal
          test={preTestTarget}
          examName={preTestTarget ? examsById.get(preTestTarget.examId)?.name || 'Mock Exam' : ''}
          onClose={() => setPreTestTarget(null)}
          onBegin={(t, mode) => void handleBeginTest(t, mode)}
        />

        {/* Razorpay / Demo Pass Checkout Modal */}
        <RazorpayCheckoutModal
          isOpen={checkoutOpen}
          plans={passPlans}
          initialPlanId={checkoutPlanId}
          profile={profile}
          lockedTestTitle={lockedTestTitle}
          onClose={() => setCheckoutOpen(false)}
          onSuccess={(receipt) => {
            showNotice(`${receipt.planName} activated! All mock tests are now unlocked.`);
          }}
        />

        {/* Global Toast Notification */}
        {notice && (
          <div className="fixed bottom-5 right-5 z-50 max-w-sm">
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
