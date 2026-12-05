import { useState } from 'react';
import type { User } from 'firebase/auth';
import { ArrowRight, Check, CheckCircle2, Clock, Sparkles, Unlock } from 'lucide-react';
import { motion } from 'motion/react';
import {
  formatDateShort,
  getDaysRemaining,
  hasActivePass,
  type Exam,
  type MockTest,
  type PassPlan,
  type SiteSettings,
  type Subject,
  type UserProfile,
} from '../types/platform';
import { QuizCover } from './QuizCover';

const HERO_IMAGE_SRC = '/src/assets/images/hero_quiz_desk_1796405614230.jpg';

interface HomePageProps {
  siteSettings: SiteSettings;
  exams: Exam[];
  subjects: Subject[];
  tests: MockTest[];
  passPlans: PassPlan[];
  loading: boolean;
  user: User | null;
  profile: UserProfile | null;
  isAdmin: boolean;
  seeding: boolean;
  onSignIn: () => void;
  onOpenExam: (examId: string) => void;
  onStartTest: (test: MockTest) => void;
  onBuyPlan: (plan: PassPlan) => void;
  onNavigatePasses: () => void;
  onSeedDemoData: () => void;
}

export function HomePage({
  siteSettings,
  exams,
  subjects,
  tests,
  passPlans,
  loading,
  user,
  profile,
  isAdmin,
  seeding,
  onSignIn,
  onOpenExam,
  onStartTest,
  onBuyPlan,
  onNavigatePasses,
  onSeedDemoData,
}: HomePageProps) {
  const [heroImgFailed, setHeroImgFailed] = useState(false);

  const activePass = hasActivePass(profile);
  const daysLeft = getDaysRemaining(profile);
  const activeExams = exams.filter((e) => e.isActive);
  const publishedTests = tests.filter((t) => t.isPublished);
  const freeSampleTests = publishedTests.filter((t) => t.isFreeSample);
  const activePlans = passPlans.filter((p) => p.isActive);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 space-y-14">
      {/* Editorial 2-Column Hero Split */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-7 sm:p-10 flex flex-col justify-between">
          <div className="space-y-5">
            <p className="text-xs font-medium text-slate-500">
              Multi-Exam Mock Test Series · Timed & Practice Modes · Recharts Analytics
            </p>
            <h1 className="text-3xl sm:text-5xl font-bold tracking-tight text-slate-900 leading-[1.08] [text-wrap:balance]">
              {siteSettings.heroHeadline}
            </h1>
            <p className="text-base text-slate-600 leading-relaxed max-w-2xl">
              {siteSettings.heroSubtitle}
            </p>
          </div>

          <div className="mt-8 flex flex-wrap items-center gap-4">
            <button
              type="button"
              onClick={() => {
                document.getElementById('exams-section')?.scrollIntoView({ behavior: 'smooth' });
              }}
              className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              Explore Exam Tracks
              <ArrowRight className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={onNavigatePasses}
              className="px-4 py-3 text-sm font-semibold text-slate-700 hover:text-slate-900 transition-colors whitespace-nowrap cursor-pointer"
            >
              View Unlimited Passes
            </button>
          </div>
        </div>

        <div className="lg:col-span-5 relative overflow-hidden rounded-xl border border-slate-200 bg-slate-100 min-h-[260px]">
          {!heroImgFailed ? (
            <img
              src={HERO_IMAGE_SRC}
              alt="Clean modern study desk prepared for competitive exam mock tests"
              referrerPolicy="no-referrer"
              onError={() => setHeroImgFailed(true)}
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="w-full h-full bg-[#0F172A] flex items-center justify-center p-8 text-white font-display text-2xl font-bold">
              {siteSettings.siteTitle}
            </div>
          )}
        </div>
      </section>

      {/* Full-Width 4-Column Live Metrics Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 bg-white border border-slate-200 rounded-xl divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
        <div className="p-5">
          <p className="text-xs text-slate-500">Exam Tracks</p>
          <p className="mt-1.5 font-mono text-xl font-semibold text-slate-900 tabular-nums">
            {activeExams.length} Active
          </p>
        </div>
        <div className="p-5">
          <p className="text-xs text-slate-500">Published Mock Tests</p>
          <p className="mt-1.5 font-mono text-xl font-semibold text-slate-900 tabular-nums">
            {publishedTests.length} Tests · {freeSampleTests.length} Free
          </p>
        </div>
        <div className="p-5">
          <p className="text-xs text-slate-500">Your Access</p>
          <p
            className={`mt-1.5 font-mono text-xl font-semibold tabular-nums ${
              activePass ? 'text-[#059669]' : 'text-slate-900'
            }`}
          >
            {activePass ? `${daysLeft}d left (${formatDateShort(profile?.validUntil)})` : 'Free Samples'}
          </p>
        </div>
        <div className="p-5">
          <p className="text-xs text-slate-500">Starting Pass</p>
          <p className="mt-1.5 font-mono text-xl font-semibold text-slate-900 tabular-nums">
            {activePlans.length > 0
              ? `₹${Math.min(...activePlans.map((p) => p.priceInr))} / ${
                  activePlans.find(
                    (p) => p.priceInr === Math.min(...activePlans.map((x) => x.priceInr))
                  )?.durationDays ?? 15
                }d`
              : '—'}
          </p>
        </div>
      </section>

      {/* Unlimited Exams Directory */}
      <section id="exams-section" className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h2 className="text-2xl font-bold text-slate-900">Choose Your Exam</h2>
            <p className="text-sm text-slate-600 mt-1">
              Open any exam to browse Full-Length, Sectional, and Subject-Wise mock tests.
            </p>
          </div>
          {isAdmin && activeExams.length === 0 && (
            <button
              type="button"
              disabled={seeding}
              onClick={onSeedDemoData}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-60 rounded-lg cursor-pointer"
            >
              <Sparkles className="w-4 h-4" />
              {seeding ? 'Seeding Demo Data...' : 'Seed Demo Exams & Questions'}
            </button>
          )}
        </div>

        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {[1, 2, 3].map((n) => (
              <div
                key={n}
                className="bg-white border border-slate-200 rounded-xl overflow-hidden animate-pulse"
              >
                <div className="aspect-[4/3] bg-slate-100" />
                <div className="p-5 space-y-3">
                  <div className="h-3 w-28 bg-slate-100 rounded" />
                  <div className="h-6 w-3/4 bg-slate-100 rounded" />
                  <div className="h-10 w-full bg-slate-100 rounded" />
                </div>
              </div>
            ))}
          </div>
        ) : activeExams.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-3">
            <h3 className="text-lg font-bold text-slate-900">Exam library is being initialized</h3>
            <p className="text-sm text-slate-600 max-w-md mx-auto">
              {isAdmin
                ? 'Click "Seed Demo Exams & Questions" above or create exams directly in the Admin Control Panel.'
                : 'Sign in as an administrator to publish exams, subjects, and tests.'}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {activeExams.map((exam, idx) => {
              const examTests = publishedTests.filter((t) => t.examId === exam.id);
              const examFreeCount = examTests.filter((t) => t.isFreeSample).length;
              const examSubjectCount = subjects.filter(
                (s) => s.examId === exam.id || s.examId === 'global'
              ).length;

              return (
                <motion.article
                  key={exam.id}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.2, delay: Math.min(idx * 0.05, 0.2) }}
                  onClick={() => onOpenExam(exam.id)}
                  className="group bg-white border border-slate-200 hover:border-[#1D4ED8]/50 rounded-xl overflow-hidden flex flex-col transition-colors cursor-pointer"
                >
                  <QuizCover
                    coverKey={exam.coverKey}
                    title={exam.name}
                    category={exam.shortCode.includes('BANK') ? 'Economics' : 'History'}
                  />
                  <div className="p-6 flex-1 flex flex-col">
                    <div className="flex items-center gap-2 text-xs text-slate-500">
                      <span className="font-mono font-semibold text-[#1D4ED8]">
                        {exam.shortCode}
                      </span>
                      {exam.badgeText && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{exam.badgeText}</span>
                        </>
                      )}
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">{examSubjectCount} Subjects</span>
                    </div>

                    <h3 className="mt-2 text-xl font-bold text-slate-900 group-hover:text-[#1D4ED8] transition-colors">
                      {exam.name}
                    </h3>
                    <p className="mt-2 text-sm text-slate-600 leading-relaxed flex-1">
                      {exam.description}
                    </p>

                    <div className="mt-5 pt-4 border-t border-slate-100 flex items-center justify-between gap-3 text-xs">
                      <span className="font-mono tabular-nums text-slate-600">
                        {examTests.length} Tests ·{' '}
                        <span className="text-[#059669] font-semibold">
                          {examFreeCount} Free Sample
                        </span>
                      </span>
                      <span className="inline-flex items-center gap-1 font-semibold text-[#1D4ED8]">
                        Open Dashboard
                        <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
                      </span>
                    </div>
                  </div>
                </motion.article>
              );
            })}
          </div>
        )}
      </section>

      {/* Instant Free Sample Mocks Row */}
      {freeSampleTests.length > 0 && (
        <section className="space-y-5">
          <div>
            <h2 className="text-2xl font-bold text-slate-900">Try Free Sample Tests Now</h2>
            <p className="text-sm text-slate-600 mt-1">
              No pass needed—experience Timed Exam Mode, the live Question Palette, and Recharts
              post-test analytics right away.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {freeSampleTests.slice(0, 4).map((test) => {
              const exam = exams.find((e) => e.id === test.examId);
              const totalMarks = Number((test.questionCount * test.positiveMarks).toFixed(2));
              return (
                <div
                  key={test.id}
                  className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between gap-4"
                >
                  <div>
                    <div className="flex items-center justify-between gap-3 text-xs">
                      <span className="text-slate-600">
                        <strong className="text-slate-900">{exam?.shortCode || 'EXAM'}</strong> ·{' '}
                        {test.sectionLabel || test.testType}
                      </span>
                      <span className="inline-flex items-center gap-1 font-semibold text-[#059669]">
                        <Unlock className="w-3.5 h-3.5" />
                        FREE SAMPLE
                      </span>
                    </div>

                    <h3 className="mt-2 text-lg font-bold text-slate-900">{test.title}</h3>
                    <p className="mt-1.5 text-sm text-slate-600 line-clamp-2">{test.description}</p>
                  </div>

                  <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3 text-xs font-mono text-slate-600 tabular-nums">
                      <span>{test.questionCount} Qs</span>
                      <span aria-hidden="true">·</span>
                      <span>{totalMarks} Marks</span>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5 text-slate-400" />
                        {test.durationMinutes}m
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {test.negativeMarks > 0 ? `-${test.negativeMarks} neg` : 'No neg'}
                      </span>
                    </div>

                    <button
                      type="button"
                      disabled={test.questionCount === 0}
                      onClick={() => onStartTest(test)}
                      className="px-4 py-2 text-xs font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:bg-slate-300 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                    >
                      Start Test
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Database-Driven Pass Plans Section */}
      {activePlans.length > 0 && (
        <section className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <h2 className="text-2xl font-bold text-slate-900">All-Exam Unlimited Passes</h2>
              <p className="text-sm text-slate-600 mt-1">
                One pass unlocks every exam, subject, sectional drill, and full-length mock test.
              </p>
            </div>
            {activePass && (
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#059669]">
                <CheckCircle2 className="w-4 h-4" />
                Active Pass valid through {formatDateShort(profile?.validUntil)}
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {activePlans.map((plan) => {
              const perDay = (plan.priceInr / Math.max(1, plan.durationDays)).toFixed(2);
              return (
                <div
                  key={plan.id}
                  className={`bg-white rounded-xl p-7 flex flex-col justify-between border ${
                    plan.isPopular ? 'border-[#1D4ED8]' : 'border-slate-200'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-lg font-bold text-slate-900">{plan.name}</h3>
                      {plan.isPopular && (
                        <span className="text-xs font-semibold text-[#1D4ED8]">Most Popular</span>
                      )}
                    </div>

                    <div className="mt-4 flex items-baseline gap-2">
                      <span className="font-mono text-4xl font-bold text-slate-900 tabular-nums">
                        ₹{plan.priceInr}
                      </span>
                      <span className="text-xs text-slate-500 font-mono tabular-nums">
                        / {plan.durationDays} days · ₹{perDay}/day
                      </span>
                    </div>

                    <p className="mt-3 text-sm text-slate-600 leading-relaxed">
                      {plan.description}
                    </p>

                    <ul className="mt-5 pt-5 border-t border-slate-100 space-y-2.5">
                      {plan.highlights.map((item) => (
                        <li key={item} className="flex items-start gap-2 text-xs text-slate-700">
                          <Check className="w-4 h-4 text-[#059669] shrink-0 mt-0.5" />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <button
                    type="button"
                    onClick={() => (user ? onBuyPlan(plan) : onSignIn())}
                    className={`mt-7 w-full py-2.5 px-4 text-sm font-semibold rounded-lg transition-colors cursor-pointer ${
                      plan.isPopular
                        ? 'bg-[#1D4ED8] hover:bg-[#1E40AF] text-white'
                        : 'bg-slate-900 hover:bg-slate-800 text-white'
                    }`}
                  >
                    {!user
                      ? 'Sign in with Google to Buy'
                      : activePass
                      ? `Extend +${plan.durationDays} Days — ₹${plan.priceInr}`
                      : `Buy ${plan.name} — ₹${plan.priceInr}`}
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
