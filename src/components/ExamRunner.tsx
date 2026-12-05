import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  Clock,
  Eraser,
  Flag,
  LayoutGrid,
  Loader2,
  Maximize2,
  Minimize2,
  Send,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import type { ExamMode, MockTest, SanitizedQuestion } from '../types/platform';

interface ExamRunnerProps {
  test: MockTest;
  examName: string;
  mode: ExamMode;
  questions: SanitizedQuestion[];
  loading: boolean;
  submitting: boolean;
  onExit: () => void;
  onSubmit: (answers: Record<string, number>, durationSeconds: number) => Promise<void>;
}

const OPTION_LETTERS = ['A', 'B', 'C', 'D'] as const;

type PaletteStatus = 'not_visited' | 'not_answered' | 'answered' | 'marked' | 'answered_marked';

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
  test,
  examName,
  mode,
  questions,
  loading,
  submitting,
  onExit,
  onSubmit,
}: ExamRunnerProps) {
  const totalLimitSeconds = Math.max(60, test.durationMinutes * 60);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [visitedIds, setVisitedIds] = useState<Set<string>>(new Set());
  const [markedIds, setMarkedIds] = useState<Set<string>>(new Set());
  const [bookmarkedIds, setBookmarkedIds] = useState<Set<string>>(new Set());
  const [focusMode, setFocusMode] = useState(false);
  const [mobilePaletteOpen, setMobilePaletteOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);

  const [secondsLeft, setSecondsLeft] = useState(totalLimitSeconds);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const autoSubmittedRef = useRef(false);

  const currentQuestion = questions[currentIndex];

  // Mark initial and current question as visited
  useEffect(() => {
    if (!currentQuestion) return;
    setVisitedIds((prev) => {
      if (prev.has(currentQuestion.id)) return prev;
      const next = new Set(prev);
      next.add(currentQuestion.id);
      return next;
    });
  }, [currentQuestion]);

  const triggerSubmit = useCallback(
    (finalAnswers: Record<string, number>, elapsed: number) => {
      if (submitting || autoSubmittedRef.current) return;
      autoSubmittedRef.current = true;
      setConfirmOpen(false);
      void onSubmit(finalAnswers, Math.max(1, elapsed));
    },
    [onSubmit, submitting]
  );

  // Clock ticker (countdown in Timed mode, stopwatch in Practice mode)
  useEffect(() => {
    if (loading || questions.length === 0 || submitting) return;
    const interval = window.setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
      if (mode === 'timed') {
        setSecondsLeft((prev) => {
          if (prev <= 1) {
            window.clearInterval(interval);
            triggerSubmit(answers, totalLimitSeconds);
            return 0;
          }
          return prev - 1;
        });
      }
    }, 1000);
    return () => window.clearInterval(interval);
  }, [loading, questions.length, submitting, mode, answers, totalLimitSeconds, triggerSubmit]);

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

  const selectOption = useCallback(
    (optIndex: number) => {
      if (!currentQuestion) return;
      setAnswers((prev) => ({ ...prev, [currentQuestion.id]: optIndex }));
    },
    [currentQuestion]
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
    // Saving removes review mark if user explicitly saves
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
    if (loading || !currentQuestion || confirmOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (['1', '2', '3', '4'].includes(e.key)) {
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
      } else if (e.key.toLowerCase() === 'f') {
        e.preventDefault();
        setFocusMode((prev) => !prev);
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
    selectOption,
    saveAndNext,
    markForReviewAndNext,
    clearResponse,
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
  const isCurrentBookmarked = bookmarkedIds.has(currentQuestion.id);

  const renderPaletteBody = () => (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-2.5 text-xs">
        <div className="flex items-center gap-2 text-slate-700">
          <span className="w-5 h-5 rounded-md bg-[#059669] text-white font-mono text-[11px] flex items-center justify-center tabular-nums">
            {stats.answered}
          </span>
          Answered
        </div>
        <div className="flex items-center gap-2 text-slate-700">
          <span className="w-5 h-5 rounded-md bg-[#DC2626] text-white font-mono text-[11px] flex items-center justify-center tabular-nums">
            {stats.notAnswered}
          </span>
          Not Answered
        </div>
        <div className="flex items-center gap-2 text-slate-700">
          <span className="w-5 h-5 rounded-md bg-[#D97706] text-white font-mono text-[11px] flex items-center justify-center tabular-nums">
            {stats.marked}
          </span>
          Marked
        </div>
        <div className="flex items-center gap-2 text-slate-700">
          <span className="w-5 h-5 rounded-md bg-slate-200 text-slate-700 font-mono text-[11px] flex items-center justify-center tabular-nums">
            {stats.notVisited}
          </span>
          Not Visited
        </div>
      </div>

      <div className="border-t border-slate-200 pt-4">
        <p className="text-xs font-semibold text-slate-500 mb-3">Jump to Question</p>
        <div className="grid grid-cols-5 gap-2">
          {questions.map((q, idx) => {
            const st = getQuestionStatus(q.id);
            const isCurrent = idx === currentIndex;
            const isBookmarked = bookmarkedIds.has(q.id);

            let bgClass = 'bg-slate-100 text-slate-700 border-slate-200 hover:bg-slate-200';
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
                  setCurrentIndex(idx);
                  setMobilePaletteOpen(false);
                }}
                className={`relative h-10 rounded-lg border font-mono text-xs font-semibold tabular-nums transition-all cursor-pointer ${bgClass} ${
                  isCurrent ? 'ring-2 ring-offset-2 ring-[#1D4ED8]' : ''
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
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex flex-col">
      {/* Top Distraction-Free Exam Bar */}
      <header className="sticky top-0 z-30 bg-white border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onExit}
              className="p-2 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg cursor-pointer shrink-0"
              aria-label="Exit test"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div className="min-w-0">
              <p className="text-xs text-slate-500 truncate">{examName}</p>
              <h1 className="text-sm sm:text-base font-bold text-slate-900 truncate">
                {test.title}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {/* Timer */}
            <div
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border font-mono text-sm font-semibold tabular-nums ${
                mode === 'timed' && secondsLeft <= 60
                  ? 'bg-red-50 border-red-200 text-[#DC2626]'
                  : 'bg-slate-50 border-slate-200 text-slate-900'
              }`}
            >
              <Clock className="w-4 h-4" />
              {mode === 'timed' ? formatClock(secondsLeft) : formatClock(elapsedSeconds)}
              <span className="text-[11px] font-sans font-normal text-slate-500 hidden md:inline">
                {mode === 'timed' ? 'left' : 'elapsed'}
              </span>
            </div>

            {/* Focus Mode Toggle */}
            <button
              type="button"
              onClick={() => setFocusMode((prev) => !prev)}
              title="Toggle Focus Mode (F)"
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 border border-slate-200 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              {focusMode ? (
                <>
                  <Minimize2 className="w-3.5 h-3.5" />
                  Show Palette
                </>
              ) : (
                <>
                  <Maximize2 className="w-3.5 h-3.5" />
                  Focus Mode
                </>
              )}
            </button>

            {/* Mobile Palette Toggle */}
            <button
              type="button"
              onClick={() => setMobilePaletteOpen(true)}
              className="lg:hidden p-2 text-slate-700 hover:bg-slate-100 border border-slate-200 rounded-lg cursor-pointer"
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
        <div className="h-1 w-full bg-slate-100 overflow-hidden">
          <div
            className="h-full bg-[#1D4ED8] transition-transform duration-200 origin-left"
            style={{ transform: `scaleX(${Math.max(0.02, progressPct / 100)})` }}
          />
        </div>
      </header>

      {/* Main Split Exam Workspace */}
      <div
        className={`flex-1 w-full mx-auto px-4 sm:px-6 py-6 sm:py-8 ${
          focusMode ? 'max-w-3xl' : 'max-w-7xl'
        }`}
      >
        <div className={`grid grid-cols-1 gap-6 items-start ${focusMode ? '' : 'lg:grid-cols-12'}`}>
          {/* Question Stage */}
          <div className={focusMode ? '' : 'lg:col-span-8'}>
            <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-6">
              {/* Question Header */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
                <div className="flex items-center gap-2 text-xs text-slate-500">
                  <span className="font-mono font-semibold text-slate-900 tabular-nums">
                    Question {currentIndex + 1} of {questions.length}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-medium text-[#1D4ED8]">{currentQuestion.topic}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">
                    +{test.positiveMarks} /{' '}
                    {test.negativeMarks > 0 ? `-${test.negativeMarks}` : '0'}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={toggleBookmark}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md border transition-colors cursor-pointer ${
                    isCurrentBookmarked
                      ? 'border-[#1D4ED8] bg-blue-50 text-[#1D4ED8]'
                      : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <Bookmark
                    className={`w-3.5 h-3.5 ${isCurrentBookmarked ? 'fill-current' : ''}`}
                  />
                  {isCurrentBookmarked ? 'Bookmarked' : 'Bookmark'}
                </button>
              </div>

              {/* Animated Question Prompt & Options */}
              <AnimatePresence mode="wait">
                <motion.div
                  key={currentQuestion.id}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.14 }}
                  className="space-y-6"
                >
                  <h2 className="text-lg sm:text-xl font-semibold text-slate-900 leading-relaxed">
                    {currentQuestion.prompt}
                  </h2>

                  <div className="space-y-3" role="radiogroup" aria-label="Answer options">
                    {currentQuestion.options.map((opt, idx) => {
                      const isSelected = selectedForCurrent === idx;
                      return (
                        <button
                          key={idx}
                          type="button"
                          role="radio"
                          aria-checked={isSelected}
                          onClick={() => selectOption(idx)}
                          className={`w-full text-left p-4 rounded-xl border transition-all flex items-start gap-3.5 cursor-pointer ${
                            isSelected
                              ? 'border-[#1D4ED8] bg-blue-50/50 ring-1 ring-[#1D4ED8] text-slate-900'
                              : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/70 text-slate-800'
                          }`}
                        >
                          <span
                            className={`font-mono text-xs font-semibold w-6 h-6 rounded-md flex items-center justify-center shrink-0 mt-0.5 border ${
                              isSelected
                                ? 'bg-[#1D4ED8] border-[#1D4ED8] text-white'
                                : 'bg-slate-50 border-slate-200 text-slate-600'
                            }`}
                          >
                            {OPTION_LETTERS[idx]}
                          </span>
                          <span className="text-sm sm:text-base leading-relaxed flex-1">
                            {opt}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </motion.div>
              </AnimatePresence>

              {/* Action Controls Bar */}
              <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={currentIndex === 0}
                    onClick={() => setCurrentIndex((prev) => Math.max(0, prev - 1))}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-40 border border-slate-200 rounded-lg cursor-pointer"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    Previous
                  </button>

                  <button
                    type="button"
                    onClick={clearResponse}
                    disabled={selectedForCurrent === undefined}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-40 border border-slate-200 rounded-lg cursor-pointer"
                  >
                    <Eraser className="w-3.5 h-3.5" />
                    Clear Response
                  </button>

                  <button
                    type="button"
                    onClick={markForReviewAndNext}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#B45309] bg-amber-50 hover:bg-amber-100 border border-amber-200 rounded-lg cursor-pointer"
                  >
                    <Flag className="w-3.5 h-3.5" />
                    Mark for Review & Next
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
            <aside className="hidden lg:block lg:col-span-4 bg-white border border-slate-200 rounded-xl p-6 sticky top-24">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-sm font-bold text-slate-900">Question Palette</h3>
                <span className="font-mono text-xs text-slate-500 tabular-nums">
                  {answeredCount}/{questions.length} answered
                </span>
              </div>
              {renderPaletteBody()}
            </aside>
          )}
        </div>
      </div>

      {/* Mobile Palette Drawer */}
      {mobilePaletteOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 flex justify-end lg:hidden">
          <div className="w-80 max-w-full bg-white h-full p-6 overflow-y-auto space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">Question Palette</h3>
              <button
                type="button"
                onClick={() => setMobilePaletteOpen(false)}
                className="p-1.5 text-slate-500 hover:bg-slate-100 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            {renderPaletteBody()}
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
          <div className="max-w-md w-full bg-white border border-slate-200 rounded-xl shadow-xl p-6 space-y-5">
            <div>
              <h2 className="text-xl font-bold text-slate-900">Submit this mock test?</h2>
              <p className="text-sm text-slate-600 mt-1">
                Your responses will be graded immediately on the server with negative marking
                applied.
              </p>
            </div>

            <div className="grid grid-cols-3 gap-3 bg-slate-50 border border-slate-200 rounded-lg p-4 text-center text-xs">
              <div>
                <p className="text-slate-500">Answered</p>
                <p className="font-mono text-lg font-bold text-[#059669] tabular-nums mt-0.5">
                  {answeredCount}
                </p>
              </div>
              <div>
                <p className="text-slate-500">Marked</p>
                <p className="font-mono text-lg font-bold text-[#D97706] tabular-nums mt-0.5">
                  {markedIds.size}
                </p>
              </div>
              <div>
                <p className="text-slate-500">Unanswered</p>
                <p className="font-mono text-lg font-bold text-slate-900 tabular-nums mt-0.5">
                  {questions.length - answeredCount}
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setConfirmOpen(false)}
                className="px-4 py-2 text-sm font-medium text-slate-700 hover:text-slate-900 cursor-pointer"
              >
                Continue Test
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => triggerSubmit(answers, elapsedSeconds)}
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
