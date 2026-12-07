import { useMemo, useState } from 'react';
import {
  Activity,
  Award,
  Banknote,
  BarChart3,
  BookOpen,
  CheckCircle2,
  Coins,
  Flame,
  Globe2,
  Layers,
  MapPin,
  RotateCcw,
  Sparkles,
  Target,
  Ticket,
  TrendingUp,
  Trophy,
  Users,
  Wallet,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { calculateAttemptXp, resolveGamificationConfig } from '../../lib/gamification';
import {
  EXAM_CATEGORY_LABELS,
  formatDateShort,
  hasActivePass,
  resolveExamCategory,
  type Exam,
  type ExamCategory,
  type MockTest,
  type PassPurchase,
  type SiteSettings,
  type Subject,
  type TestAttempt,
  type UserProfile,
} from '../../types/platform';

interface AdminOverviewTabProps {
  users: UserProfile[];
  passes: PassPurchase[];
  exams: Exam[];
  subjects: Subject[];
  tests: MockTest[];
  attempts: TestAttempt[];
  siteSettings?: SiteSettings;
  seeding: boolean;
  onSeedDemoData: () => void;
  onResetToBankHierarchy: () => void;
}

type TrendMetric = 'both' | 'attempts' | 'signups' | 'revenue';

const PIE_COLORS = ['#0F172A', '#EAB308', '#10B981', '#6366F1'];

function dayKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function shortDayLabel(date: Date): string {
  return date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
}

export function AdminOverviewTab({
  users,
  passes,
  exams,
  subjects,
  tests,
  attempts,
  siteSettings,
  seeding,
  onSeedDemoData,
  onResetToBankHierarchy,
}: AdminOverviewTabProps) {
  const [confirmReset, setConfirmReset] = useState(false);
  const [trendMetric, setTrendMetric] = useState<TrendMetric>('both');

  const gamCfg = useMemo(() => resolveGamificationConfig(siteSettings), [siteSettings]);

  const analytics = useMemo(() => {
    const nowMs = Date.now();
    const dayMs = 24 * 60 * 60 * 1000;
    const last7dMs = nowMs - 7 * dayMs;
    const last30dMs = nowMs - 30 * dayMs;

    const examById = new Map(exams.map((e) => [e.id, e]));
    const userById = new Map(users.map((u) => [u.uid, u]));

    const activePassesCount = users.filter((u) => hasActivePass(u)).length;
    const conversionPct =
      users.length > 0 ? Math.round((activePassesCount / users.length) * 1000) / 10 : 0;

    const totalRevenue = passes.reduce((sum, p) => sum + (Number(p.amountInr) || 0), 0);
    const revenue7d = passes.reduce((sum, p) => {
      const ms = p.purchasedAt?.toMillis?.() ?? 0;
      return ms >= last7dMs ? sum + (Number(p.amountInr) || 0) : sum;
    }, 0);
    const paidPassUsers = new Set(
      passes.filter((p) => (Number(p.amountInr) || 0) > 0).map((p) => p.userId)
    ).size;
    const arpuInr = paidPassUsers > 0 ? Math.round(totalRevenue / paidPassUsers) : 0;

    const newUsers7d = users.filter((u) => (u.createdAt?.toMillis?.() ?? 0) >= last7dMs).length;
    const completedProfileCount = users.filter((u) => u.registrationCompleted).length;
    const profileCompletionPct =
      users.length > 0 ? Math.round((completedProfileCount / users.length) * 100) : 0;

    // Active learners (attempted a test or updated recently in 7d / 30d)
    const activeLearnerIds7d = new Set<string>();
    const activeLearnerIds30d = new Set<string>();
    const learnersWithAttempts = new Set<string>();

    let attempts7d = 0;
    let totalAccuracySum = 0;
    let passedAttemptsCount = 0;
    let totalQuestionsSolved = 0;
    let totalDurationSec = 0;
    let totalPlatformPointsEarned = 0;

    const timedStats = { count: 0, accSum: 0, secSum: 0 };
    const practiceStats = { count: 0, accSum: 0, secSum: 0 };

    // Per-test & per-user & per-category aggregates
    const byTest = new Map<
      string,
      { testId: string; title: string; examName: string; count: number; accSum: number; scorePctSum: number }
    >();
    const byUser = new Map<
      string,
      { uid: string; attempts: number; accSum: number; points: number }
    >();
    const byCategory = new Map<
      ExamCategory,
      { category: ExamCategory; label: string; attempts: number; accSum: number }
    >();

    for (const att of attempts) {
      const ms = att.completedAt?.toMillis?.() ?? 0;
      learnersWithAttempts.add(att.userId);
      if (ms >= last7dMs) {
        attempts7d += 1;
        activeLearnerIds7d.add(att.userId);
      }
      if (ms >= last30dMs) {
        activeLearnerIds30d.add(att.userId);
      }

      const acc = Number(att.accuracyPct) || 0;
      totalAccuracySum += acc;
      if (acc >= gamCfg.minPassPercentage) passedAttemptsCount += 1;
      totalQuestionsSolved += (Number(att.correctCount) || 0) + (Number(att.incorrectCount) || 0);
      totalDurationSec += Number(att.durationSeconds) || 0;

      const xp = calculateAttemptXp(att, siteSettings);
      totalPlatformPointsEarned += xp;

      if (att.mode === 'timed') {
        timedStats.count += 1;
        timedStats.accSum += acc;
        timedStats.secSum += Number(att.durationSeconds) || 0;
      } else {
        practiceStats.count += 1;
        practiceStats.accSum += acc;
        practiceStats.secSum += Number(att.durationSeconds) || 0;
      }

      // Per test
      const tCur = byTest.get(att.testId) || {
        testId: att.testId,
        title: att.testTitle,
        examName: att.examName,
        count: 0,
        accSum: 0,
        scorePctSum: 0,
      };
      tCur.count += 1;
      tCur.accSum += acc;
      tCur.scorePctSum += att.maxScore > 0 ? Math.max(0, (att.score / att.maxScore) * 100) : 0;
      byTest.set(att.testId, tCur);

      // Per user
      const uCur = byUser.get(att.userId) || { uid: att.userId, attempts: 0, accSum: 0, points: 0 };
      uCur.attempts += 1;
      uCur.accSum += acc;
      uCur.points += xp;
      byUser.set(att.userId, uCur);

      // Per exam category
      const examObj = examById.get(att.examId);
      const cat = resolveExamCategory(examObj, exams);
      const cCur = byCategory.get(cat) || {
        category: cat,
        label: EXAM_CATEGORY_LABELS[cat] || cat,
        attempts: 0,
        accSum: 0,
      };
      cCur.attempts += 1;
      cCur.accSum += acc;
      byCategory.set(cat, cCur);
    }

    for (const u of users) {
      const lastMs = u.lastSessionState?.lastActiveAt ?? u.updatedAt?.toMillis?.() ?? 0;
      if (lastMs >= last7dMs) activeLearnerIds7d.add(u.uid);
      if (lastMs >= last30dMs) activeLearnerIds30d.add(u.uid);
    }

    const avgAccuracyPct = attempts.length > 0 ? Math.round(totalAccuracySum / attempts.length) : 0;
    const passRatePct =
      attempts.length > 0 ? Math.round((passedAttemptsCount / attempts.length) * 100) : 0;
    const avgDurationMin =
      attempts.length > 0 ? Math.max(1, Math.round(totalDurationSec / attempts.length / 60)) : 0;
    const activationRatePct =
      users.length > 0 ? Math.round((learnersWithAttempts.size / users.length) * 100) : 0;

    // 14-day daily trend series
    const days: {
      key: string;
      label: string;
      attempts: number;
      signups: number;
      revenue: number;
    }[] = [];
    const dayIndex = new Map<string, number>();
    for (let i = 13; i >= 0; i -= 1) {
      const dt = new Date(nowMs - i * dayMs);
      const k = dayKey(dt);
      dayIndex.set(k, days.length);
      days.push({
        key: k,
        label: shortDayLabel(dt),
        attempts: 0,
        signups: 0,
        revenue: 0,
      });
    }

    for (const a of attempts) {
      const dt = a.completedAt?.toDate?.();
      if (!dt) continue;
      const idx = dayIndex.get(dayKey(dt));
      if (idx !== undefined) days[idx].attempts += 1;
    }
    for (const u of users) {
      const dt = u.createdAt?.toDate?.();
      if (!dt) continue;
      const idx = dayIndex.get(dayKey(dt));
      if (idx !== undefined) days[idx].signups += 1;
    }
    for (const p of passes) {
      const dt = p.purchasedAt?.toDate?.();
      if (!dt) continue;
      const idx = dayIndex.get(dayKey(dt));
      if (idx !== undefined) days[idx].revenue += Number(p.amountInr) || 0;
    }

    // Category engagement chart data
    const categoryData = Array.from(byCategory.values())
      .map((c) => ({
        name: c.label.length > 16 ? `${c.label.slice(0, 15)}…` : c.label,
        fullName: c.label,
        attempts: c.attempts,
        avgAccuracy: c.attempts > 0 ? Math.round(c.accSum / c.attempts) : 0,
      }))
      .sort((a, b) => b.attempts - a.attempts);

    // Auth method distribution (Google vs Email & Password)
    let googleUsers = 0;
    let emailUsers = 0;
    const stateCounts = new Map<string, number>();
    let totalPointsRedeemed = 0;
    let totalPointsCashPaidInr = 0;
    let totalWalletBalanceInr = 0;

    for (const u of users) {
      if (u.authMethod === 'email') emailUsers += 1;
      else googleUsers += 1;

      const st = (u.state || '').trim();
      if (st) stateCounts.set(st, (stateCounts.get(st) ?? 0) + 1);

      totalPointsRedeemed += Math.max(0, Math.floor(Number(u.pointsRedeemed) || 0));
      totalPointsCashPaidInr += Math.max(0, Math.floor(Number(u.pointsCashEarnedInr) || 0));
      totalWalletBalanceInr += Math.max(
        0,
        (Number(u.walletEarnedInr) || 0) - (Number(u.walletSpentInr) || 0)
      );
    }

    const unconvertedPoints = Math.max(0, totalPlatformPointsEarned - totalPointsRedeemed);
    const pendingCashLiabilityInr = Math.floor(
      (unconvertedPoints / gamCfg.pointsPerCashUnit) * gamCfg.rupeesPerCashUnit
    );

    const topStates = Array.from(stateCounts.entries())
      .map(([state, count]) => ({ state, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 5);

    const topTests = Array.from(byTest.values())
      .map((t) => ({
        ...t,
        avgAcc: t.count > 0 ? Math.round(t.accSum / t.count) : 0,
        avgScorePct: t.count > 0 ? Math.round(t.scorePctSum / t.count) : 0,
      }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 6);

    const topLearners = Array.from(byUser.values())
      .map((item) => {
        const prof = userById.get(item.uid);
        return {
          uid: item.uid,
          name: prof?.displayName || prof?.email?.split('@')[0] || 'Aspirant',
          email: prof?.email || '',
          attempts: item.attempts,
          avgAcc: item.attempts > 0 ? Math.round(item.accSum / item.attempts) : 0,
          points: item.points,
          cashWorthInr: Math.floor(
            (item.points / gamCfg.pointsPerCashUnit) * gamCfg.rupeesPerCashUnit
          ),
          hasPass: prof ? hasActivePass(prof) : false,
        };
      })
      .sort((a, b) => b.points - a.points)
      .slice(0, 6);

    const modePieData = [
      {
        name: 'Timed CBT Mode',
        value: timedStats.count,
        avgAcc: timedStats.count > 0 ? Math.round(timedStats.accSum / timedStats.count) : 0,
      },
      {
        name: 'Practice Mode',
        value: practiceStats.count,
        avgAcc: practiceStats.count > 0 ? Math.round(practiceStats.accSum / practiceStats.count) : 0,
      },
    ].filter((d) => d.value > 0);

    return {
      activePassesCount,
      conversionPct,
      totalRevenue,
      revenue7d,
      arpuInr,
      newUsers7d,
      completedProfileCount,
      profileCompletionPct,
      active7d: activeLearnerIds7d.size,
      active30d: activeLearnerIds30d.size,
      learnersWithAttemptsCount: learnersWithAttempts.size,
      activationRatePct,
      attempts7d,
      avgAccuracyPct,
      passRatePct,
      avgDurationMin,
      totalQuestionsSolved,
      days,
      categoryData,
      googleUsers,
      emailUsers,
      topStates,
      topTests,
      topLearners,
      modePieData,
      totalPlatformPointsEarned,
      totalPointsRedeemed,
      totalPointsCashPaidInr,
      pendingCashLiabilityInr,
      totalWalletBalanceInr,
    };
  }, [users, passes, exams, attempts, gamCfg, siteSettings]);

  const publishedTests = tests.filter((t) => t.isPublished).length;
  const freeTests = tests.filter((t) => t.isFreeSample).length;

  const kpis = [
    {
      label: 'Total Learners',
      value: users.length.toLocaleString('en-IN'),
      sub: `+${analytics.newUsers7d} in last 7d · ${analytics.profileCompletionPct}% profile done`,
      icon: Users,
      accent: 'text-[#0F172A] bg-[#FEF9C3] border-[#FDE68A]',
    },
    {
      label: 'Active Learners (7d)',
      value: analytics.active7d.toLocaleString('en-IN'),
      sub: `${analytics.active30d} active in 30d · ${analytics.activationRatePct}% took a test`,
      icon: Activity,
      accent: 'text-emerald-700 bg-emerald-50 border-emerald-200',
    },
    {
      label: 'Paid Pass Holders',
      value: analytics.activePassesCount.toLocaleString('en-IN'),
      sub: `${analytics.conversionPct}% conversion · ${passes.length} receipts`,
      icon: Ticket,
      accent: 'text-[#0F172A] bg-[#FACC15] border-[#EAB308]',
    },
    {
      label: 'Total Revenue',
      value: `₹${analytics.totalRevenue.toLocaleString('en-IN')}`,
      sub: `₹${analytics.revenue7d.toLocaleString('en-IN')} last 7d · ARPU ₹${analytics.arpuInr}`,
      icon: Wallet,
      accent: 'text-emerald-700 bg-emerald-50 border-emerald-200',
    },
    {
      label: 'Test Attempts',
      value: attempts.length.toLocaleString('en-IN'),
      sub: `+${analytics.attempts7d} this week · ${analytics.totalQuestionsSolved.toLocaleString('en-IN')} Qs solved`,
      icon: Flame,
      accent: 'text-amber-700 bg-amber-50 border-amber-200',
    },
    {
      label: 'Avg Accuracy & Pass',
      value: `${analytics.avgAccuracyPct}%`,
      sub: `${analytics.passRatePct}% cleared cutoff · ~${analytics.avgDurationMin}m avg`,
      icon: Target,
      accent: 'text-indigo-700 bg-indigo-50 border-indigo-200',
    },
    {
      label: 'Points → Cash Pool',
      value: `₹${analytics.totalPointsCashPaidInr.toLocaleString('en-IN')}`,
      sub: `Paid · ₹${analytics.pendingCashLiabilityInr} pending (${gamCfg.pointsPerCashUnit}pts=₹${gamCfg.rupeesPerCashUnit})`,
      icon: Banknote,
      accent: 'text-[#0F172A] bg-[#FEF9C3] border-[#FACC15]',
    },
    {
      label: 'Published Catalog',
      value: `${publishedTests} Tests`,
      sub: `${freeTests} free · ${exams.filter((e) => e.isActive).length} exam nodes · ${subjects.length} subjects`,
      icon: Layers,
      accent: 'text-slate-700 bg-slate-100 border-slate-200',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header & Quick Catalog Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 text-[11px] font-mono font-bold uppercase tracking-wider text-[#CA8A04] bg-[#FEF9C3] border border-[#FDE68A] px-2.5 py-0.5 rounded-md mb-1">
            <TrendingUp className="w-3 h-3" />
            Live Website Performance &amp; Analytics
          </div>
          <h2 className="text-xl sm:text-2xl font-extrabold text-[#0F172A] tracking-tight">
            Platform Performance Command Center
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
            Real-time student engagement, daily usage trends, pass conversion funnels, category
            demand, and points-to-rupee cash metrics.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={seeding}
            onClick={onSeedDemoData}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-extrabold text-[#0F172A] bg-[#FACC15] hover:bg-[#EAB308] rounded-xl transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap shadow-xs"
          >
            <Sparkles className="w-3.5 h-3.5" />
            {seeding ? 'Syncing Catalog...' : 'Seed Full 4-Tier Catalog'}
          </button>

          {confirmReset ? (
            <div className="inline-flex items-center gap-2 px-3 py-1.5 bg-red-50 border border-red-200 rounded-xl text-xs">
              <span className="font-semibold text-[#DC2626] whitespace-nowrap">
                Replace catalog with Bank → SBI → Clerk?
              </span>
              <button
                type="button"
                disabled={seeding}
                onClick={() => {
                  setConfirmReset(false);
                  onResetToBankHierarchy();
                }}
                className="px-2.5 py-1 text-xs font-semibold text-white bg-[#DC2626] rounded-md cursor-pointer"
              >
                Confirm
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="px-2 py-1 text-xs text-slate-600 cursor-pointer"
              >
                Cancel
              </button>
            </div>
          ) : (
            <button
              type="button"
              disabled={seeding}
              onClick={() => setConfirmReset(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-xl transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5 text-slate-500" />
              Reset Default
            </button>
          )}
        </div>
      </div>

      {/* 8 Executive Performance KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        {kpis.map((item) => {
          const Icon = item.icon;
          return (
            <div
              key={item.label}
              className="bg-white border border-slate-200/90 hover:border-[#FACC15] rounded-2xl p-4 flex flex-col justify-between transition-colors shadow-2xs"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-500">{item.label}</span>
                <span
                  className={`w-8 h-8 rounded-xl border flex items-center justify-center shrink-0 ${item.accent}`}
                >
                  <Icon className="w-4 h-4" />
                </span>
              </div>
              <p className="mt-3 font-mono text-2xl font-extrabold text-[#0F172A] tabular-nums">
                {item.value}
              </p>
              <p className="mt-1 text-[11px] text-slate-500 leading-snug">{item.sub}</p>
            </div>
          );
        })}
      </div>

      {/* ROW 2: 14-DAY GROWTH TREND (AREA CHART) + EXAM CATEGORY POPULARITY (BAR CHART) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* 14-Day Website Usage & Growth Chart */}
        <section className="xl:col-span-7 bg-white border border-slate-200 rounded-2xl p-5 space-y-4 shadow-2xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-extrabold text-[#0F172A] flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-[#CA8A04]" />
                14-Day Website Usage &amp; Growth Trend
              </h3>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Daily mock test completions, new student signups, and pass revenue
              </p>
            </div>

            <div className="inline-flex items-center p-1 rounded-xl bg-slate-100 text-[11px] font-bold">
              {(
                [
                  { id: 'both', label: 'Usage + Signups' },
                  { id: 'attempts', label: 'Attempts' },
                  { id: 'signups', label: 'Signups' },
                  { id: 'revenue', label: 'Revenue ₹' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setTrendMetric(tab.id)}
                  className={`px-2.5 py-1 rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                    trendMetric === tab.id
                      ? 'bg-[#0F172A] text-[#FACC15]'
                      : 'text-slate-600 hover:text-[#0F172A]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={analytics.days} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                <defs>
                  <linearGradient id="svYellowFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#FACC15" stopOpacity={0.55} />
                    <stop offset="95%" stopColor="#FACC15" stopOpacity={0.04} />
                  </linearGradient>
                  <linearGradient id="svSlateFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#0F172A" stopOpacity={0.28} />
                    <stop offset="95%" stopColor="#0F172A" stopOpacity={0.02} />
                  </linearGradient>
                  <linearGradient id="svEmeraldFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#10B981" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#10B981" stopOpacity={0.03} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 10, fill: '#64748B' }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fontSize: 10, fill: '#64748B' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0F172A',
                    border: '1px solid #FACC15',
                    borderRadius: 12,
                    color: '#fff',
                    fontSize: 12,
                  }}
                />
                {(trendMetric === 'both' || trendMetric === 'attempts') && (
                  <Area
                    type="monotone"
                    dataKey="attempts"
                    name="Test Attempts"
                    stroke="#CA8A04"
                    strokeWidth={2.5}
                    fill="url(#svYellowFill)"
                  />
                )}
                {(trendMetric === 'both' || trendMetric === 'signups') && (
                  <Area
                    type="monotone"
                    dataKey="signups"
                    name="New Signups"
                    stroke="#0F172A"
                    strokeWidth={2}
                    fill="url(#svSlateFill)"
                  />
                )}
                {trendMetric === 'revenue' && (
                  <Area
                    type="monotone"
                    dataKey="revenue"
                    name="Revenue (₹)"
                    stroke="#059669"
                    strokeWidth={2.5}
                    fill="url(#svEmeraldFill)"
                  />
                )}
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </section>

        {/* Exam Category Demand & Avg Accuracy Bar Chart */}
        <section className="xl:col-span-5 bg-white border border-slate-200 rounded-2xl p-5 space-y-4 shadow-2xs">
          <div>
            <h3 className="text-sm font-extrabold text-[#0F172A] flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-[#CA8A04]" />
              Exam Category Popularity &amp; Accuracy
            </h3>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Which exam verticals students practice most &amp; how accurately they score
            </p>
          </div>

          {analytics.categoryData.length === 0 ? (
            <div className="h-64 flex flex-col items-center justify-center text-center text-xs text-slate-500 bg-slate-50 rounded-xl border border-dashed border-slate-200 p-6">
              <BookOpen className="w-7 h-7 text-slate-400 mb-2" />
              No category attempts yet. Data will populate automatically as learners finish tests.
            </div>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={analytics.categoryData}
                  margin={{ top: 8, right: 8, left: -18, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis
                    dataKey="name"
                    tick={{ fontSize: 10, fill: '#64748B' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fontSize: 10, fill: '#64748B' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0F172A',
                      border: '1px solid #FACC15',
                      borderRadius: 12,
                      color: '#fff',
                      fontSize: 12,
                    }}
                  />
                  <Bar dataKey="attempts" name="Attempts" fill="#0F172A" radius={[6, 6, 0, 0]} />
                  <Bar
                    dataKey="avgAccuracy"
                    name="Avg Accuracy %"
                    fill="#FACC15"
                    radius={[6, 6, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>
      </div>

      {/* ROW 3: CONVERSION FUNNEL + MODE BREAKDOWN PIE + POINTS-TO-CASH & GEOGRAPHY */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Student Conversion Funnel & Auth Mix */}
        <section className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4 shadow-2xs">
          <div>
            <h3 className="text-sm font-extrabold text-[#0F172A] flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              User Funnel &amp; Auth Mix
            </h3>
            <p className="text-[11px] text-slate-500">From registration to paid pass conversion</p>
          </div>

          <div className="space-y-3">
            {[
              {
                label: '1. Registered Users',
                count: users.length,
                pct: 100,
                color: 'bg-[#0F172A]',
              },
              {
                label: '2. Completed Profile',
                count: analytics.completedProfileCount,
                pct: analytics.profileCompletionPct,
                color: 'bg-[#EAB308]',
              },
              {
                label: '3. Attempted ≥ 1 Test',
                count: analytics.learnersWithAttemptsCount,
                pct: analytics.activationRatePct,
                color: 'bg-indigo-600',
              },
              {
                label: '4. Active Pro Pass',
                count: analytics.activePassesCount,
                pct: analytics.conversionPct,
                color: 'bg-emerald-500',
              },
            ].map((stage) => (
              <div key={stage.label} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-700">{stage.label}</span>
                  <span className="font-mono font-bold text-[#0F172A] tabular-nums">
                    {stage.count} ({stage.pct}%)
                  </span>
                </div>
                <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                  <div
                    className={`h-full rounded-full ${stage.color}`}
                    style={{ width: `${Math.max(stage.count > 0 ? 4 : 0, Math.min(100, stage.pct))}%` }}
                  />
                </div>
              </div>
            ))}
          </div>

          <div className="pt-3 border-t border-slate-100 grid grid-cols-2 gap-2.5 text-xs">
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-2.5">
              <p className="text-[10px] font-mono uppercase text-slate-500">Google Sign-In</p>
              <p className="font-mono text-base font-extrabold text-[#0F172A] tabular-nums">
                {analytics.googleUsers}
              </p>
            </div>
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-2.5">
              <p className="text-[10px] font-mono uppercase text-slate-500">Email &amp; Password</p>
              <p className="font-mono text-base font-extrabold text-[#0F172A] tabular-nums">
                {analytics.emailUsers}
              </p>
            </div>
          </div>
        </section>

        {/* Test Mode Breakdown Pie Chart */}
        <section className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4 shadow-2xs">
          <div>
            <h3 className="text-sm font-extrabold text-[#0F172A] flex items-center gap-2">
              <Globe2 className="w-4 h-4 text-[#CA8A04]" />
              Practice vs Timed CBT Split
            </h3>
            <p className="text-[11px] text-slate-500">How students prefer attempting mock tests</p>
          </div>

          {analytics.modePieData.length === 0 ? (
            <div className="h-44 flex items-center justify-center text-xs text-slate-500 bg-slate-50 rounded-xl border border-dashed border-slate-200">
              No mode telemetry recorded yet.
            </div>
          ) : (
            <div className="h-44 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={analytics.modePieData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={42}
                    outerRadius={68}
                    paddingAngle={4}
                  >
                    {analytics.modePieData.map((entry, idx) => (
                      <Cell key={entry.name} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0F172A',
                      border: '1px solid #FACC15',
                      borderRadius: 10,
                      color: '#fff',
                      fontSize: 12,
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>
          )}

          <div className="space-y-2 pt-1">
            {analytics.modePieData.map((m, idx) => (
              <div
                key={m.name}
                className="flex items-center justify-between text-xs bg-slate-50 rounded-xl px-3 py-2 border border-slate-100"
              >
                <span className="inline-flex items-center gap-2 font-semibold text-slate-700">
                  <span
                    className="w-2.5 h-2.5 rounded-full"
                    style={{ backgroundColor: PIE_COLORS[idx % PIE_COLORS.length] }}
                  />
                  {m.name}
                </span>
                <span className="font-mono text-slate-800 font-bold tabular-nums">
                  {m.value} · {m.avgAcc}% acc
                </span>
              </div>
            ))}
          </div>
        </section>

        {/* Points-to-Rupees Economy + Top Student States */}
        <section className="bg-[#0F172A] border-2 border-[#FACC15] rounded-2xl p-5 text-white space-y-4 shadow-sm">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="text-sm font-extrabold text-white flex items-center gap-2">
                <Coins className="w-4 h-4 text-[#FACC15]" />
                Points-to-Cash Economy
              </h3>
              <p className="text-[11px] text-slate-300 mt-0.5">
                Active Rate: <strong className="text-[#FACC15]">{gamCfg.pointsPerCashUnit} pts = ₹{gamCfg.rupeesPerCashUnit}</strong>
              </p>
            </div>
            <span className="font-mono text-[10px] font-bold px-2 py-0.5 rounded bg-[#FACC15] text-[#0F172A]">
              {gamCfg.pointsToCashEnabled ? 'LIVE' : 'PAUSED'}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2.5 text-xs">
            <div className="rounded-xl bg-slate-800/80 border border-slate-700 p-3">
              <p className="text-[10px] font-mono text-slate-400 uppercase">Points Earned</p>
              <p className="font-mono text-base font-extrabold text-[#FACC15] tabular-nums mt-0.5">
                {analytics.totalPlatformPointsEarned.toLocaleString('en-IN')}
              </p>
            </div>
            <div className="rounded-xl bg-slate-800/80 border border-slate-700 p-3">
              <p className="text-[10px] font-mono text-slate-400 uppercase">Points Redeemed</p>
              <p className="font-mono text-base font-extrabold text-white tabular-nums mt-0.5">
                {analytics.totalPointsRedeemed.toLocaleString('en-IN')}
              </p>
            </div>
            <div className="rounded-xl bg-slate-800/80 border border-slate-700 p-3">
              <p className="text-[10px] font-mono text-slate-400 uppercase">Cash Paid (Pts)</p>
              <p className="font-mono text-base font-extrabold text-emerald-400 tabular-nums mt-0.5">
                ₹{analytics.totalPointsCashPaidInr.toLocaleString('en-IN')}
              </p>
            </div>
            <div className="rounded-xl bg-slate-800/80 border border-slate-700 p-3">
              <p className="text-[10px] font-mono text-slate-400 uppercase">Unconverted Worth</p>
              <p className="font-mono text-base font-extrabold text-amber-300 tabular-nums mt-0.5">
                ₹{analytics.pendingCashLiabilityInr.toLocaleString('en-IN')}
              </p>
            </div>
          </div>

          <div className="pt-3 border-t border-slate-800 space-y-2">
            <p className="text-[11px] font-bold text-slate-300 flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 text-[#FACC15]" />
              Top Student States
            </p>
            {analytics.topStates.length === 0 ? (
              <p className="text-[11px] text-slate-400">State breakdown fills as students save profiles.</p>
            ) : (
              <div className="space-y-1.5">
                {analytics.topStates.map((st) => (
                  <div key={st.state} className="flex items-center justify-between text-xs">
                    <span className="text-slate-200 truncate">{st.state}</span>
                    <span className="font-mono font-bold text-[#FACC15] tabular-nums">
                      {st.count} {st.count === 1 ? 'user' : 'users'}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      </div>

      {/* ROW 4: MOST POPULAR TESTS & TOP ACTIVE LEARNERS */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-2xs">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <h3 className="text-sm font-extrabold text-[#0F172A] flex items-center gap-2">
              <Trophy className="w-4 h-4 text-[#CA8A04]" />
              Most Popular Mock Tests
            </h3>
            <span className="text-xs font-mono text-slate-500">Top {analytics.topTests.length}</span>
          </div>
          {analytics.topTests.length === 0 ? (
            <p className="p-6 text-xs text-slate-500">No mock tests attempted yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                  <tr>
                    <th className="px-4 py-2.5 font-semibold">Mock Test</th>
                    <th className="px-4 py-2.5 font-semibold">Attempts</th>
                    <th className="px-4 py-2.5 font-semibold">Avg Score</th>
                    <th className="px-4 py-2.5 font-semibold">Avg Acc</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {analytics.topTests.map((t) => (
                    <tr key={t.testId} className="hover:bg-[#FFFDF7]">
                      <td className="px-4 py-3">
                        <span className="font-bold text-[#0F172A] block truncate max-w-[230px]">
                          {t.title}
                        </span>
                        <span className="text-[11px] text-slate-500">{t.examName}</span>
                      </td>
                      <td className="px-4 py-3 font-mono font-bold text-[#0F172A] tabular-nums">
                        {t.count}
                      </td>
                      <td className="px-4 py-3 font-mono text-slate-700 tabular-nums">
                        {t.avgScorePct}%
                      </td>
                      <td className="px-4 py-3 font-mono font-bold text-emerald-700 tabular-nums">
                        {t.avgAcc}%
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-2xs">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <h3 className="text-sm font-extrabold text-[#0F172A] flex items-center gap-2">
              <Award className="w-4 h-4 text-[#CA8A04]" />
              Top Active Learners (Points &amp; Worth)
            </h3>
            <span className="text-xs font-mono text-slate-500">Top {analytics.topLearners.length}</span>
          </div>
          {analytics.topLearners.length === 0 ? (
            <p className="p-6 text-xs text-slate-500">No learner activity recorded yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                  <tr>
                    <th className="px-4 py-2.5 font-semibold">Learner</th>
                    <th className="px-4 py-2.5 font-semibold">Tests</th>
                    <th className="px-4 py-2.5 font-semibold">Points</th>
                    <th className="px-4 py-2.5 font-semibold">Cash Worth</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {analytics.topLearners.map((u) => (
                    <tr key={u.uid} className="hover:bg-[#FFFDF7]">
                      <td className="px-4 py-3">
                        <span className="font-bold text-[#0F172A] inline-flex items-center gap-1.5">
                          <span className="truncate max-w-[160px]">{u.name}</span>
                          {u.hasPass && (
                            <span className="px-1.5 py-0.5 text-[9px] font-extrabold rounded bg-[#FACC15] text-[#0F172A]">
                              PRO
                            </span>
                          )}
                        </span>
                        <span className="block text-[11px] text-slate-500 truncate max-w-[190px]">
                          {u.email}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-mono text-slate-700 tabular-nums">
                        {u.attempts} ({u.avgAcc}%)
                      </td>
                      <td className="px-4 py-3 font-mono font-bold text-[#0F172A] tabular-nums">
                        {u.points} pts
                      </td>
                      <td className="px-4 py-3 font-mono font-bold text-emerald-700 tabular-nums">
                        ₹{u.cashWorthInr}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      {/* ROW 5: RECENT PASS ACTIVATIONS & RECENT TEST SUBMISSIONS */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-2xs">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <h3 className="text-sm font-extrabold text-[#0F172A]">Recent Pass Activations</h3>
            <span className="text-xs font-mono text-slate-500 tabular-nums">
              {passes.length} total
            </span>
          </div>

          {passes.length === 0 ? (
            <p className="p-6 text-xs text-slate-500">No pass purchases or grants recorded yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                  <tr>
                    <th className="px-4 py-2.5 font-semibold">User</th>
                    <th className="px-4 py-2.5 font-semibold">Plan</th>
                    <th className="px-4 py-2.5 font-semibold">Amount</th>
                    <th className="px-4 py-2.5 font-semibold">Valid Till</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {passes.slice(0, 8).map((p) => (
                    <tr key={p.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 text-slate-800 max-w-[180px] truncate">
                        {p.userEmail || p.userId}
                      </td>
                      <td className="px-4 py-3 text-slate-700">
                        {p.planName}
                        <span className="block text-[11px] text-slate-400">
                          {p.paymentProvider}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-mono font-semibold text-slate-900 tabular-nums">
                        ₹{p.amountInr}
                      </td>
                      <td className="px-4 py-3 font-mono text-slate-600 tabular-nums whitespace-nowrap">
                        {formatDateShort(p.validUntil)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-2xs">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <h3 className="text-sm font-extrabold text-[#0F172A]">Recent Test Submissions</h3>
            <span className="text-xs font-mono text-slate-500 tabular-nums">
              {attempts.length} total
            </span>
          </div>

          {attempts.length === 0 ? (
            <p className="p-6 text-xs text-slate-500">No completed test attempts recorded yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                  <tr>
                    <th className="px-4 py-2.5 font-semibold">Test</th>
                    <th className="px-4 py-2.5 font-semibold">Mode</th>
                    <th className="px-4 py-2.5 font-semibold">Score</th>
                    <th className="px-4 py-2.5 font-semibold">Accuracy</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {attempts.slice(0, 8).map((a) => (
                    <tr key={a.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3">
                        <span className="font-medium text-slate-900 block truncate max-w-[210px]">
                          {a.testTitle}
                        </span>
                        <span className="text-[11px] text-slate-500">{a.examName}</span>
                      </td>
                      <td className="px-4 py-3 text-slate-600 capitalize">{a.mode}</td>
                      <td className="px-4 py-3 font-mono font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                        {a.score} / {a.maxScore}
                      </td>
                      <td className="px-4 py-3 font-mono text-slate-700 tabular-nums">
                        {a.accuracyPct}%
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
