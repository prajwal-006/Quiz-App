import React, { useEffect, useState } from 'react';
import { signInWithPopup, type User } from 'firebase/auth';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertCircle,
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  Gift,
  GraduationCap,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  MapPin,
  Phone,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  User as UserIcon,
  X,
} from 'lucide-react';
import {
  auth,
  createUserWithEmailAndPassword,
  FIREBASE_PROJECT_ID,
  googleProvider,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  updateProfile,
} from '../lib/firebase';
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
import { isDisposableEmail } from '../lib/botGuard';
import {
  claimReferralCode,
  completeStudentRegistration,
  ensureUserProfile,
  isBootstrapAdminEmail,
} from '../lib/platformService';
import {
  ALL_EXAM_CATEGORIES,
  EXAM_CATEGORY_LABELS,
  type ExamCategory,
  type SiteSettings,
  type UserProfile,
} from '../types/platform';

export const INDIAN_STATES = [
  'Karnataka',
  'Maharashtra',
  'Uttar Pradesh',
  'Bihar',
  'Delhi NCR',
  'Tamil Nadu',
  'Rajasthan',
  'Gujarat',
  'Madhya Pradesh',
  'West Bengal',
  'Andhra Pradesh',
  'Telangana',
  'Kerala',
  'Punjab',
  'Haryana',
  'Odisha',
  'Assam',
  'Jharkhand',
  'Chhattisgarh',
  'Uttarakhand',
  'Himachal Pradesh',
  'Jammu & Kashmir',
  'Goa',
  'Other State / UT',
];

export const QUALIFICATIONS = [
  'Graduate (B.Com / B.Sc / BA)',
  'B.Tech / BE / BCA',
  'Post Graduate (MBA / M.Com / M.Sc / MA)',
  'Final Year College Student',
  '12th Pass / Diploma',
  'Working Professional',
];

interface AuthModalProps {
  open: boolean;
  initialMode?: 'login' | 'register' | 'complete_profile';
  siteTitle: string;
  siteSettings: SiteSettings;
  pendingProfileUser?: User | null;
  pendingProfile?: UserProfile | null;
  onClose: () => void;
  onAuthComplete: (user: User, profile: UserProfile, notice?: string) => void;
}

type AuthTab = 'login' | 'register';
type Step = 'entry' | 'verify_email' | 'complete_profile';

interface PendingEmailSignup {
  displayName: string;
  phone: string;
  stateName: string;
  city: string;
  targetExam: ExamCategory;
  qualification: string;
  referralCode: string;
}

const GoogleMark: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
    <path
      fill="#4285F4"
      d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
    />
    <path
      fill="#34A853"
      d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
    />
    <path
      fill="#FBBC05"
      d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
    />
    <path
      fill="#EA4335"
      d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
    />
  </svg>
);

