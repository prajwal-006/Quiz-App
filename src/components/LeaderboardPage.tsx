import { useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import { Award, Crown, Flame, Medal, Play, Trophy } from 'lucide-react';
import type { PublicBenchmarkScore } from '../lib/platformService';
import type { MockTest } from '../types/platform';

interface LeaderboardPageProps {
  user: User | null;
  tests: MockTest[];
  scores: PublicBenchmarkScore[];
  onBrowseExams: () => void;
  onStartTest: (test: MockTest) => void;
}

interface RankedLearner {
  userId: string;
  handle: string;
  attemptsCount: number;
  totalScore: number;
  totalMaxScore: number;
  avgPct: number;
  bestPct: number;
  isCurrentUser: boolean;
}

function anonymizeUserHandle(uid: string): string {
  const code = uid.replace(/[^a-zA-Z0-9]/g, '').slice(-4).toUpperCase() || '0000';
  return `Aspirant #${code}`;
}

export function LeaderboardPage({
  user,
  tests,
  scores,
  onBrowseExams,
  onStartTest,
}: LeaderboardPageProps) {
  const [selectedTestId, setSelectedTestId] = useState<string>('all');

  const publishedTests = useMemo(
    () => tests.filter((t) => t.isPublished),
    [tests]
  );

  const rankedList = useMemo<RankedLearner[]>(() => {
    const filtered =
      selectedTestId === 'all'
        ? scores
        : scores.filter((s) => s.testId === selectedTestId);

    const byUser = new Map<
      string,
      { attempts: number; totalScore: number; totalMax: number; bestPct: number }
    >();

    for (const row of filtered) {
      if (!row.userId || row.maxScore <= 0) continue;
      const pct = Math.max(0, Math.min(100, (row.score / row.maxScore) * 100));
      const existing = byUser.get(row.userId) ?? {
        attempts: 0,
        totalScore: 0,
        totalMax: 0,
        bestPct: 0,
      };
      existing.attempts += 1;
      existing.totalScore += row.score;
      existing.totalMax += row.maxScore;
      existing.bestPct = Math.max(existing.bestPct, pct);
      byUser.set(row.userId, existing);
    }

    const list: RankedLearner[] = Array.from(byUser.entries()).map(([uid, agg]) => ({
      userId: uid,
      handle:
        user && user.uid === uid
          ? `${user.displayName?.split(' ')[0] || 'You'} (You)`
          : anonymizeUserHandle(uid),
      attemptsCount: agg.attempts,
      totalScore: Math.round(agg.totalScore * 100) / 100,
      totalMaxScore: Math.round(agg.totalMax * 100) / 100,
      avgPct:
        agg.totalMax > 0
          ? Math.max(0, Math.round((agg.totalScore / agg.totalMax) * 1000) / 10)
          : 0,
      bestPct: Math.round(agg.bestPct * 10) / 10,
      isCurrentUser: Boolean(user && user.uid === uid),
    }));

    return list.sort((a, b) => {
      if (b.avgPct !== a.avgPct) return b.avgPct - a.avgPct;
      if (b.attemptsCount !== a.attemptsCount) return b.attemptsCount - a.attemptsCount;
      return b.totalScore - a.totalScore;
    });
  }, [scores, selectedTestId, user]);

  const myIndex = rankedList.findIndex((r) => r.isCurrentUser);
  const myEntry = myIndex >= 0 ? rankedList[myIndex] : null;
  const topThree = rankedList.slice(0, 3);
  const selectedTestObj = publishedTests.find((t) => t.id === selectedTestId);

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-8">
      {/* Header & Filter */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1D4ED8] mb-1">
            <Trophy className="w-4 h-4" />
            All-India Live Standings
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900">
            ScoreVault Leaderboard
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Compare your accuracy and mock scores against verified test attempts across the platform.
          </p>
        </div>

        <div className="w-full sm:w-64">
          <label className="block text-[11px] font-semibold text-slate-500 mb-1">
            Filter by Mock Test
          </label>
          <select
            value={selectedTestId}
            onChange={(e) => setSelectedTestId(e.target.value)}
            className="w-full px-3 py-2 text-xs font-semibold bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#1D4ED8]"
          >
            <option value="all">All Mock Tests Combined</option>
            {publishedTests.map((t) => (
              <option key={t.id} value={t.id}>
                {t.title}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Personal Rank Banner */}
      {myEntry ? (
        <div className="bg-[#0F172A] text-white rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-xl bg-[#1D4ED8] flex items-center justify-center font-mono text-xl font-bold">
              #{myIndex + 1}
            </div>
            <div>
              <p className="text-xs text-blue-300 font-semibold">Your Current Standing</p>
              <p className="text-base font-bold">
                {myEntry.avgPct}% Avg Score · {myEntry.attemptsCount}{' '}
                {myEntry.attemptsCount === 1 ? 'Test' : 'Tests'} Completed
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => (selectedTestObj ? onStartTest(selectedTestObj) : onBrowseExams())}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#0F172A] bg-white hover:bg-blue-50 rounded-lg cursor-pointer"
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            Attempt Mock to Climb
          </button>
        </div>
      ) : (
        <div className="bg-blue-50/70 border border-blue-200 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Flame className="w-5 h-5 text-[#1D4ED8] shrink-0" />
            <p className="text-xs sm:text-sm text-slate-700">
              Complete any mock test while signed in to appear on the live All-India Leaderboard!
            </p>
          </div>
          <button
            type="button"
            onClick={() => (selectedTestObj ? onStartTest(selectedTestObj) : onBrowseExams())}
            className="px-4 py-2 text-xs font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg cursor-pointer"
          >
            Start a Mock Test
          </button>
        </div>
      )}

      {/* Top 3 Podium */}
      {topThree.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {topThree.map((entry, idx) => {
            const rank = idx + 1;
            const ringStyle =
              rank === 1
                ? 'border-amber-300 bg-amber-50/40'
                : rank === 2
                ? 'border-slate-300 bg-slate-50/60'
                : 'border-orange-200 bg-orange-50/30';
            const Icon = rank === 1 ? Crown : rank === 2 ? Medal : Award;
            const iconColor =
              rank === 1
                ? 'text-amber-500'
                : rank === 2
                ? 'text-slate-500'
                : 'text-orange-500';

            return (
              <div
                key={entry.userId}
                className={`border rounded-xl p-5 space-y-3 ${ringStyle} ${
                  entry.isCurrentUser ? 'ring-2 ring-[#1D4ED8]' : ''
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-700">
                    <Icon className={`w-4 h-4 ${iconColor}`} />
                    Rank #{rank}
                  </span>
                  <span className="font-mono text-xs text-slate-500">
                    {entry.attemptsCount} {entry.attemptsCount === 1 ? 'mock' : 'mocks'}
                  </span>
                </div>
                <p className="text-base font-bold text-slate-900 truncate">{entry.handle}</p>
                <div className="flex items-baseline justify-between pt-1 border-t border-slate-200/60">
                  <span className="text-xs text-slate-500">Avg Score</span>
                  <span className="font-mono text-xl font-bold text-[#1D4ED8] tabular-nums">
                    {entry.avgPct}%
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Full Rankings Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
          <h2 className="text-sm font-bold text-slate-900">
            All Ranked Aspirants ({rankedList.length})
          </h2>
          <span className="text-xs text-slate-500">Ranked by average score %</span>
        </div>

        {rankedList.length === 0 ? (
          <div className="p-10 text-center space-y-3">
            <Trophy className="w-8 h-8 text-slate-300 mx-auto" />
            <p className="text-sm font-semibold text-slate-700">
              No scores recorded for this filter yet
            </p>
            <p className="text-xs text-slate-500">
              Be the first to finish a mock test and claim the #1 spot on the leaderboard!
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-[11px] uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-5 py-3 font-semibold">Rank</th>
                  <th className="px-5 py-3 font-semibold">Learner</th>
                  <th className="px-5 py-3 font-semibold text-right">Mocks</th>
                  <th className="px-5 py-3 font-semibold text-right">Best %</th>
                  <th className="px-5 py-3 font-semibold text-right">Avg Score %</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rankedList.slice(0, 50).map((row, idx) => (
                  <tr
                    key={row.userId}
                    className={row.isCurrentUser ? 'bg-blue-50/70 font-semibold' : 'hover:bg-slate-50'}
                  >
                    <td className="px-5 py-3 font-mono font-bold text-slate-700">#{idx + 1}</td>
                    <td className="px-5 py-3 text-slate-900">
                      {row.handle}
                    </td>
                    <td className="px-5 py-3 text-right font-mono text-slate-600">
                      {row.attemptsCount}
                    </td>
                    <td className="px-5 py-3 text-right font-mono text-slate-700">
                      {row.bestPct}%
                    </td>
                    <td className="px-5 py-3 text-right font-mono font-bold text-[#1D4ED8]">
                      {row.avgPct}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
