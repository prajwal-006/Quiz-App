import { AlertOctagon, CheckCircle2, Clock, Flame, Layers } from 'lucide-react';
import type { GradedResult } from '../../types/platform';

interface AutopsyTimeTrapsTabProps {
  result: GradedResult;
}

export default function AutopsyTimeTrapsTab({ result }: AutopsyTimeTrapsTabProps) {
  // Primary UPSC Time-Sink Traps: > 90s spent AND ended up incorrect
  const primaryTimeSinks =
    result.timeSinkTraps ??
    result.solutions
      .map((s, idx) => ({
        questionNumber: idx + 1,
        questionId: s.id,
        topic: s.topic,
        timeSpentSeconds: s.timeSpentSeconds,
        outcome: s.outcome,
        marksLost: Number(result.negativeMarks.toFixed(2)),
      }))
      .filter((item) => item.outcome === 'incorrect' && item.timeSpentSeconds > 90)
      .sort((a, b) => b.timeSpentSeconds - a.timeSpentSeconds);

  const secondaryTraps = result.timeTraps.filter(
    (t) => !primaryTimeSinks.some((p) => p.questionId === t.questionId)
  );

  const totalSinkSeconds = primaryTimeSinks.reduce((acc, item) => acc + item.timeSpentSeconds, 0);
  const sortedTopics = [...result.topicPerformance].sort((a, b) => a.accuracyPct - b.accuracyPct);

  return (
    <div className="space-y-6">
      {/* Time-Sink & Examiner Trap Detector (> 90s & Incorrect) */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <p className="text-xs font-bold uppercase tracking-wider text-red-600 dark:text-red-400 flex items-center gap-1.5">
              <AlertOctagon className="w-4 h-4" />
              Time-Sink &amp; Examiner Trap Detector
            </p>
            <h2 className="font-display text-xl font-extrabold text-[#0F172A] dark:text-white">
              Questions Over 90 Seconds That Ended Wrong
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              In UPSC Prelims, lingering beyond 90 seconds on an ambiguous statement question drains
              time AND triggers negative marks.
            </p>
          </div>

          <div className="flex items-center gap-2 font-mono text-xs tabular-nums">
            <span className="px-3 py-1.5 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800/60 text-red-700 dark:text-red-300 font-bold">
              {primaryTimeSinks.length} Traps · {Math.round(totalSinkSeconds / 60 * 10) / 10}m lost
            </span>
          </div>
        </div>

        {primaryTimeSinks.length === 0 ? (
          <div className="rounded-xl border border-emerald-200 dark:border-emerald-800/60 bg-emerald-50/60 dark:bg-emerald-950/20 p-5 flex items-center gap-3 text-sm text-emerald-800 dark:text-emerald-300">
            <CheckCircle2 className="w-5 h-5 shrink-0" />
            <span>
              Zero severe time-sink traps (&gt;90s &amp; wrong) detected in this sitting. Excellent
              exam-hall clock discipline!
            </span>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {primaryTimeSinks.map((trap) => (
              <div
                key={trap.questionId}
                className="rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50/40 dark:bg-red-950/20 p-4 flex items-center justify-between gap-3"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded bg-red-600 text-white font-mono text-[11px] font-bold">
                      Q{trap.questionNumber}
                    </span>
                    <span className="text-xs font-bold text-[#0F172A] dark:text-white truncate">
                      {trap.topic}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    Spent <strong className="font-mono text-red-700 dark:text-red-300">{trap.timeSpentSeconds}s</strong> and lost{' '}
                    <strong className="font-mono text-red-700 dark:text-red-300">
                      -{trap.marksLost ?? result.negativeMarks}
                    </strong>{' '}
                    marks
                  </p>
                </div>
                <Clock className="w-5 h-5 text-red-500 shrink-0" />
              </div>
            ))}
          </div>
        )}

        {/* Secondary Pacing Alerts (35s - 90s wrong/skipped) */}
        {secondaryTraps.length > 0 && (
          <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
            <p className="text-xs font-bold text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
              <Flame className="w-3.5 h-3.5 text-amber-600 dark:text-[#FACC15]" />
              Secondary Time Friction (35s–90s Unrewarded)
            </p>
            <div className="flex flex-wrap gap-2">
              {secondaryTraps.slice(0, 8).map((t) => (
                <span
                  key={t.questionId}
                  className="px-2.5 py-1 rounded-lg border border-amber-200 dark:border-amber-800/60 bg-[#FEFCE8] dark:bg-amber-950/30 text-[11px] font-mono text-slate-800 dark:text-amber-200"
                >
                  Q{t.questionNumber} · {t.topic} ({t.timeSpentSeconds}s)
                </span>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Subject-Wise Accuracy Bars */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
        <div className="flex items-center gap-2">
          <Layers className="w-4 h-4 text-[#EAB308]" />
          <h3 className="text-base font-bold text-[#0F172A] dark:text-white">
            Subject-Wise Accuracy Breakdown
          </h3>
        </div>

        <div className="space-y-3.5">
          {sortedTopics.map((topic) => {
            const barColor =
              topic.accuracyPct >= 75
                ? 'bg-emerald-500'
                : topic.accuracyPct >= 50
                ? 'bg-[#EAB308]'
                : 'bg-red-500';
            return (
              <div key={topic.topic} className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-[#0F172A] dark:text-white">{topic.topic}</span>
                  <span className="font-mono tabular-nums text-slate-600 dark:text-slate-400">
                    <strong className="text-[#0F172A] dark:text-white">{topic.accuracyPct}%</strong>{' '}
                    ({topic.correct}✓ / {topic.incorrect}✗ / {topic.skipped} skip)
                  </span>
                </div>
                <div className="h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all ${barColor}`}
                    style={{ width: `${Math.max(3, Math.min(100, topic.accuracyPct))}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
