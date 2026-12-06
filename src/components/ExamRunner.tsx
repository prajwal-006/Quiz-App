import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Bookmark,
  Calculator,
  CheckCircle2,
  Clock,
  Eraser,
  Expand,
  FastForward,
  FileText,
  Flag,
  HelpCircle,
  LayoutGrid,
  Loader2,
  Lock,
  Maximize2,
  Minimize2,
  Moon,
  Pause,
  PenTool,
  Play,
  Send,
  Shrink,
  Strikethrough,
  Sun,
  Timer,
  Unlock,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import {
  clearExamDraft,
  loadExamDraft,
  saveExamDraft,
  saveQuestionIssueReport,
} from '../lib/studyVault';
import type { ExamMode, MockTest, SanitizedQuestion } from '../types/platform';
import { ExamCalculator } from './ExamCalculator';
import { ExamScratchpad } from './ExamScratchpad';

export interface ExamSubmissionPayload {
  answers: Record<string, number>;
  durationSeconds: number;
  questionTimes: Record<string, number>;
  bookmarkedIds: string[];
  tabSwitches: number;
}

interface ExamRunnerProps {
  userId?: string | null;
  test: MockTest;
  examName: string;
  mode: ExamMode;
  questions: SanitizedQuestion[];
  totalTestQuestions?: number;
  isPreviewLocked?: boolean;
  loading: boolean;
  submitting: boolean;
  onExit: () => void;
  onUnlockPass?: () => void;
  onSubmit: (payload: ExamSubmissionPayload) => Promise<void>;
}

const OPTION_LETTERS = ['A', 'B', 'C', 'D'] as const;

type PaletteStatus = 'not_visited' | 'not_answered' | 'answered' | 'marked' | 'answered_marked';
type FontScale = 'sm' | 'md' | 'lg';

