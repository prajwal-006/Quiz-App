import React, { useCallback, useEffect, useRef, useState } from 'react';
import { signInWithPopup, type User } from 'firebase/auth';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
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
  Smartphone,
  User as UserIcon,
  X,
} from 'lucide-react';
import {
  auth,
  createUserWithEmailAndPassword,
  FIREBASE_PROJECT_ID,
  googleProvider,
  RecaptchaVerifier,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPhoneNumber,
  updateProfile,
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
type AuthMethod = 'google' | 'phone' | 'email';
type Step = 'entry' | 'verify_otp' | 'verify_email' | 'complete_profile';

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
  const [method, setMethod] = useState<AuthMethod>('google');
  const [step, setStep] = useState<Step>(
    initialMode === 'complete_profile' ? 'complete_profile' : 'entry'
  );

  // Student Coaching Registration Form Fields
  const [fullName, setFullName] = useState('');
  const [phoneDigits, setPhoneDigits] = useState('');
  const [emailInput, setEmailInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [stateName, setStateName] = useState('Karnataka');
  const [city, setCity] = useState('');
  const [targetExam, setTargetExam] = useState<ExamCategory>('banking');
  const [qualification, setQualification] = useState(QUALIFICATIONS[0]);
  const [referralCode, setReferralCode] = useState('');
  const [optionalEmail, setOptionalEmail] = useState('');

  // SMS OTP & reCAPTCHA State
  const [otpCode, setOtpCode] = useState('');
  const [resendTimer, setResendTimer] = useState(0);
  const [confirmationResult, setConfirmationResult] = useState<ConfirmationResult | null>(null);
  const [recaptchaMode, setRecaptchaMode] = useState<'invisible' | 'normal'>('invisible');
  const recaptchaRef = useRef<RecaptchaVerifier | null>(null);
  const recaptchaHostRef = useRef<HTMLDivElement | null>(null);

  // Active signed-in user waiting for profile completion or email verification
  const [signedInUser, setSignedInUser] = useState<User | null>(null);
  const [signedInProfile, setSignedInProfile] = useState<UserProfile | null>(null);

  // Loading, Error & Setup Guidance
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [infoBanner, setInfoBanner] = useState<string | null>(null);
  const [providerHint, setProviderHint] = useState<'phone' | 'email' | null>(null);

  const clearRecaptcha = useCallback(() => {
    if (recaptchaRef.current) {
      try {
        recaptchaRef.current.clear();
      } catch {
        // Ignore clear errors from already-unmounted widgets
      }
      recaptchaRef.current = null;
    }
    if (recaptchaHostRef.current) {
      recaptchaHostRef.current.innerHTML = '';
    }
  }, []);

  useEffect(() => {
    if (!open) {
      clearRecaptcha();
      return;
    }
    setError(null);
    setInfoBanner(null);
    setProviderHint(null);
    setOtpCode('');
    setConfirmationResult(null);
    setRecaptchaMode('invisible');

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
  }, [open, initialMode, pendingProfileUser, pendingProfile, clearRecaptcha]);

  useEffect(() => {
    if (resendTimer <= 0) return;
    const id = window.setInterval(() => {
      setResendTimer((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, [resendTimer]);

  useEffect(() => {
    return () => clearRecaptcha();
  }, [clearRecaptcha]);

  if (!open) return null;

  const cleanDigits = phoneDigits.replace(/\D/g, '').slice(0, 10);
  const formattedPhone = `+91${cleanDigits}`;

  const mountFreshRecaptcha = async (size: 'invisible' | 'normal'): Promise<RecaptchaVerifier> => {
    clearRecaptcha();
    const host = recaptchaHostRef.current;
    if (!host) {
      throw new Error('Verification container is not ready. Please try again.');
    }
    // Mount a fresh child div each time so reCAPTCHA never throws "already rendered"
    const slot = document.createElement('div');
    host.appendChild(slot);

    const verifier = new RecaptchaVerifier(auth, slot, {
      size,
      'expired-callback': () => {
        setError('Security check expired. Please tap Send OTP again.');
      },
    });
    recaptchaRef.current = verifier;
    await verifier.render();
    return verifier;
  };

  const handleSendOtp = async (e?: React.FormEvent, forceVisibleCaptcha = false) => {
    e?.preventDefault();
    setError(null);
    setInfoBanner(null);
    setProviderHint(null);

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
      const modeToUse: 'invisible' | 'normal' = forceVisibleCaptcha ? 'normal' : recaptchaMode;
      const verifier = await mountFreshRecaptcha(modeToUse);
      const result = await signInWithPhoneNumber(auth, formattedPhone, verifier);
      setConfirmationResult(result);
      setStep('verify_otp');
      setResendTimer(30);
      setOtpCode('');
    } catch (err: unknown) {
      clearRecaptcha();
      const code = (err as { code?: string })?.code || '';
      if (
        (code === 'auth/captcha-check-failed' ||
          code === 'auth/internal-error' ||
          code === 'auth/network-request-failed') &&
        recaptchaMode === 'invisible' &&
        !forceVisibleCaptcha
      ) {
        setRecaptchaMode('normal');
        setError(
          'Invisible security verification was blocked by your browser. Tap "Send OTP" once more to verify with the visible checkbox, or continue instantly with Google / Gmail.'
        );
      } else if (
        code === 'auth/operation-not-allowed' ||
        code === 'auth/billing-not-enabled' ||
        code === 'auth/unauthorized-domain'
      ) {
        setProviderHint('phone');
        setError(
          code === 'auth/operation-not-allowed'
            ? 'Phone SMS OTP needs to be switched ON in Firebase Authentication settings for this project. You can sign in instantly with Google / Gmail right now.'
            : code === 'auth/billing-not-enabled'
            ? 'Firebase Phone SMS delivery requires Blaze billing or configured test phone numbers in Firebase Console. You can sign in instantly with Google / Gmail right now.'
            : `This domain (${window.location.hostname}) must be listed under Authorized Domains in Firebase Authentication for SMS OTP. You can continue immediately with Google / Gmail.`
        );
      } else if (code === 'auth/too-many-requests') {
        setError(
          'Too many OTP requests from this device right now. Please wait a few minutes or continue instantly with Google / Gmail.'
        );
      } else if (code === 'auth/invalid-phone-number') {
        setError('Please double-check your 10-digit Indian mobile number.');
      } else {
        setError('Could not send SMS OTP right now. Please retry or continue with Google / Gmail.');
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
            const refRec = await claimReferralCode(
              updatedProfile,
              referralCode.trim(),
              siteSettings
            );
            extraNotice = `Registration complete! ₹${refRec.refereeRewardInr} referral bonus added to your wallet.`;
          } catch {
            // Do not block registration if optional referral code is invalid
          }
        }
        onAuthComplete(cred.user, updatedProfile, extraNotice);
        return;
      }

      if (!profile.registrationCompleted) {
        setSignedInUser(cred.user);
        setSignedInProfile(profile);
        setFullName(profile.displayName.startsWith('Student ') ? '' : profile.displayName);
        setStep('complete_profile');
        return;
      }

      onAuthComplete(cred.user, profile, `Welcome back, ${profile.displayName}!`);
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/invalid-verification-code') {
        setError('Incorrect 6-digit OTP. Please check the SMS and try again.');
      } else if (code === 'auth/code-expired') {
        setError('This OTP has expired. Tap "Resend OTP" to get a fresh code.');
      } else {
        setError('OTP verification failed. Please check the code and try again.');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleEmailAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfoBanner(null);
    setProviderHint(null);

    const trimmedEmail = emailInput.trim().toLowerCase();
    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      setError('Please enter a valid email address.');
      return;
    }
    if (passwordInput.length < 6) {
      setError('Password must be at least 6 characters long.');
      return;
    }

    if (tab === 'register') {
      if (fullName.trim().length < 2) {
        setError('Please enter your full name.');
        return;
      }
      if (city.trim().length < 2) {
        setError('Please enter your city or district.');
        return;
      }
    }

    setBusy(true);
    try {
      if (tab === 'register') {
        const cred = await createUserWithEmailAndPassword(auth, trimmedEmail, passwordInput);
        try {
          await updateProfile(cred.user, { displayName: fullName.trim() });
        } catch {
          // Non-fatal
        }

        const profile = await ensureUserProfile(cred.user);
        const optPhone = phoneDigits.replace(/\D/g, '').slice(0, 10);
        const finalPhone = optPhone.length === 10 ? `+91${optPhone}` : '';

        await completeStudentRegistration(cred.user.uid, {
          displayName: fullName.trim(),
          phone: finalPhone || undefined,
          email: trimmedEmail,
          authMethod: 'email',
          state: stateName,
          city: city.trim(),
          targetExam,
          qualification,
        });

        const updatedProfile: UserProfile = {
          ...profile,
          displayName: fullName.trim(),
          email: trimmedEmail,
          phone: finalPhone,
          authMethod: 'email',
          state: stateName,
          city: city.trim(),
          targetExam,
          qualification,
          registrationCompleted: true,
        };

        if (referralCode.trim().length >= 4 && siteSettings.referralEnabled !== false) {
          try {
            await claimReferralCode(updatedProfile, referralCode.trim(), siteSettings);
          } catch {
            // Optional referral code failure never blocks sign-up
          }
        }

        try {
          await sendEmailVerification(cred.user);
        } catch {
          // Proceed even if verification email throttled
        }

        setSignedInUser(cred.user);
        setSignedInProfile(updatedProfile);
        setStep('verify_email');
        return;
      }

      // Existing Email & Password Login
      const cred = await signInWithEmailAndPassword(auth, trimmedEmail, passwordInput);
      const profile = await ensureUserProfile(cred.user);
      const isOwner = isBootstrapAdminEmail(cred.user.email);

      if (profile.registrationCompleted || isOwner) {
        onAuthComplete(cred.user, profile, `Welcome back, ${profile.displayName}!`);
        return;
      }

      setSignedInUser(cred.user);
      setSignedInProfile(profile);
      setFullName(profile.displayName || cred.user.displayName || '');
      setStep('complete_profile');
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/operation-not-allowed') {
        setProviderHint('email');
        setError(
          'Email & Password sign-in needs to be enabled in Firebase Console → Authentication → Sign-in method. You can sign in instantly with Google / Gmail below.'
        );
      } else if (code === 'auth/email-already-in-use') {
        setError('An account already exists with this email. Switch to Existing Student Login.');
      } else if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found') {
        setError('Incorrect email or password. Try again or tap "Forgot Password?".');
      } else if (code === 'auth/weak-password') {
        setError('Please choose a stronger password (at least 6 characters).');
      } else if (code === 'auth/too-many-requests') {
        setError('Too many failed attempts. Wait a moment, reset your password, or use Google.');
      } else {
        setError('Email sign-in could not be completed. Please try again or use Google / Gmail.');
      }
    } finally {
      setBusy(false);
    }
  };

  const handlePasswordReset = async () => {
    setError(null);
    setInfoBanner(null);
    const trimmed = emailInput.trim().toLowerCase();
    if (!trimmed || !trimmed.includes('@')) {
      setError('Enter your registered email address first, then tap Forgot Password.');
      return;
    }
    setBusy(true);
    try {
      await sendPasswordResetEmail(auth, trimmed);
      setInfoBanner(`Password reset link sent to ${trimmed}. Check your inbox or spam folder.`);
    } catch {
      setError('Could not send password reset email. Verify the address or sign in with Google.');
    } finally {
      setBusy(false);
    }
  };

  const handleCheckEmailVerified = async () => {
    if (!signedInUser || !signedInProfile) return;
    setBusy(true);
    setError(null);
    try {
      await signedInUser.reload();
      await signedInUser.getIdToken(true);
      onAuthComplete(
        signedInUser,
        signedInProfile,
        signedInUser.emailVerified
          ? `Email verified! Welcome to ${siteTitle}, ${signedInProfile.displayName}.`
          : `Welcome to ${siteTitle}, ${signedInProfile.displayName}! Remember to click the verification link in your inbox.`
      );
    } catch {
      onAuthComplete(
        signedInUser,
        signedInProfile,
        `Welcome to ${siteTitle}, ${signedInProfile.displayName}!`
      );
    } finally {
      setBusy(false);
    }
  };

  const handleResendVerificationEmail = async () => {
    if (!signedInUser) return;
    setBusy(true);
    setError(null);
    try {
      await sendEmailVerification(signedInUser);
      setInfoBanner(`Verification link re-sent to ${signedInUser.email}.`);
    } catch {
      setError('Please wait a moment before requesting another verification email.');
    } finally {
      setBusy(false);
    }
  };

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
      if (code === 'auth/popup-blocked') {
        setError('Your browser blocked the Google sign-in popup. Please allow popups and retry.');
      } else if (code !== 'auth/popup-closed-by-user' && code !== 'auth/cancelled-popup-request') {
        setError('Google Sign-In could not complete. Please try again.');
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
      setError('If entering a phone number, enter all 10 digits (or leave it blank).');
      return;
    }

    setBusy(true);
    try {
      const providerId = signedInUser.providerData?.[0]?.providerId;
      const authMethod: 'google' | 'phone' | 'email' =
        providerId === 'phone' || (signedInUser.phoneNumber && !signedInUser.email)
          ? 'phone'
          : providerId === 'password'
          ? 'email'
          : 'google';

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
          // Optional referral code never blocks onboarding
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
      <div className="relative w-full max-w-lg rounded-2xl border border-slate-200 bg-white shadow-2xl overflow-hidden my-auto">
        {/* Header */}
        <div className="bg-[#161E35] px-6 py-5 text-white">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#4F46E5] text-white">
                <GraduationCap className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-lg font-bold tracking-tight">
                  {step === 'complete_profile'
                    ? 'Complete Student Profile'
                    : step === 'verify_otp'
                    ? 'Verify Mobile OTP'
                    : step === 'verify_email'
                    ? 'Verify Your Email'
                    : tab === 'register'
                    ? `Student Registration — ${siteTitle}`
                    : `Student Login — ${siteTitle}`}
                </h2>
                <p className="text-xs text-slate-300 mt-0.5">
                  {step === 'complete_profile'
                    ? 'Quick 1-step profile to personalize your exam track (No Phone OTP needed)'
                    : step === 'verify_otp'
                    ? `Enter the 6-digit SMS code sent to ${formattedPhone}`
                    : step === 'verify_email'
                    ? `We sent a verification link to ${signedInUser?.email || emailInput}`
                    : tab === 'register'
                    ? 'Register via Google, Phone + SMS OTP, or Email & Password'
                    : 'Sign in quickly with Google, Mobile OTP, or Email'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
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
                  setInfoBanner(null);
                  setProviderHint(null);
                }}
                className={`rounded-lg py-2 text-xs font-semibold transition-all cursor-pointer ${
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
                  setInfoBanner(null);
                  setProviderHint(null);
                }}
                className={`rounded-lg py-2 text-xs font-semibold transition-all cursor-pointer ${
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
          {infoBanner && (
            <div className="mb-4 rounded-xl border border-teal-200 bg-teal-50 p-3.5 text-xs text-teal-900 flex items-start gap-2.5">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-[#0D9488] mt-0.5" />
              <p className="font-medium leading-relaxed">{infoBanner}</p>
            </div>
          )}

          {error && (
            <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-xs text-rose-800">
              <div className="flex items-start gap-2.5">
                <AlertCircle className="h-4 w-4 shrink-0 text-rose-600 mt-0.5" />
                <div className="space-y-2.5 flex-1">
                  <p className="font-medium leading-relaxed">{error}</p>

                  {providerHint && (
                    <div className="space-y-2 pt-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setMethod('google');
                            void handleGoogleAuth();
                          }}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-[#161E35] px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer"
                        >
                          <Mail className="h-3.5 w-3.5" />
                          Continue with Google / Gmail
                        </button>
                        {providerHint === 'phone' && (
                          <button
                            type="button"
                            onClick={() => {
                              setMethod('email');
                              setError(null);
                              setProviderHint(null);
                            }}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-white border border-rose-200 px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
                          >
                            <Lock className="h-3.5 w-3.5" />
                            Use Email &amp; Password
                          </button>
                        )}
                      </div>

                      <details className="rounded-lg bg-white/80 border border-rose-200/80 p-2.5 text-[11px] text-slate-700">
                        <summary className="font-semibold cursor-pointer text-slate-900">
                          Site Owner Setup Note (Enable{' '}
                          {providerHint === 'phone' ? 'Phone SMS OTP' : 'Email/Password'})
                        </summary>
                        <ol className="list-decimal pl-4 mt-1.5 space-y-1 leading-relaxed">
                          <li>
                            Open Firebase Console for project{' '}
                            <code className="font-mono text-[10px] bg-slate-100 px-1 rounded">
                              {FIREBASE_PROJECT_ID}
                            </code>
                            .
                          </li>
                          <li>
                            Go to <strong>Authentication → Sign-in method</strong> and enable{' '}
                            <strong>{providerHint === 'phone' ? 'Phone' : 'Email/Password'}</strong>
                            .
                          </li>
                          <li>
                            Under <strong>Authentication → Settings → Authorized domains</strong>,
                            ensure{' '}
                            <code className="font-mono text-[10px] bg-slate-100 px-1 rounded">
                              {window.location.hostname}
                            </code>{' '}
                            is added.
                          </li>
                        </ol>
                      </details>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* ============================================================== */}
          {/* STEP 1: ENTRY (GOOGLE, PHONE SMS OTP, OR EMAIL & PASSWORD)      */}
          {/* ============================================================== */}
          {step === 'entry' && (
            <div className="space-y-5">
              {/* 3-Way Method Selector */}
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setMethod('google');
                    setError(null);
                    setProviderHint(null);
                  }}
                  className={`flex items-center justify-center gap-1.5 rounded-xl border px-2.5 py-2.5 text-xs font-semibold transition-all cursor-pointer ${
                    method === 'google'
                      ? 'border-[#4F46E5] bg-indigo-50 text-[#4F46E5] ring-1 ring-[#4F46E5]/30'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <Mail className="h-3.5 w-3.5 shrink-0" />
                  <span>Google</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMethod('phone');
                    setError(null);
                    setProviderHint(null);
                  }}
                  className={`flex items-center justify-center gap-1.5 rounded-xl border px-2.5 py-2.5 text-xs font-semibold transition-all cursor-pointer ${
                    method === 'phone'
                      ? 'border-[#4F46E5] bg-indigo-50 text-[#4F46E5] ring-1 ring-[#4F46E5]/30'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <Smartphone className="h-3.5 w-3.5 shrink-0" />
                  <span>SMS OTP</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMethod('email');
                    setError(null);
                    setProviderHint(null);
                  }}
                  className={`flex items-center justify-center gap-1.5 rounded-xl border px-2.5 py-2.5 text-xs font-semibold transition-all cursor-pointer ${
                    method === 'email'
                      ? 'border-[#4F46E5] bg-indigo-50 text-[#4F46E5] ring-1 ring-[#4F46E5]/30'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <Lock className="h-3.5 w-3.5 shrink-0" />
                  <span>Email</span>
                </button>
              </div>

              {/* METHOD 1: GOOGLE / GMAIL (INSTANT — NO PHONE OTP REQUIRED) */}
              {method === 'google' && (
                <div className="space-y-4">
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs text-slate-600 space-y-1.5">
                    <div className="flex items-center gap-2 font-semibold text-slate-900">
                      <CheckCircle2 className="h-4 w-4 text-[#0D9488]" />
                      {tab === 'register'
                        ? 'Instant Google Sign-Up — No Phone OTP Required'
                        : '1-Click Google / Gmail Login'}
                    </div>
                    <p className="leading-relaxed">
                      {tab === 'register'
                        ? 'Connect your Gmail account first, then complete your 30-second exam profile (Target Exam, State, City, Qualification) to start practicing immediately.'
                        : 'Sign straight into your saved mock tests, journey track, active passes, and revision notebook.'}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => void handleGoogleAuth()}
                    disabled={busy}
                    className="w-full inline-flex items-center justify-center gap-2.5 rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm font-semibold text-slate-900 hover:bg-slate-50 shadow-sm disabled:opacity-60 transition-colors cursor-pointer"
                  >
                    {busy ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin text-[#4F46E5]" />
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

              {/* METHOD 2: PHONE + SMS OTP */}
              {method === 'phone' && (
                <form onSubmit={(e) => void handleSendOtp(e)} className="space-y-3.5">
                  {tab === 'register' && (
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
                          className="w-full rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-3 py-2.5 text-sm text-slate-900 focus:border-[#4F46E5] focus:bg-white focus:outline-none"
                        />
                      </div>
                    </div>
                  )}

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Mobile Number (SMS OTP) <span className="text-rose-500">*</span>
                    </label>
                    <div className="flex rounded-xl border border-slate-200 bg-slate-50 overflow-hidden focus-within:border-[#4F46E5] focus-within:bg-white">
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
                        onChange={(e) =>
                          setPhoneDigits(e.target.value.replace(/\D/g, '').slice(0, 10))
                        }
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
                            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-900 focus:border-[#4F46E5] focus:bg-white focus:outline-none"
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
                            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-900 focus:border-[#4F46E5] focus:bg-white focus:outline-none"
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
                            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-900 focus:border-[#4F46E5] focus:bg-white focus:outline-none"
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
                              className="w-full rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-3 py-2.5 text-sm text-slate-900 focus:border-[#4F46E5] focus:bg-white focus:outline-none"
                            />
                          </div>
                        </div>
                      </div>

                      {siteSettings.referralEnabled !== false && (
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">
                            Friend&apos;s Referral Code{' '}
                            <span className="font-normal text-slate-400">
                              (Optional — Earn ₹{siteSettings.referralFriendRewardInr ?? 20})
                            </span>
                          </label>
                          <div className="relative">
                            <Gift className="h-4 w-4 text-[#0D9488] absolute left-3 top-1/2 -translate-y-1/2" />
                            <input
                              type="text"
                              value={referralCode}
                              onChange={(e) => setReferralCode(e.target.value.toUpperCase())}
                              placeholder="Enter referral code if you have one"
                              className="w-full rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-3 py-2 text-sm uppercase tracking-wider text-slate-900 focus:border-[#4F46E5] focus:bg-white focus:outline-none"
                            />
                          </div>
                        </div>
                      )}
                    </>
                  )}

                  {/* Dynamic reCAPTCHA slot (invisible by default; switches to visible box on browser block) */}
                  <div
                    ref={recaptchaHostRef}
                    className={recaptchaMode === 'normal' ? 'flex justify-center py-1' : ''}
                  />

                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#4F46E5] px-4 py-3 text-sm font-semibold text-white hover:bg-[#4338CA] disabled:opacity-60 transition-colors cursor-pointer"
                  >
                    {busy ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Sending SMS OTP...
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

              {/* METHOD 3: EMAIL & PASSWORD */}
              {method === 'email' && (
                <form onSubmit={(e) => void handleEmailAuth(e)} className="space-y-3.5">
                  {tab === 'register' && (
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
                          placeholder="e.g., Priya Nair"
                          className="w-full rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-3 py-2.5 text-sm text-slate-900 focus:border-[#4F46E5] focus:bg-white focus:outline-none"
                        />
                      </div>
                    </div>
                  )}

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Email Address <span className="text-rose-500">*</span>
                    </label>
                    <div className="relative">
                      <Mail className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="email"
                        required
                        value={emailInput}
                        onChange={(e) => setEmailInput(e.target.value)}
                        placeholder="you@example.com"
                        className="w-full rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-3 py-2.5 text-sm text-slate-900 focus:border-[#4F46E5] focus:bg-white focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="block text-xs font-semibold text-slate-700">
                        Password <span className="text-rose-500">*</span>
                      </label>
                      {tab === 'login' && (
                        <button
                          type="button"
                          onClick={() => void handlePasswordReset()}
                          className="text-[11px] font-semibold text-[#4F46E5] hover:underline cursor-pointer"
                        >
                          Forgot Password?
                        </button>
                      )}
                    </div>
                    <div className="relative">
                      <Lock className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type={showPassword ? 'text' : 'password'}
                        required
                        minLength={6}
                        value={passwordInput}
                        onChange={(e) => setPasswordInput(e.target.value)}
                        placeholder={tab === 'register' ? 'Create a password (min 6 chars)' : 'Enter your password'}
                        className="w-full rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-10 py-2.5 text-sm text-slate-900 focus:border-[#4F46E5] focus:bg-white focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                      >
                        {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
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
                            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-900 focus:border-[#4F46E5] focus:bg-white focus:outline-none"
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
                            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-900 focus:border-[#4F46E5] focus:bg-white focus:outline-none"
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
                            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-900 focus:border-[#4F46E5] focus:bg-white focus:outline-none"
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
                            placeholder="e.g., Pune"
                            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-900 focus:border-[#4F46E5] focus:bg-white focus:outline-none"
                          />
                        </div>
                      </div>
                    </>
                  )}

                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#4F46E5] px-4 py-3 text-sm font-semibold text-white hover:bg-[#4338CA] disabled:opacity-60 transition-colors cursor-pointer"
                  >
                    {busy ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        {tab === 'register' ? 'Creating Account...' : 'Signing In...'}
                      </>
                    ) : (
                      <>
                        {tab === 'register' ? 'Create Account & Verify Email' : 'Sign In with Email'}
                        <ArrowRight className="h-4 w-4" />
                      </>
                    )}
                  </button>
                </form>
              )}

              {/* Quick Switch Footer */}
              <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
                <span className="inline-flex items-center gap-1.5">
                  <ShieldCheck className="h-3.5 w-3.5 text-[#0D9488]" />
                  DPDP Act Compliant · Encrypted
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setTab(tab === 'register' ? 'login' : 'register');
                    setError(null);
                    setInfoBanner(null);
                  }}
                  className="font-semibold text-[#4F46E5] hover:underline cursor-pointer"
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
            <form onSubmit={(e) => void handleVerifyOtp(e)} className="space-y-4">
              <div className="rounded-xl border border-indigo-100 bg-indigo-50/70 p-3.5 text-xs text-indigo-950 flex items-center justify-between">
                <span>
                  OTP sent to <strong>{formattedPhone}</strong>
                </span>
                <button
                  type="button"
                  onClick={() => {
                    clearRecaptcha();
                    setStep('entry');
                    setError(null);
                  }}
                  className="inline-flex items-center gap-1 font-semibold text-[#4F46E5] hover:underline cursor-pointer"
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
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 pl-10 pr-4 py-3 text-center text-lg font-bold tracking-[0.5em] text-slate-900 focus:border-[#4F46E5] focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              {/* Hidden/fallback host for resend reCAPTCHA */}
              <div ref={recaptchaHostRef} className="flex justify-center" />

              <button
                type="submit"
                disabled={busy || otpCode.length < 6}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#4F46E5] px-4 py-3 text-sm font-semibold text-white hover:bg-[#4338CA] disabled:opacity-60 transition-colors cursor-pointer"
              >
                {busy ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Verifying OTP...
                  </>
                ) : (
                  <>
                    Verify &amp; Enter Course
                    <ArrowRight className="h-4 w-4" />
                  </>
                )}
              </button>

              <div className="flex items-center justify-between text-xs text-slate-500">
                <span>Didn&apos;t receive SMS?</span>
                {resendTimer > 0 ? (
                  <span className="font-mono font-semibold text-slate-400 tabular-nums">
                    Resend in {resendTimer}s
                  </span>
                ) : (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleSendOtp(undefined, true)}
                    className="font-semibold text-[#4F46E5] hover:underline cursor-pointer"
                  >
                    Resend OTP
                  </button>
                )}
              </div>
            </form>
          )}

          {/* ============================================================== */}
          {/* STEP 2B: VERIFY EMAIL LINK                                      */}
          {/* ============================================================== */}
          {step === 'verify_email' && (
            <div className="space-y-4">
              <div className="rounded-xl border border-teal-200 bg-teal-50/70 p-4 text-xs text-teal-950 space-y-2">
                <p className="font-bold flex items-center gap-1.5">
                  <Mail className="h-4 w-4 text-[#0D9488]" />
                  Verification Link Sent
                </p>
                <p className="leading-relaxed">
                  Open the verification email sent to{' '}
                  <strong>{signedInUser?.email || emailInput}</strong> and click the link to confirm
                  your account. Once clicked, tap Continue below.
                </p>
              </div>

              <button
                type="button"
                disabled={busy}
                onClick={() => void handleCheckEmailVerified()}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#4F46E5] px-4 py-3 text-sm font-semibold text-white hover:bg-[#4338CA] disabled:opacity-60 cursor-pointer"
              >
                {busy ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Checking Status...
                  </>
                ) : (
                  <>
                    Continue to My Dashboard
                    <ArrowRight className="h-4 w-4" />
                  </>
                )}
              </button>

              <button
                type="button"
                disabled={busy}
                onClick={() => void handleResendVerificationEmail()}
                className="w-full inline-flex items-center justify-center gap-1.5 py-2 text-xs font-semibold text-slate-600 hover:text-[#4F46E5] cursor-pointer"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Resend Verification Email
              </button>
            </div>
          )}

          {/* ============================================================== */}
          {/* STEP 3: COMPLETE COACHING STUDENT PROFILE (GOOGLE / INCOMPLETE) */}
          {/* ============================================================== */}
          {step === 'complete_profile' && (
            <form onSubmit={(e) => void handleSaveBasicProfile(e)} className="space-y-3.5">
              <div className="rounded-xl border border-teal-200 bg-teal-50 p-3 text-xs text-teal-950 flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-[#0D9488]" />
                <span>
                  Verified as{' '}
                  <strong>
                    {signedInUser?.email || signedInUser?.phoneNumber || 'Student'}
                  </strong>
                  . Fill your basic student details below to enter your course hub.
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
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-900 focus:border-[#4F46E5] focus:bg-white focus:outline-none"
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
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-900 focus:border-[#4F46E5] focus:bg-white focus:outline-none"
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
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-900 focus:border-[#4F46E5] focus:bg-white focus:outline-none"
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
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-900 focus:border-[#4F46E5] focus:bg-white focus:outline-none"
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
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-900 focus:border-[#4F46E5] focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              {!signedInUser?.phoneNumber ? (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Contact Mobile Number{' '}
                    <span className="font-normal text-slate-400">(Optional — No OTP required)</span>
                  </label>
                  <div className="flex rounded-xl border border-slate-200 bg-slate-50 overflow-hidden focus-within:border-[#4F46E5] focus-within:bg-white">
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
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-[#4F46E5] focus:bg-white focus:outline-none"
                  />
                </div>
              )}

              {siteSettings.referralEnabled !== false && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Referral Code{' '}
                    <span className="font-normal text-slate-400">
                      (Optional — Instant Wallet Bonus)
                    </span>
                  </label>
                  <input
                    type="text"
                    value={referralCode}
                    onChange={(e) => setReferralCode(e.target.value.toUpperCase())}
                    placeholder="Enter friend's referral code"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm uppercase tracking-wider text-slate-900 focus:border-[#4F46E5] focus:bg-white focus:outline-none"
                  />
                </div>
              )}

              <button
                type="submit"
                disabled={busy}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#4F46E5] px-4 py-3 text-sm font-semibold text-white hover:bg-[#4338CA] disabled:opacity-60 transition-colors cursor-pointer"
              >
                {busy ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Saving Profile...
                  </>
                ) : (
                  <>
                    Complete Registration &amp; Enter Course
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
