import React, { useEffect, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import { motion } from 'motion/react';
import {
  ArrowRightLeft,
  Award,
  Banknote,
  CheckCircle2,
  Coins,
  Crown,
  FileText,
  Flame,
  Gift,
  GraduationCap,
  Headphones,
  KeyRound,
  Loader2,
  LogOut,
  Mail,
  MapPin,
  Phone,
  Save,
  Scale,
  Shield,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Target,
  Ticket,
  Trophy,
  User as UserIcon,
  Wallet,
  Zap,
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
  ALL_EXAM_CATEGORIES,
  EXAM_CATEGORY_LABELS,
  formatDateShort,
  getDaysRemaining,
  getGovernanceTierMeta,
  hasActivePass,
  type AdminAccessContext,
  type AppRoute,
  type ExamCategory,
  type SiteSettings,
  type TestAttempt,
  type UserProfile,
} from '../types/platform';
import { INDIAN_STATES, QUALIFICATIONS } from './AuthModal';

interface ProfilePageProps {
  user: User | null;
  profile: UserProfile | null;
  siteSettings: SiteSettings;
  userAttempts: TestAttempt[];
  walletBalanceInr: number;
  isAdmin: boolean;
  adminAccess: AdminAccessContext;
  onNavigate: (route: AppRoute) => void;
  onOpenPermissions: () => void;
  onSignIn: () => void;
  onSignOut: () => void;
  onNotify: (message: string, tone?: 'success' | 'error') => void;
}

export const ProfilePage: React.FC<ProfilePageProps> = ({
  user,
  profile,
  siteSettings,
  userAttempts,
  walletBalanceInr,
  isAdmin,
  adminAccess,
  onNavigate,
  onOpenPermissions,
  onSignIn,
  onSignOut,
  onNotify,
}) => {
  const [fullName, setFullName] = useState('');
  const [phoneDigits, setPhoneDigits] = useState('');
  const [stateName, setStateName] = useState('Karnataka');
  const [city, setCity] = useState('');
  const [targetExam, setTargetExam] = useState<ExamCategory>('banking');
  const [qualification, setQualification] = useState(QUALIFICATIONS[0]);
  const [saving, setSaving] = useState(false);
  const [sendingReset, setSendingReset] = useState(false);
  const [convertingPoints, setConvertingPoints] = useState(false);

  useEffect(() => {
    if (!profile && !user) return;
    setFullName(sanitizeNameInput(profile?.displayName || user?.displayName || ''));
    setPhoneDigits(
      sanitizePhoneInput((profile?.phone || user?.phoneNumber || '').replace(/^\+\d{1,3}/, ''), 10)
    );
    setStateName(profile?.state || 'Karnataka');
    setCity(sanitizeCityInput(profile?.city || ''));
    setTargetExam(profile?.targetExam || 'banking');
    setQualification(profile?.qualification || QUALIFICATIONS[0]);
  }, [profile, user]);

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
        `Converted ${res.convertedPoints} Points into ₹${res.creditedRupees} real Wallet Cash!`,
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
      onNotify('Full Name must contain letters only (at least 2 characters — no numbers).', 'error');
      return;
    }

    const cleanCity = sanitizeCityInput(city).trim();
    if (cleanCity.length > 0 && !isValidCityName(cleanCity)) {
      onNotify('City / District must contain letters only (no numbers allowed).', 'error');
      return;
    }

    const cleanPhone = sanitizePhoneInput(phoneDigits, 10);
    if (cleanPhone.length > 0 && !isValidPhoneDigits(cleanPhone, false)) {
      onNotify('Mobile Number must be 10 digits only (no alphabets allowed), or leave blank.', 'error');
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
        targetExam,
        qualification,
      });
      try {
        await updateProfile(user, { displayName: cleanName });
      } catch {
        // Non-fatal auth displayName sync
      }
      onNotify('Your student profile has been updated!', 'success');
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Unable to save profile changes right now.',
        'error'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleSendPasswordReset = async () => {
    const email = user?.email || profile?.email;
    if (!email) return;
    setSendingReset(true);
    try {
      await sendPasswordResetEmail(auth, email);
      onNotify(`Password reset email sent to ${email}.`, 'success');
    } catch {
      onNotify('Could not send password reset email right now. Please retry shortly.', 'error');
    } finally {
      setSendingReset(false);
    }
  };

  if (!user) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-12">
        <div className="rounded-3xl border-2 border-[#FACC15] bg-white p-8 sm:p-10 text-center space-y-5 shadow-lg">
          <div className="mx-auto w-16 h-16 rounded-2xl bg-[#0F172A] text-[#FACC15] flex items-center justify-center shadow-md">
            <UserIcon className="w-8 h-8" />
          </div>
          <div className="space-y-2">
            <h1 className="text-2xl font-extrabold text-[#0F172A]">Your Aspirant Profile</h1>
            <p className="text-sm text-slate-600 max-w-md mx-auto leading-relaxed">
              Sign in with Google or Email &amp; Password to manage your exam preferences, track XP
              ranks &amp; streak shields, view your active pass, and claim referral rewards.
            </p>
          </div>
          <button
            type="button"
            onClick={onSignIn}
            className="inline-flex items-center gap-2 px-6 py-3 text-sm font-extrabold text-[#0F172A] bg-[#FACC15] hover:bg-[#EAB308] rounded-2xl shadow-sm transition-colors cursor-pointer"
          >
            <Sparkles className="w-4 h-4" />
            Sign In to View Profile
          </button>
        </div>
      </div>
    );
  }

  const displayName = profile?.displayName || user.displayName || 'Aspirant';
  const email = profile?.email || user.email || '';
  const tierMeta = isAdmin
    ? getGovernanceTierMeta(
        adminAccess.isRootOwner ? 0 : adminAccess.level,
        adminAccess.isPrimaryFounder
      )
    : null;

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
      {/* GAMIFIED HERO ASPIRANT IDENTITY CARD */}
      <motion.section
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        className="relative overflow-hidden rounded-3xl bg-[#0F172A] border-2 border-[#FACC15] p-6 sm:p-8 text-white shadow-[0_14px_40px_-14px_rgba(15,23,42,0.55)]"
      >
        <div className="pointer-events-none absolute -right-12 -top-12 w-56 h-56 rounded-full bg-[#FACC15]/15 blur-3xl" />

        <div className="relative flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="flex flex-col sm:flex-row sm:items-center gap-4">
            <div className="relative w-20 h-20 rounded-2xl bg-[#FACC15] text-[#0F172A] flex items-center justify-center text-2xl font-extrabold overflow-hidden shrink-0 border-2 border-white/20 shadow-lg">
              {user.photoURL ? (
                <img
                  src={user.photoURL}
                  alt={displayName}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              ) : (
                displayName.charAt(0).toUpperCase()
              )}
              <span className="absolute -bottom-1 -right-1 px-2 py-0.5 rounded-lg bg-[#0F172A] border border-[#FACC15] text-[#FACC15] font-mono text-[10px] font-extrabold">
                LVL {gameProfile.level}
              </span>
            </div>

            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight">{displayName}</h1>
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-[#FACC15] text-[#0F172A] text-[11px] font-extrabold">
                  <Award className="w-3.5 h-3.5" />
                  {gameProfile.title}
                </span>
                {tierMeta && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 text-[11px] font-bold">
                    <Crown className="w-3 h-3" />
                    {tierMeta.shortBadge}
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-300">
                <span className="inline-flex items-center gap-1.5">
                  <Mail className="w-3.5 h-3.5 text-[#FACC15]" />
                  {email}
                </span>
                <span className="inline-flex items-center gap-1 text-emerald-300 font-semibold">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  {isPasswordAccount ? 'Email & Password' : 'Google Verified'}
                </span>
                {profile?.targetExam && (
                  <span className="inline-flex items-center gap-1 text-amber-200 font-semibold">
                    <Target className="w-3.5 h-3.5" />
                    Target: {EXAM_CATEGORY_LABELS[profile.targetExam]}
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Gamified Stats Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 shrink-0">
            <div className="rounded-2xl bg-slate-800/80 border border-slate-700 px-3.5 py-2.5 text-center">
              <p className="text-[10px] font-mono uppercase text-slate-400">Total XP</p>
              <p className="text-lg font-mono font-extrabold text-[#FACC15] tabular-nums">
                {gameProfile.totalXp}
              </p>
            </div>
            <div className="rounded-2xl bg-slate-800/80 border border-slate-700 px-3.5 py-2.5 text-center">
              <p className="text-[10px] font-mono uppercase text-slate-400">Streak</p>
              <p className="text-lg font-mono font-extrabold text-white tabular-nums inline-flex items-center gap-1">
                <Flame className="w-4 h-4 text-[#FACC15] fill-current" />
                {gameProfile.currentStreakDays}d
              </p>
            </div>
            <div className="rounded-2xl bg-slate-800/80 border border-slate-700 px-3.5 py-2.5 text-center">
              <p className="text-[10px] font-mono uppercase text-slate-400">Tests Done</p>
              <p className="text-lg font-mono font-extrabold text-white tabular-nums">
                {gameProfile.testsCompleted}
              </p>
            </div>
            <div className="rounded-2xl bg-slate-800/80 border border-slate-700 px-3.5 py-2.5 text-center">
              <p className="text-[10px] font-mono uppercase text-slate-400">Avg Acc</p>
              <p className="text-lg font-mono font-extrabold text-emerald-400 tabular-nums">
                {gameProfile.avgAccuracyPct}%
              </p>
            </div>
          </div>
        </div>

        {/* Live XP Progress Bar */}
        <div className="relative mt-6 pt-4 border-t border-slate-800 space-y-1.5">
          <div className="flex items-center justify-between text-xs font-mono">
            <span className="text-slate-300">
              Level {gameProfile.level} · {gameProfile.title}
            </span>
            <span className="text-[#FACC15] font-bold">
              {gameProfile.levelProgressPct}% to Level {gameProfile.level + 1}
              {gameProfile.nextLevelTitle ? ` (${gameProfile.nextLevelTitle})` : ''}
            </span>
          </div>
          <div className="h-2.5 rounded-full bg-slate-800 overflow-hidden border border-slate-700">
            <motion.div
              initial={{ width: 0 }}
              animate={{ width: `${Math.max(4, gameProfile.levelProgressPct)}%` }}
              transition={{ duration: 0.9, ease: [0.16, 1, 0.3, 1] }}
              className="h-full rounded-full bg-gradient-to-r from-[#EAB308] via-[#FACC15] to-emerald-400"
            />
          </div>
        </div>
      </motion.section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* LEFT COLUMN: EDITABLE STUDENT DETAILS + MILESTONE BADGES */}
        <div className="lg:col-span-7 space-y-6">
          <form
            onSubmit={(e) => void handleSaveProfile(e)}
            className="rounded-3xl border border-[#FDE68A] bg-white p-6 space-y-5 shadow-xs"
          >
            <div className="flex items-center justify-between gap-3 pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-[#FEF9C3] border border-[#FDE68A] text-[#0F172A] flex items-center justify-center">
                  <GraduationCap className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-base font-extrabold text-[#0F172A]">
                    Personal &amp; Exam Profile
                  </h2>
                  <p className="text-xs text-slate-500">
                    Used to tailor your Quest Map, leaderboard card, and study plan
                  </p>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Full Name — Letters Only */}
              <div className="sm:col-span-2">
                <label className="block text-xs font-bold text-[#0F172A] mb-1">
                  Full Name *{' '}
                  <span className="font-normal text-[11px] text-slate-500">
                    ({NAME_RULE_HINT})
                  </span>
                </label>
                <div className="relative">
                  <UserIcon className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    required
                    pattern="[^\d]{2,80}"
                    title={NAME_RULE_HINT}
                    value={fullName}
                    onKeyDown={blockDigitsKeyDown}
                    onChange={(e) => setFullName(sanitizeNameInput(e.target.value))}
                    placeholder="e.g. Aarav Sharma"
                    className="w-full pl-9 pr-3 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-[#0F172A]"
                  />
                </div>
              </div>

              {/* State / UT */}
              <div>
                <label className="block text-xs font-bold text-[#0F172A] mb-1">State / UT</label>
                <select
                  value={stateName}
                  onChange={(e) => setStateName(e.target.value)}
                  className="w-full px-3 py-2.5 text-sm border border-slate-200 rounded-xl bg-white focus:outline-none focus:border-[#0F172A]"
                >
                  {INDIAN_STATES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>

              {/* City — Letters Only */}
              <div>
                <label className="block text-xs font-bold text-[#0F172A] mb-1">
                  City / District
                </label>
                <div className="relative">
                  <MapPin className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    pattern="[^\d]{0,60}"
                    title={CITY_RULE_HINT}
                    value={city}
                    onKeyDown={blockDigitsKeyDown}
                    onChange={(e) => setCity(sanitizeCityInput(e.target.value))}
                    placeholder="e.g. Bengaluru"
                    className="w-full pl-9 pr-3 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-[#0F172A]"
                  />
                </div>
                <p className="text-[10px] text-slate-500 mt-1">{CITY_RULE_HINT}</p>
              </div>

              {/* Target Exam */}
              <div>
                <label className="block text-xs font-bold text-[#0F172A] mb-1">Target Exam</label>
                <select
                  value={targetExam}
                  onChange={(e) => setTargetExam(e.target.value as ExamCategory)}
                  className="w-full px-3 py-2.5 text-sm border border-slate-200 rounded-xl bg-white focus:outline-none focus:border-[#0F172A]"
                >
                  {ALL_EXAM_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {EXAM_CATEGORY_LABELS[cat]}
                    </option>
                  ))}
                </select>
              </div>

              {/* Qualification */}
              <div>
                <label className="block text-xs font-bold text-[#0F172A] mb-1">Qualification</label>
                <select
                  value={qualification}
                  onChange={(e) => setQualification(e.target.value)}
                  className="w-full px-3 py-2.5 text-sm border border-slate-200 rounded-xl bg-white focus:outline-none focus:border-[#0F172A]"
                >
                  {QUALIFICATIONS.map((q) => (
                    <option key={q} value={q}>
                      {q}
                    </option>
                  ))}
                </select>
              </div>

              {/* Mobile Number — Digits Only */}
              <div className="sm:col-span-2">
                <label className="block text-xs font-bold text-[#0F172A] mb-1">
                  Mobile Number (Optional · 10 Digits){' '}
                  <span className="font-normal text-[11px] text-slate-500">
                    ({PHONE_RULE_HINT})
                  </span>
                </label>
                <div className="flex gap-2">
                  <span className="inline-flex items-center px-3 py-2.5 text-xs font-mono font-bold border border-slate-200 rounded-xl bg-[#FFFDF7] text-[#0F172A]">
                    +91
                  </span>
                  <div className="relative flex-1">
                    <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="tel"
                      inputMode="numeric"
                      pattern="[0-9]{10}"
                      maxLength={10}
                      title={PHONE_RULE_HINT}
                      value={phoneDigits}
                      onKeyDown={(e) => blockLettersKeyDown(e, false)}
                      onChange={(e) => setPhoneDigits(sanitizePhoneInput(e.target.value, 10))}
                      placeholder="9876543210 (numbers only)"
                      className="w-full pl-9 pr-3 py-2.5 text-sm font-mono tracking-wide border border-slate-200 rounded-xl focus:outline-none focus:border-[#0F172A]"
                    />
                  </div>
                </div>
              </div>
            </div>

            <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
              {isPasswordAccount ? (
                <button
                  type="button"
                  disabled={sendingReset}
                  onClick={() => void handleSendPasswordReset()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors cursor-pointer disabled:opacity-60"
                >
                  <KeyRound className="w-3.5 h-3.5" />
                  {sendingReset ? 'Sending Reset Email...' : 'Reset Account Password'}
                </button>
              ) : (
                <span className="text-[11px] text-slate-500 inline-flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                  Secured via Google Sign-In
                </span>
              )}

              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-xs sm:text-sm font-extrabold text-[#0F172A] bg-[#FACC15] hover:bg-[#EAB308] rounded-xl shadow-xs transition-colors cursor-pointer disabled:opacity-60"
              >
                {saving ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Save className="w-4 h-4" />
                )}
                {saving ? 'Saving...' : 'Save Profile Changes'}
              </button>
            </div>
          </form>

          {/* Earned Milestone Badges */}
          <div className="rounded-3xl border border-[#FDE68A] bg-white p-6 space-y-4 shadow-xs">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-extrabold text-[#0F172A] flex items-center gap-2">
                <Trophy className="w-4 h-4 text-[#CA8A04]" />
                Achievement Badges
              </h2>
              <span className="font-mono text-xs font-bold text-[#0F172A] bg-[#FEF9C3] border border-[#FDE68A] px-2.5 py-0.5 rounded-lg">
                {gameProfile.unlockedBadgeCount} / {gameProfile.badges.length} Unlocked
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {gameProfile.badges.map((badge) => (
                <div
                  key={badge.id}
                  className={`rounded-2xl border p-3.5 flex items-start gap-3 transition-colors ${
                    badge.unlocked
                      ? 'bg-[#FFFDF7] border-[#FACC15]'
                      : 'bg-slate-50 border-slate-200 opacity-65'
                  }`}
                >
                  <div
                    className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                      badge.unlocked
                        ? 'bg-[#FACC15] text-[#0F172A]'
                        : 'bg-slate-200 text-slate-500'
                    }`}
                  >
                    <Zap className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-extrabold text-[#0F172A] truncate">{badge.title}</p>
                    <p className="text-[11px] text-slate-600 leading-snug mt-0.5">
                      {badge.requirement}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* RIGHT COLUMN: POINTS→CASH VAULT, PASS, WALLET & IMPORTANT WEBSITE LINKS */}
        <div className="lg:col-span-5 space-y-6">
          {/* Gamified Points-to-Real-Money Vault Card */}
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="relative overflow-hidden rounded-3xl bg-[#0F172A] border-2 border-[#FACC15] p-6 text-white space-y-4 shadow-[0_12px_32px_-12px_rgba(234,179,8,0.45)]"
          >
            <div className="pointer-events-none absolute -right-8 -top-8 w-36 h-36 rounded-full bg-[#FACC15]/15 blur-2xl" />

            <div className="relative flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="w-10 h-10 rounded-xl bg-[#FACC15] text-[#0F172A] flex items-center justify-center shrink-0">
                  <Banknote className="w-5 h-5" />
                </span>
                <div>
                  <h2 className="text-sm font-extrabold text-white">Points → Real Money Vault</h2>
                  <p className="text-[11px] text-slate-300">
                    Every <strong className="text-[#FACC15]">{pointsCash.pointsPerCashUnit} pts</strong>{' '}
                    = <strong className="text-emerald-300">₹{pointsCash.rupeesPerCashUnit}</strong>{' '}
                    Wallet Cash
                  </p>
                </div>
              </div>
              <span className="font-mono text-[10px] font-bold uppercase px-2 py-0.5 rounded-md bg-white/10 text-[#FACC15] shrink-0">
                {pointsCash.enabled ? 'Live Rate' : 'Paused'}
              </span>
            </div>

            <div className="relative grid grid-cols-3 gap-2.5">
              <div className="rounded-xl bg-slate-800/80 border border-slate-700 p-2.5 text-center">
                <p className="text-[10px] font-mono text-slate-400 uppercase">Available</p>
                <p className="font-mono text-sm font-extrabold text-[#FACC15] tabular-nums mt-0.5">
                  {pointsCash.availablePoints} pts
                </p>
              </div>
              <div className="rounded-xl bg-slate-800/80 border border-slate-700 p-2.5 text-center">
                <p className="text-[10px] font-mono text-slate-400 uppercase">Cash Ready</p>
                <p className="font-mono text-sm font-extrabold text-emerald-400 tabular-nums mt-0.5">
                  ₹{pointsCash.convertibleRupees}
                </p>
              </div>
              <div className="rounded-xl bg-slate-800/80 border border-slate-700 p-2.5 text-center">
                <p className="text-[10px] font-mono text-slate-400 uppercase">Cashed Out</p>
                <p className="font-mono text-sm font-extrabold text-white tabular-nums mt-0.5">
                  ₹{pointsCash.alreadyCashedInr}
                </p>
              </div>
            </div>

            {/* Progress bar to next ₹10 unlock */}
            <div className="relative space-y-1.5">
              <div className="flex items-center justify-between text-[11px] font-mono">
                <span className="text-slate-300 flex items-center gap-1">
                  <Coins className="w-3.5 h-3.5 text-[#FACC15]" />
                  {pointsCash.canConvertNow
                    ? `${pointsCash.convertibleUnits} cash unit${pointsCash.convertibleUnits > 1 ? 's' : ''} ready!`
                    : `${pointsCash.pointsNeededForNextUnit} more pts to unlock ₹${pointsCash.rupeesPerCashUnit}`}
                </span>
                <span className="text-[#FACC15] font-bold">{pointsCash.progressToNextUnitPct}%</span>
              </div>
              <div className="h-2 rounded-full bg-slate-800 overflow-hidden border border-slate-700">
                <motion.div
                  initial={{ width: 0 }}
                  animate={{ width: `${Math.max(5, pointsCash.progressToNextUnitPct)}%` }}
                  transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
                  className="h-full rounded-full bg-gradient-to-r from-[#EAB308] via-[#FACC15] to-emerald-400"
                />
              </div>
            </div>

            <button
              type="button"
              disabled={!pointsCash.canConvertNow || convertingPoints}
              onClick={() => void handleConvertPointsToCash()}
              className="relative w-full inline-flex items-center justify-center gap-2 px-4 py-3 text-xs sm:text-sm font-extrabold text-[#0F172A] bg-[#FACC15] hover:bg-[#EAB308] disabled:bg-slate-700 disabled:text-slate-400 rounded-xl shadow-sm transition-colors cursor-pointer disabled:cursor-not-allowed"
            >
              {convertingPoints ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <ArrowRightLeft className="w-4 h-4" />
              )}
              {convertingPoints
                ? 'Converting into Wallet...'
                : pointsCash.canConvertNow
                ? `Convert ${pointsCash.convertiblePoints} Points → ₹${pointsCash.convertibleRupees} Cash`
                : !pointsCash.enabled
                ? 'Conversion Temporarily Paused by Admin'
                : pointsCash.remainingCapInr < pointsCash.rupeesPerCashUnit
                ? `Max ₹${pointsCash.maxCashoutCapInr} Cashout Cap Reached`
                : `Earn ${Math.max(0, pointsCash.minPointsToConvert - pointsCash.availablePoints)} more pts to unlock ₹${pointsCash.rupeesPerCashUnit}`}
            </button>

            <p className="relative text-[10px] text-slate-400 leading-relaxed">
              Converted cash credits instantly to your ScoreVault Wallet (cap ₹
              {pointsCash.maxCashoutCapInr}/student) and applies automatically toward any Exam Pass.
            </p>
          </motion.div>

          {/* Membership & Referral Wallet Card */}
          <div className="rounded-3xl border border-[#FDE68A] bg-[#FFFDF7] p-6 space-y-4 shadow-xs">
            <h2 className="text-sm font-extrabold text-[#0F172A] flex items-center gap-2">
              <Ticket className="w-4 h-4 text-[#CA8A04]" />
              Course Pass &amp; Wallet
            </h2>

            <div className="rounded-2xl bg-white border border-slate-200 p-4 space-y-2.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-500">Pass Status</span>
                <span className={`font-extrabold ${activePass ? 'text-emerald-700' : 'text-slate-900'}`}>
                  {activePass ? profile?.activePassName || 'Active Pass' : 'Free Starter Tier'}
                </span>
              </div>
              {activePass && (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-500">Valid Until</span>
                  <span className="font-mono font-bold text-[#0F172A]">
                    {expiryShort} ({daysLeft}d left)
                  </span>
                </div>
              )}
              <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100">
                <span className="text-slate-500 inline-flex items-center gap-1">
                  <Wallet className="w-3.5 h-3.5 text-emerald-600" />
                  Total Wallet Cash
                </span>
                <span className="font-mono font-extrabold text-emerald-700">₹{walletBalanceInr}</span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => onNavigate({ view: 'passes' })}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 text-xs font-extrabold text-[#0F172A] bg-[#FACC15] hover:bg-[#EAB308] rounded-xl cursor-pointer transition-colors"
              >
                <Ticket className="w-3.5 h-3.5" />
                {activePass ? 'Extend Pass' : 'Upgrade Pass'}
              </button>
              <button
                type="button"
                onClick={() => onNavigate({ view: 'refer' })}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 text-xs font-bold text-white bg-[#0F172A] hover:bg-slate-800 rounded-xl cursor-pointer transition-colors"
              >
                <Gift className="w-3.5 h-3.5 text-[#FACC15]" />
                Refer &amp; Earn
              </button>
            </div>
          </div>

          {/* Important Website Links & Support */}
          <div className="rounded-3xl border border-slate-200 bg-white p-6 space-y-4 shadow-xs">
            <div>
              <h2 className="text-sm font-extrabold text-[#0F172A]">
                Important Website Links &amp; Support
              </h2>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Policies, student support desk, and browser permission controls
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {(
                [
                  {
                    label: 'Terms & Conditions',
                    icon: FileText,
                    action: () => onNavigate({ view: 'legal', section: 'terms' }),
                  },
                  {
                    label: 'Privacy Policy (DPDP)',
                    icon: Shield,
                    action: () => onNavigate({ view: 'legal', section: 'privacy' }),
                  },
                  {
                    label: 'Refund & Cancellation',
                    icon: Scale,
                    action: () => onNavigate({ view: 'legal', section: 'refund' }),
                  },
                  {
                    label: 'Grievance & Support',
                    icon: Headphones,
                    action: () => onNavigate({ view: 'legal', section: 'grievance' }),
                  },
                  {
                    label: 'Exam Disclaimer',
                    icon: ShieldCheck,
                    action: () => onNavigate({ view: 'legal', section: 'disclaimer' }),
                  },
                  {
                    label: 'Device Permissions',
                    icon: SlidersHorizontal,
                    action: onOpenPermissions,
                  },
                ] as const
              ).map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.label}
                    type="button"
                    onClick={item.action}
                    className="flex items-center gap-2 px-3 py-2.5 rounded-xl border border-slate-200 hover:border-[#EAB308] hover:bg-[#FFFDF7] text-xs font-semibold text-slate-700 hover:text-[#0F172A] text-left transition-colors cursor-pointer"
                  >
                    <Icon className="w-3.5 h-3.5 text-[#CA8A04] shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Support Contact Box */}
            <div className="rounded-2xl bg-slate-50 border border-slate-200 p-3.5 text-[11px] text-slate-600 space-y-1">
              <p className="font-bold text-[#0F172A]">Student Support Desk</p>
              <p>
                Email:{' '}
                <span className="font-mono font-semibold text-slate-800">
                  {siteSettings.supportEmail || 'support@scorevault.in'}
                </span>
              </p>
              {siteSettings.supportPhone && (
                <p>
                  Helpline:{' '}
                  <span className="font-mono font-semibold text-slate-800">
                    {siteSettings.supportPhone}
                  </span>
                </p>
              )}
              <p className="text-slate-500">
                Hours: {siteSettings.supportHours || 'Mon–Sat, 9:00 AM – 8:00 PM IST'}
              </p>
            </div>

            <button
              type="button"
              onClick={onSignOut}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-bold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-xl transition-colors cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sign Out of {siteSettings.siteTitle || 'ScoreVault'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
