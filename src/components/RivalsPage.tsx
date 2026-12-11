import React, { useEffect, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  ArrowRight,
  AtSign,
  Award,
  Check,
  Clock,
  Copy,
  Inbox,
  Loader2,
  Play,
  Search,
  Swords,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import {
  acceptChallenge,
  declineChallenge,
  fetchPublicProfileByUsername,
  fetchSuggestedRivalsNearRating,
  fetchTopCompetitiveProfiles,
  normalizeUsernameInput,
  searchPublicProfilesByPrefix,
} from '../lib/rivalsService';
import {
  CHALLENGE_FORMATS,
  type AppRoute,
  type CompetitionChallenge,
  type MockTest,
  type PublicCompetitiveProfile,
  type UpscTreeNode,
  type UserProfile,
} from '../types/platform';
import { getTierColorClasses, RivalProfileModal } from './RivalProfileModal';
import {
  getOfficialTierTheme,
  OfficialHandlePill,
  OfficialTierIcon,
  resolveOfficialIdentityFromPublicProfile,
} from './OfficialHandleBadge';

interface RivalsPageProps {
  user: User | null;
  profile: UserProfile | null;
  myPublicProfile: PublicCompetitiveProfile | null;
  myChallenges: CompetitionChallenge[];
  tests: MockTest[];
  upscNodes: UpscTreeNode[];
  initialOpenUsername?: string;
  onNavigate: (route: AppRoute) => void;
  onSignIn: () => void;
  onRequestUsernameSetup: () => void;
  onNotify: (message: string, tone?: 'success' | 'error') => void;
}

type RivalsTab = 'discover' | 'leaderboard' | 'inbox';

export const RivalsPage: React.FC<RivalsPageProps> = ({
  user,
  profile,
  myPublicProfile,
  myChallenges,
  tests,
  upscNodes,
  initialOpenUsername,
  onNavigate,
  onSignIn,
  onRequestUsernameSetup,
  onNotify,
}) => {
  const [activeTab, setActiveTab] = useState<RivalsTab>('discover');
  const [searchQuery, setSearchQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [searchResults, setSearchResults] = useState<PublicCompetitiveProfile[]>([]);
  const [hasSearched, setHasSearched] = useState(false);

  const [suggestedRivals, setSuggestedRivals] = useState<PublicCompetitiveProfile[]>([]);
  const [loadingSuggested, setLoadingSuggested] = useState(false);

  const [leaderboard, setLeaderboard] = useState<PublicCompetitiveProfile[]>([]);
  const [loadingLeaderboard, setLoadingLeaderboard] = useState(false);

  const [selectedRival, setSelectedRival] = useState<PublicCompetitiveProfile | null>(null);
  const [joinIdInput, setJoinIdInput] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const myRating = myPublicProfile?.rating ?? 1000;

  const pendingIncoming = useMemo(
    () =>
      myChallenges.filter(
        (c) => user && c.opponentUid === user.uid && c.status === 'pending'
      ),
    [myChallenges, user]
  );

  // Open rival profile directly if navigated from header @username quick-search or Profile
  useEffect(() => {
    if (!initialOpenUsername || !user) return;
    let cancelled = false;
    void fetchPublicProfileByUsername(initialOpenUsername)
      .then((found) => {
        if (!cancelled && found) {
          setSelectedRival(found);
        }
      })
      .catch(() => {
        // Non-fatal
      });
    return () => {
      cancelled = true;
    };
  }, [initialOpenUsername, user]);

  // Load suggested rivals near user's rating (±150 rating, up to 4)
  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    setLoadingSuggested(true);
    void fetchSuggestedRivalsNearRating(myRating, user.uid)
      .then((items) => {
        if (!cancelled) setSuggestedRivals(items);
      })
      .catch(() => {
        if (!cancelled) setSuggestedRivals([]);
      })
      .finally(() => {
        if (!cancelled) setLoadingSuggested(false);
      });
    return () => {
      cancelled = true;
    };
  }, [user, myRating]);

  // Lazy-load Top 10 Leaderboard only when tab toggled (minimal Firestore reads)
  useEffect(() => {
    if (!user || activeTab !== 'leaderboard' || leaderboard.length > 0) return;
    let cancelled = false;
    setLoadingLeaderboard(true);
    void fetchTopCompetitiveProfiles()
      .then((items) => {
        if (!cancelled) setLeaderboard(items);
      })
      .catch(() => {
        if (!cancelled) setLeaderboard([]);
      })
      .finally(() => {
        if (!cancelled) setLoadingLeaderboard(false);
      });
    return () => {
      cancelled = true;
    };
  }, [user, activeTab, leaderboard.length]);

  // Debounced (350ms) Firestore prefix search by @username
  useEffect(() => {
    if (!user) return;
    const clean = normalizeUsernameInput(searchQuery);
    if (!clean) {
      setSearchResults([]);
      setHasSearched(false);
      setSearching(false);
      return;
    }

    let cancelled = false;
    setSearching(true);
    const timer = window.setTimeout(async () => {
      try {
        const hits = await searchPublicProfilesByPrefix(clean);
        if (!cancelled) {
          setSearchResults(hits);
          setHasSearched(true);
        }
      } catch {
        if (!cancelled) {
          setSearchResults([]);
          setHasSearched(true);
        }
      } finally {
        if (!cancelled) setSearching(false);
      }
    }, 350);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [searchQuery, user]);

  if (!user) {
    return (
      <div className="max-w-lg mx-auto px-4 sm:px-6 py-14">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center space-y-5">
          <div className="mx-auto w-14 h-14 rounded-2xl bg-[#0F172A] text-[#FACC15] flex items-center justify-center">
            <Swords className="w-7 h-7" />
          </div>
          <div className="space-y-1.5">
            <h1 className="text-xl font-bold text-slate-900 dark:text-white">
              Find Rivals & 1v1 Competitions
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Sign in to claim your unique @username, inspect competitive rival cards, and launch 1v1 or group duels.
            </p>
          </div>
          <button
            type="button"
            onClick={onSignIn}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-bold text-[#0F172A] bg-[#FACC15] hover:bg-[#EAB308] rounded-xl transition-colors cursor-pointer"
          >
            Sign In to Compete
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    );
  }

  const handleJoinByLinkOrId = (e: React.FormEvent) => {
    e.preventDefault();
    const raw = joinIdInput.trim();
    if (!raw) return;
    const match = raw.match(/\/challenge\/([a-zA-Z0-9_-]+)/);
    const id = match ? match[1] : raw;
    onNavigate({ view: 'challenge', challengeId: id });
  };

  const handleCopyChallengeLink = async (challengeId: string) => {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/challenge/${challengeId}`);
      setCopiedId(challengeId);
      onNotify('Challenge link copied!', 'success');
      window.setTimeout(() => setCopiedId(null), 1800);
    } catch {
      onNotify('Could not copy link.', 'error');
    }
  };

  const renderRivalRow = (rival: PublicCompetitiveProfile, rank?: number) => {
    const isMe = rival.uid === user.uid;
    const officialIdentity = resolveOfficialIdentityFromPublicProfile(rival);

    if (officialIdentity) {
      const theme = getOfficialTierTheme(officialIdentity);
      return (
        <button
          key={rival.usernameLower}
          type="button"
          onClick={() => setSelectedRival(rival)}
          className={`w-full text-left rounded-2xl bg-white dark:bg-slate-900 p-4 transition-colors cursor-pointer group flex items-center justify-between gap-4 ${theme.cardBorderClass}`}
        >
          <div className="flex items-center gap-3.5 min-w-0">
            <div
              className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${theme.avatarBoxClass}`}
            >
              <OfficialTierIcon identity={officialIdentity} className="w-5 h-5" />
            </div>
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-sm font-extrabold text-slate-900 dark:text-white truncate">
                  {theme.badgeLabel}
                  {isMe && (
                    <span className="ml-1.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                      (You)
                    </span>
                  )}
                </p>
              </div>
              <OfficialHandlePill
                handle={rival.usernameLower}
                identity={officialIdentity}
                showRole={false}
                size="xs"
              />
            </div>
          </div>

          <div className="text-right shrink-0 flex items-center gap-2">
            <span className={`text-xs font-bold hidden sm:inline ${theme.accentTextClass}`}>
              Official
            </span>
            <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-[#0F172A] dark:group-hover:text-[#FACC15] transition-colors" />
          </div>
        </button>
      );
    }

    const losses = Math.max(0, (rival.stats.duelsPlayed || 0) - (rival.stats.duelsWon || 0));
    return (
      <button
        key={rival.usernameLower}
        type="button"
        onClick={() => setSelectedRival(rival)}
        className="w-full text-left rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-[#0F172A] dark:hover:border-[#FACC15] p-4 transition-colors cursor-pointer group flex items-center justify-between gap-4"
      >
        <div className="flex items-center gap-3.5 min-w-0">
          {typeof rank === 'number' && (
            <span className="w-7 text-center font-mono text-sm font-extrabold text-slate-500 dark:text-slate-400 tabular-nums shrink-0">
              #{rank}
            </span>
          )}
          <div className="w-11 h-11 rounded-xl bg-[#0F172A] dark:bg-slate-800 text-[#FACC15] flex items-center justify-center font-extrabold text-sm shrink-0">
            {rival.avatarInitials}
          </div>
          <div className="min-w-0 space-y-0.5">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-sm font-bold text-slate-900 dark:text-white truncate">
                {rival.displayName}
                {isMe && (
                  <span className="ml-1.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    (You)
                  </span>
                )}
              </p>
              <span
                className={`inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-bold rounded-md border ${getTierColorClasses(
                  rival.tier
                )}`}
              >
                <Award className="w-2.5 h-2.5" />
                {rival.tier}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-x-2 text-xs text-slate-500 dark:text-slate-400">
              <span className="font-mono font-semibold text-slate-800 dark:text-[#FACC15]">
                @{rival.usernameLower}
              </span>
              <span aria-hidden="true">·</span>
              <span className="truncate">{rival.targetExam}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                {rival.stats.overallAccuracy.toFixed(0)}% acc
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                {rival.stats.duelsWon}W-{losses}L
              </span>
            </div>
          </div>
        </div>

        <div className="text-right shrink-0 flex items-center gap-3">
          <div>
            <p className="font-mono text-base font-extrabold text-slate-900 dark:text-white tabular-nums">
              {rival.rating}
            </p>
            <p className="text-[10px] font-semibold text-slate-400 uppercase tracking-wide">
              Rating
            </p>
          </div>
          <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-[#0F172A] dark:group-hover:text-[#FACC15] transition-colors" />
        </div>
      </button>
    );
  };

  const existingUserHandle = profile?.usernameLower || profile?.username || '';

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-6">
      {/* Header & Own Identity Strip */}
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">
            Find Rivals & Competitions
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Search aspirants by @username, compare subject strengths, and launch 1v1 or group mock duels.
          </p>
        </div>

        {myPublicProfile ? (
          (() => {
            const myOfficial = resolveOfficialIdentityFromPublicProfile(myPublicProfile);
            if (myOfficial) {
              return (
                <button
                  type="button"
                  onClick={() => setSelectedRival(myPublicProfile)}
                  className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-[#EAB308] transition-colors cursor-pointer self-start sm:self-auto"
                >
                  <OfficialHandlePill
                    handle={myPublicProfile.usernameLower}
                    identity={myOfficial}
                    size="xs"
                  />
                </button>
              );
            }
            return (
              <button
                type="button"
                onClick={() => setSelectedRival(myPublicProfile)}
                className="inline-flex items-center gap-3 px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-[#EAB308] transition-colors cursor-pointer self-start sm:self-auto"
              >
                <div className="text-left">
                  <p className="font-mono text-xs font-bold text-slate-900 dark:text-[#FACC15]">
                    @{myPublicProfile.usernameLower}
                  </p>
                  <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                    {myPublicProfile.rating} · {myPublicProfile.tier}
                  </p>
                </div>
                <Trophy className="w-4 h-4 text-[#EAB308]" />
              </button>
            );
          })()
        ) : existingUserHandle ? (
          <div className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 self-start sm:self-auto">
            <span className="font-mono text-xs font-bold text-slate-900 dark:text-[#FACC15]">
              @{existingUserHandle}
            </span>
          </div>
        ) : (
          <button
            type="button"
            onClick={onRequestUsernameSetup}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#FACC15] hover:bg-[#EAB308] text-[#0F172A] text-xs font-extrabold transition-colors cursor-pointer self-start sm:self-auto"
          >
            <AtSign className="w-4 h-4" />
            Set @username
          </button>
        )}
      </header>

      {/* Primary Section Tabs */}
      <div
        role="tablist"
        aria-label="Rivals views"
        className="flex flex-wrap items-center gap-1.5 p-1 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl w-full sm:w-fit"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'discover'}
          onClick={() => setActiveTab('discover')}
          className={`flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-bold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
            activeTab === 'discover'
              ? 'bg-[#0F172A] text-[#FACC15] dark:bg-[#FACC15] dark:text-[#0F172A]'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <Search className="w-3.5 h-3.5" />
          Find Rivals
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'leaderboard'}
          onClick={() => setActiveTab('leaderboard')}
          className={`flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-bold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
            activeTab === 'leaderboard'
              ? 'bg-[#0F172A] text-[#FACC15] dark:bg-[#FACC15] dark:text-[#0F172A]'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <Trophy className="w-3.5 h-3.5" />
          Top 10 Leaderboard
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'inbox'}
          onClick={() => setActiveTab('inbox')}
          className={`flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-bold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
            activeTab === 'inbox'
              ? 'bg-[#0F172A] text-[#FACC15] dark:bg-[#FACC15] dark:text-[#0F172A]'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <Inbox className="w-3.5 h-3.5" />
          Challenges Inbox
          {pendingIncoming.length > 0 && (
            <span className="ml-0.5 min-w-[18px] h-[18px] px-1 inline-flex items-center justify-center rounded-full bg-rose-600 text-white text-[10px] font-extrabold tabular-nums">
              {pendingIncoming.length}
            </span>
          )}
        </button>
      </div>

      {/* TAB 1: FIND RIVALS (Debounced Prefix Search + Suggested Rivals ±150 Rating) */}
      {activeTab === 'discover' && (
        <div className="space-y-6">
          {/* Prefix Search Bar */}
          <div className="relative">
            <AtSign className="w-5 h-5 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search rivals by @username prefix (e.g. aarav, upsc_27)..."
              aria-label="Search rivals by username"
              className="w-full pl-11 pr-12 py-3.5 text-sm font-mono font-semibold bg-white dark:bg-slate-900 text-slate-900 dark:text-white border border-slate-300 dark:border-slate-700 rounded-2xl focus:outline-none focus:border-[#0F172A] dark:focus:border-[#FACC15] shadow-xs"
            />
            {searching ? (
              <Loader2 className="w-4 h-4 text-[#EAB308] animate-spin absolute right-4 top-1/2 -translate-y-1/2" />
            ) : searchQuery ? (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white absolute right-3 top-1/2 -translate-y-1/2 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            ) : null}
          </div>

          {/* Search Results */}
          {hasSearched && (
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Search Matches ({searchResults.length})
                </h2>
                <span className="text-[11px] font-mono text-slate-400">Prefix · Max 8 reads</span>
              </div>

              {searchResults.length === 0 ? (
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center space-y-1">
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">
                    No public rivals found starting with &ldquo;@{normalizeUsernameInput(searchQuery)}&rdquo;
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Ask your friend to claim their @username in Profile Settings or check spelling.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-2.5">
                  {searchResults.map((rival) => renderRivalRow(rival))}
                </div>
              )}
            </section>
          )}

          {/* Suggested Rivals Near Your Rating (±150) */}
          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Users className="w-4 h-4 text-[#CA8A04] dark:text-[#FACC15]" />
                  Suggested Rivals Near Your Rating
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Aspirants within ±150 points of your {myRating} rating
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab('leaderboard')}
                className="text-xs font-semibold text-[#CA8A04] dark:text-[#FACC15] hover:underline cursor-pointer"
              >
                View Top 10 Leaderboard →
              </button>
            </div>

            {loadingSuggested ? (
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 flex items-center justify-center gap-2 text-xs text-slate-500">
                <Loader2 className="w-4 h-4 animate-spin text-[#EAB308]" />
                Finding rivals near your rating...
              </div>
            ) : suggestedRivals.length === 0 ? (
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center space-y-2">
                <p className="text-sm font-semibold text-slate-900 dark:text-white">
                  You&apos;re among the first competitors in this rating band!
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Search any friend by @username above or invite study partners to claim their handle.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {suggestedRivals.map((rival) => renderRivalRow(rival))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB 2: TOP 10 LEADERBOARD */}
      {activeTab === 'leaderboard' && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              Top 10 Competitive Leaderboard
            </h2>
            <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
              Ranked by Elo Duel Rating
            </span>
          </div>

          {loadingLeaderboard ? (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 flex items-center justify-center gap-2 text-xs text-slate-500">
              <Loader2 className="w-4 h-4 animate-spin text-[#EAB308]" />
              Loading top competitors...
            </div>
          ) : leaderboard.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center text-sm text-slate-500 dark:text-slate-400">
              No public profiles ranked yet. Claim your @username to appear here!
            </div>
          ) : (
            <div className="space-y-2.5">
              {leaderboard.map((rival, idx) => renderRivalRow(rival, idx + 1))}
            </div>
          )}
        </section>
      )}

      {/* TAB 3: CHALLENGES INBOX & JOIN BY LINK */}
      {activeTab === 'inbox' && (
        <div className="space-y-5">
          {/* Join by Invite Link / Challenge ID */}
          <form
            onSubmit={handleJoinByLinkOrId}
            className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-col sm:flex-row gap-2.5"
          >
            <input
              type="text"
              value={joinIdInput}
              onChange={(e) => setJoinIdInput(e.target.value)}
              placeholder="Paste a challenge invite link or Challenge ID (chal_...) to enter lobby"
              className="flex-1 px-3.5 py-2.5 text-xs sm:text-sm bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white border border-slate-200 dark:border-slate-800 rounded-xl focus:outline-none focus:border-[#EAB308]"
            />
            <button
              type="submit"
              disabled={!joinIdInput.trim()}
              className="px-4 py-2.5 rounded-xl bg-[#0F172A] dark:bg-[#FACC15] text-[#FACC15] dark:text-[#0F172A] text-xs font-bold disabled:opacity-40 cursor-pointer whitespace-nowrap"
            >
              Open Room
            </button>
          </form>

          {myChallenges.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center space-y-2">
              <Swords className="w-7 h-7 text-slate-300 dark:text-slate-600 mx-auto" />
              <p className="text-sm font-bold text-slate-900 dark:text-white">
                No Active or Past Challenges Yet
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Open any rival card from Find Rivals or the Leaderboard to send a 1v1 challenge.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {myChallenges.map((c) => {
                const isChallenger = c.challengerUid === user.uid;
                const otherUsername = isChallenger ? c.opponentUsername : c.challengerUsername;
                const otherName = isChallenger ? c.opponentName : c.challengerName;
                const isIncomingPending = !isChallenger && c.status === 'pending';
                const formatMeta = CHALLENGE_FORMATS[c.format];
                const myRes = c.results?.[user.uid];
                const otherUid = isChallenger ? c.opponentUid : c.challengerUid;
                const otherRes = c.results?.[otherUid];

                return (
                  <div
                    key={c.id}
                    className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                        <span className="font-bold text-[#CA8A04] dark:text-[#FACC15]">
                          {formatMeta?.label}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{c.subject}</span>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          {c.mode === 'live_synced' ? 'Live Synced' : '24h Async'}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono uppercase text-[11px] font-bold text-slate-700 dark:text-slate-300">
                          {c.status.replace('_', ' ')}
                        </span>
                      </div>

                      <p className="text-sm font-bold text-slate-900 dark:text-white truncate">
                        vs {otherName}{' '}
                        <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
                          @{otherUsername}
                        </span>
                      </p>

                      {(myRes || otherRes) && (
                        <p className="text-xs font-mono text-slate-600 dark:text-slate-400 tabular-nums">
                          You: {myRes ? `${myRes.netMarks.toFixed(2)} pts` : 'Pending'} · Rival:{' '}
                          {otherRes ? `${otherRes.netMarks.toFixed(2)} pts` : 'Pending'}
                          {c.status === 'completed' && (
                            <span
                              className={`ml-2 font-bold ${
                                c.winnerUid === user.uid
                                  ? 'text-emerald-700 dark:text-emerald-400'
                                  : c.winnerUid === 'draw'
                                  ? 'text-slate-500'
                                  : 'text-rose-600 dark:text-rose-400'
                              }`}
                            >
                              {c.winnerUid === user.uid
                                ? `WON (+${c.ratingDelta || 0})`
                                : c.winnerUid === 'draw'
                                ? 'DRAW'
                                : `LOST (-${c.ratingDelta || 0})`}
                            </span>
                          )}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {isIncomingPending ? (
                        <>
                          <button
                            type="button"
                            onClick={async () => {
                              await acceptChallenge(c.id);
                              onNavigate({ view: 'challenge', challengeId: c.id });
                            }}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#FACC15] hover:bg-[#EAB308] text-[#0F172A] text-xs font-extrabold cursor-pointer"
                          >
                            <Play className="w-3.5 h-3.5" />
                            Accept & Enter
                          </button>
                          <button
                            type="button"
                            onClick={() => void declineChallenge(c.id)}
                            className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                          >
                            Decline
                          </button>
                        </>
                      ) : c.status !== 'declined' ? (
                        <>
                          <button
                            type="button"
                            onClick={() => onNavigate({ view: 'challenge', challengeId: c.id })}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0F172A] dark:bg-[#FACC15] text-[#FACC15] dark:text-[#0F172A] text-xs font-bold cursor-pointer"
                          >
                            <Play className="w-3.5 h-3.5" />
                            {c.status === 'completed'
                              ? 'View Result'
                              : myRes
                              ? 'View Lobby'
                              : 'Play Match'}
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleCopyChallengeLink(c.id)}
                            aria-label="Copy invite link"
                            className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                          >
                            {copiedId === c.id ? (
                              <Check className="w-3.5 h-3.5 text-emerald-600" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </>
                      ) : null}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Rival Competitive Profile Modal */}
      <RivalProfileModal
        rival={selectedRival}
        myPublicProfile={myPublicProfile}
        myUid={user.uid}
        myChallenges={myChallenges}
        tests={tests}
        upscNodes={upscNodes}
        onClose={() => setSelectedRival(null)}
        onRequestUsernameSetup={() => {
          setSelectedRival(null);
          onRequestUsernameSetup();
        }}
        onOpenChallenge={(challenge) => {
          setSelectedRival(null);
          onNavigate({ view: 'challenge', challengeId: challenge.id });
        }}
        onNotify={onNotify}
      />
    </div>
  );
};
