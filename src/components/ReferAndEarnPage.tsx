import { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  Check,
  CheckCircle2,
  Copy,
  Gift,
  IndianRupee,
  Loader2,
  Share2,
  Sparkles,
  Ticket,
  UserPlus,
  Users,
  Wallet,
} from 'lucide-react';
import {
  claimReferralCode,
  ensureUserReferralCode,
  type UserReferralSummary,
} from '../lib/platformService';
import {
  formatDateShort,
  type SiteSettings,
  type UserProfile,
} from '../types/platform';

interface ReferAndEarnPageProps {
  user: User | null;
  profile: UserProfile | null;
  siteSettings: SiteSettings;
  referralSummary: UserReferralSummary;
  walletBalanceInr: number;
  initialPendingCode?: string;
  onSignIn: () => void;
  onOpenPasses: () => void;
  onNotify: (msg: string, tone?: 'success' | 'error') => void;
  onClearPendingCode?: () => void;
}

export function ReferAndEarnPage({
  user,
  profile,
  siteSettings,
  referralSummary,
  walletBalanceInr,
  initialPendingCode,
  onSignIn,
  onOpenPasses,
  onNotify,
  onClearPendingCode,
}: ReferAndEarnPageProps) {
  const [myCode, setMyCode] = useState<string>(profile?.referralCode || '');
  const [loadingCode, setLoadingCode] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  const [friendCodeInput, setFriendCodeInput] = useState(initialPendingCode || '');
  const [claiming, setClaiming] = useState(false);

  const referralEnabled = siteSettings.referralEnabled !== false;
  const referrerReward = siteSettings.referralReferrerRewardInr ?? 30;
  const friendReward = siteSettings.referralFriendRewardInr ?? 20;
  const shareTemplate =
    siteSettings.referralShareMessage?.trim() ||
    `Join me on ${siteSettings.siteTitle || 'ScoreVault'} for Bank & SBI mock tests! Use my code to get an instant wallet bonus.`;

  useEffect(() => {
    if (initialPendingCode && !friendCodeInput) {
      setFriendCodeInput(initialPendingCode);
    }
  }, [initialPendingCode, friendCodeInput]);

  useEffect(() => {
    if (!profile) {
      setMyCode('');
      return;
    }
    if (profile.referralCode) {
      setMyCode(profile.referralCode);
    }
    let cancelled = false;
    setLoadingCode(true);
    void ensureUserReferralCode(profile)
      .then((code) => {
        if (!cancelled) setMyCode(code);
      })
      .catch(() => {
        // Handled silently if offline
      })
      .finally(() => {
        if (!cancelled) setLoadingCode(false);
      });
    return () => {
      cancelled = true;
    };
  }, [profile?.uid, profile?.referralCode]);

  const shareUrl =
    typeof window !== 'undefined' && myCode
      ? `${window.location.origin}/?ref=${encodeURIComponent(myCode)}`
      : '';

  const fullShareText = `${shareTemplate}\n\nReferral Code: ${myCode}\nJoin here: ${shareUrl}`;

  const handleCopyCode = async () => {
    if (!myCode) return;
    try {
      await navigator.clipboard.writeText(myCode);
      setCopiedCode(true);
      onNotify(`Referral code ${myCode} copied!`);
      window.setTimeout(() => setCopiedCode(false), 2000);
    } catch {
      onNotify('Unable to copy code.', 'error');
    }
  };

  const handleCopyLink = async () => {
    if (!shareUrl) return;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedLink(true);
      onNotify('Share link copied! Send it to your friends.');
      window.setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      onNotify('Unable to copy link.', 'error');
    }
  };

  const handleNativeShare = async () => {
    if (!myCode) return;
    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share({
          title: `${siteSettings.siteTitle || 'ScoreVault'} — Refer & Earn`,
          text: `${shareTemplate} Use code ${myCode}`,
          url: shareUrl,
        });
        return;
      } catch {
        // User cancelled share sheet
      }
    }
    try {
      await navigator.clipboard.writeText(fullShareText);
      onNotify('Full invite message & referral code copied!');
    } catch {
      await handleCopyLink();
    }
  };

  const handleClaimCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) {
      onSignIn();
      return;
    }
    if (!friendCodeInput.trim()) {
      onNotify('Enter a friend’s referral code first.', 'error');
      return;
    }

    setClaiming(true);
    try {
      const record = await claimReferralCode(profile, friendCodeInput, siteSettings);
      setFriendCodeInput('');
      onClearPendingCode?.();
      onNotify(
        `Code ${record.referralCode} applied! ₹${record.refereeRewardInr} added to your ScoreVault Wallet.`
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not apply referral code.', 'error');
    } finally {
      setClaiming(false);
    }
  };

  const walletSpent = Math.max(0, Math.floor(profile?.walletSpentInr ?? 0));

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-8">
      {/* Hero Banner */}
      <section className="bg-[#0F172A] text-white rounded-2xl p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="space-y-3 max-w-xl">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-300">
            <Gift className="w-4 h-4" />
            ScoreVault Refer &amp; Earn Program
          </span>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight">
            Invite friends &amp; earn{' '}
            <span className="text-emerald-400 font-mono">₹{referrerReward}</span> for every sign-up
          </h1>
          <p className="text-sm text-slate-300 leading-relaxed">
            Share your unique referral code with friends preparing for Bank &amp; SBI exams. When
            they enter your code on their phone, they instantly get{' '}
            <strong className="text-white">₹{friendReward}</strong> and you earn{' '}
            <strong className="text-white">₹{referrerReward}</strong> in your Pass Wallet!
          </p>
        </div>

        {/* Live Wallet Summary Tile */}
        <div className="bg-white/10 border border-white/15 rounded-xl p-5 min-w-[230px] space-y-3">
          <div className="flex items-center justify-between text-xs text-slate-300">
            <span className="inline-flex items-center gap-1.5">
              <Wallet className="w-4 h-4 text-emerald-400" />
              Available Wallet
            </span>
            <span className="font-mono text-[11px] text-slate-400">
              {referralSummary.referredFriends.length} referred
            </span>
          </div>
          <p className="font-mono text-3xl font-bold text-white tabular-nums">
            ₹{walletBalanceInr}
          </p>
          <div className="flex items-center justify-between text-[11px] text-slate-300">
            <span>Total Credited: ₹{Math.max(profile?.walletEarnedInr ?? 0, referralSummary.totalEarnedInr)}</span>
            <span>Used: ₹{walletSpent}</span>
          </div>
          <button
            type="button"
            onClick={onOpenPasses}
            className="w-full inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#0F172A] bg-white hover:bg-blue-50 rounded-lg transition-colors cursor-pointer"
          >
            <Ticket className="w-3.5 h-3.5" />
            Use Wallet on Pass Checkout
          </button>
        </div>
      </section>

      {!referralEnabled && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 text-sm text-amber-900">
          The Refer &amp; Earn program is currently paused. Existing wallet
          balances remain usable on pass checkout.
        </div>
      )}

      {!user ? (
        <div className="bg-white border border-slate-200 rounded-xl p-8 text-center space-y-4">
          <Gift className="w-9 h-9 text-[#1D4ED8] mx-auto" />
          <h2 className="text-lg font-bold text-slate-900">
            Sign in to unlock your Referral Code &amp; Wallet
          </h2>
          <p className="text-sm text-slate-600 max-w-md mx-auto">
            {initialPendingCode
              ? `You opened a referral link with code ${initialPendingCode}! Sign in with Google to claim your ₹${friendReward} bonus.`
              : 'Sign in with Google to get your unique referral code, invite friends, or claim a friend’s code.'}
          </p>
          <button
            type="button"
            onClick={onSignIn}
            className="px-5 py-2.5 text-sm font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg cursor-pointer"
          >
            Sign in with Google
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Card 1: Share Your Referral Code */}
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-slate-900">Your Personal Referral Code</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Send this code or invite link to friends. Earn ₹{referrerReward} per successful
                  claim.
                </p>
              </div>
              <span className="px-2.5 py-1 text-xs font-mono font-bold text-[#059669] bg-emerald-50 border border-emerald-200 rounded-lg shrink-0">
                +₹{referrerReward} / friend
              </span>
            </div>

            <div className="bg-slate-50 border border-dashed border-[#1D4ED8]/50 rounded-xl p-4 flex items-center justify-between gap-3">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Referral Code
                </p>
                {loadingCode && !myCode ? (
                  <div className="h-7 w-32 bg-slate-200 rounded animate-pulse mt-1" />
                ) : (
                  <p className="font-mono text-2xl font-bold tracking-wider text-slate-900 mt-0.5">
                    {myCode || '—'}
                  </p>
                )}
              </div>

              <button
                type="button"
                disabled={!myCode}
                onClick={() => void handleCopyCode()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-50 rounded-lg cursor-pointer shrink-0"
              >
                {copiedCode ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                {copiedCode ? 'Copied' : 'Copy Code'}
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={!shareUrl}
                onClick={() => void handleCopyLink()}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
              >
                {copiedLink ? (
                  <Check className="w-3.5 h-3.5 text-[#059669]" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                {copiedLink ? 'Invite Link Copied' : 'Copy Invite Link'}
              </button>

              <button
                type="button"
                disabled={!shareUrl}
                onClick={() => void handleNativeShare()}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-[#059669] hover:bg-[#047857] rounded-lg cursor-pointer"
              >
                <Share2 className="w-3.5 h-3.5" />
                Share with Friends
              </button>
            </div>

            <div className="text-[11px] text-slate-500 bg-slate-50 border border-slate-200 rounded-lg p-3 leading-relaxed">
              <span className="font-semibold text-slate-700">Tip:</span> Your friend can either open
              your shared link directly or manually type <strong className="font-mono text-slate-900">{myCode}</strong>{' '}
              in the Refer &amp; Earn tab on their phone.
            </div>
          </div>

          {/* Card 2: Enter a Friend's Referral Code (Cross-Device Redemption) */}
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5 flex flex-col justify-between">
            <div className="space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="text-base font-bold text-slate-900">
                    Have a Friend&apos;s Referral Code?
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Enter their code below to unlock ₹{friendReward} instantly in your Pass Wallet.
                  </p>
                </div>
                <span className="px-2.5 py-1 text-xs font-mono font-bold text-[#1D4ED8] bg-blue-50 border border-blue-200 rounded-lg shrink-0">
                  Get ₹{friendReward}
                </span>
              </div>

              {referralSummary.claimedByMe ? (
                <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 space-y-1.5">
                  <p className="inline-flex items-center gap-1.5 text-xs font-bold text-[#059669]">
                    <CheckCircle2 className="w-4 h-4" />
                    Referral Bonus Claimed!
                  </p>
                  <p className="text-xs text-emerald-900">
                    You redeemed code{' '}
                    <span className="font-mono font-bold">
                      {referralSummary.claimedByMe.referralCode}
                    </span>{' '}
                    from <strong>{referralSummary.claimedByMe.referrerName}</strong> and received{' '}
                    <strong className="font-mono">
                      ₹{referralSummary.claimedByMe.refereeRewardInr}
                    </strong>{' '}
                    in your wallet.
                  </p>
                </div>
              ) : (
                <form onSubmit={(e) => void handleClaimCode(e)} className="space-y-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Enter Referral Code
                    </label>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={friendCodeInput}
                        onChange={(e) => setFriendCodeInput(e.target.value.toUpperCase())}
                        placeholder="e.g. SV-PRAJ4K"
                        disabled={!referralEnabled || claiming}
                        className="flex-1 px-3.5 py-2.5 text-sm font-mono uppercase bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#1D4ED8]"
                      />
                      <button
                        type="submit"
                        disabled={!referralEnabled || claiming || !friendCodeInput.trim()}
                        className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-50 rounded-lg cursor-pointer shrink-0"
                      >
                        {claiming ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Sparkles className="w-3.5 h-3.5" />
                        )}
                        Claim ₹{friendReward}
                      </button>
                    </div>
                  </div>
                </form>
              )}
            </div>

            {/* 3-Step Mini Explainer */}
            <div className="grid grid-cols-3 gap-2 pt-4 border-t border-slate-100 text-center">
              <div className="p-2.5 bg-slate-50 rounded-lg">
                <Share2 className="w-4 h-4 text-[#1D4ED8] mx-auto mb-1" />
                <p className="text-[11px] font-semibold text-slate-800">1. Share Code</p>
              </div>
              <div className="p-2.5 bg-slate-50 rounded-lg">
                <UserPlus className="w-4 h-4 text-[#1D4ED8] mx-auto mb-1" />
                <p className="text-[11px] font-semibold text-slate-800">2. Friend Enters</p>
              </div>
              <div className="p-2.5 bg-slate-50 rounded-lg">
                <IndianRupee className="w-4 h-4 text-[#059669] mx-auto mb-1" />
                <p className="text-[11px] font-semibold text-slate-800">3. Both Earn ₹</p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Live Referral History */}
      {user && (
        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Users className="w-4 h-4 text-[#1D4ED8]" />
              <h2 className="text-sm font-bold text-slate-900">
                Friends You Referred ({referralSummary.referredFriends.length})
              </h2>
            </div>
            <span className="text-xs font-mono text-[#059669] font-semibold">
              Earned from sharing: ₹
              {referralSummary.referredFriends.reduce((s, r) => s + (r.referrerRewardInr || 0), 0)}
            </span>
          </div>

          {referralSummary.referredFriends.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">
              No friends have redeemed your code yet. Copy <strong className="font-mono text-slate-800">{myCode}</strong>{' '}
              and share it with a study buddy to earn your first ₹{referrerReward}!
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {referralSummary.referredFriends.map((rec) => (
                <div
                  key={rec.id}
                  className="px-6 py-3.5 flex items-center justify-between gap-4 text-sm"
                >
                  <div>
                    <p className="font-semibold text-slate-900">{rec.refereeName}</p>
                    <p className="text-xs text-slate-500">
                      Joined with <span className="font-mono">{rec.referralCode}</span> ·{' '}
                      {formatDateShort(rec.createdAt)}
                    </p>
                  </div>
                  <span className="font-mono text-sm font-bold text-[#059669]">
                    +₹{rec.referrerRewardInr}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
