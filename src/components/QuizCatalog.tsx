import { useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  ArrowRight,
  CheckCircle2,
  Lock,
  Search,
  Sparkles,
  Unlock,
} from 'lucide-react';
import {
  getFreeQuizzesRemaining,
  getPassDaysRemaining,
  hasActivePass,
  QUIZ_CATEGORIES,
  type PassPlanId,
  type Quiz,
  type QuizCategory,
  type UserProfile,
} from '../types/quiz';
import { QuizCover } from './QuizCover';

const HERO_IMAGE_SRC = '/src/assets/images/hero_quiz_desk_1796405614230.jpg';

interface QuizCatalogProps {
  quizzes: Quiz[];
  loading: boolean;
  user: User | null;
  profile: UserProfile | null;
  isAdmin: boolean;
  seeding: boolean;
  onSignIn: () => void;
  onStartQuiz: (quiz: Quiz) => void;
  onOpenCheckout: (planId: PassPlanId, lockedQuizTitle?: string) => void;
  onNavigatePasses: () => void;
  onSeedStarterQuizzes: () => void;
}

export function QuizCatalog({
  quizzes,
  loading,
  user,
  profile,
  isAdmin,
  seeding,
  onSignIn,
  onStartQuiz,
  onOpenCheckout,
  onNavigatePasses,
  onSeedStarterQuizzes,
}: QuizCatalogProps) {
  const [selectedCategory, setSelectedCategory] = useState<'All' | QuizCategory>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [heroImgFailed, setHeroImgFailed] = useState(false);

  const activePass = hasActivePass(profile);
  const daysLeft = getPassDaysRemaining(profile);
  const freeLeft = getFreeQuizzesRemaining(profile);
  const usedFreeIds = profile?.freeQuizIds ?? [];

  const publishedQuizzes = useMemo(
    () => quizzes.filter((q) => q.isPublished),
    [quizzes]
  );

  const availableCategories = useMemo(() => {
    const present = new Set(publishedQuizzes.map((q) => q.category));
    return QUIZ_CATEGORIES.filter((cat) => present.has(cat));
  }, [publishedQuizzes]);

  const filteredQuizzes = useMemo(() => {
    const queryLower = searchQuery.trim().toLowerCase();
    return publishedQuizzes.filter((quiz) => {
      if (selectedCategory !== 'All' && quiz.category !== selectedCategory) return false;
      if (!queryLower) return true;
      return (
        quiz.title.toLowerCase().includes(queryLower) ||
        quiz.description.toLowerCase().includes(queryLower) ||
        quiz.category.toLowerCase().includes(queryLower)
      );
    });
  }, [publishedQuizzes, selectedCategory, searchQuery]);

  const getQuizAccessState = (quiz: Quiz) => {
    if (!user) return 'guest' as const;
    if (isAdmin) return 'admin' as const;
    if (activePass) return 'pass' as const;
    if (usedFreeIds.includes(quiz.id)) return 'free_unlocked' as const;
    if (freeLeft > 0) return 'free_available' as const;
    return 'locked' as const;
  };

  const handleHeroPrimaryAction = () => {
    if (!user) {
      onSignIn();
      return;
    }
    const target = document.getElementById('quiz-library');
    target?.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10 space-y-12">
      {/* Editorial 2-Column Hero Split */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-stretch">
        <div className="lg:col-span-7 flex flex-col justify-between bg-white border border-slate-200 rounded-xl p-7 sm:p-10">
          <div className="space-y-5">
            <p className="text-xs font-medium text-slate-500">
              Curated Knowledge Assessments · Instant Explanations
            </p>
            <h1 className="text-3xl sm:text-5xl font-bold tracking-tight text-slate-900 leading-[1.1] [text-wrap:balance]">
              Sharpen your thinking across every discipline.
            </h1>
            <p className="text-base text-slate-600 leading-relaxed max-w-xl">
              Sign in with Google and try any 2 quizzes completely free. Ready for the full archive?
              Unlock every quiz and new admin-authored question set with a 15-day (₹100) or 30-day
              (₹200) pass.
            </p>
          </div>

          <div className="mt-8 flex flex-wrap items-center gap-4">
            <button
              type="button"
              onClick={handleHeroPrimaryAction}
              className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4ED8]"
            >
              {user ? 'Explore Quizzes' : 'Sign in with Google'}
              <ArrowRight className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={onNavigatePasses}
              className="px-4 py-3 text-sm font-medium text-slate-700 hover:text-slate-900 transition-colors whitespace-nowrap cursor-pointer"
            >
              Compare ₹100 & ₹200 Passes
            </button>
          </div>
        </div>

        <div className="lg:col-span-5 relative overflow-hidden rounded-xl border border-slate-200 bg-slate-100 min-h-[260px]">
          {!heroImgFailed ? (
            <img
              src={HERO_IMAGE_SRC}
              alt="Minimalist sunlit study workspace with notebooks and index cards"
              referrerPolicy="no-referrer"
              onError={() => setHeroImgFailed(true)}
              className="w-full h-full lg:h-full object-cover"
            />
          ) : (
            <div className="w-full h-full bg-[#0F172A] flex items-center justify-center p-8 text-center">
              <p className="font-display text-2xl font-bold text-white">Prashna Quiz Library</p>
            </div>
          )}
        </div>
      </section>

      {/* Full-Width 4-Column Status & Access Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 border-y border-slate-200 bg-white rounded-xl border divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
        <div className="p-5">
          <p className="text-xs text-slate-500">Published Library</p>
          <p className="mt-1.5 font-mono text-xl font-semibold text-slate-900 tabular-nums">
            {publishedQuizzes.length} {publishedQuizzes.length === 1 ? 'Quiz' : 'Quizzes'}
          </p>
        </div>

        <div className="p-5">
          <p className="text-xs text-slate-500">Free Trial Allowance</p>
          <p className="mt-1.5 font-mono text-xl font-semibold text-slate-900 tabular-nums">
            {activePass ? 'Unlimited' : `${freeLeft} of 2 left`}
          </p>
        </div>

        <div className="p-5">
          <p className="text-xs text-slate-500">Your Pass Status</p>
          <p
            className={`mt-1.5 font-mono text-xl font-semibold tabular-nums ${
              activePass ? 'text-[#059669]' : 'text-slate-900'
            }`}
          >
            {activePass
              ? `${profile?.activePassType === 'pass_30d' ? '30d' : '15d'} · ${daysLeft}d left`
              : 'Free Tier'}
          </p>
        </div>

        <div className="p-5 flex items-center justify-between gap-3">
          <div>
            <p className="text-xs text-slate-500">All-Access Passes</p>
            <p className="mt-1.5 font-mono text-xl font-semibold text-slate-900 tabular-nums">
              ₹100 / ₹200
            </p>
          </div>
          {!activePass && (
            <button
              type="button"
              onClick={() => (user ? onOpenCheckout('pass_30d') : onNavigatePasses())}
              className="px-3 py-1.5 text-xs font-semibold text-[#1D4ED8] hover:bg-blue-50 border border-[#1D4ED8]/30 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Get Pass
            </button>
          )}
        </div>
      </section>

      {/* Quiz Library Section */}
      <section id="quiz-library" className="space-y-6">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <h2 className="text-2xl font-bold text-slate-900">Quiz Catalog</h2>
            <p className="text-sm text-slate-600 mt-1">
              {activePass
                ? 'Your pass is active — every quiz below is unlocked for unlimited practice.'
                : user
                ? freeLeft > 0
                  ? `Select any ${freeLeft} more ${freeLeft === 1 ? 'quiz' : 'quizzes'} to try free, or unlock all with a pass.`
                  : 'You have used both free quizzes. Revisit your unlocked trials anytime or buy a pass for the full catalog.'
                : 'Sign in with Google to claim your 2 free quizzes and save your score history.'}
            </p>
          </div>

          <div className="relative w-full md:w-64">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search quizzes..."
              aria-label="Search quizzes"
              className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#1D4ED8]"
            />
          </div>
        </div>

        {/* Category Filter Tabs (Interactive Segmented Control) */}
        {availableCategories.length > 0 && (
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto w-fit max-w-full">
            <button
              type="button"
              onClick={() => setSelectedCategory('All')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                selectedCategory === 'All'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              All Topics
            </button>
            {availableCategories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  selectedCategory === cat
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        )}

        {/* Loading State */}
        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {Array.from({ length: 6 }).map((_, i) => (
              <div
                key={i}
                className="bg-white border border-slate-200 rounded-xl overflow-hidden animate-pulse"
              >
                <div className="aspect-[4/3] bg-slate-100" />
                <div className="p-5 space-y-3">
                  <div className="h-3 w-32 bg-slate-100 rounded" />
                  <div className="h-5 w-3/4 bg-slate-100 rounded" />
                  <div className="h-10 w-full bg-slate-100 rounded" />
                </div>
              </div>
            ))}
          </div>
        ) : publishedQuizzes.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-4">
            <h3 className="text-lg font-semibold text-slate-900">No published quizzes yet</h3>
            <p className="text-sm text-slate-600 max-w-md mx-auto">
              {isAdmin
                ? 'Seed the 6 curated starter quizzes (30 questions) with one click or create your own in the Admin page.'
                : 'The quiz library is being prepared. Sign in as the administrator to publish the starter catalog.'}
            </p>
            {isAdmin && (
              <button
                type="button"
                onClick={onSeedStarterQuizzes}
                disabled={seeding}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
              >
                <Sparkles className="w-4 h-4" />
                {seeding ? 'Publishing Starter Quizzes...' : 'Publish 6 Starter Quizzes'}
              </button>
            )}
          </div>
        ) : filteredQuizzes.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-8 text-center">
            <p className="text-sm text-slate-600">
              No quizzes match "{searchQuery}" in {selectedCategory}.
            </p>
            <button
              type="button"
              onClick={() => {
                setSelectedCategory('All');
                setSearchQuery('');
              }}
              className="mt-3 text-sm font-medium text-[#1D4ED8] hover:underline cursor-pointer"
            >
              Reset filters
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredQuizzes.map((quiz) => {
              const access = getQuizAccessState(quiz);
              const isLocked = access === 'locked';

              return (
                <article
                  key={quiz.id}
                  className="group bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col transition-colors hover:border-slate-300"
                >
                  <QuizCover
                    coverKey={quiz.coverKey}
                    title={quiz.title}
                    category={quiz.category}
                  />

                  <div className="p-5 flex-1 flex flex-col">
                    {/* Unboxed typographic metadata kicker (Zero-Pill Rule) */}
                    <div className="flex items-center gap-1.5 text-xs text-slate-500 flex-wrap">
                      <span className="font-medium text-slate-700">{quiz.category}</span>
                      <span aria-hidden="true">·</span>
                      <span>{quiz.difficulty}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">{quiz.questionCount} Qs</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">{quiz.durationMinutes} min</span>
                    </div>

                    <h3 className="mt-2.5 text-lg font-bold text-slate-900 leading-snug">
                      {quiz.title}
                    </h3>
                    <p className="mt-2 text-sm text-slate-600 leading-relaxed line-clamp-2 flex-1">
                      {quiz.description}
                    </p>

                    <div className="mt-5 pt-4 border-t border-slate-100 flex items-center justify-between gap-3">
                      {/* Dual-coded access status (icon + explicit label, never color alone) */}
                      <div className="text-xs font-medium flex items-center gap-1.5 min-w-0">
                        {access === 'pass' || access === 'admin' ? (
                          <>
                            <CheckCircle2 className="w-3.5 h-3.5 text-[#059669] shrink-0" />
                            <span className="text-[#059669] truncate">
                              {access === 'admin' ? 'Admin Access' : 'Included in Pass'}
                            </span>
                          </>
                        ) : access === 'free_unlocked' ? (
                          <>
                            <Unlock className="w-3.5 h-3.5 text-[#059669] shrink-0" />
                            <span className="text-[#059669] truncate">Free Trial Unlocked</span>
                          </>
                        ) : access === 'free_available' ? (
                          <>
                            <Unlock className="w-3.5 h-3.5 text-[#1D4ED8] shrink-0" />
                            <span className="text-slate-700 truncate">Free Trial Eligible</span>
                          </>
                        ) : access === 'guest' ? (
                          <>
                            <Unlock className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                            <span className="text-slate-600 truncate">2 Free Trials</span>
                          </>
                        ) : (
                          <>
                            <Lock className="w-3.5 h-3.5 text-[#D97706] shrink-0" />
                            <span className="text-[#B45309] truncate">Pass Required</span>
                          </>
                        )}
                      </div>

                      {isLocked ? (
                        <button
                          type="button"
                          onClick={() => onOpenCheckout('pass_15d', quiz.title)}
                          className="px-3.5 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          Unlock Pass
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={quiz.questionCount === 0}
                          onClick={() => (user ? onStartQuiz(quiz) : onSignIn())}
                          className="px-3.5 py-2 text-xs font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:bg-slate-300 disabled:cursor-not-allowed rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          {quiz.questionCount === 0
                            ? 'Coming Soon'
                            : !user
                            ? 'Sign in'
                            : access === 'free_available'
                            ? 'Start Free'
                            : 'Start Quiz'}
                        </button>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