function formatClock(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  if (hrs > 0) {
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function ExamRunner({
  userId,
  test,
  examName,
  mode,
  questions,
  totalTestQuestions,
  isPreviewLocked = false,
  loading,
  submitting,
  onExit,
  onUnlockPass,
  onSubmit,
}: ExamRunnerProps) {
  const totalLimitSeconds = Math.max(60, test.durationMinutes * 60);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [visitedIds, setVisitedIds] = useState<Set<string>>(new Set());
  const [markedIds, setMarkedIds] = useState<Set<string>>(new Set());
  const [bookmarkedIds, setBookmarkedIds] = useState<Set<string>>(new Set());
  const [eliminated, setEliminated] = useState<Record<string, number[]>>({});
  const [questionTimes, setQuestionTimes] = useState<Record<string, number>>({});

  // Modern exam-hall controls
  const [focusMode, setFocusMode] = useState(false);
  const [nightExamMode, setNightExamMode] = useState(false);
  const [fontScale, setFontScale] = useState<FontScale>('md');
  const [calculatorOpen, setCalculatorOpen] = useState(false);
  const [scratchpadOpen, setScratchpadOpen] = useState(false);
  const [paperViewOpen, setPaperViewOpen] = useState(false);
  const [autoAdvance, setAutoAdvance] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [reportModalOpen, setReportModalOpen] = useState(false);
  const [reportReason, setReportReason] = useState('Wrong Answer Key / Option');
  const [reportDetails, setReportDetails] = useState('');
  const [reportedIds, setReportedIds] = useState<Set<string>>(new Set());
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [paused, setPaused] = useState(false);
  const [mobilePaletteOpen, setMobilePaletteOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [restoredDraftBanner, setRestoredDraftBanner] = useState(false);
  const [lockedPaywallOpen, setLockedPaywallOpen] = useState(false);

  const effectiveTotalQuestions = Math.max(
    questions.length,
    totalTestQuestions ?? test.questionCount ?? questions.length
  );
  const lockedQuestionsCount = isPreviewLocked
    ? Math.max(0, effectiveTotalQuestions - questions.length)
    : 0;

  const [secondsLeft, setSecondsLeft] = useState(totalLimitSeconds);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [tabSwitches, setTabSwitches] = useState(0);
  const [sectionSecondsLeft, setSectionSecondsLeft] = useState<Record<string, number>>(() => {
    const map: Record<string, number> = {};
    (test.sectionalTimers || []).forEach((s) => {
      map[s.section] = Math.max(60, Math.floor(s.durationMinutes) * 60);
    });
    return map;
  });

  const autoSubmittedRef = useRef(false);
  const draftLoadedRef = useRef(false);

  // Refs for stable submission from timers without resetting interval every second
  const latestRef = useRef({
    answers,
    elapsedSeconds,
    questionTimes,
    bookmarkedIds,
    tabSwitches,
  });
  latestRef.current = { answers, elapsedSeconds, questionTimes, bookmarkedIds, tabSwitches };

  const currentQuestion = questions[currentIndex];

  // Auto-recover saved session draft if user accidentally reloaded mid-test
  useEffect(() => {
    if (loading || questions.length === 0 || draftLoadedRef.current) return;
    draftLoadedRef.current = true;
    const saved = loadExamDraft(userId, test.id, mode);
    if (saved && saved.elapsedSeconds > 2) {
      setCurrentIndex(Math.min(saved.currentIndex, Math.max(0, questions.length - 1)));
      setAnswers(saved.answers || {});
      setMarkedIds(new Set(saved.markedIds || []));
      setBookmarkedIds(new Set(saved.bookmarkedIds || []));
      setEliminated(saved.eliminated || {});
      setQuestionTimes(saved.questionTimes || {});
      setElapsedSeconds(saved.elapsedSeconds || 0);
      if (mode === 'timed' && saved.secondsLeft > 10) {
        setSecondsLeft(Math.min(totalLimitSeconds, saved.secondsLeft));
      }
      setTabSwitches(saved.tabSwitches || 0);
      setRestoredDraftBanner(true);
      window.setTimeout(() => setRestoredDraftBanner(false), 5000);
    }
  }, [loading, questions.length, userId, test.id, mode, totalLimitSeconds]);

  // Periodically auto-save draft (every 4 seconds)
  useEffect(() => {
    if (loading || questions.length === 0 || submitting) return;
    const id = window.setInterval(() => {
      saveExamDraft(userId, {
        testId: test.id,
        mode,
        currentIndex,
        answers: latestRef.current.answers,
        markedIds: Array.from(markedIds),
        bookmarkedIds: Array.from(latestRef.current.bookmarkedIds),
        eliminated,
        questionTimes: latestRef.current.questionTimes,
        elapsedSeconds: latestRef.current.elapsedSeconds,
        secondsLeft,
        tabSwitches: latestRef.current.tabSwitches,
        updatedAt: Date.now(),
      });
    }, 4000);
    return () => window.clearInterval(id);
  }, [loading, questions.length, submitting, userId, test.id, mode, currentIndex, markedIds, eliminated, secondsLeft]);

  // Mark visited questions
  useEffect(() => {
    if (!currentQuestion) return;
    setVisitedIds((prev) => {
      if (prev.has(currentQuestion.id)) return prev;
      const next = new Set(prev);
      next.add(currentQuestion.id);
      return next;
    });
  }, [currentQuestion]);

  // Focus integrity tracker in Timed Exam Mode
  useEffect(() => {
    if (loading || mode !== 'timed' || submitting) return;
    const onVisibilityChange = () => {
      if (document.hidden) {
        setTabSwitches((prev) => prev + 1);
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => document.removeEventListener('visibilitychange', onVisibilityChange);
  }, [loading, mode, submitting]);

  const triggerSubmit = useCallback(() => {
    if (submitting || autoSubmittedRef.current) return;
    autoSubmittedRef.current = true;
    setConfirmOpen(false);
    clearExamDraft(userId, test.id, mode);
    void onSubmit({
      answers: latestRef.current.answers,
      durationSeconds: Math.max(1, latestRef.current.elapsedSeconds),
      questionTimes: latestRef.current.questionTimes,
      bookmarkedIds: Array.from(latestRef.current.bookmarkedIds),
      tabSwitches: latestRef.current.tabSwitches,
    });
  }, [onSubmit, submitting, userId, test.id, mode]);

  // Master 1-second clock + per-question stopwatch + optional per-section countdown
  useEffect(() => {
    if (loading || questions.length === 0 || submitting || paused) return;
    const currentQ = questions[currentIndex];
    const currentQId = currentQ?.id;
    const matchingSectionKey =
      mode === 'timed' && test.sectionalTimers && test.sectionalTimers.length > 0 && currentQ
        ? test.sectionalTimers.find(
            (s) =>
              s.section.toLowerCase() === currentQ.topic.toLowerCase() ||
              currentQ.topic.toLowerCase().includes(s.section.toLowerCase())
          )?.section
        : undefined;

    const interval = window.setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
      if (currentQId) {
        setQuestionTimes((prev) => ({
          ...prev,
          [currentQId]: (prev[currentQId] ?? 0) + 1,
        }));
      }
      if (matchingSectionKey) {
        setSectionSecondsLeft((prev) => {
          const cur = prev[matchingSectionKey] ?? 0;
          if (cur <= 0) return prev;
          return { ...prev, [matchingSectionKey]: cur - 1 };
        });
      }
      if (mode === 'timed') {
        setSecondsLeft((prev) => {
          if (prev <= 1) {
            window.clearInterval(interval);
            triggerSubmit();
            return 0;
          }
          return prev - 1;
        });
      }
    }, 1000);
    return () => window.clearInterval(interval);
  }, [loading, questions, currentIndex, submitting, paused, mode, triggerSubmit, test.sectionalTimers]);

  const getQuestionStatus = useCallback(
    (qId: string): PaletteStatus => {
      const hasAns = answers[qId] !== undefined;
      const isMarked = markedIds.has(qId);
      const isVisited = visitedIds.has(qId);
      if (hasAns && isMarked) return 'answered_marked';
      if (isMarked) return 'marked';
      if (hasAns) return 'answered';
      if (isVisited) return 'not_answered';
      return 'not_visited';
    },
    [answers, markedIds, visitedIds]
  );

  const stats = useMemo(() => {
    let answered = 0;
    let notAnswered = 0;
    let marked = 0;
    let notVisited = 0;
    questions.forEach((q) => {
      const st = getQuestionStatus(q.id);
      if (st === 'answered') answered += 1;
      else if (st === 'answered_marked' || st === 'marked') marked += 1;
      else if (st === 'not_answered') notAnswered += 1;
      else notVisited += 1;
    });
    return { answered, notAnswered, marked, notVisited };
  }, [questions, getQuestionStatus]);

  // Sync fullscreen status when user presses Esc
  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const toggleFullscreen = useCallback(async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // Browser/iframe may disallow fullscreen; fail silently
    }
  }, []);

  // Derive distinct ordered sections/topics for the live Section Switcher bar
  const sectionGroups = useMemo(() => {
    const groups: Array<{
      name: string;
      firstIndex: number;
      total: number;
      answered: number;
    }> = [];
    const byName = new Map<string, (typeof groups)[number]>();
    questions.forEach((q, idx) => {
      const name = q.topic || 'General';
      let entry = byName.get(name);
      if (!entry) {
        entry = { name, firstIndex: idx, total: 0, answered: 0 };
        byName.set(name, entry);
        groups.push(entry);
      }
      entry.total += 1;
      if (answers[q.id] !== undefined) entry.answered += 1;
    });
    return groups;
  }, [questions, answers]);

  const selectOption = useCallback(
    (optIndex: number) => {
      if (!currentQuestion || paused) return;
      // If user picks an eliminated option, un-eliminate it cleanly
      setEliminated((prev) => {
        const list = prev[currentQuestion.id];
        if (!list || !list.includes(optIndex)) return prev;
        return { ...prev, [currentQuestion.id]: list.filter((i) => i !== optIndex) };
      });
      setAnswers((prev) => ({ ...prev, [currentQuestion.id]: optIndex }));
      if (autoAdvance && currentIndex + 1 < questions.length) {
        window.setTimeout(() => {
          setCurrentIndex((prev) => Math.min(questions.length - 1, prev + 1));
        }, 220);
      }
    },
    [currentQuestion, paused, autoAdvance, currentIndex, questions.length]
  );

  const toggleEliminateOption = useCallback(
    (optIndex: number) => {
      if (!currentQuestion || paused) return;
      setEliminated((prev) => {
        const list = prev[currentQuestion.id] ?? [];
        const exists = list.includes(optIndex);
        const nextList = exists ? list.filter((i) => i !== optIndex) : [...list, optIndex];
        return { ...prev, [currentQuestion.id]: nextList };
      });
      // If eliminating the currently selected answer, clear selection too
      setAnswers((prev) => {
        if (prev[currentQuestion.id] !== optIndex) return prev;
        const next = { ...prev };
        delete next[currentQuestion.id];
        return next;
      });
    },
    [currentQuestion, paused]
  );

  const clearResponse = useCallback(() => {
    if (!currentQuestion) return;
    setAnswers((prev) => {
      const next = { ...prev };
      delete next[currentQuestion.id];
      return next;
    });
  }, [currentQuestion]);

  const saveAndNext = useCallback(() => {
    if (!currentQuestion) return;
    setMarkedIds((prev) => {
      if (!prev.has(currentQuestion.id)) return prev;
      const next = new Set(prev);
      next.delete(currentQuestion.id);
      return next;
    });
    if (currentIndex + 1 < questions.length) {
      setCurrentIndex((prev) => prev + 1);
    }
  }, [currentQuestion, currentIndex, questions.length]);

  const markForReviewAndNext = useCallback(() => {
    if (!currentQuestion) return;
    setMarkedIds((prev) => {
      const next = new Set(prev);
      next.add(currentQuestion.id);
      return next;
    });
    if (currentIndex + 1 < questions.length) {
      setCurrentIndex((prev) => prev + 1);
    }
  }, [currentQuestion, currentIndex, questions.length]);

  const toggleBookmark = useCallback(() => {
    if (!currentQuestion) return;
    setBookmarkedIds((prev) => {
      const next = new Set(prev);
      if (next.has(currentQuestion.id)) next.delete(currentQuestion.id);
      else next.add(currentQuestion.id);
      return next;
    });
  }, [currentQuestion]);

  // Keyboard shortcuts
  useEffect(() => {
    if (loading || !currentQuestion || confirmOpen || paused) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === '?') {
        e.preventDefault();
        setShortcutsOpen((prev) => !prev);
      } else if (e.key === 'Escape') {
        setShortcutsOpen(false);
        setCalculatorOpen(false);
        setScratchpadOpen(false);
        setPaperViewOpen(false);
        setReportModalOpen(false);
      } else if (['1', '2', '3', '4'].includes(e.key)) {
        selectOption(Number(e.key) - 1);
      } else if (e.key.toLowerCase() === 's') {
        e.preventDefault();
        saveAndNext();
      } else if (e.key.toLowerCase() === 'm') {
        e.preventDefault();
        markForReviewAndNext();
      } else if (e.key.toLowerCase() === 'c') {
        e.preventDefault();
        clearResponse();
      } else if (e.key.toLowerCase() === 'b') {
        e.preventDefault();
        toggleBookmark();
      } else if (e.key.toLowerCase() === 'f') {
        e.preventDefault();
        setFocusMode((prev) => !prev);
      } else if (e.key.toLowerCase() === 'r') {
        e.preventDefault();
        setCalculatorOpen(false);
        setScratchpadOpen((prev) => !prev);
      } else if (e.key.toLowerCase() === 'p') {
        e.preventDefault();
        setPaperViewOpen((prev) => !prev);
      } else if (e.key === 'ArrowRight' && currentIndex + 1 < questions.length) {
        setCurrentIndex((prev) => prev + 1);
      } else if (e.key === 'ArrowLeft' && currentIndex > 0) {
        setCurrentIndex((prev) => prev - 1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    loading,
    currentQuestion,
    confirmOpen,
    paused,
    selectOption,
    saveAndNext,
    markForReviewAndNext,
    clearResponse,
    toggleBookmark,
    currentIndex,
    questions.length,
  ]);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-6">
        <div className="bg-white border border-slate-200 rounded-xl p-8 flex items-center gap-3 text-sm font-medium text-slate-700">
          <Loader2 className="w-5 h-5 text-[#1D4ED8] animate-spin" />
          Preparing exam paper securely...
        </div>
      </div>
    );
  }

  if (questions.length === 0 || !currentQuestion) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white border border-slate-200 rounded-xl p-8 text-center space-y-4">
          <h2 className="text-lg font-bold text-slate-900">No questions available</h2>
          <p className="text-sm text-slate-600">
            This test does not contain any published questions yet.
          </p>
          <button
            type="button"
            onClick={onExit}
            className="px-4 py-2 text-sm font-semibold text-white bg-[#1D4ED8] rounded-lg cursor-pointer"
          >
            Return to Dashboard
          </button>
        </div>
      </div>
    );
  }

  const answeredCount = Object.keys(answers).length;
  const progressPct = questions.length > 0 ? (answeredCount / questions.length) * 100 : 0;
  const selectedForCurrent = answers[currentQuestion.id];
  const eliminatedForCurrent = eliminated[currentQuestion.id] ?? [];
  const isCurrentBookmarked = bookmarkedIds.has(currentQuestion.id);
  const currentQSeconds = questionTimes[currentQuestion.id] ?? 0;

  // Theme tokens for Night Exam Mode vs Light Cobalt Mode
  const dark = nightExamMode;
  const pageBg = dark ? 'bg-slate-950 text-slate-100' : 'bg-[#F8FAFC] text-slate-900';
  const surfaceBg = dark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200';
  const mutedText = dark ? 'text-slate-400' : 'text-slate-500';
  const headingText = dark ? 'text-slate-100' : 'text-slate-900';
  const dividerCls = dark ? 'border-slate-800' : 'border-slate-100';
  const toolBtnCls = dark
    ? 'text-slate-300 hover:bg-slate-800 border-slate-700'
    : 'text-slate-700 hover:bg-slate-100 border-slate-200';

  const promptTextSize =
    fontScale === 'sm'
      ? 'text-base sm:text-lg'
      : fontScale === 'lg'
      ? 'text-xl sm:text-2xl'
      : 'text-lg sm:text-xl';
  const optionTextSize =
    fontScale === 'sm'
      ? 'text-xs sm:text-sm'
      : fontScale === 'lg'
      ? 'text-base sm:text-lg'
      : 'text-sm sm:text-base';

  const renderPaletteBody = () => (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-2.5 text-xs">
        <div className={`flex items-center gap-2 ${dark ? 'text-slate-300' : 'text-slate-700'}`}>
          <span className="w-5 h-5 rounded-md bg-[#059669] text-white font-mono text-[11px] flex items-center justify-center tabular-nums">
            {stats.answered}
          </span>
          Answered
        </div>
        <div className={`flex items-center gap-2 ${dark ? 'text-slate-300' : 'text-slate-700'}`}>
          <span className="w-5 h-5 rounded-md bg-[#DC2626] text-white font-mono text-[11px] flex items-center justify-center tabular-nums">
            {stats.notAnswered}
          </span>
          Not Answered
        </div>
        <div className={`flex items-center gap-2 ${dark ? 'text-slate-300' : 'text-slate-700'}`}>
          <span className="w-5 h-5 rounded-md bg-[#D97706] text-white font-mono text-[11px] flex items-center justify-center tabular-nums">
            {stats.marked}
          </span>
          Marked
        </div>
        <div className={`flex items-center gap-2 ${dark ? 'text-slate-300' : 'text-slate-700'}`}>
          <span
            className={`w-5 h-5 rounded-md font-mono text-[11px] flex items-center justify-center tabular-nums ${
              dark ? 'bg-slate-800 text-slate-300' : 'bg-slate-200 text-slate-700'
            }`}
          >
            {stats.notVisited}
          </span>
          Not Visited
        </div>
      </div>

      <div className={`border-t pt-4 ${dark ? 'border-slate-800' : 'border-slate-200'}`}>
        <p className={`text-xs font-semibold mb-3 ${mutedText}`}>Jump to Question</p>
        <div className="grid grid-cols-5 gap-2">
          {questions.map((q, idx) => {
            const st = getQuestionStatus(q.id);
            const isCurrent = idx === currentIndex;
            const isBookmarked = bookmarkedIds.has(q.id);

            let bgClass = dark
              ? 'bg-slate-800 text-slate-300 border-slate-700 hover:bg-slate-700'
              : 'bg-slate-100 text-slate-700 border-slate-200 hover:bg-slate-200';
            if (st === 'answered') {
              bgClass = 'bg-[#059669] text-white border-[#059669]';
            } else if (st === 'answered_marked' || st === 'marked') {
              bgClass = 'bg-[#D97706] text-white border-[#D97706]';
            } else if (st === 'not_answered') {
              bgClass = 'bg-[#DC2626] text-white border-[#DC2626]';
            }

            return (
              <button
                key={q.id}
                type="button"
                onClick={() => {
                  setLockedPaywallOpen(false);
                  setCurrentIndex(idx);
                  setMobilePaletteOpen(false);
                }}
                className={`relative h-10 rounded-lg border font-mono text-xs font-semibold tabular-nums transition-all cursor-pointer ${bgClass} ${
                  isCurrent && !lockedPaywallOpen
                    ? `ring-2 ring-offset-2 ring-[#1D4ED8] ${dark ? 'ring-offset-slate-900' : ''}`
                    : ''
                }`}
              >
                {idx + 1}
                {st === 'answered_marked' && (
                  <span
                    title="Answered & Marked for Review"
                    className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-[#059669] border border-white"
                  />
                )}
                {isBookmarked && (
                  <span
                    title="Bookmarked"
                    className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-[#1D4ED8] border border-white"
                  />
                )}
              </button>
            );
          })}
          {lockedQuestionsCount > 0 &&
            Array.from({ length: Math.min(lockedQuestionsCount, 40) }).map((_, offset) => {
              const qNum = questions.length + offset + 1;
              return (
                <button
                  key={`locked_${qNum}`}
                  type="button"
                  onClick={() => {
                    setLockedPaywallOpen(true);
                    setMobilePaletteOpen(false);
                  }}
                  title={`Question ${qNum} — Locked (Pass required)`}
                  className={`relative h-10 rounded-lg border font-mono text-[11px] font-semibold tabular-nums flex items-center justify-center gap-0.5 transition-all cursor-pointer ${
                    dark
                      ? 'bg-slate-950 text-amber-400/80 border-amber-900/60 hover:border-amber-600'
                      : 'bg-amber-50/70 text-[#B45309] border-amber-200 hover:bg-amber-100'
                  }`}
                >
                  <Lock className="w-2.5 h-2.5 shrink-0" />
                  <span>{qNum}</span>
                </button>
              );
            })}
        </div>
        {lockedQuestionsCount > 0 && (
          <div
            className={`mt-3 p-3 rounded-lg border text-xs space-y-2 ${
              dark
                ? 'bg-amber-950/30 border-amber-900/60 text-amber-200'
                : 'bg-amber-50 border-amber-200 text-amber-900'
            }`}
          >
            <p className="font-semibold">
              {lockedQuestionsCount} remaining question{lockedQuestionsCount === 1 ? '' : 's'} locked
            </p>
            <button
              type="button"
              onClick={() => onUnlockPass?.()}
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-md cursor-pointer"
            >
              <Unlock className="w-3.5 h-3.5" />
              Unlock All {effectiveTotalQuestions} Questions
            </button>
          </div>
        )}
      </div>

      {/* Exam Hall Quick Tips */}
      <div className={`border-t pt-4 text-[11px] space-y-1 ${dark ? 'border-slate-800 text-slate-400' : 'border-slate-200 text-slate-500'}`}>
        <p>Right-click any option (or click strike icon) to eliminate distractors.</p>
        <p>Press <kbd className="font-mono font-semibold">?</kbd> anytime for keyboard shortcuts.</p>
      </div>
    </div>
  );

  return (
    <div className={`min-h-screen flex flex-col transition-colors ${pageBg}`}>
      {/* Top Distraction-Free Exam Bar */}
      <header className={`sticky top-0 z-30 border-b ${surfaceBg}`}>
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onExit}
              className={`p-2 rounded-lg cursor-pointer shrink-0 ${
                dark ? 'text-slate-400 hover:text-white hover:bg-slate-800' : 'text-slate-500 hover:text-slate-900 hover:bg-slate-100'
              }`}
              aria-label="Exit test"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div className="min-w-0">
              <p className={`text-xs truncate ${mutedText}`}>{examName}</p>
              <h1 className={`text-sm sm:text-base font-bold truncate ${headingText}`}>
                {test.title}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {/* Master Timer */}
            <div
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border font-mono text-sm font-semibold tabular-nums ${
                mode === 'timed' && secondsLeft <= 60
                  ? 'bg-red-50 border-red-200 text-[#DC2626]'
                  : dark
                  ? 'bg-slate-800 border-slate-700 text-slate-100'
                  : 'bg-slate-50 border-slate-200 text-slate-900'
              }`}
            >
              <Clock className="w-4 h-4" />
              {mode === 'timed' ? formatClock(secondsLeft) : formatClock(elapsedSeconds)}
              <span className={`text-[11px] font-sans font-normal hidden xl:inline ${mutedText}`}>
                {mode === 'timed' ? 'left' : paused ? 'paused' : 'elapsed'}
              </span>
            </div>

            {/* Pause/Resume in Practice Mode */}
            {mode === 'practice' && (
              <button
                type="button"
                onClick={() => setPaused((p) => !p)}
                title={paused ? 'Resume Practice Timer' : 'Pause Practice Timer'}
                className={`p-2 rounded-lg border transition-colors cursor-pointer ${toolBtnCls}`}
              >
                {paused ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
              </button>
            )}

            {/* Calculator Toggle */}
            <button
              type="button"
              onClick={() => {
                setScratchpadOpen(false);
                setCalculatorOpen((p) => !p);
              }}
              title="Toggle Quick Calculator"
              className={`hidden sm:inline-flex p-2 rounded-lg border transition-colors cursor-pointer ${
                calculatorOpen
                  ? 'bg-[#1D4ED8] text-white border-[#1D4ED8]'
                  : toolBtnCls
              }`}
              aria-label="Toggle calculator"
            >
              <Calculator className="w-4 h-4" />
            </button>

            {/* Rough Sheet / Scratchpad Toggle */}
            <button
              type="button"
              onClick={() => {
                setCalculatorOpen(false);
                setScratchpadOpen((p) => !p);
              }}
              title="Toggle Digital Rough Sheet (R)"
              className={`hidden sm:inline-flex p-2 rounded-lg border transition-colors cursor-pointer ${
                scratchpadOpen
                  ? 'bg-[#1D4ED8] text-white border-[#1D4ED8]'
                  : toolBtnCls
              }`}
              aria-label="Toggle rough sheet scratchpad"
            >
              <PenTool className="w-4 h-4" />
            </button>

            {/* Full Question Paper Overview */}
            <button
              type="button"
              onClick={() => setPaperViewOpen(true)}
              title="Full Question Paper View (P)"
              className={`hidden md:inline-flex p-2 rounded-lg border transition-colors cursor-pointer ${toolBtnCls}`}
              aria-label="View full question paper"
            >
              <FileText className="w-4 h-4" />
            </button>

            {/* Auto-Advance Speed Toggle */}
            <button
              type="button"
              onClick={() => setAutoAdvance((p) => !p)}
              title={
                autoAdvance
                  ? 'Auto-Advance ON (jumps to next question on option select)'
                  : 'Enable Auto-Advance for rapid speed drills'
              }
              className={`hidden xl:inline-flex p-2 rounded-lg border transition-colors cursor-pointer ${
                autoAdvance
                  ? 'bg-[#059669] text-white border-[#059669]'
                  : toolBtnCls
              }`}
              aria-label="Toggle auto-advance"
            >
              <FastForward className="w-4 h-4" />
            </button>

            {/* Font Size Cycle (A- / A / A+) */}
            <button
              type="button"
              onClick={() =>
                setFontScale((prev) => (prev === 'sm' ? 'md' : prev === 'md' ? 'lg' : 'sm'))
              }
              title="Adjust Reading Text Size"
              className={`inline-flex items-center px-2 sm:px-2.5 py-1.5 text-xs font-mono font-semibold rounded-lg border transition-colors cursor-pointer ${toolBtnCls}`}
            >
              {fontScale === 'sm' ? 'A-' : fontScale === 'lg' ? 'A+' : 'A'}
            </button>

            {/* Dark Eye-Care Mode Toggle */}
            <button
              type="button"
              onClick={() => setNightExamMode((p) => !p)}
              title={dark ? 'Switch to Light Mode' : 'Switch to Dark Eye-Care Mode'}
              className={`inline-flex p-2 rounded-lg border transition-colors cursor-pointer ${toolBtnCls}`}
              aria-label="Toggle dark eye-care mode"
            >
              {dark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            {/* Browser Fullscreen Toggle */}
            <button
              type="button"
              onClick={() => void toggleFullscreen()}
              title={isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen Exam Mode'}
              className={`hidden xl:inline-flex p-2 rounded-lg border transition-colors cursor-pointer ${toolBtnCls}`}
              aria-label="Toggle fullscreen"
            >
              {isFullscreen ? <Shrink className="w-4 h-4" /> : <Expand className="w-4 h-4" />}
            </button>

            {/* Shortcuts Guide */}
            <button
              type="button"
              onClick={() => setShortcutsOpen(true)}
              title="Keyboard Shortcuts (?)"
              className={`hidden md:inline-flex p-2 rounded-lg border transition-colors cursor-pointer ${toolBtnCls}`}
              aria-label="Keyboard shortcuts"
            >
              <HelpCircle className="w-4 h-4" />
            </button>

            {/* Focus Mode Toggle */}
            <button
              type="button"
              onClick={() => setFocusMode((prev) => !prev)}
              title="Toggle Focus Mode (F)"
              className={`hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border rounded-lg transition-colors whitespace-nowrap cursor-pointer ${toolBtnCls}`}
            >
              {focusMode ? (
                <>
                  <Minimize2 className="w-3.5 h-3.5" />
                  Palette
                </>
              ) : (
                <>
                  <Maximize2 className="w-3.5 h-3.5" />
                  Focus
                </>
              )}
            </button>

            {/* Mobile Palette Toggle */}
            <button
              type="button"
              onClick={() => setMobilePaletteOpen(true)}
              className={`lg:hidden p-2 border rounded-lg cursor-pointer ${toolBtnCls}`}
              aria-label="Open question palette"
            >
              <LayoutGrid className="w-4 h-4" />
            </button>

            <button
              type="button"
              disabled={submitting}
              onClick={() => setConfirmOpen(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Grading...
                </>
              ) : (
                <>
                  <Send className="w-3.5 h-3.5" />
                  Submit Test
                </>
              )}
            </button>
          </div>
        </div>

        {/* Live Progress Track */}
        <div className={`h-1 w-full overflow-hidden ${dark ? 'bg-slate-800' : 'bg-slate-100'}`}>
          <div
            className="h-full bg-[#1D4ED8] transition-transform duration-200 origin-left"
            style={{ transform: `scaleX(${Math.max(0.02, progressPct / 100)})` }}
          />
        </div>
      </header>

      {/* Free Preview Mode Notice Strip */}
      {lockedQuestionsCount > 0 && (
        <div className="bg-amber-50 border-b border-amber-200 px-4 py-2">
          <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2 text-xs text-amber-950">
            <span className="inline-flex items-center gap-1.5 font-medium">
              <Lock className="w-3.5 h-3.5 text-[#D97706] shrink-0" />
              <strong>Free Preview Mode:</strong> Attempting first {questions.length} free question
              {questions.length === 1 ? '' : 's'} — Questions {questions.length + 1}–
              {effectiveTotalQuestions} unlock immediately after Pass payment.
            </span>
            {onUnlockPass && (
              <button
                type="button"
                onClick={onUnlockPass}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-md cursor-pointer whitespace-nowrap"
              >
                <Unlock className="w-3 h-3" />
                Unlock All {effectiveTotalQuestions} Qs
              </button>
            )}
          </div>
        </div>
      )}

      {/* Auto-Save Recovery Notice */}
      {restoredDraftBanner && (
        <div className="bg-blue-50 border-b border-blue-200 px-4 py-2 text-xs text-[#1D4ED8] text-center font-medium">
          Recovered your saved in-progress answers and timer automatically.
        </div>
      )}

      {/* Live Section Switcher & Optional Per-Section Countdown Strip */}
      {(sectionGroups.length > 1 ||
        (mode === 'timed' && test.sectionalTimers && test.sectionalTimers.length > 0)) && (
        <div className={`border-b ${dark ? 'bg-slate-900/90 border-slate-800' : 'bg-white border-slate-200'}`}>
          <div className="max-w-7xl mx-auto px-4 sm:px-6 py-2 flex items-center gap-2.5 overflow-x-auto text-xs">
            <span className={`font-semibold shrink-0 ${mutedText}`}>Sections:</span>
            {sectionGroups.map((sec) => {
              const isCurrentSection = currentQuestion.topic === sec.name;
              const matchedTimer = (test.sectionalTimers || []).find(
                (st) =>
                  sec.name.toLowerCase().includes(st.section.toLowerCase()) ||
                  st.section.toLowerCase().includes(sec.name.toLowerCase())
              );
              const secRem = matchedTimer
                ? sectionSecondsLeft[matchedTimer.section] ?? matchedTimer.durationMinutes * 60
                : null;
              return (
                <button
                  key={sec.name}
                  type="button"
                  onClick={() => setCurrentIndex(sec.firstIndex)}
                  className={`inline-flex items-center gap-2 px-3 py-1 rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    isCurrentSection
                      ? 'border-[#1D4ED8] bg-blue-50 text-[#1D4ED8] font-semibold'
                      : dark
                      ? 'border-slate-700 bg-slate-800 text-slate-300 hover:border-slate-600'
                      : 'border-slate-200 bg-slate-50 text-slate-600 hover:border-slate-300'
                  }`}
                >
                  <span>{sec.name}</span>
                  <span className="font-mono text-[11px] tabular-nums opacity-80">
                    {sec.answered}/{sec.total}
                  </span>
                  {mode === 'timed' && secRem !== null && (
                    <span
                      className={`font-mono text-[11px] tabular-nums ${
                        secRem <= 30 ? 'text-[#DC2626] font-bold' : ''
                      }`}
                    >
                      · {formatClock(secRem)}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Main Split Exam Workspace */}
      <div
        className={`flex-1 w-full mx-auto px-4 sm:px-6 py-6 sm:py-8 pb-24 md:pb-8 ${
          focusMode ? 'max-w-3xl' : 'max-w-7xl'
        }`}
      >
        <div className={`grid grid-cols-1 gap-6 items-start ${focusMode ? '' : 'lg:grid-cols-12'}`}>
          {/* Question Stage */}
          <div className={focusMode ? '' : 'lg:col-span-8'}>
            <div className={`relative border rounded-xl p-6 sm:p-8 space-y-6 ${surfaceBg}`}>
              {/* Paused Veil in Practice Mode */}
              {paused && (
                <div className="absolute inset-0 z-20 rounded-xl bg-slate-950/75 backdrop-blur-sm flex flex-col items-center justify-center p-6 text-center text-white space-y-4">
                  <Pause className="w-8 h-8 text-blue-400" />
                  <div>
                    <h2 className="text-xl font-bold">Practice Timer Paused</h2>
                    <p className="text-sm text-slate-300 mt-1">
                      Take a breather—your answers and elapsed clock are safely paused.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setPaused(false)}
                    className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold bg-[#1D4ED8] hover:bg-[#1E40AF] text-white rounded-lg cursor-pointer"
                  >
                    <Play className="w-4 h-4" />
                    Resume Test
                  </button>
                </div>
              )}

              {/* Inline Locked Remaining Questions Paywall Overlay */}
              {lockedPaywallOpen && lockedQuestionsCount > 0 && (
                <div className="absolute inset-0 z-20 rounded-xl bg-slate-950/90 backdrop-blur-sm flex flex-col items-center justify-center p-6 sm:p-10 text-center text-white space-y-5">
                  <div className="w-12 h-12 rounded-xl bg-amber-500/20 border border-amber-400/40 flex items-center justify-center">
                    <Lock className="w-6 h-6 text-amber-400" />
                  </div>
                  <div className="max-w-md space-y-2">
                    <p className="text-xs font-mono uppercase tracking-wider text-amber-300">
                      Free Preview Limit Reached ({questions.length} of {effectiveTotalQuestions} Qs)
                    </p>
                    <h2 className="text-xl sm:text-2xl font-bold">
                      Unlock All {effectiveTotalQuestions} Questions with ScoreVault Pass
                    </h2>
                    <p className="text-sm text-slate-300 leading-relaxed">
                      Questions {questions.length + 1} to {effectiveTotalQuestions} are locked until
                      payment. Activate a Pass (use a coupon code or referral wallet balance at
                      checkout!) to unlock the full paper immediately.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center justify-center gap-3">
                    {onUnlockPass && (
                      <button
                        type="button"
                        onClick={onUnlockPass}
                        className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg cursor-pointer"
                      >
                        <Unlock className="w-4 h-4" />
                        Unlock Full Test Now
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setLockedPaywallOpen(false);
                        setConfirmOpen(true);
                      }}
                      className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#059669] hover:bg-emerald-700 rounded-lg cursor-pointer"
                    >
                      <Send className="w-4 h-4" />
                      Submit {questions.length} Free Qs for Score
                    </button>
                    <button
                      type="button"
                      onClick={() => setLockedPaywallOpen(false)}
                      className="px-4 py-2.5 text-sm font-medium text-slate-300 hover:text-white cursor-pointer"
                    >
                      Back to Free Qs
                    </button>
                  </div>
                </div>
              )}

              {/* Question Header with Per-Question Stopwatch */}
              <div className={`flex flex-wrap items-center justify-between gap-3 border-b pb-4 ${dividerCls}`}>
                <div className={`flex flex-wrap items-center gap-2 text-xs ${mutedText}`}>
                  <span className={`font-mono font-semibold tabular-nums ${headingText}`}>
                    Question {currentIndex + 1} of {effectiveTotalQuestions}
                    {lockedQuestionsCount > 0 ? ` (${questions.length} Free)` : ''}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-medium text-[#1D4ED8]">{currentQuestion.topic}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">
                    +{test.positiveMarks} /{' '}
                    {test.negativeMarks > 0 ? `-${test.negativeMarks}` : '0'}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span
                    className={`inline-flex items-center gap-1 font-mono tabular-nums ${
                      currentQSeconds >= 45 ? 'text-[#D97706] font-semibold' : mutedText
                    }`}
                    title="Time spent on this question"
                  >
                    <Timer className="w-3.5 h-3.5" />
                    {formatClock(currentQSeconds)}
                  </span>
                  {mode === 'timed' && currentQSeconds >= 75 && (
                    <span className="text-[11px] font-semibold text-[#D97706]">
                      · Pace alert: consider marking &amp; moving on
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setReportReason('Wrong Answer Key / Option');
                      setReportDetails('');
                      setReportModalOpen(true);
                    }}
                    title="Report an issue with this question"
                    className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md border transition-colors cursor-pointer ${
                      reportedIds.has(currentQuestion.id)
                        ? 'border-emerald-300 bg-emerald-50 text-[#059669]'
                        : toolBtnCls
                    }`}
                  >
                    {reportedIds.has(currentQuestion.id) ? (
                      <>
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Reported
                      </>
                    ) : (
                      <>
                        <AlertCircle className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">Report</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={toggleBookmark}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md border transition-colors cursor-pointer ${
                      isCurrentBookmarked
                        ? 'border-[#1D4ED8] bg-blue-50 text-[#1D4ED8]'
                        : toolBtnCls
                    }`}
                  >
                    <Bookmark
                      className={`w-3.5 h-3.5 ${isCurrentBookmarked ? 'fill-current' : ''}`}
                    />
                    {isCurrentBookmarked ? 'Bookmarked' : 'Bookmark'}
                  </button>
                </div>
              </div>

              {/* Animated Question Prompt & Options with Strike-Through Elimination */}
              <AnimatePresence mode="wait">
                <motion.div
                  key={currentQuestion.id}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.14 }}
                  className="space-y-6"
                >
                  <h2
                    className={`${promptTextSize} font-semibold leading-relaxed whitespace-pre-line ${headingText}`}
                  >
                    {currentQuestion.prompt}
                  </h2>

                  <div className="space-y-3" role="radiogroup" aria-label="Answer options">
                    {currentQuestion.options.map((opt, idx) => {
                      const isSelected = selectedForCurrent === idx;
                      const isEliminated = eliminatedForCurrent.includes(idx);

                      const cardStyle = isSelected
                        ? dark
                          ? 'border-blue-500 bg-blue-950/50 ring-1 ring-blue-500 text-white'
                          : 'border-[#1D4ED8] bg-blue-50/50 ring-1 ring-[#1D4ED8] text-slate-900'
                        : dark
                        ? 'border-slate-800 bg-slate-900/70 hover:border-slate-700 text-slate-200'
                        : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/70 text-slate-800';

                      return (
                        <div
                          key={idx}
                          onContextMenu={(e) => {
                            e.preventDefault();
                            toggleEliminateOption(idx);
                          }}
                          className={`group w-full rounded-xl border transition-all flex items-center gap-2 pr-2.5 ${cardStyle}`}
                        >
                          <button
                            type="button"
                            role="radio"
                            aria-checked={isSelected}
                            onClick={() => selectOption(idx)}
                            className="flex-1 text-left p-4 flex items-start gap-3.5 cursor-pointer"
                          >
                            <span
                              className={`font-mono text-xs font-semibold w-6 h-6 rounded-md flex items-center justify-center shrink-0 mt-0.5 border ${
                                isSelected
                                  ? 'bg-[#1D4ED8] border-[#1D4ED8] text-white'
                                  : dark
                                  ? 'bg-slate-800 border-slate-700 text-slate-300'
                                  : 'bg-slate-50 border-slate-200 text-slate-600'
                              }`}
                            >
                              {OPTION_LETTERS[idx]}
                            </span>
                            <span
                              className={`${optionTextSize} leading-relaxed flex-1 transition-opacity ${
                                isEliminated ? 'line-through opacity-40' : ''
                              }`}
                            >
                              {opt}
                            </span>
                          </button>

                          <button
                            type="button"
                            onClick={() => toggleEliminateOption(idx)}
                            title={
                              isEliminated
                                ? 'Restore option'
                                : 'Eliminate option (or right-click)'
                            }
                            aria-label={`Eliminate option ${OPTION_LETTERS[idx]}`}
                            className={`p-2 rounded-lg transition-colors shrink-0 cursor-pointer ${
                              isEliminated
                                ? 'text-[#DC2626] bg-red-500/10'
                                : dark
                                ? 'text-slate-600 hover:text-slate-300 hover:bg-slate-800 opacity-70 group-hover:opacity-100'
                                : 'text-slate-400 hover:text-slate-700 hover:bg-slate-100 opacity-60 group-hover:opacity-100'
                            }`}
                          >
                            <Strikethrough className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </motion.div>
              </AnimatePresence>

              {/* Action Controls Bar */}
              <div className={`pt-4 border-t flex flex-wrap items-center justify-between gap-3 ${dividerCls}`}>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={currentIndex === 0}
                    onClick={() => setCurrentIndex((prev) => Math.max(0, prev - 1))}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium disabled:opacity-40 border rounded-lg cursor-pointer ${toolBtnCls}`}
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    Previous
                  </button>

                  <button
                    type="button"
                    onClick={clearResponse}
                    disabled={selectedForCurrent === undefined}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium disabled:opacity-40 border rounded-lg cursor-pointer ${toolBtnCls}`}
                  >
                    <Eraser className="w-3.5 h-3.5" />
                    Clear
                  </button>

                  <button
                    type="button"
                    onClick={markForReviewAndNext}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold border rounded-lg cursor-pointer ${
                      dark
                        ? 'text-amber-300 bg-amber-950/50 hover:bg-amber-950 border-amber-800'
                        : 'text-[#B45309] bg-amber-50 hover:bg-amber-100 border-amber-200'
                    }`}
                  >
                    <Flag className="w-3.5 h-3.5" />
                    Mark & Next
                  </button>
                </div>

                {currentIndex + 1 < questions.length ? (
                  <button
                    type="button"
                    onClick={saveAndNext}
                    className="inline-flex items-center gap-2 px-5 py-2.5 text-xs sm:text-sm font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                  >
                    Save & Next
                    <ArrowRight className="w-4 h-4" />
                  </button>
                ) : lockedQuestionsCount > 0 ? (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setLockedPaywallOpen(true)}
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs sm:text-sm font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                    >
                      <Lock className="w-3.5 h-3.5" />
                      Unlock Remaining ({lockedQuestionsCount})
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmOpen(true)}
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs sm:text-sm font-semibold text-white bg-[#059669] hover:bg-emerald-700 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                    >
                      Submit Preview
                      <Send className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmOpen(true)}
                    className="inline-flex items-center gap-2 px-5 py-2.5 text-xs sm:text-sm font-semibold text-white bg-[#059669] hover:bg-emerald-700 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                  >
                    Review & Submit
                    <Send className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Right-Side Question Palette (Desktop) */}
          {!focusMode && (
            <aside className={`hidden lg:block lg:col-span-4 border rounded-xl p-6 sticky top-24 ${surfaceBg}`}>
              <div className="flex items-center justify-between mb-4">
                <h3 className={`text-sm font-bold ${headingText}`}>Question Palette</h3>
                <span className={`font-mono text-xs tabular-nums ${mutedText}`}>
                  {answeredCount}/{questions.length} answered
                </span>
              </div>
              {renderPaletteBody()}
            </aside>
          )}
        </div>
      </div>

      {/* Sticky Bottom Mobile Action Bar (Previous | Mark | Save & Next) */}
      <div
        className={`md:hidden fixed bottom-0 inset-x-0 z-30 border-t px-3 py-2.5 flex items-center justify-between gap-2 ${
          dark ? 'bg-slate-900/95 border-slate-800' : 'bg-white/95 border-slate-200'
        } backdrop-blur-sm`}
      >
        <button
          type="button"
          disabled={currentIndex === 0}
          onClick={() => setCurrentIndex((prev) => Math.max(0, prev - 1))}
          className={`flex-1 inline-flex items-center justify-center gap-1 py-2.5 text-xs font-semibold rounded-lg border disabled:opacity-40 cursor-pointer ${toolBtnCls}`}
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Previous
        </button>

        <button
          type="button"
          onClick={markForReviewAndNext}
          className={`flex-1 inline-flex items-center justify-center gap-1 py-2.5 text-xs font-semibold rounded-lg border cursor-pointer ${
            dark
              ? 'text-amber-300 bg-amber-950/60 border-amber-800'
              : 'text-[#B45309] bg-amber-50 border-amber-200'
          }`}
        >
          <Flag className="w-3.5 h-3.5" />
          Mark
        </button>

        {currentIndex + 1 < questions.length ? (
          <button
            type="button"
            onClick={saveAndNext}
            className="flex-[1.35] inline-flex items-center justify-center gap-1 py-2.5 text-xs font-semibold text-white bg-[#1D4ED8] rounded-lg cursor-pointer"
          >
            Save &amp; Next
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setConfirmOpen(true)}
            className="flex-[1.35] inline-flex items-center justify-center gap-1 py-2.5 text-xs font-semibold text-white bg-[#059669] rounded-lg cursor-pointer"
          >
            Submit
            <Send className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {/* Floating Calculator Drawer */}
      {calculatorOpen && (
        <ExamCalculator dark={dark} onClose={() => setCalculatorOpen(false)} />
      )}

      {/* Floating Digital Rough Sheet / Scratchpad */}
      {scratchpadOpen && (
        <ExamScratchpad dark={dark} onClose={() => setScratchpadOpen(false)} />
      )}

      {/* Full Question Paper Overview Modal (TCS iON / Banking Exam Standard) */}
      {paperViewOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          onClick={() => setPaperViewOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`max-w-3xl w-full max-h-[85vh] border rounded-xl shadow-xl flex flex-col overflow-hidden ${surfaceBg}`}
          >
            <div className={`px-6 py-4 border-b flex items-center justify-between gap-3 ${dividerCls}`}>
              <div>
                <h2 className={`text-base sm:text-lg font-bold ${headingText}`}>
                  Question Paper Overview ({questions.length} Questions)
                </h2>
                <p className={`text-xs ${mutedText}`}>
                  Click any question below to jump directly to it in the exam hall.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPaperViewOpen(false)}
                className="p-1.5 rounded-lg hover:bg-slate-500/15 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-5 overflow-y-auto space-y-3">
              {questions.map((q, idx) => {
                const st = getQuestionStatus(q.id);
                const statusLabel =
                  st === 'answered'
                    ? 'Answered'
                    : st === 'answered_marked'
                    ? 'Answered & Marked'
                    : st === 'marked'
                    ? 'Marked'
                    : st === 'not_answered'
                    ? 'Visited'
                    : 'Not Visited';
                const statusColor =
                  st === 'answered'
                    ? 'text-[#059669]'
                    : st === 'marked' || st === 'answered_marked'
                    ? 'text-[#D97706]'
                    : st === 'not_answered'
                    ? 'text-[#DC2626]'
                    : mutedText;
                return (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => {
                      setCurrentIndex(idx);
                      setPaperViewOpen(false);
                    }}
                    className={`w-full text-left p-4 rounded-xl border transition-colors cursor-pointer ${
                      idx === currentIndex
                        ? 'border-[#1D4ED8] bg-blue-500/10'
                        : dark
                        ? 'border-slate-800 bg-slate-950/60 hover:border-slate-700'
                        : 'border-slate-200 bg-slate-50/60 hover:border-[#1D4ED8]/50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-3 text-xs mb-1.5">
                      <span className="font-mono font-semibold text-[#1D4ED8]">
                        Q{idx + 1} · {q.topic}
                      </span>
                      <span className={`font-semibold ${statusColor}`}>{statusLabel}</span>
                    </div>
                    <p className={`text-sm leading-relaxed line-clamp-2 ${headingText}`}>
                      {q.prompt}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Report Question Issue Modal */}
      {reportModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/50 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          onClick={() => setReportModalOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`max-w-md w-full border rounded-xl shadow-xl p-6 space-y-4 ${surfaceBg}`}
          >
            <div className="flex items-center justify-between">
              <h2 className={`text-base font-bold ${headingText}`}>
                Report Issue · Question {currentIndex + 1}
              </h2>
              <button
                type="button"
                onClick={() => setReportModalOpen(false)}
                className="p-1 rounded hover:bg-slate-500/15 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <label className="block space-y-1">
                <span className={`font-semibold ${headingText}`}>Issue Category</span>
                <select
                  value={reportReason}
                  onChange={(e) => setReportReason(e.target.value)}
                  className={`w-full px-3 py-2 rounded-lg border ${
                    dark
                      ? 'bg-slate-950 border-slate-700 text-slate-100'
                      : 'bg-white border-slate-200 text-slate-900'
                  }`}
                >
                  <option value="Wrong Answer Key / Option">Wrong Answer Key / Option</option>
                  <option value="Typo / Spelling Error">Typo / Spelling Error</option>
                  <option value="Incomplete Data or Ambiguous Prompt">
                    Incomplete Data or Ambiguous Prompt
                  </option>
                  <option value="Wrong Subject / Topic Tag">Wrong Subject / Topic Tag</option>
                </select>
              </label>

              <label className="block space-y-1">
                <span className={`font-semibold ${headingText}`}>Optional Note</span>
                <textarea
                  rows={3}
                  value={reportDetails}
                  onChange={(e) => setReportDetails(e.target.value)}
                  placeholder="Briefly describe what looks incorrect..."
                  className={`w-full px-3 py-2 rounded-lg border resize-none ${
                    dark
                      ? 'bg-slate-950 border-slate-700 text-slate-100'
                      : 'bg-white border-slate-200 text-slate-900'
                  }`}
                />
              </label>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setReportModalOpen(false)}
                className={`px-3.5 py-2 text-xs font-medium cursor-pointer ${mutedText}`}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  saveQuestionIssueReport(userId, {
                    testId: test.id,
                    questionId: currentQuestion.id,
                    questionNumber: currentIndex + 1,
                    reason: reportReason,
                    details: reportDetails.trim(),
                  });
                  setReportedIds((prev) => new Set(prev).add(currentQuestion.id));
                  setReportModalOpen(false);
                }}
                className="px-4 py-2 text-xs font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg cursor-pointer"
              >
                Submit Feedback
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Mobile Palette Drawer */}
      {mobilePaletteOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 flex justify-end lg:hidden">
          <div className={`w-80 max-w-full h-full p-6 overflow-y-auto space-y-4 ${dark ? 'bg-slate-900 text-slate-100' : 'bg-white text-slate-900'}`}>
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold">Question Palette</h3>
              <button
                type="button"
                onClick={() => setMobilePaletteOpen(false)}
                className="p-1.5 rounded-lg hover:bg-slate-500/15 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            {renderPaletteBody()}
          </div>
        </div>
      )}

      {/* Keyboard Shortcuts Modal */}
      {shortcutsOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/50 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
        >
          <div className={`max-w-md w-full border rounded-xl shadow-xl p-6 space-y-4 ${surfaceBg}`}>
            <div className="flex items-center justify-between">
              <h2 className={`text-lg font-bold ${headingText}`}>Exam Keyboard Shortcuts</h2>
              <button
                type="button"
                onClick={() => setShortcutsOpen(false)}
                className="p-1 rounded hover:bg-slate-500/15 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="divide-y divide-slate-200/50 text-xs space-y-2">
              {[
                ['1, 2, 3, 4', 'Select option A, B, C, or D'],
                ['Right-Click Option', 'Strike-through / eliminate distractor'],
                ['S', 'Save response & move to next question'],
                ['M', 'Mark for review & move to next question'],
                ['C', 'Clear selected response'],
                ['B', 'Bookmark current question for revision'],
                ['R', 'Open/close Digital Rough Sheet scratchpad'],
                ['P', 'Open Full Question Paper overview'],
                ['F', 'Toggle Focus Mode (hide/show palette)'],
                ['← / →', 'Jump to previous / next question'],
              ].map(([keyLabel, desc]) => (
                <div key={keyLabel} className="pt-2 flex items-center justify-between gap-4">
                  <span className={mutedText}>{desc}</span>
                  <kbd
                    className={`px-2 py-0.5 rounded border font-mono font-semibold shrink-0 ${
                      dark ? 'bg-slate-800 border-slate-700 text-slate-200' : 'bg-slate-100 border-slate-200 text-slate-800'
                    }`}
                  >
                    {keyLabel}
                  </kbd>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Submit Confirmation Modal */}
      {confirmOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/50 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
        >
          <div className={`max-w-md w-full border rounded-xl shadow-xl p-6 space-y-5 ${surfaceBg}`}>
            <div>
              <h2 className={`text-xl font-bold ${headingText}`}>Submit this mock test?</h2>
              <p className={`text-sm mt-1 ${mutedText}`}>
                Responses and per-question timing will be graded immediately on the server.
              </p>
            </div>

            <div
              className={`grid grid-cols-3 gap-3 border rounded-lg p-4 text-center text-xs ${
                dark ? 'bg-slate-950 border-slate-800' : 'bg-slate-50 border-slate-200'
              }`}
            >
              <div>
                <p className={mutedText}>Answered</p>
                <p className="font-mono text-lg font-bold text-[#059669] tabular-nums mt-0.5">
                  {answeredCount}
                </p>
              </div>
              <div>
                <p className={mutedText}>Marked</p>
                <p className="font-mono text-lg font-bold text-[#D97706] tabular-nums mt-0.5">
                  {markedIds.size}
                </p>
              </div>
              <div>
                <p className={mutedText}>Unanswered</p>
                <p className={`font-mono text-lg font-bold tabular-nums mt-0.5 ${headingText}`}>
                  {questions.length - answeredCount}
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setConfirmOpen(false)}
                className={`px-4 py-2 text-sm font-medium cursor-pointer ${mutedText}`}
              >
                Continue Test
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={triggerSubmit}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg cursor-pointer"
              >
                Confirm & Submit
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
