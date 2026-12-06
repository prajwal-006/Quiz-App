import { useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  Layers,
  RotateCcw,
  Sparkles,
  Ticket,
  Users,
  Wallet,
} from 'lucide-react';
import {
  formatDateShort,
  hasActivePass,
  type Exam,
  type MockTest,
  type PassPurchase,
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
  seeding: boolean;
  onSeedDemoData: () => void;
  onResetToBankHierarchy: () => void;
}

export function AdminOverviewTab({
  users,
  passes,
  exams,
  subjects,
  tests,
  attempts,
  seeding,
  onSeedDemoData,
  onResetToBankHierarchy,
}: AdminOverviewTabProps) {
  const [confirmReset, setConfirmReset] = useState(false);

  const activePassesCount = users.filter((u) => hasActivePass(u)).length;
  const totalRevenue = passes.reduce((sum, p) => sum + (Number(p.amountInr) || 0), 0);
  const publishedTests = tests.filter((t) => t.isPublished).length;
  const freeTests = tests.filter((t) => t.isFreeSample).length;

  const kpis = [
    { label: 'Total Users', value: String(users.length), sub: 'Google accounts', icon: Users },
    {
      label: 'Active Paid Passes',
      value: String(activePassesCount),
      sub: `${passes.length} total transactions`,
      icon: Ticket,
    },
    {
      label: 'Total Revenue',
      value: `₹${totalRevenue.toLocaleString('en-IN')}`,
      sub: 'Razorpay & demo receipts',
      icon: Wallet,
    },
    {
      label: 'Exam Nodes',
      value: String(exams.length),
      sub: `${exams.filter((e) => e.isActive).length} active in hierarchy`,
      icon: Layers,
    },
    {
      label: 'Subjects',
      value: String(subjects.length),
      sub: 'Across all exams',
      icon: BookOpen,
    },
    {
      label: 'Mock Tests',
      value: String(tests.length),
      sub: `${publishedTests} published · ${freeTests} free`,
      icon: CheckCircle2,
    },
    {
      label: 'Test Attempts',
      value: String(attempts.length),
      sub: 'Completed submissions',
      icon: Sparkles,
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Platform Overview</h2>
          <p className="text-sm text-slate-600 mt-0.5">
            Live Firestore telemetry across learners, passes, exam hierarchy, and test completions.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={seeding}
            onClick={onSeedDemoData}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-slate-800 bg-white hover:bg-slate-50 border border-slate-200 rounded-lg transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap"
          >
            <Sparkles className="w-3.5 h-3.5 text-[#1D4ED8]" />
            {seeding ? 'Working...' : 'Ensure Default Seed'}
          </button>

          {confirmReset ? (
            <div className="inline-flex items-center gap-2 px-3 py-1.5 bg-red-50 border border-red-200 rounded-lg text-xs">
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
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-lg transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5 text-slate-500" />
              Reset to Bank → SBI → Clerk
            </button>
          )}
        </div>
      </div>

      {/* 7 KPI Summary Cards */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-4">
        {kpis.map((item) => {
          const Icon = item.icon;
          return (
            <div
              key={item.label}
              className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between"
            >
              <div className="flex items-center justify-between gap-2 text-slate-500">
                <span className="text-xs font-medium">{item.label}</span>
                <Icon className="w-4 h-4 text-slate-400 shrink-0" />
              </div>
              <p className="mt-3 font-mono text-2xl font-bold text-slate-900 tabular-nums">
                {item.value}
              </p>
              <p className="mt-1 text-xs text-slate-500">{item.sub}</p>
            </div>
          );
        })}
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        {/* Recent Pass Purchases */}
        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900">Recent Pass Activations</h3>
            <span className="text-xs font-mono text-slate-500 tabular-nums">
              {passes.length} total
            </span>
          </div>

          {passes.length === 0 ? (
            <p className="p-6 text-sm text-slate-500">No pass purchases or grants recorded yet.</p>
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

        {/* Recent Test Submissions */}
        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900">Recent Test Submissions</h3>
            <span className="text-xs font-mono text-slate-500 tabular-nums">
              {attempts.length} total
            </span>
          </div>

          {attempts.length === 0 ? (
            <p className="p-6 text-sm text-slate-500">No completed test attempts recorded yet.</p>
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
