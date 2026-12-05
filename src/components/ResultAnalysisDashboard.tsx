import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  MinusCircle,
  RotateCcw,
  Trophy,
  XCircle,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { GradedResult, MockTest } from '../types/platform';

interface ResultAnalysisDashboardProps {
  test: MockTest;
  examName: string;
  result: GradedResult;
  isGuest: boolean;
  onRetake: () => void;
  onBackToExam: () => void;
  onSignInToSave: () => void;
}

const OPTION_LETTERS = ['A', 'B', 'C', 'D'] as const;

function formatDuration(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}m ${String(s).padStart(2, '0')}s`;
}

export function ResultAnalysisDashboard({
  test,
  examName,
  result,
  isGuest,
  onRetake,
  onBackToExam,
  onSignInToSave,
}: ResultAnalysisDashboardProps) {
  const [solutionFilter, setSolutionFilter] = useState<'all' | 'incorrect' | 'skipped' | 'correct'>(
    'all'
  );

  const comparisonData = useMemo(
    () => [
      { label: 'Your Score', score: Math.max(0, result.score), fill: '#1D4ED8' },
      { label: 'Average Score', score: result.averageScore, fill: '#64748B' },
      { label: 'Topper Score', score: result.topperScore, fill: '#059669' },
    ],
    [result]
  );

  const topicChartData = useMemo(
    () =>
      result.topicPerformance.map((t) => ({
        topic: t.topic,
        accuracy: t.accuracyPct,
        detail: `${t.correct}/${t.total} correct`,
        fill: t.accuracyPct < 50 ? '#DC2626' : t.accuracyPct < 75 ? '#1D4ED8' : '#059669',
      })),
    [result.topicPerformance]
  );

  const filteredSolutions = useMemo(() => {
    if (solutionFilter === 'all') return result.solutions;
    return result.solutions.filter((s) => s.outcome === solutionFilter);
  }, [result.solutions, solutionFilter]);

  const negativeDeducted = Number((result.incorrectCount * result.negativeMarks).toFixed(2));

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-8">
      {/* Top Action & Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <button
            type="button"
            onClick={onBackToExam}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900 mb-2 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to {examName}
          </button>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900">{test.title}</h1>
          <p className="text-sm text-slate-600 mt-1">
            Performance Analysis · +{result.positiveMarks} correct /{' '}
            {result.negativeMarks > 0 ? `-${result.negativeMarks}` : '0'} wrong
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {isGuest && (
            <button
              type="button"
              onClick={onSignInToSave}
              className="px-4 py-2 text-xs sm:text-sm font-medium text-[#1D4ED8] bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg cursor-pointer"
            >
              Sign in to Save History
            </button>
          )}
          <button
            type="button"
            onClick={onRetake}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            Retake Test
          </button>
        </div>
      </div>

      {/* Top KPI Summary Cards */}
      <section className="grid grid-cols-2 lg:grid-cols-5 bg-white border border-slate-200 rounded-xl divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
        <div className="p-5">
          <p className="text-xs text-slate-500">Final Score</p>
          <p className="mt-1.5 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {result.score}{' '}
            <span className="text-sm font-normal text-slate-400">/ {result.maxScore}</span>
          </p>
          {negativeDeducted > 0 && (
            <p className="text-[11px] font-mono text-[#DC2626] tabular-nums mt-1">
              -{negativeDeducted} negative marks
            </p>
          )}
        </div>

        <div className="p-5">
          <p className="text-xs text-slate-500">Rank & Percentile</p>
          <p className="mt-1.5 font-mono text-2xl font-bold text-[#1D4ED8] tabular-nums">
            {result.percentile}%ile
          </p>
          <p className="text-[11px] font-mono text-slate-500 tabular-nums mt-1">
            Rank #{result.rank} of {result.totalCandidates}
          </p>
        </div>

        <div className="p-5">
          <p className="text-xs text-slate-500">Accuracy</p>
          <p className="mt-1.5 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {result.accuracyPct}%
          </p>
          <p className="text-[11px] text-slate-500 mt-1">Of attempted questions</p>
        </div>

        <div className="p-5">
          <p className="text-xs text-slate-500">Response Split</p>
          <div className="mt-2 flex items-center gap-3 font-mono text-sm font-semibold tabular-nums">
            <span className="text-[#059669]" title="Correct">
              {result.correctCount}C
            </span>
            <span className="text-[#DC2626]" title="Incorrect">
              {result.incorrectCount}W
            </span>
            <span className="text-slate-500" title="Skipped">
              {result.skippedCount}S
            </span>
          </div>
          <p className="text-[11px] text-slate-500 mt-1">Correct · Wrong · Skipped</p>
        </div>

        <div className="p-5 col-span-2 lg:col-span-1">
          <p className="text-xs text-slate-500">Time Taken</p>
          <p className="mt-1.5 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {formatDuration(result.durationSeconds)}
          </p>
          <p className="text-[11px] text-slate-500 mt-1">
            Limit: {test.durationMinutes} min
          </p>
        </div>
      </section>

      {/* Recharts Visual Comparison + Topic Performance Grid */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Score Comparison Bar Chart */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="text-lg font-bold text-slate-900">Score Comparison</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {result.usesLiveBenchmarks
                  ? 'Computed from live learner attempts on this test'
                  : 'Benchmarked against target exam average & topper scores'}
              </p>
            </div>
            <Trophy className="w-4 h-4 text-[#059669] shrink-0 mt-1" />
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={comparisonData} margin={{ top: 12, right: 16, left: -12, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fill: '#475569', fontSize: 12 }}
                  axisLine={{ stroke: '#CBD5E1' }}
                  tickLine={false}
                />
                <YAxis
                  domain={[0, Math.max(result.maxScore, result.topperScore)]}
                  tick={{ fill: '#64748B', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  cursor={{ fill: '#F1F5F9' }}
                  contentStyle={{
                    borderRadius: '8px',
                    border: '1px solid #E2E8F0',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="score" radius={[6, 6, 0, 0]} maxBarSize={56}>
                  {comparisonData.map((entry, idx) => (
                    <Cell key={idx} fill={entry.fill} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Topic Performance Horizontal Bar Chart */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900">Topic-Wise Accuracy</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Accuracy percentage across each topic tag tested in this paper
            </p>
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={topicChartData}
                layout="vertical"
                margin={{ top: 8, right: 24, left: 16, bottom: 8 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" horizontal={false} />
                <XAxis
                  type="number"
                  domain={[0, 100]}
                  unit="%"
                  tick={{ fill: '#64748B', fontSize: 11 }}
                  axisLine={{ stroke: '#CBD5E1' }}
                  tickLine={false}
                />
                <YAxis
                  type="category"
                  dataKey="topic"
                  width={110}
                  tick={{ fill: '#334155', fontSize: 12 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  cursor={{ fill: '#F1F5F9' }}
                  formatter={(value: unknown) => [`${value}%`, 'Accuracy']}
                  contentStyle={{
                    borderRadius: '8px',
                    border: '1px solid #E2E8F0',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="accuracy" radius={[0, 6, 6, 0]} maxBarSize={26}>
                  {topicChartData.map((entry, idx) => (
                    <Cell key={idx} fill={entry.fill} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </section>

      {/* Weak Areas to Revise Diagnosis Card */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="flex items-center gap-2.5">
          {result.weakAreas.length > 0 ? (
            <AlertTriangle className="w-5 h-5 text-[#DC2626] shrink-0" />
          ) : (
            <CheckCircle2 className="w-5 h-5 text-[#059669] shrink-0" />
          )}
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              {result.weakAreas.length > 0
                ? 'Weak Areas to Revise (Below 50% Accuracy)'
                : 'Balanced Performance Across All Topics'}
            </h2>
            <p className="text-xs text-slate-500">
              {result.weakAreas.length > 0
                ? 'Prioritize these topics before your next timed mock test.'
                : 'Every topic tested in this paper scored 50% or above. Focus on speed optimization.'}
            </p>
          </div>
        </div>

        {result.weakAreas.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
            {result.weakAreas.map((weak) => (
              <div
                key={weak.topic}
                className="p-4 rounded-xl bg-red-50/50 border border-red-200 space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-bold text-slate-900">{weak.topic}</span>
                  <span className="font-mono text-xs font-semibold text-[#DC2626] tabular-nums">
                    {weak.accuracyPct}% ({weak.correct}/{weak.total} correct)
                  </span>
                </div>
                <p className="text-xs text-slate-700 leading-relaxed">{weak.advice}</p>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Detailed Solutions Section */}
      <section className="space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold text-slate-900">Detailed Solutions</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Review every question, compare your response, and study the explanation.
            </p>
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg w-fit">
            {(
              [
                { id: 'all', label: `All (${result.solutions.length})` },
                { id: 'incorrect', label: `Incorrect (${result.incorrectCount})` },
                { id: 'skipped', label: `Skipped (${result.skippedCount})` },
                { id: 'correct', label: `Correct (${result.correctCount})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSolutionFilter(tab.id)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  solutionFilter === tab.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {filteredSolutions.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-sm text-slate-600">
            No questions match the "{solutionFilter}" filter.
          </div>
        ) : (
          <div className="space-y-4">
            {filteredSolutions.map((sol, idx) => (
              <div
                key={sol.id}
                className="bg-white border border-slate-200 rounded-xl p-6 space-y-4"
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="space-y-1">
                    <p className="text-xs text-slate-500">
                      Q{idx + 1} · {sol.topic}
                    </p>
                    <p className="text-sm sm:text-base font-semibold text-slate-900 leading-relaxed">
                      {sol.prompt}
                    </p>
                  </div>

                  <span
                    className={`inline-flex items-center gap-1 text-xs font-semibold shrink-0 ${
                      sol.outcome === 'correct'
                        ? 'text-[#059669]'
                        : sol.outcome === 'incorrect'
                        ? 'text-[#DC2626]'
                        : 'text-slate-500'
                    }`}
                  >
                    {sol.outcome === 'correct' ? (
                      <>
                        <CheckCircle2 className="w-4 h-4" />
                        Correct (+{result.positiveMarks})
                      </>
                    ) : sol.outcome === 'incorrect' ? (
                      <>
                        <XCircle className="w-4 h-4" />
                        Incorrect (-{result.negativeMarks})
                      </>
                    ) : (
                      <>
                        <MinusCircle className="w-4 h-4" />
                        Skipped (0)
                      </>
                    )}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                  {sol.options.map((opt, optIdx) => {
                    const isCorrect = optIdx === sol.correctIndex;
                    const isPicked = optIdx === sol.selectedOption;
                    let cls = 'border-slate-100 bg-slate-50/60 text-slate-700';
                    if (isCorrect) {
                      cls = 'border-emerald-200 bg-emerald-50/70 text-[#059669] font-medium';
                    } else if (isPicked && !isCorrect) {
                      cls = 'border-red-200 bg-red-50/70 text-[#DC2626] font-medium';
                    }
                    return (
                      <div key={optIdx} className={`px-3.5 py-2.5 rounded-lg border flex items-start gap-2 ${cls}`}>
                        <span className="font-mono font-semibold shrink-0">
                          {OPTION_LETTERS[optIdx]}.
                        </span>
                        <span className="flex-1">{opt}</span>
                      </div>
                    );
                  })}
                </div>

                <div className="p-4 rounded-lg bg-slate-50 border border-slate-100 text-xs text-slate-700 leading-relaxed">
                  <strong className="text-slate-900">Explanation:</strong> {sol.explanation}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
