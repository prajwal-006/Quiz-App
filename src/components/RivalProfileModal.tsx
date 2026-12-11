import React, { useMemo, useState } from 'react';
import {
  Award,
  BadgeCheck,
  Check,
  Clock,
  Copy,
  Flame,
  Loader2,
  Play,
  Shield,
  Swords,
  Target,
  TrendingDown,
  TrendingUp,
  Trophy,
  Users,
  X,
  Zap,
} from 'lucide-react';
import {
  getOfficialTierTheme,
  OfficialHandlePill,
  OfficialTierIcon,
  resolveOfficialIdentityFromPublicProfile,
} from './OfficialHandleBadge';
import { createCompetitionChallenge } from '../lib/rivalsService';
import {
  CHALLENGE_FORMATS,
  CHALLENGE_SUBJECTS,
  type ChallengeFormat,
  type ChallengeMode,
  type ChallengeSubject,
  type CompetitionChallenge,
  type CompetitiveTier,
  type MockTest,
  type PublicCompetitiveProfile,
  type UpscTreeNode,
} from '../types/platform';

interface RivalProfileModalProps {
  rival: PublicCompetitiveProfile | null;
  myPublicProfile: PublicCompetitiveProfile | null;
  myUid: string | null;
  myChallenges: CompetitionChallenge[];
  tests: MockTest[];
  upscNodes: UpscTreeNode[];
  onClose: () => void;
  onRequestUsernameSetup: () => void;
  onOpenChallenge: (challenge: CompetitionChallenge) => void;
  onNotify: (message: string, tone?: 'success' | 'error') => void;
}

export function getTierColorClasses(tier: CompetitiveTier): string {
  switch (tier) {
    case 'Scholar':
      return 'text-amber-700 dark:text-[#FACC15] border-amber-300 dark:border-[#FACC15]/50 bg-amber-50 dark:bg-amber-500/15';
    case 'Platinum':
      return 'text-sky-700 dark:text-sky-300 border-sky-200 dark:border-sky-500/40 bg-sky-50 dark:bg-sky-500/10';
    case 'Gold':
      return 'text-yellow-800 dark:text-yellow-300 border-yellow-300 dark:border-yellow-500/40 bg-yellow-50 dark:bg-yellow-500/10';
    case 'Silver':
      return 'text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-600 bg-slate-100 dark:bg-slate-800';
    default:
      return 'text-orange-800 dark:text-orange-300 border-orange-200 dark:border-orange-500/40 bg-orange-50 dark:bg-orange-500/10';
  }
}

