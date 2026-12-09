import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BookmarkCheck,
  BookmarkPlus,
  BookOpen,
  ChevronDown,
  ChevronUp,
  Compass,
  Loader2,
  Lock,
  RotateCcw,
  Send,
  Sparkles,
  Square,
  Target,
  X,
  Zap,
} from 'lucide-react';
import {
  appendDoubtNoteToErrorNotebook,
  consumeDailyDoubtSession,
  fetchDoubtDrawerResponse,
  FREE_DAILY_DOUBT_LIMIT,
  getDailyDoubtStatus,
  streamDoubtDrawerFollowUp,
  type DailyDoubtQuotaStatus,
  type DoubtSolverModelId,
  type StructuredDoubtBreakdown,
} from '../../lib/errorNotebookService';
import type { DoubtDrawerQuestionContext, UserProfile } from '../../types/platform';

const OPTION_LETTERS = ['A', 'B', 'C', 'D'] as const;
const MAX_TURNS_PER_SESSION = 4;

const QUICK_FOLLOWUP_CHIPS = [
  'Explain simpler (NCERT basics)',
  'Compare confusing terms/articles',
  'Give me 1 quick twin MCQ to test this',
] as const;

interface FollowUpEntry {
  id: string;
  turn: number;
  userPrompt: string;
  reply: string;
  modelUsed: string;
  streaming?: boolean;
}

interface UpscDoubtSolverDrawerProps {
  questionContext: DoubtDrawerQuestionContext;
  userId?: string | null;
  profile?: UserProfile | null;
  isUnlimited?: boolean;
  onClose: () => void;
  onSignIn?: () => void;
  onUpgradePass?: () => void;
  onSavedToNotebook?: (questionId: string, noteSummary: string) => void;
}

