import { useEffect, useState } from 'react';
import { ArrowLeft, Award, Clock, Loader2, Play, Swords, Target } from 'lucide-react';
import { fetchDuelAttempt } from '../lib/platformService';
import type { TestAttempt } from '../types/platform';

interface DuelChallengePageProps {
  attemptId: string;
  onAcceptChallenge: (attempt: TestAttempt) => void;
  onBackHome: () => void;
}

export default function DuelChallengePage({
  attemptId,
  onAcceptChallenge,
  onBackHome,
}: DuelChallengePageProps) {
  const [attempt, setAttempt] = useState<TestAttempt | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    void fetchDuelAttempt(attemptId).then((res) => {
      if (!active) return;
      setAttempt(res);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [attemptId]);

  if (loading) {
    return (
      <div className="max-w-xl mx-auto px-4 py-20 text-center">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 inline-flex items-center gap-3 text-sm font-semibold text-[#0F172A] dark:text-white">
          <Loader2 className="w-5 h-5 animate-spin text-[#EAB308]" />
          Loading UPSC Duel Challenge...
        </div>
      </div>
    );
  }

  if (!attempt) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center space-y-4">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 space-y-4">
          <Swords className="w-9 h-9 text-amber-600 mx-auto" />
          <h1 className="font-display text-2xl font-extrabold text-[#0F172A] dark:text-white">
            Duel Challenge Not Found
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            This challenge link may have expired or is unavailable. Explore UPSC tests to create a
            new Duel link!
          </p>
          <button
            type="button"
            onClick={onBackHome}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#FACC15] hover:bg-[#EAB308] text-[#0F172A] text-sm font-extrabold cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            Explore Exams
          </button>
        </div>
      </div>
    );
  }

  const mins = Math.max(1, Math.round(attempt.durationSeconds / 60));

  return (
    <div className="max-w-2xl mx-auto px-4 sm:px-6 py-12 space-y-6">
      <button
        type="button"
        onClick={onBackHome}
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-400 hover:text-[#0F172A] dark:hover:text-white cursor-pointer"
      >
        <ArrowLeft className="w-3.5 h-3.5" />
        Back to ScoreVault
      </button>

      <section className="rounded-3xl border-2 border-[#0F172A] dark:border-[#FACC15]/50 bg-[#0F172A] text-white p-7 sm:p-9 space-y-6 shadow-xl">
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-1.5">
            <p className="text-xs font-bold uppercase tracking-wider text-[#FACC15] flex items-center gap-1.5">
              <Swords className="w-4 h-4" />
              ScoreVault Head-to-Head UPSC Duel
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold leading-tight">
              {attempt.challengerName || 'An Aspirant'} Challenged You!
            </h1>
            <p className="text-sm text-slate-300">
              {attempt.examName} · <strong>{attempt.testTitle}</strong>
            </p>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-3 text-center">
          <div className="rounded-xl bg-white/5 border border-white/10 p-4">
            <Award className="w-4 h-4 text-[#FACC15] mx-auto mb-1" />
            <p className="text-[11px] text-slate-400">Target Score</p>
            <p className="font-mono text-xl font-extrabold text-[#FACC15] tabular-nums mt-0.5">
              {attempt.score}/{attempt.maxScore}
            </p>
          </div>
          <div className="rounded-xl bg-white/5 border border-white/10 p-4">
            <Target className="w-4 h-4 text-emerald-400 mx-auto mb-1" />
            <p className="text-[11px] text-slate-400">Accuracy</p>
            <p className="font-mono text-xl font-extrabold tabular-nums mt-0.5">
              {attempt.accuracyPct}%
            </p>
          </div>
          <div className="rounded-xl bg-white/5 border border-white/10 p-4">
            <Clock className="w-4 h-4 text-slate-300 mx-auto mb-1" />
            <p className="text-[11px] text-slate-400">Time Taken</p>
            <p className="font-mono text-xl font-extrabold tabular-nums mt-0.5">{mins}m</p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => onAcceptChallenge(attempt)}
          className="w-full inline-flex items-center justify-center gap-2 py-3.5 px-6 rounded-xl bg-[#FACC15] hover:bg-[#EAB308] text-[#0F172A] text-sm font-extrabold transition-colors cursor-pointer shadow-md"
        >
          <Play className="w-4 h-4 fill-current" />
          Accept Duel &amp; Attempt This Paper
        </button>
      </section>
    </div>
  );
}