export const RivalProfileModal: React.FC<RivalProfileModalProps> = ({
  rival,
  myPublicProfile,
  myUid,
  myChallenges,
  tests,
  upscNodes,
  onClose,
  onRequestUsernameSetup,
  onOpenChallenge,
  onNotify,
}) => {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [format, setFormat] = useState<ChallengeFormat>('blitz_1v1');
  const [subject, setSubject] = useState<ChallengeSubject>('Full GS');
  const [mode, setMode] = useState<ChallengeMode>('async_24h');
  const [allowInviteJoin, setAllowInviteJoin] = useState(false);
  const [creating, setCreating] = useState(false);
  const [createdChallenge, setCreatedChallenge] = useState<CompetitionChallenge | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);

  const headToHead = useMemo(() => {
    if (!rival || !myUid || rival.uid === myUid) return [];
    return myChallenges
      .filter(
        (c) =>
          c.status === 'completed' &&
          c.participantUids.includes(rival.uid) &&
          c.participantUids.includes(myUid)
      )
      .slice(0, 5);
  }, [myChallenges, myUid, rival]);

  const h2hSummary = useMemo(() => {
    let myWins = 0;
    let rivalWins = 0;
    let draws = 0;
    for (const c of headToHead) {
      if (c.winnerUid === myUid) myWins += 1;
      else if (c.winnerUid === rival?.uid) rivalWins += 1;
      else draws += 1;
    }
    return { myWins, rivalWins, draws };
  }, [headToHead, myUid, rival?.uid]);

  if (!rival) return null;

  const officialIdentity = resolveOfficialIdentityFromPublicProfile(rival);
  if (officialIdentity) {
    const theme = getOfficialTierTheme(officialIdentity);
    return (
      <div
        className="fixed inset-0 z-[70] flex items-center justify-center p-3 sm:p-5 bg-slate-950/70 backdrop-blur-xs"
        role="dialog"
        aria-modal="true"
        aria-label={`Official profile of @${rival.usernameLower}`}
        onClick={onClose}
      >
        <div
          className={`w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 shadow-2xl overflow-hidden ${theme.cardBorderClass}`}
          onClick={(e) => e.stopPropagation()}
        >
          {/* Bespoke Official Tier Banner Header */}
          <div className={`p-6 ${theme.cardHeaderClass}`}>
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-4 min-w-0">
                <div
                  className={`w-16 h-16 rounded-2xl flex items-center justify-center shrink-0 ${theme.avatarBoxClass}`}
                >
                  <OfficialTierIcon identity={officialIdentity} className="w-8 h-8" />
                </div>
                <div className="min-w-0 space-y-1.5">
                  <p className="text-[11px] font-bold uppercase tracking-widest opacity-80">
                    Verified Official Account
                  </p>
                  <h2 className="text-xl font-extrabold tracking-tight text-white truncate">
                    {rival.displayName}
                  </h2>
                  <OfficialHandlePill
                    handle={rival.usernameLower}
                    identity={officialIdentity}
                    showRole={false}
                    size="sm"
                  />
                </div>
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label="Close official profile"
                className="p-2 rounded-xl text-white/70 hover:text-white hover:bg-white/10 transition-colors cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Official Role & Governance Verification Body (Zero Scores / Zero Ratings / Zero Duels) */}
          <div className="p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Official Designation
                </p>
                <p className="text-base font-extrabold text-slate-900 dark:text-white mt-0.5">
                  {theme.badgeLabel}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {theme.roleSubtitle}
                </p>
              </div>
              <span
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-bold ${theme.roleBadgeClass}`}
              >
                <BadgeCheck className="w-4 h-4 shrink-0" />
                Official
              </span>
            </div>

            <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
              {theme.authorityLine}
            </p>

            <div className="pt-1 flex justify-end">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-bold text-slate-800 dark:text-slate-100 transition-colors cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const isSelf = myUid === rival.uid;
  const duelsPlayed = rival.stats.duelsPlayed || 0;
  const duelsWon = rival.stats.duelsWon || 0;
  const duelsLost = Math.max(0, duelsPlayed - duelsWon);
  const recentScores = Array.isArray(rival.stats.recentScores) ? rival.stats.recentScores : [];
  const maxTrend = Math.max(10, ...recentScores.map((s) => Math.abs(s)));

  const handleCreateChallenge = async () => {
    if (!myUid) {
      onNotify('Sign in to challenge this rival.', 'error');
      return;
    }
    if (!myPublicProfile) {
      onRequestUsernameSetup();
      return;
    }
    setCreating(true);
    try {
      const challenge = await createCompetitionChallenge({
        challengerProfile: myPublicProfile,
        opponentProfile: rival,
        format,
        subject,
        mode,
        allowInviteJoin,
        tests,
        upscNodes,
      });
      setCreatedChallenge(challenge);
      onNotify(`Challenge sent to @${rival.usernameLower}!`, 'success');
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Unable to create challenge right now.',
        'error'
      );
    } finally {
      setCreating(false);
    }
  };

  const shareUrl = createdChallenge
    ? `${window.location.origin}/challenge/${createdChallenge.id}`
    : '';

  const handleCopyShareLink = async () => {
    if (!shareUrl) return;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedLink(true);
      onNotify('Challenge invite link copied.', 'success');
      window.setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      onNotify('Copy failed — copy the invite code manually.', 'error');
    }
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center p-3 sm:p-5 bg-slate-950/65 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label={`Competitive profile of @${rival.usernameLower}`}
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Competitive Identity Header */}
        <div className="p-5 sm:p-6 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-center gap-4 min-w-0">
              <div className="w-14 h-14 rounded-2xl bg-[#0F172A] dark:bg-[#FACC15] text-[#FACC15] dark:text-[#0F172A] flex items-center justify-center text-lg font-extrabold tracking-tight shrink-0">
                {rival.avatarInitials}
              </div>
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white truncate">
                    {rival.displayName}
                  </h2>
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-bold rounded-md border ${getTierColorClasses(
                      rival.tier
                    )}`}
                  >
                    <Award className="w-3 h-3" />
                    {rival.tier}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-600 dark:text-slate-400">
                  <span className="font-mono font-bold text-[#0F172A] dark:text-[#FACC15]">
                    @{rival.usernameLower}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{rival.targetExam}</span>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1 font-mono font-bold text-slate-900 dark:text-white tabular-nums">
                    <Trophy className="w-3.5 h-3.5 text-[#EAB308]" />
                    {rival.rating} Rating
                  </span>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close rival card"
              className="p-2 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-5 sm:p-6 space-y-6">
          {/* Marks & Performance Grid */}
          <section className="space-y-2.5">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Marks & Performance
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-3">
                <p className="text-[11px] text-slate-500 dark:text-slate-400">Avg Marks</p>
                <p className="mt-1 text-lg font-mono font-bold text-slate-900 dark:text-white tabular-nums">
                  {rival.stats.avgMarks.toFixed(1)}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-3">
                <p className="text-[11px] text-slate-500 dark:text-slate-400">Best Score</p>
                <p className="mt-1 text-lg font-mono font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                  {rival.stats.bestMarks.toFixed(1)}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-3">
                <p className="text-[11px] text-slate-500 dark:text-slate-400">Accuracy</p>
                <p className="mt-1 text-lg font-mono font-bold text-slate-900 dark:text-white tabular-nums">
                  {rival.stats.overallAccuracy.toFixed(1)}%
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-3">
                <p className="text-[11px] text-slate-500 dark:text-slate-400">Total Mocks</p>
                <p className="mt-1 text-lg font-mono font-bold text-slate-900 dark:text-white tabular-nums">
                  {rival.stats.totalMocks}
                </p>
              </div>
              <div className="col-span-2 sm:col-span-1 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-3">
                <p className="text-[11px] text-slate-500 dark:text-slate-400">Duel Record</p>
                <p className="mt-1 text-lg font-mono font-bold text-[#CA8A04] dark:text-[#FACC15] tabular-nums">
                  {duelsWon}W-{duelsLost}L
                </p>
              </div>
            </div>
          </section>

          {/* Subject Strength & Last 5 Test Marks Trend */}
          <section className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
                  Subject Strength Profile
                </span>
                <span className="inline-flex items-center gap-1 text-[11px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                  <Flame className="w-3.5 h-3.5 text-amber-500" />
                  {rival.stats.currentStreak}d streak
                </span>
              </div>

              <div className="space-y-2.5 text-xs">
                <div className="flex items-center justify-between gap-2 p-2.5 rounded-lg bg-emerald-50/80 dark:bg-emerald-950/30 border border-emerald-200/70 dark:border-emerald-800/40">
                  <span className="inline-flex items-center gap-1.5 text-emerald-700 dark:text-emerald-400 font-semibold">
                    <TrendingUp className="w-3.5 h-3.5" />
                    Strongest
                  </span>
                  <span className="font-bold text-slate-900 dark:text-white">
                    {rival.stats.strongSubject || 'Full GS'}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2 p-2.5 rounded-lg bg-rose-50/70 dark:bg-rose-950/25 border border-rose-200/70 dark:border-rose-800/40">
                  <span className="inline-flex items-center gap-1.5 text-rose-700 dark:text-rose-400 font-semibold">
                    <TrendingDown className="w-3.5 h-3.5" />
                    Weakest
                  </span>
                  <span className="font-bold text-slate-900 dark:text-white">
                    {rival.stats.weakSubject || 'CSAT'}
                  </span>
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 flex flex-col justify-between space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
                  Last 5 Test Marks
                </span>
                <span className="text-[11px] font-mono text-slate-400 dark:text-slate-500">
                  Oldest → Latest
                </span>
              </div>

              {recentScores.length === 0 ? (
                <div className="flex-1 flex items-center justify-center py-5 text-xs text-slate-400 dark:text-slate-500">
                  No recent mock scores recorded yet.
                </div>
              ) : (
                <div className="flex items-end justify-between gap-2 h-24 pt-2">
                  {recentScores.map((score, i) => {
                    const heightPct = Math.max(
                      18,
                      Math.min(100, Math.round((Math.max(0, score) / maxTrend) * 100))
                    );
                    const isLatest = i === recentScores.length - 1;
                    return (
                      <div key={i} className="flex-1 flex flex-col items-center gap-1.5 h-full justify-end">
                        <span className="text-[10px] font-mono font-bold text-slate-700 dark:text-slate-300 tabular-nums">
                          {score}
                        </span>
                        <div className="w-full max-w-[34px] bg-slate-100 dark:bg-slate-800 rounded-md h-14 flex items-end overflow-hidden">
                          <div
                            style={{ height: `${heightPct}%` }}
                            className={`w-full rounded-t-md transition-all ${
                              isLatest
                                ? 'bg-[#0F172A] dark:bg-[#FACC15]'
                                : 'bg-slate-400 dark:bg-slate-600'
                            }`}
                          />
                        </div>
                        <span className="text-[10px] font-mono text-slate-400">T{i + 1}</span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </section>

          {/* Head-to-Head History */}
          {!isSelf && (
            <section className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                  <Target className="w-3.5 h-3.5 text-[#CA8A04] dark:text-[#FACC15]" />
                  Head-to-Head History
                </h3>
                {headToHead.length > 0 && (
                  <span className="text-xs font-mono font-bold text-slate-700 dark:text-slate-300 tabular-nums">
                    You {h2hSummary.myWins} · Rival {h2hSummary.rivalWins}
                    {h2hSummary.draws > 0 ? ` · ${h2hSummary.draws}D` : ''}
                  </span>
                )}
              </div>

              {headToHead.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  No completed duels between you and @{rival.usernameLower} yet. Send the first challenge below!
                </p>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {headToHead.map((duel) => {
                    const myRes = myUid ? duel.results[myUid] : undefined;
                    const rivalRes = duel.results[rival.uid];
                    const won = duel.winnerUid === myUid;
                    const drew = duel.winnerUid === 'draw';
                    return (
                      <div
                        key={duel.id}
                        className="py-2 flex items-center justify-between gap-3 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="font-semibold text-slate-900 dark:text-white truncate">
                            {duel.subject} · {CHALLENGE_FORMATS[duel.format]?.label}
                          </p>
                          <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                            You: {myRes ? myRes.netMarks.toFixed(2) : '—'} vs Rival:{' '}
                            {rivalRes ? rivalRes.netMarks.toFixed(2) : '—'}
                          </p>
                        </div>
                        <span
                          className={`font-mono font-bold shrink-0 ${
                            won
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : drew
                              ? 'text-slate-500'
                              : 'text-rose-600 dark:text-rose-400'
                          }`}
                        >
                          {won ? 'WON' : drew ? 'DRAW' : 'LOST'}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          )}

          {/* Challenge Creation Action / Setup Drawer */}
          {!isSelf && (
            <section className="pt-1">
              {!rival.allowChallenges ? (
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 px-4 py-3 flex items-center gap-2.5 text-xs text-slate-500 dark:text-slate-400">
                  <Shield className="w-4 h-4 shrink-0" />
                  <span>@{rival.usernameLower} currently has duel invites turned off.</span>
                </div>
              ) : createdChallenge ? (
                <div className="rounded-2xl border border-emerald-200 dark:border-emerald-800/60 bg-emerald-50/70 dark:bg-emerald-950/25 p-4 space-y-3.5">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-sm font-bold text-emerald-900 dark:text-emerald-300">
                        Challenge Created & Sent to @{rival.usernameLower}!
                      </p>
                      <p className="text-xs text-emerald-800/80 dark:text-emerald-400/80 mt-0.5">
                        {CHALLENGE_FORMATS[createdChallenge.format].label} ·{' '}
                        {createdChallenge.subject} ·{' '}
                        {createdChallenge.mode === 'live_synced'
                          ? 'Live Synced'
                          : 'Async 24-Hour Window'}
                      </p>
                    </div>
                    <span className="font-mono text-xs font-extrabold text-[#0F172A] dark:text-[#FACC15]">
                      {createdChallenge.inviteCode}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onOpenChallenge(createdChallenge)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0F172A] dark:bg-[#FACC15] text-[#FACC15] dark:text-[#0F172A] text-xs font-bold hover:opacity-90 transition-opacity cursor-pointer"
                    >
                      <Play className="w-3.5 h-3.5" />
                      Enter Match Lobby
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleCopyShareLink()}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                    >
                      {copiedLink ? (
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      {copiedLink ? 'Link Copied' : 'Copy Share Link'}
                    </button>
                  </div>
                </div>
              ) : !drawerOpen ? (
                <button
                  type="button"
                  onClick={() => {
                    if (!myPublicProfile) {
                      onRequestUsernameSetup();
                      return;
                    }
                    setDrawerOpen(true);
                  }}
                  className="w-full py-3 px-5 rounded-xl bg-[#FACC15] hover:bg-[#EAB308] text-[#0F172A] text-sm font-extrabold flex items-center justify-center gap-2 transition-colors cursor-pointer shadow-xs"
                >
                  <Swords className="w-4 h-4" />
                  Challenge @{rival.usernameLower} to Competition
                </button>
              ) : (
                <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50/80 dark:bg-slate-950/70 p-4 sm:p-5 space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                      <Swords className="w-4 h-4 text-[#CA8A04] dark:text-[#FACC15]" />
                      Setup Competition vs @{rival.usernameLower}
                    </h3>
                    <button
                      type="button"
                      onClick={() => setDrawerOpen(false)}
                      className="text-xs font-semibold text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>

                  {/* Format Picker */}
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Format
                    </label>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      {(Object.keys(CHALLENGE_FORMATS) as ChallengeFormat[]).map((key) => {
                        const meta = CHALLENGE_FORMATS[key];
                        const active = format === key;
                        return (
                          <button
                            key={key}
                            type="button"
                            onClick={() => setFormat(key)}
                            className={`p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                              active
                                ? 'bg-[#0F172A] text-white border-[#0F172A] dark:bg-[#FACC15] dark:text-[#0F172A] dark:border-[#FACC15]'
                                : 'bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 border-slate-200 dark:border-slate-800 hover:border-[#EAB308]'
                            }`}
                          >
                            <p className="text-xs font-bold">{meta.label}</p>
                            <p
                              className={`text-[11px] font-mono mt-0.5 ${
                                active
                                  ? 'text-[#FACC15] dark:text-[#0F172A]/80'
                                  : 'text-slate-500 dark:text-slate-400'
                              }`}
                            >
                              {meta.subtitle}
                            </p>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Subject / Paper Picker */}
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Subject / Paper
                    </label>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {CHALLENGE_SUBJECTS.map((subj) => {
                        const active = subject === subj;
                        return (
                          <button
                            key={subj}
                            type="button"
                            onClick={() => setSubject(subj)}
                            className={`px-3 py-2 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                              active
                                ? 'bg-[#FEFCE8] dark:bg-amber-500/20 text-[#0F172A] dark:text-[#FACC15] border-[#EAB308]'
                                : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:border-slate-400'
                            }`}
                          >
                            {subj}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Mode Picker */}
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Match Mode
                    </label>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setMode('live_synced')}
                        className={`p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                          mode === 'live_synced'
                            ? 'bg-[#FEFCE8] dark:bg-amber-500/15 border-[#EAB308] text-slate-900 dark:text-white'
                            : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        <div className="flex items-center gap-1.5 text-xs font-bold">
                          <Zap className="w-3.5 h-3.5 text-[#CA8A04] dark:text-[#FACC15]" />
                          Live Synced
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                          Both aspirants click Ready and start the clock together.
                        </p>
                      </button>

                      <button
                        type="button"
                        onClick={() => setMode('async_24h')}
                        className={`p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                          mode === 'async_24h'
                            ? 'bg-[#FEFCE8] dark:bg-amber-500/15 border-[#EAB308] text-slate-900 dark:text-white'
                            : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        <div className="flex items-center gap-1.5 text-xs font-bold">
                          <Clock className="w-3.5 h-3.5 text-[#CA8A04] dark:text-[#FACC15]" />
                          Async 24-Hour Window
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                          Same exact set within 24h · Net marks → Accuracy → Time.
                        </p>
                      </button>
                    </div>
                  </div>

                  {/* Group invite toggle */}
                  <label className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 cursor-pointer">
                    <div className="flex items-center gap-2 min-w-0">
                      <Users className="w-4 h-4 text-slate-400 shrink-0" />
                      <div>
                        <p className="text-xs font-bold text-slate-900 dark:text-white">
                          Allow Group Invite Link (up to 10 players)
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          Anyone with the shareable link can join this competition room.
                        </p>
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={allowInviteJoin}
                      onChange={(e) => setAllowInviteJoin(e.target.checked)}
                      className="w-4 h-4 accent-[#0F172A] dark:accent-[#FACC15]"
                    />
                  </label>

                  <button
                    type="button"
                    disabled={creating}
                    onClick={() => void handleCreateChallenge()}
                    className="w-full py-2.5 px-4 rounded-xl bg-[#FACC15] hover:bg-[#EAB308] disabled:opacity-60 text-[#0F172A] text-xs sm:text-sm font-extrabold flex items-center justify-center gap-2 transition-colors cursor-pointer"
                  >
                    {creating ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Swords className="w-4 h-4" />
                    )}
                    {creating ? 'Sending Challenge...' : 'Send Competition Challenge'}
                  </button>
                </div>
              )}
            </section>
          )}
        </div>
      </div>
    </div>
  );
};