export const AuthModal: React.FC<AuthModalProps> = ({
  open,
  initialMode = 'login',
  siteTitle,
  siteSettings,
  pendingProfileUser,
  pendingProfile,
  onClose,
  onAuthComplete,
}) => {
  const [tab, setTab] = useState<AuthTab>(initialMode === 'register' ? 'register' : 'login');
  const [step, setStep] = useState<Step>(
    initialMode === 'complete_profile' ? 'complete_profile' : 'entry'
  );

  // Email & Password Form Fields
  const [emailInput, setEmailInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Student Profile Form Fields (strictly validated)
  const [fullName, setFullName] = useState('');
  const [phoneDigits, setPhoneDigits] = useState('');
  const [stateName, setStateName] = useState('Karnataka');
  const [city, setCity] = useState('');
  const [targetExam, setTargetExam] = useState<ExamCategory>('banking');
  const [qualification, setQualification] = useState(QUALIFICATIONS[0]);
  const [referralCode, setReferralCode] = useState('');

  // Signed-in user awaiting verification or profile completion
  const [signedInUser, setSignedInUser] = useState<User | null>(null);
  const [signedInProfile, setSignedInProfile] = useState<UserProfile | null>(null);
  const [pendingEmailSignup, setPendingEmailSignup] = useState<PendingEmailSignup | null>(null);

  // Feedback & Setup Guidance
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [infoBanner, setInfoBanner] = useState<string | null>(null);
  const [providerHint, setProviderHint] = useState<'email' | 'domain' | null>(null);
  const [copiedDomain, setCopiedDomain] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setInfoBanner(null);
    setProviderHint(null);
    setCopiedDomain(false);
    setPendingEmailSignup(null);

    if (initialMode === 'complete_profile' && pendingProfileUser) {
      setStep('complete_profile');
      setSignedInUser(pendingProfileUser);
      setSignedInProfile(pendingProfile ?? null);
      setFullName(
        sanitizeNameInput(pendingProfile?.displayName || pendingProfileUser.displayName || '')
      );
      setPhoneDigits(
        sanitizePhoneInput(
          (pendingProfile?.phone || pendingProfileUser.phoneNumber || '').replace(/^\+\d{1,3}/, ''),
          10
        )
      );
      setStateName(pendingProfile?.state || 'Karnataka');
      setCity(sanitizeCityInput(pendingProfile?.city || ''));
      setTargetExam(pendingProfile?.targetExam || 'banking');
      setQualification(pendingProfile?.qualification || QUALIFICATIONS[0]);
    } else {
      setTab(initialMode === 'register' ? 'register' : 'login');
      setStep('entry');
      setSignedInUser(null);
      setSignedInProfile(null);
    }
  }, [open, initialMode, pendingProfileUser, pendingProfile]);

  if (!open) return null;

  const currentHost = typeof window !== 'undefined' ? window.location.hostname : '';
  const providersConsoleUrl = `https://console.firebase.google.com/project/${FIREBASE_PROJECT_ID}/authentication/providers`;
  const settingsConsoleUrl = `https://console.firebase.google.com/project/${FIREBASE_PROJECT_ID}/authentication/settings`;

  const copyCurrentDomain = async () => {
    if (!currentHost) return;
    try {
      await navigator.clipboard.writeText(currentHost);
      setCopiedDomain(true);
      window.setTimeout(() => setCopiedDomain(false), 2000);
    } catch {
      // Ignore clipboard failures
    }
  };

  // METHOD 1: GOOGLE SIGN-IN
  const handleGoogleAuth = async () => {
    setError(null);
    setInfoBanner(null);
    setProviderHint(null);
    setBusy(true);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      const profile = await ensureUserProfile(cred.user);
      const isOwner = isBootstrapAdminEmail(cred.user.email);

      if (profile.registrationCompleted || isOwner) {
        onAuthComplete(cred.user, profile, `Signed in as ${profile.displayName}.`);
        return;
      }

      setSignedInUser(cred.user);
      setSignedInProfile(profile);
      setFullName(sanitizeNameInput(profile.displayName || cred.user.displayName || ''));
      setPhoneDigits(sanitizePhoneInput((profile.phone || '').replace(/^\+\d{1,3}/, ''), 10));
      setStateName(profile.state || 'Karnataka');
      setCity(sanitizeCityInput(profile.city || ''));
      setTargetExam(profile.targetExam || 'banking');
      setQualification(profile.qualification || QUALIFICATIONS[0]);
      setStep('complete_profile');
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/popup-blocked') {
        setError('Your browser blocked the Google sign-in popup. Please allow popups and retry.');
      } else if (code === 'auth/unauthorized-domain') {
        setProviderHint('domain');
        setError(`Add "${currentHost}" to Authorized Domains in Firebase Authentication.`);
      } else if (code !== 'auth/popup-closed-by-user' && code !== 'auth/cancelled-popup-request') {
        setError(
          err instanceof Error && err.message
            ? err.message
            : 'Google Sign-In could not complete. Please try again.'
        );
      }
    } finally {
      setBusy(false);
    }
  };

  // METHOD 2: EMAIL & PASSWORD
  const handleEmailPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfoBanner(null);
    setProviderHint(null);

    const trimmedEmail = emailInput.trim().toLowerCase();
    if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setError('Please enter a valid email address.');
      return;
    }
    if (isDisposableEmail(trimmedEmail)) {
      setError('Temporary or disposable email addresses are not allowed. Please use a genuine email.');
      return;
    }
    if (passwordInput.length < 6) {
      setError('Password must be at least 6 characters long.');
      return;
    }

    if (tab === 'register') {
      const cleanName = sanitizeNameInput(fullName).trim();
      if (!isValidPersonName(cleanName)) {
        setError('Full Name must contain letters only (at least 2 characters — no numbers allowed).');
        return;
      }
      const cleanCity = sanitizeCityInput(city).trim();
      if (cleanCity.length < 2 || !isValidCityName(cleanCity)) {
        setError('City / District must contain letters only (no numbers allowed).');
        return;
      }
      const cleanPhone = sanitizePhoneInput(phoneDigits, 10);
      if (cleanPhone.length > 0 && !isValidPhoneDigits(cleanPhone, false)) {
        setError('Mobile Number must be 10 digits only (no alphabets allowed), or leave blank.');
        return;
      }
    }

    setBusy(true);
    try {
      if (tab === 'register') {
        const cleanName = sanitizeNameInput(fullName).trim();
        const cleanCity = sanitizeCityInput(city).trim();
        const cleanPhone = sanitizePhoneInput(phoneDigits, 10);
        const finalPhone = cleanPhone.length === 10 ? `+91${cleanPhone}` : '';

        const cred = await createUserWithEmailAndPassword(auth, trimmedEmail, passwordInput);
        try {
          await updateProfile(cred.user, { displayName: cleanName });
        } catch {
          // Non-fatal
        }

        // Send verification link so Firestore's isVerifiedEmail() rule passes cleanly upon confirmation
        try {
          await sendEmailVerification(cred.user);
        } catch {
          // Allow user to retry resend on the next screen
        }

        setSignedInUser(cred.user);
        setPendingEmailSignup({
          displayName: cleanName,
          phone: finalPhone,
          stateName,
          city: cleanCity,
          targetExam,
          qualification,
          referralCode: referralCode.trim(),
        });
        setStep('verify_email');
        return;
      }

      // Sign in with existing Email & Password
      const cred = await signInWithEmailAndPassword(auth, trimmedEmail, passwordInput);
      if (!cred.user.emailVerified) {
        setSignedInUser(cred.user);
        setStep('verify_email');
        setInfoBanner(
          'Your email is not verified yet. Open the verification link in your inbox, then tap "I\'ve Verified My Email".'
        );
        return;
      }

      const profile = await ensureUserProfile(cred.user);
      const isOwner = isBootstrapAdminEmail(cred.user.email);
      if (profile.registrationCompleted || isOwner) {
        onAuthComplete(cred.user, profile, `Welcome back, ${profile.displayName}!`);
        return;
      }

      setSignedInUser(cred.user);
      setSignedInProfile(profile);
      setFullName(sanitizeNameInput(profile.displayName || cred.user.displayName || ''));
      setPhoneDigits(sanitizePhoneInput((profile.phone || '').replace(/^\+\d{1,3}/, ''), 10));
      setStateName(profile.state || 'Karnataka');
      setCity(sanitizeCityInput(profile.city || ''));
      setTargetExam(profile.targetExam || 'banking');
      setQualification(profile.qualification || QUALIFICATIONS[0]);
      setStep('complete_profile');
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/operation-not-allowed') {
        setProviderHint('email');
        setError(
          'Email & Password sign-in needs to be enabled in Firebase Console → Authentication → Sign-in method.'
        );
      } else if (code === 'auth/email-already-in-use') {
        setError('An account already exists with this email. Switch to Sign In above.');
      } else if (
        code === 'auth/invalid-credential' ||
        code === 'auth/wrong-password' ||
        code === 'auth/user-not-found'
      ) {
        setError('Incorrect email or password. Try again or tap "Forgot Password?".');
      } else if (code === 'auth/weak-password') {
        setError('Please choose a stronger password (at least 6 characters).');
      } else if (code === 'auth/too-many-requests') {
        setError('Too many attempts. Please wait a moment or sign in with Google.');
      } else {
        setError(
          err instanceof Error && err.message
            ? err.message
            : 'Email sign-in could not be completed. Please try again.'
        );
      }
    } finally {
      setBusy(false);
    }
  };

  const handlePasswordReset = async () => {
    setError(null);
    setInfoBanner(null);
    const trimmed = emailInput.trim().toLowerCase();
    if (!trimmed || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
      setError('Enter your registered email address first, then tap "Forgot Password?".');
      return;
    }
    setBusy(true);
    try {
      await sendPasswordResetEmail(auth, trimmed);
      setInfoBanner(`Password reset link sent to ${trimmed}. Check your inbox or spam folder.`);
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/operation-not-allowed') {
        setProviderHint('email');
        setError('Email & Password sign-in needs to be enabled in Firebase Console first.');
      } else {
        setError('Could not send password reset email. Verify your email address and try again.');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleCheckEmailVerified = async () => {
    const activeUser = signedInUser || auth.currentUser;
    if (!activeUser) {
      setError('Session expired. Please sign in again.');
      setStep('entry');
      return;
    }

    setBusy(true);
    setError(null);
    setInfoBanner(null);
    try {
      await activeUser.reload();
      await activeUser.getIdToken(true);
      if (!activeUser.emailVerified) {
        setError(
          'Email not verified yet. Please click the verification link in your inbox (check Spam/Promotions too), then tap again.'
        );
        return;
      }

      const profile = await ensureUserProfile(activeUser);
      if (pendingEmailSignup) {
        await completeStudentRegistration(activeUser.uid, {
          displayName: pendingEmailSignup.displayName,
          phone: pendingEmailSignup.phone || undefined,
          authMethod: 'email',
          state: pendingEmailSignup.stateName,
          city: pendingEmailSignup.city,
          targetExam: pendingEmailSignup.targetExam,
          qualification: pendingEmailSignup.qualification,
        });
        const updatedProfile: UserProfile = {
          ...profile,
          displayName: pendingEmailSignup.displayName,
          phone: pendingEmailSignup.phone,
          authMethod: 'email',
          state: pendingEmailSignup.stateName,
          city: pendingEmailSignup.city,
          targetExam: pendingEmailSignup.targetExam,
          qualification: pendingEmailSignup.qualification,
          registrationCompleted: true,
        };
        let notice = `Email verified! Welcome to ${siteTitle}, ${pendingEmailSignup.displayName}.`;
        if (
          pendingEmailSignup.referralCode.length >= 4 &&
          siteSettings.referralEnabled !== false
        ) {
          try {
            const refRec = await claimReferralCode(
              updatedProfile,
              pendingEmailSignup.referralCode,
              siteSettings
            );
            notice = `Email verified! ₹${refRec.refereeRewardInr} referral bonus added to your wallet.`;
          } catch {
            // Optional referral code failure never blocks onboarding
          }
        }
        onAuthComplete(activeUser, updatedProfile, notice);
        return;
      }

      const isOwner = isBootstrapAdminEmail(activeUser.email);
      if (profile.registrationCompleted || isOwner) {
        onAuthComplete(activeUser, profile, `Email verified! Welcome back, ${profile.displayName}.`);
        return;
      }

      setSignedInUser(activeUser);
      setSignedInProfile(profile);
      setFullName(sanitizeNameInput(profile.displayName || activeUser.displayName || ''));
      setCity(sanitizeCityInput(profile.city || ''));
      setStep('complete_profile');
    } catch (err) {
      setError(
        err instanceof Error && err.message
          ? err.message
          : 'Could not verify account status yet. Please try again.'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleResendVerificationEmail = async () => {
    const activeUser = signedInUser || auth.currentUser;
    if (!activeUser) return;
    setBusy(true);
    setError(null);
    try {
      await sendEmailVerification(activeUser);
      setInfoBanner(`Fresh verification link sent to ${activeUser.email}.`);
    } catch {
      setError('Please wait a minute before requesting another verification email.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveBasicProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!signedInUser) {
      setError('Session not found. Please sign in again.');
      setStep('entry');
      return;
    }

    const cleanName = sanitizeNameInput(fullName).trim();
    if (!isValidPersonName(cleanName)) {
      setError('Full Name must contain letters only (at least 2 characters — no numbers allowed).');
      return;
    }

    const cleanCity = sanitizeCityInput(city).trim();
    if (cleanCity.length < 2 || !isValidCityName(cleanCity)) {
      setError('City / District must contain letters only (no numbers allowed).');
      return;
    }

    const cleanPhone = sanitizePhoneInput(phoneDigits, 10);
    if (cleanPhone.length > 0 && !isValidPhoneDigits(cleanPhone, false)) {
      setError('Mobile Number must be 10 digits only (no alphabets allowed), or leave blank.');
      return;
    }

    setBusy(true);
    try {
      const providerId = signedInUser.providerData?.[0]?.providerId || '';
      const authMethod: 'google' | 'email' = providerId === 'password' ? 'email' : 'google';
      const finalPhone =
        cleanPhone.length === 10 ? `+91${cleanPhone}` : signedInProfile?.phone || '';

      await completeStudentRegistration(signedInUser.uid, {
        displayName: cleanName,
        phone: finalPhone,
        authMethod,
        state: stateName,
        city: cleanCity,
        targetExam,
        qualification,
      });

      try {
        await updateProfile(signedInUser, { displayName: cleanName });
      } catch {
        // Non-fatal
      }

      const baseProfile = signedInProfile || (await ensureUserProfile(signedInUser));
      const updatedProfile: UserProfile = {
        ...baseProfile,
        displayName: cleanName,
        phone: finalPhone,
        authMethod,
        state: stateName,
        city: cleanCity,
        targetExam,
        qualification,
        registrationCompleted: true,
      };

      let notice = `Welcome to ${siteTitle}, ${cleanName}! You're enrolled and ready to conquer quests.`;
      if (referralCode.trim().length >= 4 && siteSettings.referralEnabled !== false) {
        try {
          const refRec = await claimReferralCode(updatedProfile, referralCode.trim(), siteSettings);
          notice = `Profile saved! ₹${refRec.refereeRewardInr} referral bonus added to your wallet.`;
        } catch {
          // Optional referral code failure never blocks onboarding
        }
      }

      onAuthComplete(signedInUser, updatedProfile, notice);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save student profile.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 backdrop-blur-sm p-4 overflow-y-auto"
      >
        <motion.div
          initial={{ opacity: 0, scale: 0.94, y: 16 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.96, y: 10 }}
          transition={{ type: 'spring', stiffness: 360, damping: 28 }}
          className="relative w-full max-w-lg rounded-3xl border-2 border-[#FACC15] bg-white shadow-2xl overflow-hidden my-auto"
        >
          {/* Yellow & Charcoal Header */}
          <div className="bg-[#0F172A] px-6 py-5 text-white relative overflow-hidden">
            <div className="pointer-events-none absolute -right-8 -top-8 w-36 h-36 rounded-full bg-[#FACC15]/15 blur-2xl" />
            <div className="relative flex items-start justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#FACC15] text-[#0F172A] shadow-lg shadow-[#FACC15]/25">
                  <GraduationCap className="h-6 w-6" />
                </div>
                <div>
                  <h2 className="text-lg font-extrabold tracking-tight">
                    {step === 'complete_profile'
                      ? 'Complete Your Student Profile'
                      : step === 'verify_email'
                      ? 'Verify Your Email Address'
                      : tab === 'register'
                      ? `Create ${siteTitle} Account`
                      : `Sign In to ${siteTitle}`}
                  </h2>
                  <p className="text-xs text-slate-300 mt-0.5">
                    {step === 'complete_profile'
                      ? 'Personalize your exam arena, streaks, and leaderboard badge'
                      : step === 'verify_email'
                      ? `Check ${signedInUser?.email || emailInput.trim()} for your activation link`
                      : 'Sign in with Google or Email & Password'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white transition-colors cursor-pointer"
                aria-label="Close authentication modal"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
          </div>

          {/* Body */}
          <div className="p-6 max-h-[82vh] overflow-y-auto space-y-5">
            {/* Error Banner */}
            {error && (
              <motion.div
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800 space-y-2.5"
              >
                <div className="flex items-start gap-2">
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-rose-600" />
                  <p className="leading-relaxed font-medium">{error}</p>
                </div>

                {providerHint && (
                  <div className="rounded-xl border border-[#FACC15] bg-[#FFFDF7] p-3 text-[#0F172A] space-y-2">
                    <p className="font-bold text-[11px] uppercase tracking-wide text-[#CA8A04]">
                      Enable in Firebase Console ({FIREBASE_PROJECT_ID})
                    </p>
                    <ol className="list-decimal list-inside space-y-1 text-[11px] text-slate-700 leading-relaxed">
                      {providerHint === 'email' && (
                        <li>
                          Open{' '}
                          <a
                            href={providersConsoleUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="font-bold text-[#0F172A] underline inline-flex items-center gap-0.5"
                          >
                            Sign-in Providers <ExternalLink className="w-3 h-3" />
                          </a>{' '}
                          and toggle <strong>Email/Password</strong> ON.
                        </li>
                      )}
                      <li>
                        Open{' '}
                        <a
                          href={settingsConsoleUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="font-bold text-[#0F172A] underline inline-flex items-center gap-0.5"
                        >
                          Authorized Domains <ExternalLink className="w-3 h-3" />
                        </a>{' '}
                        and ensure this host is listed:
                        <span className="mt-1 flex items-center gap-1.5">
                          <code className="px-2 py-0.5 rounded bg-slate-100 border border-slate-200 font-mono text-[10px] truncate max-w-[230px]">
                            {currentHost}
                          </code>
                          <button
                            type="button"
                            onClick={() => void copyCurrentDomain()}
                            className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-bold bg-[#FACC15] text-[#0F172A] rounded cursor-pointer shrink-0"
                          >
                            {copiedDomain ? (
                              <>
                                <Check className="w-3 h-3" /> Copied
                              </>
                            ) : (
                              <>
                                <Copy className="w-3 h-3" /> Copy
                              </>
                            )}
                          </button>
                        </span>
                      </li>
                    </ol>
                  </div>
                )}
              </motion.div>
            )}

            {/* Info Banner */}
            {infoBanner && (
              <div className="flex items-start gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-800">
                <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-emerald-600" />
                <p className="leading-relaxed">{infoBanner}</p>
              </div>
            )}

            {/* STEP 1: ENTRY — ONLY GOOGLE SIGN-IN + EMAIL & PASSWORD */}
            {step === 'entry' && (
              <div className="space-y-5">
                {/* Sign In / Create Account Toggle */}
                <div className="grid grid-cols-2 rounded-2xl bg-[#FEF9C3]/80 border border-[#FDE68A] p-1">
                  <button
                    type="button"
                    onClick={() => {
                      setTab('login');
                      setError(null);
                      setInfoBanner(null);
                      setProviderHint(null);
                    }}
                    className={`rounded-xl py-2.5 text-xs font-extrabold transition-all cursor-pointer ${
                      tab === 'login'
                        ? 'bg-[#0F172A] text-[#FACC15] shadow-sm'
                        : 'text-slate-700 hover:text-[#0F172A]'
                    }`}
                  >
                    Sign In
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setTab('register');
                      setError(null);
                      setInfoBanner(null);
                      setProviderHint(null);
                    }}
                    className={`rounded-xl py-2.5 text-xs font-extrabold transition-all cursor-pointer ${
                      tab === 'register'
                        ? 'bg-[#0F172A] text-[#FACC15] shadow-sm'
                        : 'text-slate-700 hover:text-[#0F172A]'
                    }`}
                  >
                    New Account
                  </button>
                </div>

                {/* Primary 1-Click Google Sign-In */}
                <motion.button
                  type="button"
                  disabled={busy}
                  whileHover={{ scale: busy ? 1 : 1.015, y: busy ? 0 : -1 }}
                  whileTap={{ scale: busy ? 1 : 0.985 }}
                  onClick={() => void handleGoogleAuth()}
                  className="w-full flex items-center justify-between px-4 py-3.5 rounded-2xl border-2 border-[#0F172A] bg-[#FACC15] hover:bg-[#EAB308] text-[#0F172A] font-extrabold text-sm shadow-sm transition-colors cursor-pointer disabled:opacity-60"
                >
                  <span className="flex items-center gap-3">
                    <span className="w-8 h-8 rounded-xl bg-white flex items-center justify-center shadow-xs">
                      {busy ? (
                        <Loader2 className="w-4 h-4 animate-spin text-[#0F172A]" />
                      ) : (
                        <GoogleMark className="w-5 h-5" />
                      )}
                    </span>
                    <span>
                      {tab === 'register' ? 'Sign up with Google' : 'Continue with Google'}
                    </span>
                  </span>
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold bg-[#0F172A] text-[#FACC15] px-2.5 py-1 rounded-lg">
                    Instant <ArrowRight className="w-3.5 h-3.5" />
                  </span>
                </motion.button>

                {/* Crisp Divider */}
                <div className="relative flex items-center justify-center">
                  <div className="w-full border-t border-slate-200" />
                  <span className="bg-white px-3 text-[11px] font-bold uppercase tracking-wider text-slate-400 whitespace-nowrap">
                    or use Email &amp; Password
                  </span>
                  <div className="w-full border-t border-slate-200" />
                </div>

                {/* Email & Password Form */}
                <form onSubmit={(e) => void handleEmailPasswordSubmit(e)} className="space-y-3.5">
                  {tab === 'register' && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="sm:col-span-2">
                        <label className="block text-xs font-bold text-[#0F172A] mb-1">
                          Full Name *{' '}
                          <span className="font-normal text-[10px] text-slate-500">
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

                      <div>
                        <label className="block text-xs font-bold text-[#0F172A] mb-1">
                          State / UT *
                        </label>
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

                      <div>
                        <label className="block text-xs font-bold text-[#0F172A] mb-1">
                          City / District *
                        </label>
                        <div className="relative">
                          <MapPin className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                          <input
                            type="text"
                            required
                            pattern="[^\d]{2,60}"
                            title={CITY_RULE_HINT}
                            value={city}
                            onKeyDown={blockDigitsKeyDown}
                            onChange={(e) => setCity(sanitizeCityInput(e.target.value))}
                            placeholder="e.g. Bengaluru"
                            className="w-full pl-9 pr-3 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-[#0F172A]"
                          />
                        </div>
                        <p className="text-[10px] text-slate-500 mt-0.5">{CITY_RULE_HINT}</p>
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-[#0F172A] mb-1">
                          Target Exam
                        </label>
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

                      <div>
                        <label className="block text-xs font-bold text-[#0F172A] mb-1">
                          Qualification
                        </label>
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

                      <div className="sm:col-span-2">
                        <label className="block text-xs font-bold text-[#0F172A] mb-1">
                          Mobile Number (Optional){' '}
                          <span className="font-normal text-[10px] text-slate-500">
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
                  )}

                  <div>
                    <label className="block text-xs font-bold text-[#0F172A] mb-1">
                      Email Address *
                    </label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="email"
                        required
                        autoComplete="email"
                        value={emailInput}
                        onChange={(e) => setEmailInput(e.target.value)}
                        placeholder="you@example.com"
                        className="w-full pl-9 pr-3 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-[#0F172A]"
                      />
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="block text-xs font-bold text-[#0F172A]">
                        Password *{' '}
                        <span className="font-normal text-[10px] text-slate-500">
                          (min. 6 characters)
                        </span>
                      </label>
                      {tab === 'login' && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handlePasswordReset()}
                          className="text-[11px] font-bold text-[#CA8A04] hover:text-[#0F172A] cursor-pointer"
                        >
                          Forgot Password?
                        </button>
                      )}
                    </div>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type={showPassword ? 'text' : 'password'}
                        required
                        minLength={6}
                        autoComplete={tab === 'register' ? 'new-password' : 'current-password'}
                        value={passwordInput}
                        onChange={(e) => setPasswordInput(e.target.value)}
                        placeholder="Enter password"
                        className="w-full pl-9 pr-10 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-[#0F172A]"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                      >
                        {showPassword ? (
                          <EyeOff className="w-4 h-4" />
                        ) : (
                          <Eye className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  </div>

                  {tab === 'register' && siteSettings.referralEnabled !== false && (
                    <div>
                      <label className="block text-xs font-bold text-[#0F172A] mb-1">
                        Referral Code (Optional)
                      </label>
                      <div className="relative">
                        <Gift className="w-4 h-4 text-[#CA8A04] absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          value={referralCode}
                          onChange={(e) => setReferralCode(e.target.value.toUpperCase().slice(0, 16))}
                          placeholder="Friend's referral code"
                          className="w-full pl-9 pr-3 py-2.5 text-xs font-mono uppercase border border-slate-200 rounded-xl focus:outline-none focus:border-[#0F172A]"
                        />
                      </div>
                    </div>
                  )}

                  <motion.button
                    type="submit"
                    disabled={busy}
                    whileHover={{ scale: busy ? 1 : 1.01 }}
                    whileTap={{ scale: busy ? 1 : 0.985 }}
                    className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-extrabold text-[#FACC15] bg-[#0F172A] hover:bg-slate-800 rounded-2xl shadow-sm transition-colors cursor-pointer disabled:opacity-60"
                  >
                    {busy ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <KeyRound className="w-4 h-4" />
                    )}
                    {busy
                      ? 'Please wait...'
                      : tab === 'register'
                      ? 'Create Account with Email'
                      : 'Sign In with Email'}
                  </motion.button>
                </form>

                {/* Security Assurance Footer */}
                <div className="pt-2 border-t border-slate-100 flex items-center justify-center gap-2 text-[11px] text-slate-500">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span>Protected by Firebase Auth · Session auto-restores on return</span>
                </div>
              </div>
            )}

            {/* STEP 2: EMAIL VERIFICATION GATE */}
            {step === 'verify_email' && (
              <div className="space-y-4 text-center py-2">
                <div className="mx-auto w-14 h-14 rounded-2xl bg-[#FEF9C3] border-2 border-[#FACC15] flex items-center justify-center text-[#0F172A]">
                  <Mail className="w-7 h-7" />
                </div>
                <div className="space-y-1.5">
                  <h3 className="text-base font-extrabold text-[#0F172A]">
                    Confirm Your Email to Continue
                  </h3>
                  <p className="text-xs text-slate-600 leading-relaxed max-w-sm mx-auto">
                    We sent a verification link to{' '}
                    <strong className="text-[#0F172A]">
                      {signedInUser?.email || emailInput.trim()}
                    </strong>
                    . Open the link in your inbox, then tap the button below to enter ScoreVault.
                  </p>
                </div>

                <div className="space-y-2.5 pt-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleCheckEmailVerified()}
                    className="w-full inline-flex items-center justify-center gap-2 px-5 py-3.5 text-sm font-extrabold text-[#0F172A] bg-[#FACC15] hover:bg-[#EAB308] rounded-2xl shadow-sm transition-colors cursor-pointer disabled:opacity-60"
                  >
                    {busy ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <CheckCircle2 className="w-4 h-4" />
                    )}
                    I&apos;ve Verified My Email — Continue
                  </button>

                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleResendVerificationEmail()}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors cursor-pointer disabled:opacity-60"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    Resend Verification Link
                  </button>
                </div>
              </div>
            )}

            {/* STEP 3: COMPLETE STUDENT PROFILE (STRICT VALIDATION) */}
            {step === 'complete_profile' && (
              <form onSubmit={(e) => void handleSaveBasicProfile(e)} className="space-y-4">
                <div className="rounded-2xl border border-[#FDE68A] bg-[#FFFDF7] p-3.5 flex items-center gap-3">
                  <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                  <p className="text-xs text-slate-700 leading-relaxed">
                    Account verified! Fill in your quick aspirant profile to unlock your{' '}
                    <strong className="text-[#0F172A]">Exam Quest Map</strong>.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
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

                  <div>
                    <label className="block text-xs font-bold text-[#0F172A] mb-1">
                      State / UT *
                    </label>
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

                  <div>
                    <label className="block text-xs font-bold text-[#0F172A] mb-1">
                      City / District *
                    </label>
                    <div className="relative">
                      <MapPin className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        required
                        pattern="[^\d]{2,60}"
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

                  <div>
                    <label className="block text-xs font-bold text-[#0F172A] mb-1">
                      Target Exam
                    </label>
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

                  <div>
                    <label className="block text-xs font-bold text-[#0F172A] mb-1">
                      Qualification
                    </label>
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

                  {siteSettings.referralEnabled !== false && (
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-bold text-[#0F172A] mb-1">
                        Referral Code (Optional)
                      </label>
                      <div className="relative">
                        <Gift className="w-4 h-4 text-[#CA8A04] absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          value={referralCode}
                          onChange={(e) => setReferralCode(e.target.value.toUpperCase().slice(0, 16))}
                          placeholder="Enter friend's referral code for wallet bonus"
                          className="w-full pl-9 pr-3 py-2.5 text-xs font-mono uppercase border border-slate-200 rounded-xl focus:outline-none focus:border-[#0F172A]"
                        />
                      </div>
                    </div>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={busy}
                  className="w-full inline-flex items-center justify-center gap-2 px-5 py-3.5 text-sm font-extrabold text-[#0F172A] bg-[#FACC15] hover:bg-[#EAB308] border border-[#0F172A]/15 rounded-2xl shadow-sm transition-colors cursor-pointer disabled:opacity-60"
                >
                  {busy ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Sparkles className="w-4 h-4" />
                  )}
                  {busy ? 'Saving Profile...' : 'Enter Exam Arena'}
                  {!busy && <ArrowRight className="w-4 h-4" />}
                </button>
              </form>
            )}
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
};
