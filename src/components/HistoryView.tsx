import type { User } from 'firebase/auth';
import { ArrowRight, RotateCcw } from 'lucide-react';
import type { Quiz, QuizAttempt } from '../types/quiz';

interface HistoryViewProps {
  user: User | null;
  attempts: QuizAttempt[];
  quizzes: Quiz[];
  onSignIn: () => void;
  onStartQuiz: (quiz: Quiz) => void;
  onBrowseCatalog: () => void;
}

function formatDuration(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}m ${String(s).padStart(2, '0')}s`;
}

export function HistoryView({
  user,
  attempts,
  quizzes,
  onSignIn,
  onStartQuiz,
  onBrowseCatalog,
}: HistoryViewProps) {
  if (!user) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-14">
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-4">
          <h1 className="text-2xl font-bold text-slate-900">Sign in to view your quiz history</h1>
          <p className="text-sm text-slate-600 max-w-md mx-auto">
            Every completed quiz score, accuracy percentage, and completion time is automatically
            saved to your Google account.
          </p>
          <button
            type="button"
            onClick={onSignIn}
            className="px-5 py-2.5 text-sm font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg transition-colors cursor-pointer"
          >
            Sign in with Google
          </button>
        </div>
      </div>
    );
  }

  const totalAttempts = attempts.length;
  const avgAccuracy =
    totalAttempts > 0
      ? Math.round(
          attempts.reduce((acc, a) => acc + (a.score / Math.max(1, a.totalQuestions)) * 100, 0) /
            totalAttempts
        )
      : 0;
  const bestAccuracy =
    totalAttempts > 0
      ? Math.max(
          ...attempts.map((a) => Math.round((a.score / Math.max(1, a.totalQuestions)) * 100))
        )
      : 0;

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-10 space-y-8">
      <div>
        <h1 className="text-3xl font-bold text-slate-900">Attempt History</h1>
        <p className="text-sm text-slate-600 mt-1">
          Track your accuracy and revisit completed assessments over time.
        </p>
      </div>

      {/* KPI Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-3 bg-white border border-slate-200 rounded-xl divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
        <div className="p-5">
          <p className="text-xs text-slate-500">Quizzes Completed</p>
          <p className="mt-1.5 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {totalAttempts}
          </p>
        </div>
        <div className="p-5">
          <p className="text-xs text-slate-500">Average Accuracy</p>
          <p className="mt-1.5 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {totalAttempts > 0 ? `${avgAccuracy}%` : '—'}
          </p>
        </div>
        <div className="p-5">
          <p className="text-xs text-slate-500">Best Score</p>
          <p className="mt-1.5 font-mono text-2xl font-semibold text-[#059669] tabular-nums">
            {totalAttempts > 0 ? `${bestAccuracy}%` : '—'}
          </p>
        </div>
      </section>

      {attempts.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-4">
          <h2 className="text-lg font-bold text-slate-900">No completed quizzes yet</h2>
          <p className="text-sm text-slate-600">
            Finish your first quiz from the catalog to start logging your performance here.
          </p>
          <button
            type="button"
            onClick={onBrowseCatalog}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg transition-colors cursor-pointer"
          >
            Browse Quizzes
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 text-xs text-slate-500 bg-slate-50/70">
              <tr>
                <th className="py-3 px-5 font-medium">Quiz</th>
                <th className="py-3 px-5 font-medium">Score</th>
                <th className="py-3 px-5 font-medium">Accuracy</th>
                <th className="py-3 px-5 font-medium">Duration</th>
                <th className="py-3 px-5 font-medium">Date</th>
                <th className="py-3 px-5 font-medium text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {attempts.map((attempt) => {
                const pct = Math.round(
                  (attempt.score / Math.max(1, attempt.totalQuestions)) * 100
                );
                const matchingQuiz = quizzes.find((q) => q.id === attempt.quizId);

                return (
                  <tr key={attempt.id} className="hover:bg-slate-50/50">
                    <td className="py-3.5 px-5">
                      <p className="font-medium text-slate-900">{attempt.quizTitle}</p>
                      <p className="text-xs text-slate-500">{attempt.category}</p>
                    </td>
                    <td className="py-3.5 px-5 font-mono tabular-nums text-slate-900">
                      {attempt.score} / {attempt.totalQuestions}
                    </td>
                    <td className="py-3.5 px-5 font-mono tabular-nums font-medium text-slate-900">
                      {pct}%
                    </td>
                    <td className="py-3.5 px-5 font-mono tabular-nums text-xs text-slate-600">
                      {formatDuration(attempt.durationSeconds)}
                    </td>
                    <td className="py-3.5 px-5 font-mono tabular-nums text-xs text-slate-600">
                      {attempt.completedAt?.toDate?.().toLocaleDateString('en-IN', {
                        day: 'numeric',
                        month: 'short',
                        year: 'numeric',
                      }) ?? 'Today'}
                    </td>
                    <td className="py-3.5 px-5 text-right">
                      {matchingQuiz && (
                        <button
                          type="button"
                          onClick={() => onStartQuiz(matchingQuiz)}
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
