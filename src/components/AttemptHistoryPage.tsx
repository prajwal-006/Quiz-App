import type { User } from 'firebase/auth';
import { ArrowRight, RotateCcw } from 'lucide-react';
import { formatDateShort, type MockTest, type TestAttempt } from '../types/platform';

interface AttemptHistoryPageProps {
  user: User | null;
  attempts: TestAttempt[];
  tests: MockTest[];
  onSignIn: () => void;
  onStartTest: (test: MockTest) => void;
  onBrowseExams: () => void;
}

function formatDuration(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}m ${String(s).padStart(2, '0')}s`;
}

export function AttemptHistoryPage({
  user,
  attempts,
  tests,
  onSignIn,
  onStartTest,
  onBrowseExams,
}: AttemptHistoryPageProps) {
  if (!user) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-14">
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-4">
          <h1 className="text-2xl font-bold text-slate-900">Sign in to track your progress</h1>
          <p className="text-sm text-slate-600 max-w-md mx-auto">
            Every mock test score, accuracy rate, percentile, and time log is stored automatically
            in your Google account.
          </p>
          <button
            type="button"
            onClick={onSignIn}
            className="px-5 py-2.5 text-sm font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg cursor-pointer"
          >
            Sign in with Google
          </button>
        </div>
      </div>
    );
  }

  const total = attempts.length;
  const avgAcc =
    total > 0
      ? Number((attempts.reduce((sum, a) => sum + a.accuracyPct, 0) / total).toFixed(1))
      : 0;
  const bestPercentile =
    total > 0 ? Number(Math.max(...attempts.map((a) => a.percentile)).toFixed(1)) : 0;

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10 space-y-8">
      <div>
        <h1 className="text-3xl font-bold text-slate-900">Test Attempt History</h1>
        <p className="text-sm text-slate-600 mt-1">
          Review scores, accuracy trends, and percentiles across all attempted mock tests.
        </p>
      </div>

      <section className="grid grid-cols-1 sm:grid-cols-3 bg-white border border-slate-200 rounded-xl divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
        <div className="p-5">
          <p className="text-xs text-slate-500">Tests Completed</p>
          <p className="mt-1.5 font-mono text-2xl font-bold text-slate-900 tabular-nums">{total}</p>
        </div>
        <div className="p-5">
          <p className="text-xs text-slate-500">Average Accuracy</p>
          <p className="mt-1.5 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {total > 0 ? `${avgAcc}%` : '—'}
          </p>
        </div>
        <div className="p-5">
          <p className="text-xs text-slate-500">Peak Percentile</p>
          <p className="mt-1.5 font-mono text-2xl font-bold text-[#059669] tabular-nums">
            {total > 0 ? `${bestPercentile}%ile` : '—'}
          </p>
        </div>
      </section>

      {attempts.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-4">
          <h2 className="text-lg font-bold text-slate-900">No test attempts logged yet</h2>
          <p className="text-sm text-slate-600">
            Complete a Free Sample or Full-Length mock test to see your performance history here.
          </p>
          <button
            type="button"
            onClick={onBrowseExams}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg cursor-pointer"
          >
            Browse Exams
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 text-xs text-slate-500 bg-slate-50/70">
              <tr>
                <th className="py-3 px-5 font-medium">Test & Exam</th>
                <th className="py-3 px-5 font-medium">Mode</th>
                <th className="py-3 px-5 font-medium">Score</th>
                <th className="py-3 px-5 font-medium">Accuracy</th>
                <th className="py-3 px-5 font-medium">Percentile</th>
                <th className="py-3 px-5 font-medium">Time</th>
                <th className="py-3 px-5 font-medium">Date</th>
                <th className="py-3 px-5 font-medium text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {attempts.map((a) => {
                const matchingTest = tests.find((t) => t.id === a.testId);
                return (
                  <tr key={a.id} className="hover:bg-slate-50/50">
                    <td className="py-3.5 px-5">
                      <p className="font-semibold text-slate-900">{a.testTitle}</p>
                      <p className="text-xs text-slate-500">{a.examName}</p>
                    </td>
                    <td className="py-3.5 px-5 text-xs text-slate-600 capitalize">{a.mode}</td>
                    <td className="py-3.5 px-5 font-mono tabular-nums font-medium text-slate-900">
                      {a.score} / {a.maxScore}
                    </td>
                    <td className="py-3.5 px-5 font-mono tabular-nums text-slate-700">
                      {a.accuracyPct}%
                    </td>
                    <td className="py-3.5 px-5 font-mono tabular-nums font-semibold text-[#1D4ED8]">
                      {a.percentile}%ile
                    </td>
                    <td className="py-3.5 px-5 font-mono tabular-nums text-xs text-slate-600">
                      {formatDuration(a.durationSeconds)}
                    </td>
                    <td className="py-3.5 px-5 font-mono tabular-nums text-xs text-slate-600">
                      {formatDateShort(a.completedAt)}
                    </td>
                    <td className="py-3.5 px-5 text-right">
                      {matchingTest && (
                        <button
                          type="button"
                          onClick={() => onStartTest(matchingTest)}
                          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1D4ED8] hover:text-[#1E40AF] cursor-pointer whitespace-nowrap"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          Retake
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
