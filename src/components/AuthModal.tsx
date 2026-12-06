import React, { useEffect, useRef, useState } from 'react';
import { signInWithPopup, type User } from 'firebase/auth';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Gift,
  GraduationCap,
  KeyRound,
  Loader2,
  Mail,
  MapPin,
  Phone,
  ShieldCheck,
  Smartphone,
  User as UserIcon,
  X,
} from 'lucide-react';
import {
  auth,
  googleProvider,
  RecaptchaVerifier,
  signInWithPhoneNumber,
  type ConfirmationResult,
} from '../lib/firebase';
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

const INDIAN_STATES = [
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

const QUALIFICATIONS = [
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

type AuthTab = 'register' | 'login';
type AuthMethod = 'phone' | 'google';
type Step = 'entry' | 'verify_otp' | 'complete_profile';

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
  const [method, setMethod] = useState<AuthMethod>('phone');
  const [step, setStep] = useState<Step>(
    initialMode === 'complete_profile' ? 'complete_profile' : 'entry'
  );

  // Student Coaching Registration Form Fields
  const [fullName, setFullName] = useState('');
  const [phoneDigits, setPhoneDigits] = useState('');
  const [stateName, setStateName] = useState('Karnataka');
  const [city, setCity] = useState('');
  const [targetExam, setTargetExam] = useState<ExamCategory>('banking');
  const [qualification, setQualification] = useState(QUALIFICATIONS[0]);
  const [referralCode, setReferralCode] = useState('');
  const [optionalEmail, setOptionalEmail] = useState('');

  // OTP State
  const [otpCode, setOtpCode] = useState('');
  const [resendTimer, setResendTimer] = useState(0);
  const [confirmationResult, setConfirmationResult] = useState<ConfirmationResult | null>(null);
  const recaptchaRef = useRef<RecaptchaVerifier | null>(null);

  // Active signed-in user waiting for basic profile completion (Google flow without phone OTP)
  const [signedInUser, setSignedInUser] = useState<User | null>(null);
  const [signedInProfile, setSignedInProfile] = useState<UserProfile | null>(null);

  // Loading & Error
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [phoneConfigHint, setPhoneConfigHint] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setPhoneConfigHint(false);
    setOtpCode('');
    setConfirmationResult(null);

    if (initialMode === 'complete_profile' && pendingProfileUser) {
      setStep('complete_profile');
      setSignedInUser(pendingProfileUser);
      setSignedInProfile(pendingProfile ?? null);
      setFullName(pendingProfile?.displayName || pendingProfileUser.displayName || '');
      setPhoneDigits(
        (pendingProfile?.phone || pendingProfileUser.phoneNumber || '')
          .replace(/^\+91/, '')
          .replace(/\D/g, '')
          .slice(0, 10)
      );
      setStateName(pendingProfile?.state || 'Karnataka');
      setCity(pendingProfile?.city || '');
      setTargetExam(pendingProfile?.targetExam || 'banking');
      setQualification(pendingProfile?.qualification || QUALIFICATIONS[0]);
    } else {
      setTab(initialMode === 'register' ? 'register' : 'login');
      setStep('entry');
      setSignedInUser(null);
      setSignedInProfile(null);
    }
  }, [open, initialMode, pendingProfileUser, pendingProfile]);

  useEffect(() => {
    if (resendTimer <= 0) return;
    const id = window.setInterval(() => {
      setResendTimer((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, [resendTimer]);

  const clearRecaptcha = () => {
    if (recaptchaRef.current) {
      try {
        recaptchaRef.current.clear();
      } catch {
        // Ignore clear errors
      }
      recaptchaRef.current = null;
    }
  };

  useEffect(() => {
    if (!open) {
      clearRecaptcha();
    }
    return () => clearRecaptcha();
  }, [open]);

  if (!open) return null;

  const cleanDigits = phoneDigits.replace(/\D/g, '').slice(0, 10);
  const formattedPhone = `+91${cleanDigits}`;

  const getOrCreateRecaptcha = (): RecaptchaVerifier => {
    clearRecaptcha();
    const verifier = new RecaptchaVerifier(auth, 'scorevault-recaptcha-container', {
      size: 'invisible',
      callback: () => {
        // Solved automatically
      },
    });
    recaptchaRef.current = verifier;
    return verifier;
  };

  const handleSendOtp = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setError(null);
    setPhoneConfigHint(false);

    if (tab === 'register') {
      if (fullName.trim().length < 2) {
        setError('Please enter your full name (at least 2 characters).');
        return;
      }
      if (city.trim().length < 2) {
        setError('Please enter your city or district.');
        return;
      }
    }

    if (cleanDigits.length !== 10 || !/^[6-9]\d{9}$/.test(cleanDigits)) {
      setError('Please enter a valid 10-digit Indian mobile number starting with 6–9.');
      return;
    }

    setBusy(true);
    try {
      const verifier = getOrCreateRecaptcha();
      const result = await signInWithPhoneNumber(auth, formattedPhone, verifier);
      setConfirmationResult(result);
      setStep('verify_otp');
      setResendTimer(30);
      setOtpCode('');
    } catch (err: unknown) {
      clearRecaptcha();
      const code = (err as { code?: string })?.code || '';
      const msg = err instanceof Error ? err.message : 'Unable to send OTP right now.';
      if (
        code === 'auth/operation-not-allowed' ||
        code === 'auth/billing-not-enabled' ||
        code === 'auth/unauthorized-domain' ||
        code === 'auth/captcha-check-failed'
      ) {
        setPhoneConfigHint(true);
        setError(
          code === 'auth/operation-not-allowed'
            ? 'Phone SMS OTP is not enabled yet in Firebase Authentication settings. You can continue immediately with Google / Gmail below.'
            : 'Phone OTP verification requires Firebase Phone Sign-In and this domain to be enabled in Firebase Console. You can continue immediately with Google / Gmail below.'
        );
      } else if (code === 'auth/too-many-requests') {
        setError('Too many OTP attempts from this device. Please wait a few minutes or use Google Sign-In.');
      } else {
        setError(msg);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const cleanOtp = otpCode.replace(/\D/g, '').slice(0, 6);
    if (cleanOtp.length !== 6) {
      setError('Please enter the 6-digit OTP sent to your mobile number.');
      return;
    }
    if (!confirmationResult) {
      setError('OTP session expired. Please request a fresh OTP.');
      setStep('entry');
      return;
    }

    setBusy(true);
    try {
      const cred = await confirmationResult.confirm(cleanOtp);
      const profile = await ensureUserProfile(cred.user);

      // If this was New Registration via Phone OTP, save the coaching registration form immediately
      if (tab === 'register') {
        await completeStudentRegistration(cred.user.uid, {
          displayName: fullName.trim(),
          phone: formattedPhone,
          email: optionalEmail.trim() || undefined,
          authMethod: 'phone',
          state: stateName,
          city: city.trim(),
          targetExam,
          qualification,
        });
        const updatedProfile: UserProfile = {
          ...profile,
          displayName: fullName.trim(),
          phone: formattedPhone,
          authMethod: 'phone',
          state: stateName,
          city: city.trim(),
          targetExam,
          qualification,
          registrationCompleted: true,
        };
        let extraNotice = `Welcome to ${siteTitle}, ${fullName.trim()}! Your account is ready.`;
        if (referralCode.trim().length >= 4 && siteSettings.referralEnabled !== false) {
          try {
            const refRec = await claimReferralCode(updatedProfile, referralCode.trim(), siteSettings);
            extraNotice = `Registration complete! ₹${refRec.refereeRewardInr} referral bonus added to your wallet.`;
          } catch {
            // Do not block registration if optional referral code is invalid
          }
        }
        onAuthComplete(cred.user, updatedProfile, extraNotice);
        return;
      }

      // Returning Login via Phone OTP
      if (!profile.registrationCompleted) {
        setSignedInUser(cred.user);
        setSignedInProfile(profile);
        setFullName(profile.displayName.startsWith('Student ') ? '' : profile.displayName);
        setStep('complete_profile');
        return;
      }

      onAuthComplete(
        cred.user,
        profile,
        `Welcome back, ${profile.displayName}!`
      );
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/invalid-verification-code') {
        setError('Incorrect 6-digit OTP. Please check the SMS and try again.');
      } else if (code === 'auth/code-expired') {
        setError('This OTP has expired. Please tap "Resend OTP" to get a new code.');
      } else {
        setError(err instanceof Error ? err.message : 'OTP verification failed.');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleGoogleAuth = async () => {
    setError(null);
    setPhoneConfigHint(false);
    setBusy(true);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      const profile = await ensureUserProfile(cred.user);
      const isOwner = isBootstrapAdminEmail(cred.user.email);

      // Returning registered user or Owner -> straight into course!
      if (profile.registrationCompleted || isOwner) {
        onAuthComplete(cred.user, profile, `Signed in as ${profile.displayName}.`);
        return;
      }

      // New Student via Google -> quick basic coaching-institute profile step (NO Phone OTP!)
      setSignedInUser(cred.user);
      setSignedInProfile(profile);
      setFullName(profile.displayName || cred.user.displayName || '');
      setPhoneDigits(
        (profile.phone || '').replace(/^\+91/, '').replace(/\D/g, '').slice(0, 10)
      );
      setStateName(profile.state || 'Karnataka');
      setCity(profile.city || '');
      setTargetExam(profile.targetExam || 'banking');
      setQualification(profile.qualification || QUALIFICATIONS[0]);
      setStep('complete_profile');
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code || '';
      if (code !== 'auth/popup-closed-by-user' && code !== 'auth/cancelled-popup-request') {
        setError(err instanceof Error ? err.message : 'Google Sign-In failed. Please try again.');
      }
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
    if (fullName.trim().length < 2) {
      setError('Please enter your full name.');
      return;
    }
    if (city.trim().length < 2) {
      setError('Please enter your city or town.');
      return;
    }

    const optPhone = phoneDigits.replace(/\D/g, '').slice(0, 10);
    if (optPhone.length > 0 && optPhone.length !== 10) {
      setError('If entering a phone number, please enter all 10 digits (or leave it blank).');
      return;
    }

    setBusy(true);
    try {
      const authMethod: 'google' | 'phone' =
        signedInUser.phoneNumber && !signedInUser.email ? 'phone' : 'google';
      const finalPhone =
        authMethod === 'phone'
          ? signedInUser.phoneNumber || ''
          : optPhone.length === 10
          ? `+91${optPhone}`
          : signedInProfile?.phone || '';

      await completeStudentRegistration(signedInUser.uid, {
        displayName: fullName.trim(),
        phone: finalPhone || undefined,
        email: authMethod === 'phone' ? optionalEmail.trim() || undefined : undefined,
        authMethod,
        state: stateName,
        city: city.trim(),
        targetExam,
        qualification,
      });

      const baseProfile = signedInProfile || (await ensureUserProfile(signedInUser));
      const updatedProfile: UserProfile = {
        ...baseProfile,
        displayName: fullName.trim(),
        phone: finalPhone,
        authMethod,
        state: stateName,
        city: city.trim(),
        targetExam,
        qualification,
        registrationCompleted: true,
      };

      let notice = `Welcome to ${siteTitle}, ${fullName.trim()}! You're enrolled and ready to practice.`;
      if (referralCode.trim().length >= 4 && siteSettings.referralEnabled !== false) {
        try {
          const refRec = await claimReferralCode(updatedProfile, referralCode.trim(), siteSettings);
          notice = `Profile saved! ₹${refRec.refereeRewardInr} referral bonus added to your wallet.`;
        } catch {
          // Ignore invalid optional referral code during onboarding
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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4 overflow-y-auto">
      {/* Invisible reCAPTCHA mount node for Firebase Phone Auth */}
      <div id="scorevault-recaptcha-container" />

      <div className="relative w-full max-w-lg rounded-2xl border border-slate-200 bg-white shadow-2xl overflow-hidden my-auto">
        {/* Header */}
        <div className="bg-slate-900 px-6 py-5 text-white">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-600 text-white">
                <GraduationCap className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-lg font-bold tracking-tight">
                  {step === 'complete_profile'
                    ? 'Complete Student Profile'
                    : step === 'verify_otp'
                    ? 'Verify Mobile OTP'
                    : tab === 'register'
                    ? `Student Registration — ${siteTitle}`
                    : `Student Login — ${siteTitle}`}
                </h2>
                <p className="text-xs text-slate-300 mt-0.5">
                  {step === 'complete_profile'
                    ? 'Quick 1-step coaching profile to personalize your exam dashboard (No Phone OTP required)'
                    : step === 'verify_otp'
                    ? `Enter the 6-digit SMS code sent to ${formattedPhone}`
                    : tab === 'register'
                    ? 'Register via Phone + OTP or Google / Gmail to enter your courses'
                    : 'Sign in quickly with your registered mobile number or Gmail'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white transition-colors"
              aria-label="Close"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {step === 'entry' && (
            <div className="mt-4 grid grid-cols-2 gap-1.5 rounded-xl bg-white/10 p-1">
              <button
                type="button"
                onClick={() => {
                  setTab('register');
                  setError(null);
                  setPhoneConfigHint(false);
                }}
                className={`rounded-lg py-2 text-xs font-semibold transition-all ${
                  tab === 'register'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                New Registration
              </button>
              <button
                type="button"
                onClick={() => {
                  setTab('login');
                  setError(null);
                  setPhoneConfigHint(false);
                }}
                className={`rounded-lg py-2 text-xs font-semibold transition-all ${
                  tab === 'login'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                Existing Student Login
              </button>
            </div>
          )}
        </div>

        {/* Body */}
        <div className="p-6 max-h-[75vh] overflow-y-auto">
          {error && (
            <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-xs text-rose-800">
              <div className="flex items-start gap-2.5">
                <AlertCircle className="h-4 w-4 shrink-0 text-rose-600 mt-0.5" />
                <div className="space-y-2 flex-1">
                  <p className="font-medium leading-relaxed">{error}</p>
                  {phoneConfigHint && (
                    <button
                      type="button"
                      onClick={() => {
                        setMethod('google');
                        void handleGoogleAuth();
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
                    >
                      <Mail className="h-3.5 w-3.5" />
                      Continue with Google / Gmail Instead
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* ============================================================== */}
          {/* STEP 1: ENTRY (REGISTER OR LOGIN VIA PHONE OTP OR GOOGLE)       */}
          {/* ============================================================== */}
          {step === 'entry' && (
            <div className="space-y-5">
              {/* Method Selector */}
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setMethod('phone');
                    setError(null);
                  }}
                  className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-semibold transition-all ${
                    method === 'phone'
                      ? 'border-blue-600 bg-blue-50 text-blue-700 ring-1 ring-blue-600'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <Smartphone className="h-4 w-4" />
                  Phone + OTP
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMethod('google');
                    setError(null);
                  }}
                  className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-semibold transition-all ${
                    method === 'google'
                      ? 'border-blue-600 bg-blue-50 text-blue-700 ring-1 ring-blue-600'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <Mail className="h-4 w-4" />
                  Google / Gmail
                </button>
              </div>

              {/* METHOD 1: PHONE OTP */}
              {method === 'phone' && (
                <form onSubmit={handleSendOtp} className="space-y-3.5">
                  {tab === 'register' && (
                    <>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Student Full Name <span className="text-rose-500">*</span>
                        </label>
                        <div className="relative">
                          <UserIcon className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                          <input
                            type="text"
                            required
                            value={fullName}
                            onChange={(e) => setFullName(e.target.value)}
                            placeholder="e.g., Rahul Sharma"
                            className="w-full rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-3 py-2.5 text-sm text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none"
                          />
                        </div>
                      </div>
                    </>
                  )}

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Mobile Number (SMS OTP) <span className="text-rose-500">*</span>
                    </label>
                    <div className="flex rounded-xl border border-slate-200 bg-slate-50 overflow-hidden focus-within:border-blue-500 focus-within:bg-white">
                      <span className="flex items-center gap-1 border-r border-slate-200 bg-slate-100 px-3 text-xs font-bold text-slate-700">
                        <Phone className="h-3.5 w-3.5 text-slate-500" />
                        +91
                      </span>
                      <input
                        type="tel"
                        inputMode="numeric"
                        maxLength={10}
                        required
                        value={phoneDigits}
                        onChange={(e) => setPhoneDigits(e.target.value.replace(/\D/g, '').slice(0, 10))}
                        placeholder="10-digit mobile number"
                        className="w-full bg-transparent px-3 py-2.5 text-sm font-medium text-slate-900 focus:outline-none"
                      />
                    </div>
                  </div>

                  {tab === 'register' && (
                    <>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">
                            Target Exam <span className="text-rose-500">*</span>
                          </label>
                          <select
                            value={targetExam}
                            onChange={(e) => setTargetExam(e.target.value as ExamCategory)}
                            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none"
                          >
                            {ALL_EXAM_CATEGORIES.map((cat) => (
                              <option key={cat} value={cat}>
                                {EXAM_CATEGORY_LABELS[cat]}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">
                            Qualification <span className="text-rose-500">*</span>
                          </label>
                          <select
                            value={qualification}
                            onChange={(e) => setQualification(e.target.value)}
                            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none"
                          >
                            {QUALIFICATIONS.map((q) => (
                              <option key={q} value={q}>
                                {q}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">
                            State <span className="text-rose-500">*</span>
                          </label>
                          <select
                            value={stateName}
                            onChange={(e) => setStateName(e.target.value)}
                            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none"
                          >
                            {INDIAN_STATES.map((st) => (
                              <option key={st} value={st}>
                                {st}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">
                            City / District <span className="text-rose-500">*</span>
                          </label>
                          <div className="relative">
                            <MapPin className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                            <input
                              type="text"
                              required
                              value={city}
                              onChange={(e) => setCity(e.target.value)}
                              placeholder="e.g., Bengaluru"
                              className="w-full rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-3 py-2.5 text-sm text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none"
                            />
                          </div>
                        </div>
                      </div>

                      {siteSettings.referralEnabled !== false && (
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">
                            Friend's Referral Code{' '}
                            <span className="font-normal text-slate-400">(Optional — Earn ₹{siteSettings.referralFriendRewardInr ?? 20})</span>
                          </label>
                          <div className="relative">
                            <Gift className="h-4 w-4 text-emerald-500 absolute left-3 top-1/2 -translate-y-1/2" />
                            <input
                              type="text"
                              value={referralCode}
                              onChange={(e) => setReferralCode(e.target.value.toUpperCase())}
                              placeholder="Enter referral code if you have one"
                              className="w-full rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-3 py-2 text-sm uppercase tracking-wider text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none"
                            />
                          </div>
                        </div>
                      )}
                    </>
                  )}

                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-3 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60 transition-colors"
                  >
                    {busy ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Sending OTP...
                      </>
                    ) : (
                      <>
                        {tab === 'register' ? 'Send Verification OTP' : 'Send Login OTP'}
                        <ArrowRight className="h-4 w-4" />
                      </>
                    )}
                  </button>
                </form>
              )}

              {/* METHOD 2: GOOGLE / GMAIL (NO PHONE OTP REQUIRED) */}
              {method === 'google' && (
                <div className="space-y-4">
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs text-slate-600 space-y-2">
                    <div className="flex items-center gap-2 font-semibold text-slate-900">
                      <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                      {tab === 'register'
                        ? 'Fast Google Registration — No Phone OTP Needed'
                        : '1-Click Gmail Student Login'}
                    </div>
                    <p className="leading-relaxed">
                      {tab === 'register'
                        ? 'Sign in with your Google / Gmail account first, then fill a quick 30-second student profile (Target Exam, State, City, Qualification) to enter your courses directly.'
                        : 'Log straight into your saved mock test history, active passes, and revision notebook using your Google / Gmail account.'}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => void handleGoogleAuth()}
                    disabled={busy}
                    className="w-full inline-flex items-center justify-center gap-2.5 rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm font-semibold text-slate-900 hover:bg-slate-50 shadow-sm disabled:opacity-60 transition-colors"
                  >
                    {busy ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin text-blue-600" />
                        Connecting Google...
                      </>
                    ) : (
                      <>
                        <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
                          <path
                            fill="#4285F4"
                            d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                          />
                          <path
                            fill="#34A853"
                            d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                          />
                          <path
                            fill="#FBBC05"
                            d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                          />
                          <path
                            fill="#EA4335"
                            d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                          />
                        </svg>
                        {tab === 'register'
                          ? 'Register with Google / Gmail'
                          : 'Continue with Google / Gmail'}
                      </>
                    )}
                  </button>
                </div>
              )}

              {/* Quick Switch Footer */}
              <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
                <span className="inline-flex items-center gap-1.5">
                  <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
                  DPDP Act Compliant · Encrypted
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setTab(tab === 'register' ? 'login' : 'register');
                    setError(null);
                  }}
                  className="font-semibold text-blue-600 hover:text-blue-700"
                >
                  {tab === 'register' ? 'Already registered? Login' : 'New student? Register'}
                </button>
              </div>
            </div>
          )}

          {/* ============================================================== */}
          {/* STEP 2: VERIFY 6-DIGIT SMS OTP                                  */}
          {/* ============================================================== */}
          {step === 'verify_otp' && (
            <form onSubmit={handleVerifyOtp} className="space-y-4">
              <div className="rounded-xl border border-blue-100 bg-blue-50/70 p-3.5 text-xs text-blue-900 flex items-center justify-between">
                <span>
                  OTP sent to <strong>{formattedPhone}</strong>
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setStep('entry');
                    setError(null);
                  }}
                  className="inline-flex items-center gap-1 font-semibold text-blue-700 hover:underline"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  Change
                </button>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Enter 6-Digit SMS OTP
                </label>
                <div className="relative">
                  <KeyRound className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    autoFocus
                    required
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="• • • • • •"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 pl-10 pr-4 py-3 text-center text-lg font-bold tracking-[0.5em] text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={busy || otpCode.length < 6}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-3 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60 transition-colors"
              >
                {busy ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Verifying OTP...
                  </>
                ) : (
                  <>
                    Verify & Enter Course
                    <ArrowRight className="h-4 w-4" />
                  </>
                )}
              </button>

              <div className="flex items-center justify-between text-xs text-slate-500">
                <span>Didn't receive SMS?</span>
                {resendTimer > 0 ? (
                  <span className="font-semibold text-slate-400">Resend in {resendTimer}s</span>
                ) : (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleSendOtp()}
                    className="font-semibold text-blue-600 hover:text-blue-700"
                  >
                    Resend OTP
                  </button>
                )}
              </div>
            </form>
          )}

          {/* ============================================================== */}
          {/* STEP 3: COMPLETE COACHING STUDENT PROFILE (GOOGLE / INCOMPLETE) */}
          {/* ============================================================== */}
          {step === 'complete_profile' && (
            <form onSubmit={handleSaveBasicProfile} className="space-y-3.5">
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900 flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                <span>
                  Verified as{' '}
                  <strong>
                    {signedInUser?.email || signedInUser?.phoneNumber || 'Student'}
                  </strong>
                  . Fill your basic student details below to unlock your course hub.
                </span>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Student Full Name <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Enter your full name"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Target Exam Category <span className="text-rose-500">*</span>
                  </label>
                  <select
                    value={targetExam}
                    onChange={(e) => setTargetExam(e.target.value as ExamCategory)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none"
                  >
                    {ALL_EXAM_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {EXAM_CATEGORY_LABELS[cat]}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Education Qualification <span className="text-rose-500">*</span>
                  </label>
                  <select
                    value={qualification}
                    onChange={(e) => setQualification(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none"
                  >
                    {QUALIFICATIONS.map((q) => (
                      <option key={q} value={q}>
                        {q}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    State <span className="text-rose-500">*</span>
                  </label>
                  <select
                    value={stateName}
                    onChange={(e) => setStateName(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none"
                  >
                    {INDIAN_STATES.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    City / District <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder="e.g., Bengaluru / Patna"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              {/* Optional phone (no OTP) for Google sign-ups, or optional email for Phone sign-ups */}
              {!signedInUser?.phoneNumber ? (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Contact Mobile Number{' '}
                    <span className="font-normal text-slate-400">(Optional — No OTP required)</span>
                  </label>
                  <div className="flex rounded-xl border border-slate-200 bg-slate-50 overflow-hidden focus-within:border-blue-500 focus-within:bg-white">
                    <span className="flex items-center border-r border-slate-200 bg-slate-100 px-3 text-xs font-bold text-slate-700">
                      +91
                    </span>
                    <input
                      type="tel"
                      inputMode="numeric"
                      maxLength={10}
                      value={phoneDigits}
                      onChange={(e) =>
                        setPhoneDigits(e.target.value.replace(/\D/g, '').slice(0, 10))
                      }
                      placeholder="Optional 10-digit number"
                      className="w-full bg-transparent px-3 py-2 text-sm text-slate-900 focus:outline-none"
                    />
                  </div>
                </div>
              ) : (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Contact Email{' '}
                    <span className="font-normal text-slate-400">(Optional for receipts)</span>
                  </label>
                  <input
                    type="email"
                    value={optionalEmail}
                    onChange={(e) => setOptionalEmail(e.target.value)}
                    placeholder="student@example.com"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none"
                  />
                </div>
              )}

              {siteSettings.referralEnabled !== false && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Referral Code{' '}
                    <span className="font-normal text-slate-400">(Optional — Instant Wallet Bonus)</span>
                  </label>
                  <input
                    type="text"
                    value={referralCode}
                    onChange={(e) => setReferralCode(e.target.value.toUpperCase())}
                    placeholder="Enter friend's referral code"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm uppercase tracking-wider text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none"
                  />
                </div>
              )}

              <button
                type="submit"
                disabled={busy}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-3 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60 transition-colors"
              >
                {busy ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Saving Profile...
                  </>
                ) : (
                  <>
                    Complete Registration & Enter Course
                    <ArrowRight className="h-4 w-4" />
                  </>
                )}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