function renderCrispText(text: string) {
  const lines = text
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  return (
    <div className="space-y-1.5 text-xs leading-relaxed text-slate-700 dark:text-slate-200">
      {lines.map((line, idx) => {
        const isBullet = /^[-*•]\s+/.test(line);
        const clean = isBullet ? line.replace(/^[-*•]\s+/, '') : line;
        const isAnswerLine = /^answer\s*:/i.test(clean);

        if (isBullet) {
          return (
            <div key={idx} className="flex items-start gap-2">
              <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-[#EAB308] shrink-0" />
              <span>{clean}</span>
            </div>
          );
        }

        if (isAnswerLine) {
          return (
            <p
              key={idx}
              className="mt-2 rounded-lg bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/30 px-2.5 py-1.5 text-[11px] font-bold text-emerald-800 dark:text-emerald-300"
            >
              {clean}
            </p>
          );
        }

        return <p key={idx}>{clean}</p>;
      })}
    </div>
  );
}

export default function UpscDoubtSolverDrawer({
  questionContext,
  userId,
  profile,
  isUnlimited = false,
  onClose,
  onSignIn,
  onUpgradePass,
  onSavedToNotebook,
}: UpscDoubtSolverDrawerProps) {
  const [selectedModel, setSelectedModel] = useState<DoubtSolverModelId>('gemini-2.5-flash');
  const [quota, setQuota] = useState<DailyDoubtQuotaStatus>(() =>
    getDailyDoubtStatus(profile, isUnlimited)
  );
  const [showFullQuestion, setShowFullQuestion] = useState(false);

  const [sessionNonce, setSessionNonce] = useState(0);
  const [loadingInitial, setLoadingInitial] = useState(false);
  const [initialError, setInitialError] = useState<string | null>(null);
  const [breakdown, setBreakdown] = useState<StructuredDoubtBreakdown | null>(null);
  const [breakdownModelUsed, setBreakdownModelUsed] = useState<string>('gemini-2.5-flash');

  const [followUps, setFollowUps] = useState<FollowUpEntry[]>([]);
  const [inputText, setInputText] = useState('');
  const [loadingFollowUp, setLoadingFollowUp] = useState(false);
  const [followUpError, setFollowUpError] = useState<string | null>(null);

  const [savingNote, setSavingNote] = useState(false);
  const [savedNoteSuccess, setSavedNoteSuccess] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const scrollBodyRef = useRef<HTMLDivElement | null>(null);
  const followUpAbortRef = useRef<AbortController | null>(null);
  const modelRef = useRef<DoubtSolverModelId>(selectedModel);
  modelRef.current = selectedModel;

  const currentTurn = useMemo(() => {
    if (!breakdown) return 0;
    return Math.min(MAX_TURNS_PER_SESSION, 1 + followUps.length);
  }, [breakdown, followUps.length]);

  const isCapReached = currentTurn >= MAX_TURNS_PER_SESSION;

  useEffect(() => {
    setQuota(getDailyDoubtStatus(profile, isUnlimited));
  }, [profile, isUnlimited]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  useEffect(() => {
    return () => {
      followUpAbortRef.current?.abort();
    };
  }, []);

  // Turn 1: Automatic structured UPSC breakdown on open or "Start Fresh Doubt"
  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();

    if (!userId) {
      setBreakdown(null);
      setFollowUps([]);
      setInitialError(null);
      setLoadingInitial(false);
      return;
    }

    const currentQuota = getDailyDoubtStatus(profile, isUnlimited);
    setQuota(currentQuota);
    if (!currentQuota.allowed) {
      setBreakdown(null);
      setFollowUps([]);
      setInitialError(null);
      setLoadingInitial(false);
      return;
    }

    const runTurnOne = async () => {
      setLoadingInitial(true);
      setInitialError(null);
      setFollowUpError(null);
      setBreakdown(null);
      setFollowUps([]);
      setSavedNoteSuccess(false);
      setSaveError(null);

      try {
        const res = await fetchDoubtDrawerResponse({
          mode: 'initial_breakdown',
          model: modelRef.current,
          turnNumber: 1,
          questionContext,
          bypassCache: sessionNonce > 0,
          signal: controller.signal,
        });

        if (cancelled) return;
        if (!res.breakdown) {
          throw new Error('Could not build structured breakdown. Please retry.');
        }

        // Render immediately — never block UI behind Firestore quota write
        setBreakdown(res.breakdown);
        setBreakdownModelUsed(res.modelUsed || modelRef.current);
        setLoadingInitial(false);

        if (!res.fromCache) {
          void consumeDailyDoubtSession({
            uid: userId,
            profile,
            isUnlimited,
          }).then((nextQuota) => {
            if (!cancelled) setQuota(nextQuota);
          });
        }
      } catch (err) {
        if (cancelled || (err instanceof DOMException && err.name === 'AbortError')) return;
        setInitialError(
          err instanceof Error ? err.message : 'Unable to load UPSC breakdown right now.'
        );
        setLoadingInitial(false);
      }
    };

    void runTurnOne();
    return () => {
      cancelled = true;
      controller.abort();
    };
    // Trigger only when question changes, user signs in, or user explicitly clicks Start Fresh Doubt
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [questionContext.questionId, userId, sessionNonce]);

  useEffect(() => {
    if (scrollBodyRef.current) {
      scrollBodyRef.current.scrollTop = scrollBodyRef.current.scrollHeight;
    }
  }, [followUps, loadingFollowUp]);

  const handleStopFollowUp = useCallback(() => {
    followUpAbortRef.current?.abort();
    followUpAbortRef.current = null;
    setLoadingFollowUp(false);
  }, []);

  const handleSendFollowUp = useCallback(
    async (rawMessage: string) => {
      const msg = rawMessage.trim();
      if (!msg || !userId || !breakdown || loadingFollowUp || isCapReached) return;

      const nextTurn = 1 + followUps.length + 1;
      if (nextTurn > MAX_TURNS_PER_SESSION) return;

      followUpAbortRef.current?.abort();
      const controller = new AbortController();
      followUpAbortRef.current = controller;

      const entryId = `turn_${nextTurn}_${Date.now()}`;
      setLoadingFollowUp(true);
      setFollowUpError(null);
      setInputText('');
      setSavedNoteSuccess(false);

      const history: Array<{ role: 'user' | 'assistant'; text: string }> = [
        {
          role: 'assistant',
          text: `Core: ${breakdown.coreConcept}\nTrap: ${breakdown.whyChoiceFailed}\nShortcut: ${breakdown.eliminationShortcut}`,
        },
        ...followUps.flatMap((entry) => [
          { role: 'user' as const, text: entry.userPrompt },
          { role: 'assistant' as const, text: entry.reply },
        ]),
      ];

      // Optimistically render user bubble + streaming mentor bubble right away
      setFollowUps((prev) => [
        ...prev,
        {
          id: entryId,
          turn: nextTurn,
          userPrompt: msg,
          reply: '',
          modelUsed: selectedModel,
          streaming: true,
        },
      ]);

      let streamedText = '';
      let rafId: number | null = null;
      const flushStreamText = () => {
        rafId = null;
        const snapshot = streamedText;
        setFollowUps((prev) =>
          prev.map((item) => (item.id === entryId ? { ...item, reply: snapshot } : item))
        );
      };

      try {
        const res = await streamDoubtDrawerFollowUp({
          model: selectedModel,
          turnNumber: nextTurn,
          questionContext,
          history,
          userMessage: msg,
          signal: controller.signal,
          onDelta: (delta) => {
            streamedText += delta;
            if (rafId === null) {
              rafId = window.requestAnimationFrame(flushStreamText);
            }
          },
        });

        if (rafId !== null) {
          window.cancelAnimationFrame(rafId);
          rafId = null;
        }

        setFollowUps((prev) =>
          prev.map((item) =>
            item.id === entryId
              ? {
                  ...item,
                  reply: res.reply,
                  modelUsed: res.modelUsed || selectedModel,
                  streaming: false,
                }
              : item
          )
        );
      } catch (err) {
        if (rafId !== null) {
          window.cancelAnimationFrame(rafId);
          rafId = null;
        }
        const isAbort = err instanceof DOMException && err.name === 'AbortError';
        if (isAbort && streamedText.trim()) {
          setFollowUps((prev) =>
            prev.map((item) =>
              item.id === entryId
                ? { ...item, reply: streamedText.trim(), streaming: false }
                : item
            )
          );
        } else {
          // Remove empty placeholder on error/cancel
          setFollowUps((prev) => prev.filter((item) => item.id !== entryId));
          if (!isAbort) {
            setFollowUpError(err instanceof Error ? err.message : 'Could not send follow-up.');
          }
        }
      } finally {
        if (followUpAbortRef.current === controller) {
          followUpAbortRef.current = null;
        }
        setLoadingFollowUp(false);
      }
    },
    [userId, breakdown, loadingFollowUp, isCapReached, followUps, selectedModel, questionContext]
  );

  const handleStartFreshDoubt = () => {
    followUpAbortRef.current?.abort();
    const freshQuota = getDailyDoubtStatus(profile, isUnlimited);
    setQuota(freshQuota);
    if (!freshQuota.allowed) return;
    setSessionNonce((n) => n + 1);
  };

  const handleSaveToErrorNotebook = async () => {
    if (!userId || !breakdown || savingNote) return;

    setSavingNote(true);
    setSaveError(null);

    const parts: string[] = [
      `Core: ${breakdown.coreConcept}`,
      `Trap: ${breakdown.whyChoiceFailed}`,
      `Shortcut: ${breakdown.eliminationShortcut}`,
      `Linkage: ${breakdown.examLinkage}`,
    ];

    if (followUps.length > 0) {
      const lastFollowUp = followUps[followUps.length - 1];
      parts.push(`Follow-up (${lastFollowUp.userPrompt}): ${lastFollowUp.reply.slice(0, 420)}`);
    }

    const compiledSummary = parts.join('\n').slice(0, 1400);

    try {
      await appendDoubtNoteToErrorNotebook({
        uid: userId,
        context: questionContext,
        noteSummary: compiledSummary,
      });
      setSavedNoteSuccess(true);
      onSavedToNotebook?.(questionContext.questionId, compiledSummary);
    } catch (err) {
      setSaveError(
        err instanceof Error ? err.message : 'Could not save notes to Error Notebook.'
      );
    } finally {
      setSavingNote(false);
    }
  };

  const userPickLabel =
    typeof questionContext.userSelectedOption === 'number' &&
    questionContext.userSelectedOption >= 0 &&
    questionContext.userSelectedOption <= 3
      ? `Option ${OPTION_LETTERS[questionContext.userSelectedOption]}`
      : 'Skipped';
  const correctLabel = `Option ${OPTION_LETTERS[questionContext.correctIndex] || 'A'}`;
  const isUserWrong =
    typeof questionContext.userSelectedOption === 'number' &&
    questionContext.userSelectedOption !== questionContext.correctIndex;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-[#0F172A]/60 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label="UPSC Doubt Solver Drawer"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <aside className="relative w-full max-w-xl h-full bg-white dark:bg-[#0F172A] border-l border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <header className="bg-[#0F172A] text-white px-4 py-3.5 border-b border-slate-800 shrink-0">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="w-7 h-7 rounded-lg bg-[#FACC15] text-[#0F172A] flex items-center justify-center shrink-0">
                  <Sparkles className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <h2 className="text-sm font-black tracking-tight text-white truncate">
                    UPSC Doubt Solver
                  </h2>
                  <p className="text-[11px] text-slate-300 truncate">
                    {questionContext.subjectTag}
                    {questionContext.conceptTitle ? ` · ${questionContext.conceptTitle}` : ''}
                  </p>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close Doubt Solver"
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Model Toggle + Turn Counter + Daily Quota Bar */}
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <div
              className="inline-flex items-center rounded-lg bg-slate-900 border border-slate-700 p-0.5"
              role="group"
              aria-label="Select AI Model"
            >
              <button
                type="button"
                onClick={() => setSelectedModel('gemini-2.5-flash')}
                title="Ultra-fast instant UPSC breakdown (<1s)"
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-bold transition-colors cursor-pointer ${
                  selectedModel === 'gemini-2.5-flash'
                    ? 'bg-[#FACC15] text-[#0F172A]'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <Zap className="w-3 h-3" />
                Fast
              </button>
              <button
                type="button"
                onClick={() => setSelectedModel('gemini-2.5-pro')}
                title="Deeper reasoning for tough Polity, Economy, CSAT, or Mains nuances"
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-bold transition-colors cursor-pointer ${
                  selectedModel === 'gemini-2.5-pro'
                    ? 'bg-[#FACC15] text-[#0F172A]'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <Compass className="w-3 h-3" />
                Deep
              </button>
            </div>

            <div className="flex items-center gap-2 text-[11px] font-mono tabular-nums">
              <span
                className={`px-2 py-0.5 rounded-md font-bold ${
                  isCapReached
                    ? 'bg-amber-400/20 text-[#FACC15] border border-[#FACC15]/40'
                    : 'bg-slate-800 text-slate-200 border border-slate-700'
                }`}
              >
                Turn {Math.max(1, currentTurn)}/{MAX_TURNS_PER_SESSION}
              </span>
              <span className="px-2 py-0.5 rounded-md bg-slate-800 text-slate-300 border border-slate-700">
                {quota.unlimited
                  ? 'Pro · Unlimited'
                  : `${quota.remaining}/${quota.limit} left today`}
              </span>
            </div>
          </div>
        </header>

        {/* Pre-loaded Question Context Strip (Zero Copy-Paste) */}
        <div className="px-4 py-2.5 bg-slate-50 dark:bg-slate-900/80 border-b border-slate-200 dark:border-slate-800 shrink-0">
          <button
            type="button"
            onClick={() => setShowFullQuestion((prev) => !prev)}
            className="w-full flex items-center justify-between gap-2 text-left cursor-pointer"
          >
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                <span>{questionContext.examTag}</span>
                <span>•</span>
                <span className={isUserWrong ? 'text-red-600 dark:text-red-400' : 'text-slate-600 dark:text-slate-300'}>
                  Picked: {userPickLabel}
                </span>
                <span>•</span>
                <span className="text-emerald-700 dark:text-emerald-400">
                  Correct: {correctLabel}
                </span>
                {questionContext.confidenceTag && questionContext.confidenceTag !== 'untagged' && (
                  <>
                    <span>•</span>
                    <span className="text-amber-700 dark:text-[#FACC15]">
                      {questionContext.confidenceTag === 'fifty_fifty'
                        ? '50:50 Logic'
                        : questionContext.confidenceTag === 'sure'
                        ? '100% Sure'
                        : 'Guess'}
                    </span>
                  </>
                )}
              </div>
              <p className="mt-1 text-xs font-semibold text-[#0F172A] dark:text-slate-100 line-clamp-2">
                {questionContext.questionStem}
              </p>
            </div>
            <span className="text-slate-400 shrink-0">
              {showFullQuestion ? (
                <ChevronUp className="w-4 h-4" />
              ) : (
                <ChevronDown className="w-4 h-4" />
              )}
            </span>
          </button>

          {showFullQuestion && (
            <div className="mt-2.5 pt-2.5 border-t border-slate-200 dark:border-slate-800 space-y-2 text-xs">
              {questionContext.statements && questionContext.statements.length > 0 && (
                <ol className="space-y-1 pl-4 list-decimal text-slate-700 dark:text-slate-300">
                  {questionContext.statements.map((st, idx) => (
                    <li key={idx}>{st}</li>
                  ))}
                </ol>
              )}
              <div className="grid grid-cols-1 gap-1">
                {questionContext.options.map((opt, idx) => {
                  const isCorrect = idx === questionContext.correctIndex;
                  const isPicked = idx === questionContext.userSelectedOption;
                  return (
                    <div
                      key={idx}
                      className={`px-2.5 py-1.5 rounded-lg border text-[11px] flex items-center gap-2 ${
                        isCorrect
                          ? 'bg-emerald-50 dark:bg-emerald-500/10 border-emerald-300 dark:border-emerald-500/40 text-emerald-900 dark:text-emerald-200 font-semibold'
                          : isPicked
                          ? 'bg-red-50 dark:bg-red-500/10 border-red-300 dark:border-red-500/40 text-red-900 dark:text-red-200'
                          : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      <span className="font-mono font-bold">({OPTION_LETTERS[idx]})</span>
                      <span>{opt}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Scrollable Content Body */}
        <div ref={scrollBodyRef} className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
          {/* Guest Sign-In Gate */}
          {!userId && (
            <div className="rounded-xl border border-amber-200 dark:border-amber-500/30 bg-amber-50/70 dark:bg-amber-500/10 p-5 text-center space-y-3">
              <div className="w-10 h-10 rounded-xl bg-[#0F172A] text-[#FACC15] flex items-center justify-center mx-auto">
                <Lock className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <p className="text-sm font-extrabold text-[#0F172A] dark:text-white">
                  Sign in to start your UPSC Doubt Session
                </p>
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  Get {FREE_DAILY_DOUBT_LIMIT} free crisp doubt breakdowns daily and save clarified notes directly to your Error Notebook.
                </p>
              </div>
              {onSignIn && (
                <button
                  type="button"
                  onClick={onSignIn}
                  className="px-4 py-2 rounded-lg bg-[#0F172A] hover:bg-slate-800 dark:bg-[#FACC15] dark:hover:bg-[#EAB308] text-[#FACC15] dark:text-[#0F172A] text-xs font-extrabold cursor-pointer"
                >
                  Sign In to Ask Doubt
                </button>
              )}
            </div>
          )}

          {/* Daily Limit Reached Gate */}
          {userId && !quota.allowed && !breakdown && !loadingInitial && (
            <div className="rounded-xl border border-amber-300 dark:border-amber-500/40 bg-amber-50 dark:bg-amber-500/10 p-5 text-center space-y-3">
              <div className="w-10 h-10 rounded-xl bg-[#0F172A] text-[#FACC15] flex items-center justify-center mx-auto">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <p className="text-sm font-extrabold text-[#0F172A] dark:text-white">
                  Daily Free Limit Reached ({quota.limit}/{quota.limit})
                </p>
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  Your {quota.limit} free daily doubt sessions reset tomorrow, or upgrade to ScoreVault Pro Pass for unlimited UPSC doubt clearing.
                </p>
              </div>
              {onUpgradePass && (
                <button
                  type="button"
                  onClick={onUpgradePass}
                  className="px-4 py-2 rounded-lg bg-[#FACC15] hover:bg-[#EAB308] text-[#0F172A] text-xs font-extrabold cursor-pointer"
                >
                  Unlock Unlimited Doubt Solver
                </button>
              )}
            </div>
          )}

          {/* Turn 1 Loading */}
          {userId && loadingInitial && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 p-5 space-y-3">
              <div className="flex items-center gap-2.5 text-xs font-bold text-[#0F172A] dark:text-slate-100">
                <Loader2 className="w-4 h-4 animate-spin text-[#EAB308]" />
                <span>Analyzing examiner trap &amp; building crisp 4-point UPSC breakdown...</span>
              </div>
              <div className="grid grid-cols-1 gap-2">
                {['Core Concept / Rule', 'Why Your Choice Failed', 'Elimination Shortcut', 'Exam Linkage'].map(
                  (label) => (
                    <div
                      key={label}
                      className="rounded-lg bg-white dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 px-3 py-2.5"
                    >
                      <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        {label}
                      </p>
                      <div className="mt-1.5 h-3 w-4/5 rounded bg-slate-200 dark:bg-slate-700 animate-pulse" />
                    </div>
                  )
                )}
              </div>
            </div>
          )}

          {/* Turn 1 Error */}
          {userId && initialError && !loadingInitial && (
            <div className="rounded-xl border border-red-200 dark:border-red-500/30 bg-red-50 dark:bg-red-500/10 p-4 space-y-2.5">
              <p className="text-xs font-semibold text-red-700 dark:text-red-300">{initialError}</p>
              <button
                type="button"
                onClick={handleStartFreshDoubt}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0F172A] text-[#FACC15] text-xs font-bold cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Retry Breakdown
              </button>
            </div>
          )}

          {/* Turn 1 — Structured 4-Section Breakdown */}
          {breakdown && (
            <section className="space-y-2.5" aria-label="Turn 1 Structured UPSC Breakdown">
              <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 dark:text-slate-400">
                <span className="uppercase tracking-wider">Turn 1 · Instant UPSC Breakdown</span>
                <span className="font-mono text-[10px] text-slate-400">{breakdownModelUsed}</span>
              </div>

              <div className="grid grid-cols-1 gap-2.5">
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900 p-3">
                  <h3 className="text-[11px] font-extrabold uppercase tracking-wider text-[#0F172A] dark:text-[#FACC15] flex items-center gap-1.5">
                    <BookOpen className="w-3.5 h-3.5 text-[#EAB308]" />
                    Core Concept / Rule
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-slate-700 dark:text-slate-200">
                    {breakdown.coreConcept}
                  </p>
                </div>

                <div className="rounded-xl border border-red-200/80 dark:border-red-500/25 bg-red-50/50 dark:bg-red-500/5 p-3">
                  <h3 className="text-[11px] font-extrabold uppercase tracking-wider text-red-700 dark:text-red-300 flex items-center gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5" />
                    Why Your Choice Failed (Examiner Trap)
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-slate-700 dark:text-slate-200">
                    {breakdown.whyChoiceFailed}
                  </p>
                </div>

                <div className="rounded-xl border border-amber-200/90 dark:border-amber-500/30 bg-amber-50/60 dark:bg-amber-500/10 p-3">
                  <h3 className="text-[11px] font-extrabold uppercase tracking-wider text-amber-900 dark:text-[#FACC15] flex items-center gap-1.5">
                    <Zap className="w-3.5 h-3.5 text-[#EAB308]" />
                    Elimination Shortcut
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-slate-700 dark:text-slate-200">
                    {breakdown.eliminationShortcut}
                  </p>
                </div>

                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3">
                  <h3 className="text-[11px] font-extrabold uppercase tracking-wider text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
                    <Target className="w-3.5 h-3.5 text-[#EAB308]" />
                    Exam Linkage
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-slate-700 dark:text-slate-200">
                    {breakdown.examLinkage}
                  </p>
                </div>
              </div>
            </section>
          )}

          {/* Turns 2..4 Follow-Up Thread */}
          {followUps.length > 0 && (
            <section className="space-y-3 pt-1" aria-label="Follow-up Doubt Turns">
              {followUps.map((entry) => (
                <div key={entry.id} className="space-y-2">
                  <div className="flex justify-end">
                    <div className="max-w-[85%] rounded-xl bg-[#0F172A] dark:bg-[#FACC15] text-white dark:text-[#0F172A] px-3 py-2 text-xs font-semibold">
                      {entry.userPrompt}
                    </div>
                  </div>
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 px-3.5 py-2.5">
                    <div className="flex items-center justify-between mb-1.5 text-[10px] font-mono text-slate-400">
                      <span className="font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        Turn {entry.turn}/{MAX_TURNS_PER_SESSION} · Mentor
                      </span>
                      <span>{entry.streaming ? 'streaming...' : entry.modelUsed}</span>
                    </div>
                    {entry.reply ? (
                      renderCrispText(entry.reply)
                    ) : (
                      <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-[#EAB308]" />
                        <span>Thinking...</span>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </section>
          )}

          {followUpError && (
            <div className="rounded-lg border border-red-200 dark:border-red-500/30 bg-red-50 dark:bg-red-500/10 px-3 py-2 text-xs font-semibold text-red-700 dark:text-red-300">
              {followUpError}
            </div>
          )}

          {/* 4-Turn Cap Notice + Start Fresh Doubt */}
          {breakdown && isCapReached && (
            <div className="rounded-xl border border-amber-300 dark:border-amber-500/40 bg-amber-50/80 dark:bg-amber-500/10 p-3.5 flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs font-extrabold text-[#0F172A] dark:text-[#FACC15]">
                  Turn {MAX_TURNS_PER_SESSION}/{MAX_TURNS_PER_SESSION} Limit Reached
                </p>
                <p className="text-[11px] text-slate-600 dark:text-slate-300">
                  Sessions stay focused at 4 turns. Save your notes below or start a fresh doubt.
                </p>
              </div>
              <button
                type="button"
                onClick={handleStartFreshDoubt}
                disabled={!quota.allowed}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0F172A] hover:bg-slate-800 dark:bg-[#FACC15] dark:hover:bg-[#EAB308] text-[#FACC15] dark:text-[#0F172A] text-xs font-extrabold disabled:opacity-50 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Start Fresh Doubt
              </button>
            </div>
          )}
        </div>

        {/* Sticky Bottom Area: Quick Chips + Input + Save to Error Notebook */}
        {userId && breakdown && (
          <footer className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] px-4 py-3 space-y-2.5 shrink-0">
            {/* Quick-Tap Follow-Up Chips (Turns 2..4 only) */}
            {!isCapReached && (
              <div className="flex flex-wrap gap-1.5">
                {QUICK_FOLLOWUP_CHIPS.map((chip) => (
                  <button
                    key={chip}
                    type="button"
                    disabled={loadingFollowUp}
                    onClick={() => void handleSendFollowUp(chip)}
                    className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 hover:bg-amber-50 hover:border-[#EAB308] dark:bg-slate-900 dark:hover:bg-slate-800 text-[11px] font-semibold text-slate-700 dark:text-slate-200 transition-colors disabled:opacity-50 cursor-pointer"
                  >
                    {chip}
                  </button>
                ))}
              </div>
            )}

            {/* Compact Follow-Up Input */}
            {!isCapReached && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void handleSendFollowUp(inputText);
                }}
                className="flex items-center gap-2"
              >
                <input
                  type="text"
                  value={inputText}
                  onChange={(e) => setInputText(e.target.value)}
                  maxLength={350}
                  disabled={loadingFollowUp}
                  placeholder={`Ask follow-up (Turn ${currentTurn + 1}/${MAX_TURNS_PER_SESSION})...`}
                  className="flex-1 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-[#0F172A] dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#FACC15]"
                />
                {loadingFollowUp ? (
                  <button
                    type="button"
                    onClick={handleStopFollowUp}
                    aria-label="Stop generating"
                    className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-extrabold cursor-pointer"
                  >
                    <Square className="w-3 h-3 fill-current" />
                    <span>Stop</span>
                  </button>
                ) : (
                  <button
                    type="submit"
                    disabled={!inputText.trim()}
                    aria-label="Send follow-up"
                    className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0F172A] hover:bg-slate-800 dark:bg-[#FACC15] dark:hover:bg-[#EAB308] text-[#FACC15] dark:text-[#0F172A] text-xs font-extrabold disabled:opacity-50 cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>Ask</span>
                  </button>
                )}
              </form>
            )}

            {/* Save Doubt to Error Notebook Action */}
            <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-100 dark:border-slate-800">
              {saveError ? (
                <p className="text-[11px] font-semibold text-red-600 dark:text-red-400 truncate">
                  {saveError}
                </p>
              ) : (
                <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  Syncs crisp summary to your private Error Notebook
                </p>
              )}

              <button
                type="button"
                disabled={savingNote || savedNoteSuccess}
                onClick={() => void handleSaveToErrorNotebook()}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-extrabold transition-colors shrink-0 cursor-pointer ${
                  savedNoteSuccess
                    ? 'bg-emerald-600 text-white'
                    : 'bg-[#FACC15] hover:bg-[#EAB308] text-[#0F172A]'
                } disabled:opacity-80`}
              >
                {savingNote ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : savedNoteSuccess ? (
                  <BookmarkCheck className="w-3.5 h-3.5" />
                ) : (
                  <BookmarkPlus className="w-3.5 h-3.5" />
                )}
                <span>
                  {savingNote
                    ? 'Saving...'
                    : savedNoteSuccess
                    ? 'Saved to Error Notebook'
                    : 'Save Doubt to Error Notebook'}
                </span>
              </button>
            </div>
          </footer>
        )}
      </aside>
    </div>
  );
}
