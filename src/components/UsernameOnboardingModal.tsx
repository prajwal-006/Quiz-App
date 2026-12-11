import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  AtSign,
  CheckCircle2,
  Loader2,
  ShieldCheck,
  Sparkles,
  Swords,
  X,
} from 'lucide-react';
import {
  checkUsernameAvailability,
  claimOrChangeUsername,
  COMPETITIVE_TARGET_EXAMS,
  generateUsernameSuggestions,
  normalizeUsernameInput,
  validateUsername,
} from '../lib/rivalsService';
import type { OfficialAdminIdentity, PublicCompetitiveProfile, TestAttempt } from '../types/platform';

interface UsernameOnboardingModalProps {
  open: boolean;
  uid: string;
  displayName: string;
  attempts: TestAttempt[];
  adminIdentity?: OfficialAdminIdentity | null;
  onCompleted: (publicProfile: PublicCompetitiveProfile) => void;
  onDismiss: () => void;
}

export const UsernameOnboardingModal: React.FC<UsernameOnboardingModalProps> = ({
  open,
  uid,
  displayName,
  attempts,
  adminIdentity = null,
  onCompleted,
  onDismiss,
}) => {
  const suggestions = useMemo(
    () => generateUsernameSuggestions(displayName, uid.charCodeAt(0) || 7),
    [displayName, uid]
  );

  const [input, setInput] = useState('');
  const [targetExam, setTargetExam] = useState<string>(COMPETITIVE_TARGET_EXAMS[0]);
  const [checking, setChecking] = useState(false);
  const [availability, setAvailability] = useState<{
    checkedFor: string;
    available: boolean;
    reason?: string;
  } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    if (!input && suggestions[0]) {
      setInput(suggestions[0]);
    }
  }, [open, suggestions, input]);

  // Debounced real-time availability check (320ms -> 1 single getDoc)
  useEffect(() => {
    if (!open) return;
    const normalized = normalizeUsernameInput(input);
    if (!normalized) {
      setAvailability(null);
      setChecking(false);
      return;
    }
    const localCheck = validateUsername(normalized);
    if (!localCheck.valid) {
      setAvailability({
        checkedFor: normalized,
        available: false,
        reason: localCheck.error,
      });
      setChecking(false);
      return;
    }

    let cancelled = false;
    setChecking(true);
    const timer = window.setTimeout(async () => {
      try {
        const res = await checkUsernameAvailability(normalized);
        if (!cancelled) {
          setAvailability({
            checkedFor: res.normalized,
            available: res.available,
            reason: res.reason,
          });
        }
      } catch {
        if (!cancelled) {
          setAvailability({
            checkedFor: normalized,
            available: false,
            reason: 'Could not verify availability right now.',
          });
        }
      } finally {
        if (!cancelled) setChecking(false);
      }
    }, 320);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [input, open]);

  if (!open) return null;

  const normalizedInput = normalizeUsernameInput(input);
  const canClaim =
    !checking &&
    !submitting &&
    availability?.checkedFor === normalizedInput &&
    availability.available;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canClaim) return;
    setSubmitting(true);
    setError('');
    try {
      const publicProfile = await claimOrChangeUsername({
        uid,
        newUsername: normalizedInput,
        displayName,
        targetExam: adminIdentity ? adminIdentity.adminRoleTitle : targetExam,
        attempts: adminIdentity ? [] : attempts,
        isPublic: true,
        allowChallenges: adminIdentity ? false : true,
        adminIdentity,
      });
      onCompleted(publicProfile);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to claim handle right now.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[75] flex items-center justify-center p-4 bg-slate-950/65 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="username-onboarding-title"
    >
      <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-6 pt-6 pb-4 border-b border-slate-100 dark:border-slate-800 flex items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#0F172A] dark:bg-[#FACC15] text-[#FACC15] dark:text-[#0F172A] flex items-center justify-center shrink-0">
              <Swords className="w-5 h-5" />
            </div>
            <div>
              <h2
                id="username-onboarding-title"
                className="text-lg font-bold text-slate-900 dark:text-white tracking-tight"
              >
                {adminIdentity ? 'Choose Your Official Username' : 'Choose Your Username'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {adminIdentity
                  ? `Pick your permanent @username for your official ${adminIdentity.adminRoleTitle} account.`
                  : 'Pick a unique @username that will appear on your profile. Your email stays strictly private.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Skip for now"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="p-6 space-y-5">
          {/* Handle input */}
          <div className="space-y-2">
              <label
              htmlFor="onboarding-username-input"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
            >
              Username
            </label>
            <div className="relative flex items-center">
              <AtSign className="w-4 h-4 text-slate-400 absolute left-3.5 pointer-events-none" />
              <input
                id="onboarding-username-input"
                type="text"
                autoFocus
                autoComplete="off"
                value={input}
                onChange={(e) => {
                  setInput(normalizeUsernameInput(e.target.value));
                  setError('');
                }}
                placeholder="your_username"
                maxLength={20}
                className="w-full pl-9 pr-10 py-2.5 text-sm font-mono font-semibold bg-white dark:bg-slate-950 text-slate-900 dark:text-white border border-slate-300 dark:border-slate-700 rounded-xl focus:outline-none focus:border-[#EAB308]"
              />
              <div className="absolute right-3 flex items-center">
                {checking ? (
                  <Loader2 className="w-4 h-4 text-slate-400 animate-spin" />
                ) : availability?.checkedFor === normalizedInput && normalizedInput ? (
                  availability.available ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  ) : (
                    <AlertCircle className="w-4 h-4 text-rose-500" />
                  )
                ) : null}
              </div>
            </div>

            {/* Availability message */}
            <div className="min-h-[18px] text-xs">
              {checking ? (
                <span className="text-slate-500 dark:text-slate-400">Checking availability...</span>
              ) : availability?.checkedFor === normalizedInput && normalizedInput ? (
                availability.available ? (
                  <span className="text-emerald-700 dark:text-emerald-400 font-medium">
                    @{normalizedInput} is available!
                  </span>
                ) : (
                  <span className="text-rose-600 dark:text-rose-400 font-medium">
                    {availability.reason}
                  </span>
                )
              ) : (
                <span className="text-slate-500 dark:text-slate-400">
                  3–20 chars · lowercase letters, numbers, underscores
                </span>
              )}
            </div>
          </div>

          {/* 3 Auto-Suggested Usernames */}
          {suggestions.length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-400">
                <Sparkles className="w-3.5 h-3.5 text-[#EAB308]" />
                Suggested usernames
              </div>
              <div className="flex flex-wrap gap-2">
                {suggestions.map((handle) => {
                  const selected = normalizedInput === handle;
                  return (
                    <button
                      key={handle}
                      type="button"
                      onClick={() => {
                        setInput(handle);
                        setError('');
                      }}
                      className={`px-3 py-1.5 rounded-lg text-xs font-mono font-semibold border transition-colors cursor-pointer ${
                        selected
                          ? 'bg-[#0F172A] text-[#FACC15] border-[#0F172A] dark:bg-[#FACC15] dark:text-[#0F172A] dark:border-[#FACC15]'
                          : 'bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-[#EAB308]'
                      }`}
                    >
                      @{handle}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Target Exam (Regular Aspirants Only) */}
          {!adminIdentity && (
            <div className="space-y-1.5">
              <label
                htmlFor="onboarding-target-exam"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                Target Exam (shown on your Rival Card)
              </label>
              <select
                id="onboarding-target-exam"
                value={targetExam}
                onChange={(e) => setTargetExam(e.target.value)}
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

          {error && (
            <p className="text-xs font-semibold text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800/60 rounded-xl px-3.5 py-2.5">
              {error}
            </p>
          )}

          <div className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
            <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span>
              {adminIdentity
                ? 'Your official @username is permanent once claimed and displays your verified admin badge with zero student scores.'
                : 'Starts at 1000 Duel Rating (Bronze). Your @username is permanent once claimed; privacy settings can be updated anytime in Profile.'}
            </span>
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={onDismiss}
              className="px-4 py-2.5 text-xs font-semibold text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white rounded-xl transition-colors cursor-pointer"
            >
              Later
            </button>
            <button
              type="submit"
              disabled={!canClaim}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-bold text-[#0F172A] bg-[#FACC15] hover:bg-[#EAB308] disabled:bg-slate-200 dark:disabled:bg-slate-800 disabled:text-slate-400 rounded-xl transition-colors cursor-pointer disabled:cursor-not-allowed"
            >
              {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              {submitting ? 'Saving...' : 'Save @username'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
