import React, { useEffect, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  AlertCircle,
  ArrowRight,
  ArrowRightLeft,
  AtSign,
  Award,
  Check,
  CheckCircle2,
  Copy,
  KeyRound,
  Loader2,
  Lock,
  LogOut,
  Save,
  Search,
  Sparkles,
  Swords,
  User as UserIcon,
  X,
} from 'lucide-react';
import { auth, sendPasswordResetEmail, updateProfile } from '../lib/firebase';
import { computeGamificationProfile, computePointsCashSummary } from '../lib/gamification';
import {
  blockDigitsKeyDown,
  blockLettersKeyDown,
  CITY_RULE_HINT,
  isValidCityName,
  isValidPersonName,
  isValidPhoneDigits,
  NAME_RULE_HINT,
  PHONE_RULE_HINT,
  sanitizeCityInput,
  sanitizeNameInput,
  sanitizePhoneInput,
} from '../lib/inputValidation';
import { convertPointsToWalletCash, updateStudentProfile } from '../lib/platformService';
import {
  checkUsernameAvailability,
  claimOrChangeUsername,
  COMPETITIVE_TARGET_EXAMS,
  fetchPublicProfileByUsername,
  generateUsernameSuggestions,
  getEffectiveUsername,
  normalizeUsernameInput,
  searchPublicProfilesByPrefix,
  syncPublicCompetitiveProfile,
  validateUsername,
} from '../lib/rivalsService';
import {
  formatDateShort,
  getDaysRemaining,
  getGovernanceTierMeta,
  hasActivePass,
  type AdminAccessContext,
  type AppRoute,
  type CompetitionChallenge,
  type MockTest,
  type PublicCompetitiveProfile,
  type SiteSettings,
  type TestAttempt,
  type UpscTreeNode,
  type UserProfile,
} from '../types/platform';
import { INDIAN_STATES } from './AuthModal';
import { getTierColorClasses, RivalProfileModal } from './RivalProfileModal';
import {
  getOfficialTierTheme,
  OfficialHandlePill,
  OfficialTierIcon,
  resolveOfficialIdentityFromAdminAccess,
  resolveOfficialIdentityFromPublicProfile,
} from './OfficialHandleBadge';

interface ProfilePageProps {
  user: User | null;
  profile: UserProfile | null;
  myPublicProfile?: PublicCompetitiveProfile | null;
  myChallenges?: CompetitionChallenge[];
  tests?: MockTest[];
  upscNodes?: UpscTreeNode[];
  siteSettings: SiteSettings;
  userAttempts: TestAttempt[];
  walletBalanceInr: number;
  isAdmin: boolean;
  adminAccess: AdminAccessContext;
  onNavigate: (route: AppRoute) => void;
  onOpenPermissions: () => void;
  onRequestUsernameSetup?: () => void;
  onSignIn: () => void;
  onSignOut: () => void;
  onNotify: (message: string, tone?: 'success' | 'error') => void;
}

type ProfileSection = 'overview' | 'edit' | 'pass';

