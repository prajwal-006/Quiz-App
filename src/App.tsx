import { useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { CheckCircle2, X } from 'lucide-react';
import { AdminPanel } from './components/AdminPanel';
import { Header } from './components/Header';
import { HistoryView } from './components/HistoryView';
import { PassCheckoutModal } from './components/PassCheckoutModal';
import { PassesView } from './components/PassesView';
import { QuizCatalog } from './components/QuizCatalog';
import { QuizPlayer } from './components/QuizPlayer';
import { auth, googleProvider } from './lib/firebase';
import {
  checkIsAdmin,
  claimFreeQuizSlot,
  ensureUserProfile,
  fetchQuizQuestions,
  isBootstrapAdminEmail,
  purchasePass,
  recordQuizAttempt,
  seedStarterQuizzes,
  subscribeToQuizzes,
  subscribeToUserAttempts,
  subscribeToUserPasses,
  subscribeToUserProfile,
} from './lib/quizService';
import {
  getFreeQuizzesRemaining,
  hasActivePass,
  type AppView,
  type PassPlanId,
  type PassPurchase,
  type PaymentMethod,
  type Quiz,
  type QuizAttempt,
  type QuizQuestion,
  type UserProfile,
} from './types/quiz';

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);

  const [quizzes, setQuizzes] = useState<Quiz[]>([]);
  const [quizzesLoading, setQuizzesLoading] = useState(true);
  const [attempts, setAttempts] = useState<QuizAttempt[]>([]);
  const [passes, setPasses] = useState<PassPurchase[]>([]);

  const [currentView, setCurrentView] = useState<AppView>('catalog');
  const [activeQuiz, setActiveQuiz] = useState<Quiz | null>(null);
  const [activeQuestions, setActiveQuestions] = useState<QuizQuestion[]>([]);
  const [loadingQuestions, setLoadingQuestions] = useState(false);

  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [checkoutPlanId, setCheckoutPlanId] = useState<PassPlanId>('pass_30d');
  const [lockedQuizTitle, setLockedQuizTitle] = useState<string | null>(null);

  const [seeding, setSeeding] = useState(false);
  const [toast, setToast] = useState<{ type: 'info' | 'error'; text: string } | null>(null);
  const [fatalError, setFatalError] = useState<Error | null>(null);

  const autoSeedAttemptedRef = useRef(false);

  if (fatalError) {
    throw fatalError;
  }

  // 1. Auth state listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      if (firebaseUser) {
        try {
          const [adminFlag] = await Promise.all([
            checkIsAdmin(firebaseUser),
            ensureUserProfile(firebaseUser),
          ]);
          setIsAdmin(adminFlag);
        } catch (err) {
          setFatalError(err instanceof Error ? err : new Error(String(err)));
        }
      } else {
        setProfile(null);
        setIsAdmin(false);
        setAttempts([]);
        setPasses([]);
        setCurrentView((prev) => (prev === 'admin' || prev === 'player' ? 'catalog' : prev));
      }
      setAuthReady(true);
    });
    return () => unsub();
  }, []);

  // 2. Quizzes subscription (published quizzes public; bootstrap admin sees drafts too)
  useEffect(() => {
    if (!authReady) return;
    setQuizzesLoading(true);
    const isBootAdmin = Boolean(user?.emailVerified && isBootstrapAdminEmail(user?.email));

    const unsub = subscribeToQuizzes(
      isBootAdmin,
      (list) => {
        setQuizzes(list);
        setQuizzesLoading(false);
      },
      (err) => {
        setQuizzesLoading(false);
        setFatalError(err);
      }
    );
    return () => unsub();
  }, [authReady, user]);

  // 3. Auto-seed starter quizzes once when an admin signs in and catalog is empty
  useEffect(() => {
    if (
      authReady &&
      !quizzesLoading &&
      user &&
      isAdmin &&
      quizzes.length === 0 &&
      !autoSeedAttemptedRef.current
    ) {
      autoSeedAttemptedRef.current = true;
      setSeeding(true);
      void seedStarterQuizzes(user.uid)
        .then((count) => {
          if (count > 0) {
            setToast({
              type: 'info',
              text: `Starter library published (${count} curated quizzes ready).`,
            });
          }
        })
        .catch((err) => {
          setToast({
            type: 'error',
            text: err instanceof Error ? err.message : 'Unable to seed starter quizzes.',
          });
        })
        .finally(() => setSeeding(false));
    }
  }, [authReady, quizzesLoading, user, isAdmin, quizzes.length]);

  // 4. User-scoped subscriptions (Profile, Attempts, Passes)
  useEffect(() => {
    if (!authReady || !user) return;

    const unsubProfile = subscribeToUserProfile(user.uid, setProfile, setFatalError);
    const unsubAttempts = subscribeToUserAttempts(user.uid, setAttempts, setFatalError);
    const unsubPasses = subscribeToUserPasses(user.uid, setPasses, setFatalError);

    return () => {
      unsubProfile();
      unsubAttempts();
      unsubPasses();
    };
  }, [authReady, user]);

  // Auto-dismiss non-error toast
  useEffect(() => {
    if (!toast || toast.type === 'error') return;
    const t = window.setTimeout(() => setToast(null), 4500);
    return () => window.clearTimeout(t);
  }, [toast]);

  const handleSignIn = useCallback(async () => {
    setToast(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Google Sign-In failed.';
      if (!msg.includes('popup-closed-by-user')) {
        setToast({ type: 'error', text: msg });
      }
    }
  }, []);

  const handleSignOut = useCallback(async () => {
    await signOut(auth);
    setActiveQuiz(null);
    setActiveQuestions([]);
    setCurrentView('catalog');
  }, []);

  const handleOpenCheckout = useCallback((planId: PassPlanId, quizTitle?: string) => {
    setCheckoutPlanId(planId);
    setLockedQuizTitle(quizTitle ?? null);
    setCheckoutOpen(true);
  }, []);

  const handleStartQuiz = useCallback(
    async (quiz: Quiz) => {
      if (!user) {
        await handleSignIn();
        return;
      }

      const activePass = hasActivePass(profile);
      const alreadyUnlockedFree = profile?.freeQuizIds.includes(quiz.id) ?? false;
      const freeLeft = getFreeQuizzesRemaining(profile);

      if (!isAdmin && !activePass && !alreadyUnlockedFree) {
        if (freeLeft <= 0) {
          handleOpenCheckout('pass_15d', quiz.title);
          return;
        }
        if (profile) {
          try {
            await claimFreeQuizSlot(profile, quiz.id);
            setToast({
              type: 'info',
              text: `Free trial ${profile.freeQuizIds.length + 1} of 2 claimed for "${quiz.title}".`,
            });
          } catch (err) {
            setToast({
              type: 'error',
              text: err instanceof Error ? err.message : 'Could not unlock free trial.',
            });
            return;
          }
        }
      }

      setActiveQuiz(quiz);
      setActiveQuestions([]);
      setCurrentView('player');
      setLoadingQuestions(true);
      window.scrollTo({ top: 0, behavior: 'smooth' });

      try {
        const fetched = await fetchQuizQuestions(
          quiz.id,
          Boolean(user.emailVerified && isBootstrapAdminEmail(user.email))
        );
        setActiveQuestions(fetched);
      } catch (err) {
        setFatalError(err instanceof Error ? err : new Error(String(err)));
      } finally {
        setLoadingQuestions(false);
      }
    },
    [user, profile, isAdmin, handleSignIn, handleOpenCheckout]
  );

  const handleConfirmPurchase = useCallback(
    async (planId: PassPlanId, method: PaymentMethod) => {
      if (!profile) {
        throw new Error('Please sign in first to activate a pass.');
      }
      const receipt = await purchasePass(profile, planId, method);
      setToast({
        type: 'info',
        text: `${receipt.planName} activated! All quizzes are now unlocked.`,
      });
    },
    [profile]
  );

  const handleCompleteQuiz = useCallback(
    async (score: number, totalQuestions: number, durationSeconds: number) => {
      if (!user || !activeQuiz) return;
      await recordQuizAttempt(user.uid, activeQuiz, score, totalQuestions, durationSeconds);
    },
    [user, activeQuiz]
  );

  const handleSeedStarterQuizzes = useCallback(async () => {
    if (!user || !isAdmin) return;
    setSeeding(true);
    try {
      const count = await seedStarterQuizzes(user.uid);
      setToast({
        type: 'info',
        text:
          count > 0
            ? `Added ${count} curated starter ${count === 1 ? 'quiz' : 'quizzes'}.`
            : 'All starter quizzes are already published.',
      });
    } catch (err) {
      setToast({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to seed starter quizzes.',
      });
    } finally {
      setSeeding(false);
    }
  }, [user, isAdmin]);

  const handleNavigate = (view: AppView) => {
    if (view === 'admin' && !isAdmin) return;
    setCurrentView(view);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC] text-[#0F172A]">
      <Header
        currentView={currentView}
        onNavigate={handleNavigate}
        user={user}
        profile={profile}
        isAdmin={isAdmin}
        authLoading={!authReady}
        onSignIn={() => void handleSignIn()}
        onSignOut={() => void handleSignOut()}
      />

      {/* Non-intrusive inline toast notification */}
      {toast && (
        <div className="max-w-6xl w-full mx-auto px-4 sm:px-6 pt-4">
          <div
            role="status"
            className={`px-4 py-3 rounded-lg border text-sm flex items-center justify-between gap-3 ${
              toast.type === 'error'
                ? 'bg-red-50 border-red-200 text-[#DC2626]'
                : 'bg-emerald-50 border-emerald-200 text-[#059669]'
            }`}
          >
            <span className="inline-flex items-center gap-2">
              {toast.type === 'info' && <CheckCircle2 className="w-4 h-4 shrink-0" />}
              {toast.text}
            </span>
            <button
              type="button"
              onClick={() => setToast(null)}
              aria-label="Close message"
              className="p-1 hover:opacity-75 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      <main className="flex-1">
        {currentView === 'catalog' && (
          <QuizCatalog
            quizzes={quizzes}
            loading={quizzesLoading}
            user={user}
            profile={profile}
            isAdmin={isAdmin}
            seeding={seeding}
            onSignIn={() => void handleSignIn()}
            onStartQuiz={(q) => void handleStartQuiz(q)}
            onOpenCheckout={handleOpenCheckout}
            onNavigatePasses={() => handleNavigate('passes')}
            onSeedStarterQuizzes={() => void handleSeedStarterQuizzes()}
          />
        )}

        {currentView === 'passes' && (
          <PassesView
            user={user}
            profile={profile}
            passes={passes}
            onSignIn={() => void handleSignIn()}
            onSelectPlan={(planId) => handleOpenCheckout(planId)}
          />
        )}

        {currentView === 'history' && (
          <HistoryView
            user={user}
            attempts={attempts}
            quizzes={quizzes}
            onSignIn={() => void handleSignIn()}
            onStartQuiz={(q) => void handleStartQuiz(q)}
            onBrowseCatalog={() => handleNavigate('catalog')}
          />
        )}

        {currentView === 'admin' && user && isAdmin && (
          <AdminPanel
            user={user}
            quizzes={quizzes}
            seeding={seeding}
            onSeedStarterQuizzes={handleSeedStarterQuizzes}
          />
        )}

        {currentView === 'player' && activeQuiz && (
          <QuizPlayer
            quiz={activeQuiz}
            questions={activeQuestions}
            loading={loadingQuestions}
            onExit={() => handleNavigate('catalog')}
            onComplete={handleCompleteQuiz}
          />
        )}
      </main>

      <footer className="border-t border-slate-200 bg-white mt-16">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500">
          <p>© {new Date().getFullYear()} Prashna · Curated Knowledge Quizzes</p>
          <div className="flex items-center gap-6">
            <button
              type="button"
              onClick={() => handleNavigate('catalog')}
              className="hover:text-slate-900 transition-colors cursor-pointer"
            >
              Quiz Catalog
            </button>
            <button
              type="button"
              onClick={() => handleNavigate('passes')}
              className="hover:text-slate-900 transition-colors cursor-pointer"
            >
              ₹100 & ₹200 Passes
            </button>
            <button
              type="button"
              onClick={() => handleNavigate('history')}
              className="hover:text-slate-900 transition-colors cursor-pointer"
            >
              Attempt History
            </button>
          </div>
        </div>
      </footer>

      <PassCheckoutModal
        isOpen={checkoutOpen}
        initialPlanId={checkoutPlanId}
        profile={profile}
        lockedQuizTitle={lockedQuizTitle}
        onClose={() => setCheckoutOpen(false)}
        onConfirmPurchase={handleConfirmPurchase}
      />
    </div>
  );
}