export const ProfilePage: React.FC<ProfilePageProps> = ({
  user,
  profile,
  myPublicProfile = null,
  myChallenges = [],
  tests = [],
  upscNodes = [],
  siteSettings,
  userAttempts,
  walletBalanceInr,
  isAdmin,
  adminAccess,
  onNavigate,
  onRequestUsernameSetup,
  onSignIn,
  onSignOut,
  onNotify,
}) => {
  const [activeSection, setActiveSection] = useState<ProfileSection>('overview');
  const [fullName, setFullName] = useState('');
  const [phoneDigits, setPhoneDigits] = useState('');
  const [stateName, setStateName] = useState('Karnataka');
  const [city, setCity] = useState('');
  const [saving, setSaving] = useState(false);
  const [sendingReset, setSendingReset] = useState(false);
  const [convertingPoints, setConvertingPoints] = useState(false);
  const [copiedMyHandle, setCopiedMyHandle] = useState(false);

  // Search other users by @username directly inside Profile
  const [userSearchQuery, setUserSearchQuery] = useState('');
  const [searchingUsers, setSearchingUsers] = useState(false);
  const [userSearchResults, setUserSearchResults] = useState<PublicCompetitiveProfile[]>([]);
  const [hasSearchedUsers, setHasSearchedUsers] = useState(false);
  const [selectedRival, setSelectedRival] = useState<PublicCompetitiveProfile | null>(null);

  // Competitive @username & privacy state
  const [publicCompetitive, setPublicCompetitive] = useState<PublicCompetitiveProfile | null>(
    myPublicProfile
  );
  const [handleInput, setHandleInput] = useState('');
  const [handleSuggestionSeed, setHandleSuggestionSeed] = useState(1);
  const [competitiveTargetExam, setCompetitiveTargetExam] = useState<string>(
    COMPETITIVE_TARGET_EXAMS[0]
  );
  const [isPublicProfile, setIsPublicProfile] = useState(true);
  const [allowChallenges, setAllowChallenges] = useState(true);
  const [checkingHandle, setCheckingHandle] = useState(false);
  const [handleCheck, setHandleCheck] = useState<{
    checkedFor: string;
    available: boolean;
    reason?: string;
  } | null>(null);
  const [savingHandle, setSavingHandle] = useState(false);

  const editHandleSuggestions = useMemo(
    () =>
      generateUsernameSuggestions(
        profile?.displayName || user?.displayName || 'aspirant',
        handleSuggestionSeed
      ),
    [profile?.displayName, user?.displayName, handleSuggestionSeed]
  );

  const effectiveHandle = getEffectiveUsername({
    email: profile?.email || user?.email,
    usernameLower: profile?.usernameLower,
    username: profile?.username,
  });
  const isHandleLocked = Boolean(effectiveHandle);
  const myOfficialIdentity = useMemo(
    () => (isAdmin ? resolveOfficialIdentityFromAdminAccess(adminAccess) : null),
    [isAdmin, adminAccess]
  );
  const myOfficialTheme = useMemo(
    () => (myOfficialIdentity ? getOfficialTierTheme(myOfficialIdentity) : null),
    [myOfficialIdentity]
  );

  useEffect(() => {
    if (!profile && !user) return;
    setFullName(sanitizeNameInput(profile?.displayName || user?.displayName || ''));
    setPhoneDigits(
      sanitizePhoneInput((profile?.phone || user?.phoneNumber || '').replace(/^\+\d{1,3}/, ''), 10)
    );
    setStateName(profile?.state || 'Karnataka');
    setCity(sanitizeCityInput(profile?.city || ''));
    if (effectiveHandle) {
      setHandleInput(effectiveHandle);
    }
  }, [profile, user, effectiveHandle]);

  useEffect(() => {
    const currentHandle = effectiveHandle;
    if (!currentHandle) {
      setPublicCompetitive(null);
      return;
    }
    let cancelled = false;
    void fetchPublicProfileByUsername(currentHandle)
      .then((pub) => {
        if (cancelled || !pub) return;
        setPublicCompetitive(pub);
        setCompetitiveTargetExam(pub.targetExam || COMPETITIVE_TARGET_EXAMS[0]);
        setIsPublicProfile(pub.isPublic !== false);
        setAllowChallenges(pub.allowChallenges !== false);
      })
      .catch(() => {
        // Non-fatal
      });
    return () => {
      cancelled = true;
    };
  }, [effectiveHandle]);

  useEffect(() => {
    if (isHandleLocked) {
      setHandleCheck(null);
      setCheckingHandle(false);
      return;
    }
    const normalized = normalizeUsernameInput(handleInput);
    if (!normalized) {
      setHandleCheck(null);
      setCheckingHandle(false);
      return;
    }
    const local = validateUsername(normalized);
    if (!local.valid) {
      setHandleCheck({ checkedFor: normalized, available: false, reason: local.error });
      setCheckingHandle(false);
      return;
    }
    let cancelled = false;
    setCheckingHandle(true);
    const timer = window.setTimeout(async () => {
      try {
        const res = await checkUsernameAvailability(normalized);
        if (!cancelled) {
          setHandleCheck({
            checkedFor: res.normalized,
            available: res.available,
            reason: res.reason,
          });
        }
      } catch {
        if (!cancelled) {
          setHandleCheck({
            checkedFor: normalized,
            available: false,
            reason: 'Unable to check handle right now.',
          });
        }
      } finally {
        if (!cancelled) setCheckingHandle(false);
      }
    }, 320);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [handleInput, isHandleLocked]);

  // Debounced (350ms) Firestore prefix search for other users by @username inside Profile
  useEffect(() => {
    if (!user) return;
    const clean = normalizeUsernameInput(userSearchQuery);
    if (!clean) {
      setUserSearchResults([]);
      setHasSearchedUsers(false);
      setSearchingUsers(false);
      return;
    }
    let cancelled = false;
    setSearchingUsers(true);
    const timer = window.setTimeout(async () => {
      try {
        const hits = await searchPublicProfilesByPrefix(clean);
        if (!cancelled) {
          setUserSearchResults(hits);
          setHasSearchedUsers(true);
        }
      } catch {
        if (!cancelled) {
          setUserSearchResults([]);
          setHasSearchedUsers(true);
        }
      } finally {
        if (!cancelled) setSearchingUsers(false);
      }
    }, 350);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [userSearchQuery, user]);

  const gameProfile = useMemo(
    () => computeGamificationProfile(userAttempts, siteSettings),
    [userAttempts, siteSettings]
  );

  const pointsCash = useMemo(
    () =>
      computePointsCashSummary(
        gameProfile.totalXp,
        profile?.pointsRedeemed ?? 0,
        profile?.pointsCashEarnedInr ?? 0,
        siteSettings
      ),
    [gameProfile.totalXp, profile?.pointsRedeemed, profile?.pointsCashEarnedInr, siteSettings]
  );

  const activePass = hasActivePass(profile);
  const daysLeft = getDaysRemaining(profile);
  const expiryShort = formatDateShort(profile?.validUntil);
  const isPasswordAccount = Boolean(
    user?.providerData?.some((p) => p.providerId === 'password') || profile?.authMethod === 'email'
  );

  const handleConvertPointsToCash = async () => {
    if (!user || !pointsCash.canConvertNow) return;
    setConvertingPoints(true);
    try {
      const res = await convertPointsToWalletCash({
        uid: user.uid,
        totalEarnedPoints: gameProfile.totalXp,
        pointsToConvert: pointsCash.convertiblePoints,
      });
      onNotify(
        `Converted ${res.convertedPoints} points into ₹${res.creditedRupees} wallet cash.`,
        'success'
      );
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Unable to convert points right now.',
        'error'
      );
    } finally {
      setConvertingPoints(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;

    const cleanName = sanitizeNameInput(fullName).trim();
    if (!isValidPersonName(cleanName)) {
      onNotify('Full Name must contain letters only (at least 2 characters).', 'error');
      return;
    }

    const cleanCity = sanitizeCityInput(city).trim();
    if (cleanCity.length > 0 && !isValidCityName(cleanCity)) {
      onNotify('City must contain letters only.', 'error');
      return;
    }

    const cleanPhone = sanitizePhoneInput(phoneDigits, 10);
    if (cleanPhone.length > 0 && !isValidPhoneDigits(cleanPhone, false)) {
      onNotify('Mobile number must be 10 digits, or leave blank.', 'error');
      return;
    }

    setSaving(true);
    try {
      const formattedPhone = cleanPhone.length === 10 ? `+91${cleanPhone}` : '';
      await updateStudentProfile(user.uid, {
        displayName: cleanName,
        phone: formattedPhone,
        state: stateName,
        city: cleanCity,
        targetExam: profile?.targetExam || 'upsc_psc',
        qualification: profile?.qualification || 'Graduate',
      });
      try {
        await updateProfile(user, { displayName: cleanName });
      } catch {
        // Non-fatal auth displayName sync
      }
      onNotify('Profile saved.', 'success');
      setActiveSection('overview');
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Unable to save profile right now.',
        'error'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleSaveCompetitiveIdentity = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !profile) return;

    setSavingHandle(true);
    try {
      if (!isHandleLocked) {
        const normalized = normalizeUsernameInput(handleInput);
        const validation = validateUsername(normalized);
        if (!validation.valid) {
          onNotify(validation.error || 'Enter a valid handle.', 'error');
          setSavingHandle(false);
          return;
        }
        const updatedPub = await claimOrChangeUsername({
          uid: user.uid,
          newUsername: normalized,
          displayName: profile.displayName || user.displayName || 'Aspirant',
          targetExam: myOfficialIdentity ? myOfficialIdentity.adminRoleTitle : competitiveTargetExam,
          attempts: myOfficialIdentity ? [] : userAttempts,
          isPublic: isPublicProfile,
          allowChallenges: myOfficialIdentity ? false : allowChallenges,
          adminIdentity: myOfficialIdentity,
        });
        setPublicCompetitive(updatedPub);
        onNotify(`Registered permanent handle @${updatedPub.usernameLower}.`, 'success');
      } else {
        const updatedPub = await syncPublicCompetitiveProfile({
          profile: {
            ...profile,
            username: effectiveHandle,
            usernameLower: effectiveHandle,
          },
          attempts: myOfficialIdentity ? [] : userAttempts,
          targetExamLabel: myOfficialIdentity ? myOfficialIdentity.adminRoleTitle : competitiveTargetExam,
          isPublic: isPublicProfile,
          allowChallenges: myOfficialIdentity ? false : allowChallenges,
          adminIdentity: myOfficialIdentity,
        });
        if (updatedPub) setPublicCompetitive(updatedPub);
        onNotify(
          myOfficialIdentity
            ? 'Official handle visibility saved.'
            : 'Competitive profile settings saved.',
          'success'
        );
      }
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Could not update competitive settings right now.',
        'error'
      );
    } finally {
      setSavingHandle(false);
    }
  };

  const handleSendPasswordReset = async () => {
    const email = user?.email || profile?.email;
    if (!email) return;
    setSendingReset(true);
    try {
      await sendPasswordResetEmail(auth, email);
      onNotify(`Password reset link sent to ${email}.`, 'success');
    } catch {
      onNotify('Could not send password reset email right now.', 'error');
    } finally {
      setSendingReset(false);
    }
  };

  if (!user) {
    return (
      <div className="max-w-lg mx-auto px-4 sm:px-6 py-14">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center space-y-5">
          <div className="mx-auto w-14 h-14 rounded-2xl bg-[#0F172A] text-[#FACC15] flex items-center justify-center">
            <UserIcon className="w-7 h-7" />
          </div>
          <div className="space-y-1.5">
            <h1 className="text-xl font-bold text-slate-900 dark:text-white">Your Profile</h1>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Sign in to view your account details, test progress, and pass status.
            </p>
          </div>
          <button
            type="button"
            onClick={onSignIn}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-bold text-[#0F172A] bg-[#FACC15] hover:bg-[#EAB308] rounded-xl transition-colors cursor-pointer"
          >
            Sign In
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    );
  }

  const displayName = profile?.displayName || user.displayName || 'Student';
  const email = profile?.email || user.email || '';
  const locationText = [profile?.city, profile?.state].filter(Boolean).join(', ');
  const tierMeta = isAdmin
    ? getGovernanceTierMeta(
        adminAccess.isRootOwner ? 0 : adminAccess.level,
        adminAccess.isPrimaryFounder
      )
    : null;

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-6">
      {/* Compact Identity Header */}
      <section
        className={`rounded-2xl p-5 sm:p-6 ${
          myOfficialTheme
            ? `${myOfficialTheme.cardHeaderClass} ${myOfficialTheme.cardBorderClass} shadow-md`
            : 'border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900'
        }`}
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            <div
              className={`w-14 h-14 rounded-xl flex items-center justify-center text-xl font-bold overflow-hidden shrink-0 ${
                myOfficialTheme
                  ? myOfficialTheme.avatarBoxClass
                  : 'bg-[#0F172A] text-[#FACC15]'
              }`}
            >
              {myOfficialIdentity ? (
                <OfficialTierIcon identity={myOfficialIdentity} className="w-7 h-7" />
              ) : user.photoURL ? (
                <img
                  src={user.photoURL}
                  alt={displayName}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              ) : (
                displayName.charAt(0).toUpperCase()
              )}
            </div>

            <div className="min-w-0 space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <h1
                  className={`text-lg sm:text-xl font-bold truncate ${
                    myOfficialTheme ? 'text-white' : 'text-slate-900 dark:text-white'
                  }`}
                >
                  {displayName}
                </h1>
                {!myOfficialIdentity && publicCompetitive && (
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-bold rounded-md border ${getTierColorClasses(
                      publicCompetitive.tier
                    )}`}
                  >
                    <Award className="w-3 h-3" />
                    {publicCompetitive.tier} · {publicCompetitive.rating}
                  </span>
                )}
              </div>

              {/* Clearly Visible @username Identity Line */}
              <div className="flex flex-wrap items-center gap-2">
                {effectiveHandle ? (
                  <>
                    {myOfficialIdentity ? (
                      <OfficialHandlePill
                        handle={effectiveHandle}
                        identity={myOfficialIdentity}
                        size="sm"
                      />
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-[#0F172A] dark:bg-[#FACC15] text-[#FACC15] dark:text-[#0F172A] font-mono text-xs sm:text-sm font-extrabold tracking-tight">
                        @{effectiveHandle}
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await navigator.clipboard.writeText(`@${effectiveHandle}`);
                          setCopiedMyHandle(true);
                          onNotify(`Copied @${effectiveHandle}`, 'success');
                          window.setTimeout(() => setCopiedMyHandle(false), 1800);
                        } catch {
                          onNotify('Copy failed.', 'error');
                        }
                      }}
                      className={`inline-flex items-center gap-1 text-[11px] font-semibold cursor-pointer ${
                        myOfficialTheme
                          ? 'text-white/80 hover:text-[#FACC15]'
                          : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-[#FACC15]'
                      }`}
                    >
                      {copiedMyHandle ? (
                        <Check className="w-3 h-3 text-emerald-400" />
                      ) : (
                        <Copy className="w-3 h-3" />
                      )}
                      {copiedMyHandle ? 'Copied' : 'Copy username'}
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() =>
                      onRequestUsernameSetup ? onRequestUsernameSetup() : setActiveSection('edit')
                    }
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#FACC15] hover:bg-[#EAB308] text-[#0F172A] text-xs font-extrabold cursor-pointer"
                  >
                    <AtSign className="w-3.5 h-3.5" />
                    Register Your @username
                  </button>
                )}
              </div>

              <div
                className={`flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs ${
                  myOfficialTheme ? 'text-white/75' : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                <span className="truncate">{email}</span>
                {myOfficialTheme ? (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-semibold text-white/90">
                      {myOfficialTheme.roleSubtitle}
                    </span>
                  </>
                ) : (
                  <>
                    {tierMeta && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-semibold text-[#CA8A04] dark:text-[#FACC15]">
                          {tierMeta.shortBadge}
                        </span>
                      </>
                    )}
                    <span aria-hidden="true">·</span>
                    <span
                      className={
                        activePass
                          ? 'font-medium text-emerald-700 dark:text-emerald-400'
                          : 'text-slate-500 dark:text-slate-400'
                      }
                    >
                      {activePass ? profile?.activePassName || 'Active Pass' : 'Free Plan'}
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onSignOut}
            className={`inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-xl transition-colors cursor-pointer shrink-0 self-start sm:self-center whitespace-nowrap ${
              myOfficialTheme
                ? 'text-white border border-white/25 hover:bg-white/10'
                : 'text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign Out
          </button>
        </div>
      </section>

      {/* Search Other Users by @username directly inside Profile */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
              <Search className="w-4 h-4 text-[#CA8A04] dark:text-[#FACC15]" />
              Search Other Users by @username
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Find aspirants by handle to view their competitive profile, marks, and send 1v1 challenges.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate({ view: 'rivals' })}
            className="text-xs font-semibold text-[#CA8A04] dark:text-[#FACC15] hover:underline cursor-pointer"
          >
            Open Rivals Arena →
          </button>
        </div>

        <div className="relative">
          <AtSign className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={userSearchQuery}
            onChange={(e) => setUserSearchQuery(e.target.value)}
            placeholder="Type a @username to search users (e.g. rahul, upsc_27)..."
            aria-label="Search other users by username"
            className="w-full pl-10 pr-10 py-2.5 text-sm font-mono font-semibold bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:border-[#0F172A] dark:focus:border-[#FACC15]"
          />
          {searchingUsers ? (
            <Loader2 className="w-4 h-4 text-[#EAB308] animate-spin absolute right-3.5 top-1/2 -translate-y-1/2" />
          ) : userSearchQuery ? (
            <button
              type="button"
              onClick={() => setUserSearchQuery('')}
              aria-label="Clear user search"
              className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white absolute right-2.5 top-1/2 -translate-y-1/2 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          ) : null}
        </div>

        {hasSearchedUsers && (
          <div className="space-y-2 pt-1">
            {userSearchResults.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400 px-1 py-2">
                No users found starting with <span className="font-mono font-bold">@{normalizeUsernameInput(userSearchQuery)}</span>.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
                {userSearchResults.map((rival) => {
                  const rivalOfficial = resolveOfficialIdentityFromPublicProfile(rival);
                  if (rivalOfficial) {
                    const rTheme = getOfficialTierTheme(rivalOfficial);
                    return (
                      <button
                        key={rival.usernameLower}
                        type="button"
                        onClick={() => setSelectedRival(rival)}
                        className="w-full px-3.5 py-3 text-left bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800/80 transition-colors flex items-center justify-between gap-3 cursor-pointer"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div
                            className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${rTheme.avatarBoxClass}`}
                          >
                            <OfficialTierIcon identity={rivalOfficial} className="w-4 h-4" />
                          </div>
                          <div className="min-w-0 space-y-1">
                            <p className="text-sm font-extrabold text-slate-900 dark:text-white truncate">
                              {rTheme.badgeLabel}
                            </p>
                            <OfficialHandlePill
                              handle={rival.usernameLower}
                              identity={rivalOfficial}
                              showRole={false}
                              size="xs"
                            />
                          </div>
                        </div>
                        <span className={`inline-flex items-center gap-1 text-xs font-bold shrink-0 ${rTheme.accentTextClass}`}>
                          Official
                          <ArrowRight className="w-3.5 h-3.5" />
                        </span>
                      </button>
                    );
                  }
                  return (
                    <button
                      key={rival.usernameLower}
                      type="button"
                      onClick={() => setSelectedRival(rival)}
                      className="w-full px-3.5 py-3 text-left bg-white dark:bg-slate-900 hover:bg-[#FEFCE8] dark:hover:bg-slate-800 transition-colors flex items-center justify-between gap-3 cursor-pointer"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-9 h-9 rounded-xl bg-[#0F172A] dark:bg-[#FACC15] text-[#FACC15] dark:text-[#0F172A] flex items-center justify-center text-xs font-extrabold shrink-0">
                          {rival.avatarInitials}
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-slate-900 dark:text-white truncate">
                            {rival.displayName}{' '}
                            <span className="font-mono text-xs font-bold text-[#CA8A04] dark:text-[#FACC15]">
                              @{rival.usernameLower}
                            </span>
                          </p>
                          <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                            {rival.targetExam} · {rival.tier} · {rival.rating} Rating · {rival.stats.overallAccuracy.toFixed(0)}% acc
                          </p>
                        </div>
                      </div>
                      <span className="inline-flex items-center gap-1 text-xs font-bold text-[#0F172A] dark:text-[#FACC15] shrink-0">
                        View
                        <ArrowRight className="w-3.5 h-3.5" />
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </section>

      {/* Focused Sub-Page Switcher */}
      <div
        role="tablist"
        aria-label="Profile sections"
        className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-xl w-full sm:w-fit"
      >
        {(
          myOfficialIdentity
            ? ([
                { id: 'overview', label: 'Official Overview' },
                { id: 'edit', label: 'Account Settings' },
              ] as const)
            : ([
                { id: 'overview', label: 'Overview' },
                { id: 'edit', label: 'Edit Details' },
                { id: 'pass', label: 'Pass & Wallet' },
              ] as const)
        ).map((tab) => {
          const active = activeSection === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveSection(tab.id)}
              className={`flex-1 sm:flex-initial px-4 py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                active
                  ? 'bg-[#0F172A] text-[#FACC15] dark:bg-[#FACC15] dark:text-[#0F172A] shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* PAGE 1: OVERVIEW (Official Authority View for Admins; Minimal Metrics for Aspirants) */}
      {activeSection === 'overview' && (
        <div className="space-y-6">
          {myOfficialIdentity && myOfficialTheme ? (
            <div
              className={`rounded-2xl bg-white dark:bg-slate-900 p-5 space-y-2 ${myOfficialTheme.cardBorderClass}`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className={`text-xs font-extrabold uppercase tracking-wider ${myOfficialTheme.accentTextClass}`}>
                  {myOfficialTheme.badgeLabel}
                </span>
                <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  {myOfficialTheme.roleSubtitle}
                </span>
              </div>
              <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                {myOfficialTheme.authorityLine}
              </p>
            </div>
          ) : (
            /* Minimal 3-Metric Strip for Regular Students Only */
            <div className="grid grid-cols-3 divide-x divide-slate-200 dark:divide-slate-800 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
              <div className="p-4 sm:p-5 text-center">
                <p className="text-xs text-slate-500 dark:text-slate-400">Tests Taken</p>
                <p className="mt-1 text-xl sm:text-2xl font-mono font-bold text-slate-900 dark:text-white tabular-nums">
                  {gameProfile.testsCompleted}
                </p>
              </div>
              <div className="p-4 sm:p-5 text-center">
                <p className="text-xs text-slate-500 dark:text-slate-400">Avg Accuracy</p>
                <p className="mt-1 text-xl sm:text-2xl font-mono font-bold text-slate-900 dark:text-white tabular-nums">
                  {gameProfile.avgAccuracyPct}%
                </p>
              </div>
              <div className="p-4 sm:p-5 text-center">
                <p className="text-xs text-slate-500 dark:text-slate-400">Daily Streak</p>
                <p className="mt-1 text-xl sm:text-2xl font-mono font-bold text-[#CA8A04] dark:text-[#FACC15] tabular-nums">
                  {gameProfile.currentStreakDays}d
                </p>
              </div>
            </div>
          )}

          {/* Minimal Account Details Table */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800">
            <div className="px-5 py-3.5 flex items-center justify-between gap-4 text-sm">
              <span className="text-slate-500 dark:text-slate-400">Full Name</span>
              <span className="font-semibold text-slate-900 dark:text-white text-right">
                {displayName}
              </span>
            </div>
            <div className="px-5 py-3.5 flex items-center justify-between gap-4 text-sm">
              <span className="text-slate-500 dark:text-slate-400">
                {myOfficialIdentity ? 'Official Username' : 'Username'}
              </span>
              {effectiveHandle ? (
                myOfficialIdentity ? (
                  <OfficialHandlePill
                    handle={effectiveHandle}
                    identity={myOfficialIdentity}
                    size="xs"
                  />
                ) : (
                  <span className="font-mono text-xs sm:text-sm font-bold text-[#0F172A] dark:text-[#FACC15]">
                    @{effectiveHandle}
                  </span>
                )
              ) : (
                <button
                  type="button"
                  onClick={() => setActiveSection('edit')}
                  className="text-xs font-semibold text-[#CA8A04] dark:text-[#FACC15] hover:underline cursor-pointer"
                >
                  Set @username →
                </button>
              )}
            </div>
            <div className="px-5 py-3.5 flex items-center justify-between gap-4 text-sm">
              <span className="text-slate-500 dark:text-slate-400">Email</span>
              <span className="font-mono text-xs sm:text-sm text-slate-900 dark:text-white text-right truncate">
                {email}
              </span>
            </div>
            {profile?.phone && (
              <div className="px-5 py-3.5 flex items-center justify-between gap-4 text-sm">
                <span className="text-slate-500 dark:text-slate-400">Mobile</span>
                <span className="font-mono text-xs sm:text-sm text-slate-900 dark:text-white tabular-nums">
                  {profile.phone}
                </span>
              </div>
            )}
            {locationText && (
              <div className="px-5 py-3.5 flex items-center justify-between gap-4 text-sm">
                <span className="text-slate-500 dark:text-slate-400">Location</span>
                <span className="text-slate-900 dark:text-white text-right">{locationText}</span>
              </div>
            )}
            {!myOfficialIdentity && (
              <div className="px-5 py-3.5 flex items-center justify-between gap-4 text-sm">
                <span className="text-slate-500 dark:text-slate-400">Pass Status</span>
                <button
                  type="button"
                  onClick={() => setActiveSection('pass')}
                  className="inline-flex items-center gap-1 font-semibold text-[#CA8A04] dark:text-[#FACC15] hover:underline cursor-pointer"
                >
                  <span>
                    {activePass
                      ? `${profile?.activePassName || 'Active Pass'} (${daysLeft}d left)`
                      : 'Free Plan'}
                  </span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            {myOfficialIdentity ? (
              <button
                type="button"
                onClick={() => onNavigate({ view: 'admin' })}
                className="text-xs font-semibold text-[#CA8A04] dark:text-[#FACC15] hover:underline cursor-pointer"
              >
                Open Admin Control Panel →
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onNavigate({ view: 'history' })}
                className="text-xs font-semibold text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
              >
                View Test History →
              </button>
            )}
            <button
              type="button"
              onClick={() => setActiveSection('edit')}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-[#0F172A] bg-[#FACC15] hover:bg-[#EAB308] rounded-xl transition-colors cursor-pointer"
            >
              Edit Profile Details
            </button>
          </div>
        </div>
      )}

      {/* PAGE 2: EDIT DETAILS (Minimal Necessary Fields Only) */}
      {activeSection === 'edit' && (
        <form
          onSubmit={(e) => void handleSaveProfile(e)}
          className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5"
        >
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">Edit Details</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Update your name, contact number, or location.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Full Name *
              </label>
              <input
                type="text"
                required
                pattern="[^\d]{2,80}"
                title={NAME_RULE_HINT}
                value={fullName}
                onKeyDown={blockDigitsKeyDown}
                onChange={(e) => setFullName(sanitizeNameInput(e.target.value))}
                placeholder="Your full name"
                className="w-full px-3.5 py-2.5 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-white border border-slate-300 dark:border-slate-700 rounded-xl focus:outline-none focus:border-[#EAB308]"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Mobile Number (Optional)
              </label>
              <div className="flex gap-2">
                <span className="inline-flex items-center px-3 py-2.5 text-xs font-mono font-semibold border border-slate-300 dark:border-slate-700 rounded-xl bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-300">
                  +91
                </span>
                <input
                  type="tel"
                  inputMode="numeric"
                  pattern="[0-9]{10}"
                  maxLength={10}
                  title={PHONE_RULE_HINT}
                  value={phoneDigits}
                  onKeyDown={(e) => blockLettersKeyDown(e, false)}
                  onChange={(e) => setPhoneDigits(sanitizePhoneInput(e.target.value, 10))}
                  placeholder="10-digit mobile number"
                  className="flex-1 px-3.5 py-2.5 text-sm font-mono tabular-nums bg-white dark:bg-slate-950 text-slate-900 dark:text-white border border-slate-300 dark:border-slate-700 rounded-xl focus:outline-none focus:border-[#EAB308]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                State / UT
              </label>
              <select
                value={stateName}
                onChange={(e) => setStateName(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-white border border-slate-300 dark:border-slate-700 rounded-xl focus:outline-none focus:border-[#EAB308]"
              >
                {INDIAN_STATES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                City (Optional)
              </label>
              <input
                type="text"
                pattern="[^\d]{0,60}"
                title={CITY_RULE_HINT}
                value={city}
                onKeyDown={blockDigitsKeyDown}
                onChange={(e) => setCity(sanitizeCityInput(e.target.value))}
                placeholder="e.g. Bengaluru"
                className="w-full px-3.5 py-2.5 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-white border border-slate-300 dark:border-slate-700 rounded-xl focus:outline-none focus:border-[#EAB308]"
              />
            </div>
          </div>

          <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
            {isPasswordAccount ? (
              <button
                type="button"
                disabled={sendingReset}
                onClick={() => void handleSendPasswordReset()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-xl transition-colors cursor-pointer disabled:opacity-60"
              >
                <KeyRound className="w-3.5 h-3.5" />
                {sendingReset ? 'Sending...' : 'Reset Password'}
              </button>
            ) : (
              <span className="text-xs text-slate-500 dark:text-slate-400 inline-flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                Signed in with Google
              </span>
            )}

            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-bold text-[#0F172A] bg-[#FACC15] hover:bg-[#EAB308] rounded-xl transition-colors cursor-pointer disabled:opacity-60"
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              {saving ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </form>
      )}

      {/* Competitive Identity & Privacy Controls (inside Edit Details) */}
      {activeSection === 'edit' && (
        <form
          onSubmit={(e) => void handleSaveCompetitiveIdentity(e)}
          className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                {myOfficialIdentity ? (
                  <OfficialTierIcon identity={myOfficialIdentity} className="w-4 h-4 text-[#CA8A04] dark:text-[#FACC15]" />
                ) : (
                  <Swords className="w-4 h-4 text-[#CA8A04] dark:text-[#FACC15]" />
                )}
                {myOfficialIdentity
                  ? 'Official Username & Visibility'
                  : 'Username & Privacy'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {myOfficialIdentity
                  ? 'Your official username is permanently locked and displayed without student scores or rankings.'
                  : isHandleLocked
                  ? 'Your @username is permanently locked after registration. You can update your target exam and privacy settings below.'
                  : 'Choose your permanent @username carefully — once registered, it cannot be changed.'}
              </p>
            </div>
            {!myOfficialIdentity && publicCompetitive && (
              <span className="font-mono text-xs font-bold text-[#CA8A04] dark:text-[#FACC15] tabular-nums shrink-0">
                {publicCompetitive.rating} · {publicCompetitive.tier}
              </span>
            )}
          </div>

          <div className={`grid grid-cols-1 ${myOfficialIdentity ? '' : 'sm:grid-cols-2'} gap-4`}>
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                {myOfficialIdentity ? 'Official Username' : 'Username'}{' '}
                {isHandleLocked ? '(Locked)' : ''}
              </label>
              {isHandleLocked ? (
                <>
                  <div className="relative flex items-center">
                    <AtSign className="w-4 h-4 text-slate-400 absolute left-3 pointer-events-none" />
                    <input
                      type="text"
                      value={effectiveHandle}
                      readOnly
                      disabled
                      aria-label="Locked username"
                      className="w-full pl-9 pr-9 py-2.5 text-sm font-mono font-bold bg-slate-100 dark:bg-slate-800/80 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded-xl cursor-not-allowed select-all"
                    />
                    <Lock className="w-4 h-4 text-slate-400 absolute right-3 pointer-events-none" />
                  </div>
                  <p className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1">
                    <Lock className="w-3 h-3 shrink-0" />
                    Permanent username — cannot be edited once registered.
                  </p>
                </>
              ) : (
                <>
                  <div className="relative flex items-center">
                    <AtSign className="w-4 h-4 text-slate-400 absolute left-3 pointer-events-none" />
                    <input
                      type="text"
                      value={handleInput}
                      onChange={(e) => setHandleInput(normalizeUsernameInput(e.target.value))}
                      placeholder="your_handle"
                      maxLength={20}
                      className="w-full pl-9 pr-9 py-2.5 text-sm font-mono font-semibold bg-white dark:bg-slate-950 text-slate-900 dark:text-white border border-slate-300 dark:border-slate-700 rounded-xl focus:outline-none focus:border-[#EAB308]"
                    />
                    <div className="absolute right-3 flex items-center">
                      {checkingHandle ? (
                        <Loader2 className="w-4 h-4 text-slate-400 animate-spin" />
                      ) : handleCheck?.checkedFor === normalizeUsernameInput(handleInput) ? (
                        handleCheck.available ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                        ) : (
                          <AlertCircle className="w-4 h-4 text-rose-500" />
                        )
                      ) : null}
                    </div>
                  </div>
                  <p className="mt-1 text-[11px] min-h-[16px]">
                    {checkingHandle ? (
                      <span className="text-slate-500">Checking availability...</span>
                    ) : handleCheck?.checkedFor === normalizeUsernameInput(handleInput) ? (
                      handleCheck.available ? (
                        <span className="text-emerald-700 dark:text-emerald-400 font-medium">
                          @{handleCheck.checkedFor} is available (permanent once claimed)
                        </span>
                      ) : (
                        <span className="text-rose-600 dark:text-rose-400 font-medium">
                          {handleCheck.reason}
                        </span>
                      )
                    ) : (
                      <span className="text-slate-500 dark:text-slate-400">
                        3–20 lowercase letters, numbers, or underscores · permanent once claimed
                      </span>
                    )}
                  </p>
                  <div className="mt-2 flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setHandleSuggestionSeed((s) => s + 1)}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#CA8A04] dark:text-[#FACC15] hover:underline cursor-pointer mr-1"
                    >
                      <Sparkles className="w-3 h-3" />
                      Suggest:
                    </button>
                    {editHandleSuggestions.map((sug) => (
                      <button
                        key={sug}
                        type="button"
                        onClick={() => setHandleInput(sug)}
                        className="px-2 py-0.5 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 hover:border-[#EAB308] font-mono text-[11px] font-semibold text-slate-700 dark:text-slate-300 cursor-pointer"
                      >
                        @{sug}
                      </button>
                    ))}
                  </div>
                </>
              )}
            </div>

            {!myOfficialIdentity && (
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Competitive Target Exam
                </label>
                <select
                  value={competitiveTargetExam}
                  onChange={(e) => setCompetitiveTargetExam(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-white border border-slate-300 dark:border-slate-700 rounded-xl focus:outline-none focus:border-[#EAB308]"
                >
                  {COMPETITIVE_TARGET_EXAMS.map((exam) => (
                    <option key={exam} value={exam}>
                      {exam}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          <div className={`grid grid-cols-1 ${myOfficialIdentity ? '' : 'sm:grid-cols-2'} gap-3 pt-1`}>
            <label className="flex items-start justify-between gap-3 p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 cursor-pointer">
              <div>
                <p className="text-xs font-bold text-slate-900 dark:text-white">
                  {myOfficialIdentity ? 'Searchable Official Handle' : 'Public Competitive Profile'}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  {myOfficialIdentity
                    ? 'Allow users to find your verified official handle via @username search (never appears on student leaderboards).'
                    : 'Show in Find Rivals search & Leaderboard (email is never shared).'}
                </p>
              </div>
              <input
                type="checkbox"
                checked={isPublicProfile}
                onChange={(e) => setIsPublicProfile(e.target.checked)}
                className="mt-0.5 w-4 h-4 accent-[#0F172A] dark:accent-[#FACC15]"
              />
            </label>

            {!myOfficialIdentity && (
              <label className="flex items-start justify-between gap-3 p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 cursor-pointer">
                <div>
                  <p className="text-xs font-bold text-slate-900 dark:text-white">
                    Allow Rival Challenges
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    Let other aspirants invite you to 1v1 Live &amp; Async duels.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={allowChallenges}
                  onChange={(e) => setAllowChallenges(e.target.checked)}
                  className="mt-0.5 w-4 h-4 accent-[#0F172A] dark:accent-[#FACC15]"
                />
              </label>
            )}
          </div>

          <div className="flex justify-end pt-2 border-t border-slate-100 dark:border-slate-800">
            <button
              type="submit"
              disabled={
                savingHandle ||
                (!isHandleLocked &&
                  (checkingHandle ||
                    (Boolean(handleCheck) &&
                      handleCheck?.checkedFor === normalizeUsernameInput(handleInput) &&
                      !handleCheck.available)))
              }
              className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-bold text-[#0F172A] bg-[#FACC15] hover:bg-[#EAB308] disabled:bg-slate-200 dark:disabled:bg-slate-800 disabled:text-slate-400 rounded-xl transition-colors cursor-pointer disabled:cursor-not-allowed"
            >
              {savingHandle ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Save className="w-4 h-4" />
              )}
              {savingHandle
                ? 'Saving...'
                : isHandleLocked
                ? myOfficialIdentity
                  ? 'Save Directory Setting'
                  : 'Save Privacy & Exam Settings'
                : 'Register Permanent @username'}
            </button>
          </div>
        </form>
      )}

      {/* PAGE 3: PASS & WALLET (Separated cleanly from Profile Overview) */}
      {activeSection === 'pass' && (
        <div className="space-y-5">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5">
            <div className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
              <div className="pb-3.5 flex items-center justify-between gap-4">
                <span className="text-slate-500 dark:text-slate-400">Current Pass</span>
                <span
                  className={`font-bold ${
                    activePass
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-slate-900 dark:text-white'
                  }`}
                >
                  {activePass ? profile?.activePassName || 'Active Pass' : 'Free Plan'}
                </span>
              </div>
              {activePass && (
                <div className="py-3.5 flex items-center justify-between gap-4">
                  <span className="text-slate-500 dark:text-slate-400">Valid Until</span>
                  <span className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
                    {expiryShort} ({daysLeft}d left)
                  </span>
                </div>
              )}
              <div className="pt-3.5 flex items-center justify-between gap-4">
                <span className="text-slate-500 dark:text-slate-400">Wallet Balance</span>
                <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                  ₹{walletBalanceInr}
                </span>
              </div>
            </div>
          </div>

          {pointsCash.enabled && (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                    Study Points to Wallet Cash
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {pointsCash.pointsPerCashUnit} points = ₹{pointsCash.rupeesPerCashUnit} wallet
                    cash
                  </p>
                </div>
                <span className="font-mono text-sm font-bold text-[#CA8A04] dark:text-[#FACC15] tabular-nums">
                  {pointsCash.availablePoints} pts
                </span>
              </div>

              <button
                type="button"
                disabled={!pointsCash.canConvertNow || convertingPoints}
                onClick={() => void handleConvertPointsToCash()}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-bold text-[#0F172A] bg-[#FACC15] hover:bg-[#EAB308] disabled:bg-slate-100 dark:disabled:bg-slate-800 disabled:text-slate-400 rounded-xl transition-colors cursor-pointer disabled:cursor-not-allowed"
              >
                {convertingPoints ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <ArrowRightLeft className="w-4 h-4" />
                )}
                {convertingPoints
                  ? 'Converting...'
                  : pointsCash.canConvertNow
                  ? `Convert ${pointsCash.convertiblePoints} Points to ₹${pointsCash.convertibleRupees}`
                  : `Earn ${Math.max(0, pointsCash.minPointsToConvert - pointsCash.availablePoints)} more points to convert`}
              </button>
            </div>
          )}
        </div>
      )}
      {/* Competitive Rival Profile Modal opened from Profile's User Search */}
      <RivalProfileModal
        rival={selectedRival}
        myPublicProfile={publicCompetitive || myPublicProfile}
        myUid={user.uid}
        myChallenges={myChallenges}
        tests={tests}
        upscNodes={upscNodes}
        onClose={() => setSelectedRival(null)}
        onRequestUsernameSetup={() => {
          setSelectedRival(null);
          if (onRequestUsernameSetup) onRequestUsernameSetup();
          else setActiveSection('edit');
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
