import { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Clock,
  RotateCcw,
  XCircle,
} from 'lucide-react';
import type { Quiz, QuizQuestion } from '../types/quiz';

interface QuizPlayerProps {
  quiz: Quiz;
  questions: QuizQuestion[];
  loading: boolean;
  onExit: () => void;
  onComplete: (score: number, totalQuestions: number, durationSeconds: number) => Promise<void>;
}

const OPTION_LETTERS = ['A', 'B', 'C', 'D'] as const;

function formatTime(seconds: number): string {
  const safe = Math.max(0, seconds);
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function QuizPlayer({
  quiz,
  questions,
  loading,
  onExit,
  onComplete,
}: QuizPlayerProps) {
  const totalSeconds = Math.max(60, quiz.durationMinutes * 60);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const [checked, setChecked] = useState(false);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [secondsLeft, setSecondsLeft] = useState(totalSeconds);
  const [finished, setFinished] = useState(false);
  const [savingResult, setSavingResult] = useState(false);

  const currentQuestion = questions[currentIndex];

  const finishQuiz = useCallback(
    async (finalAnswers: Record<string, number>, elapsedSec: number) => {
      if (finished) return;
      setFinished(true);
      const score = questions.reduce(
        (acc, q) => acc + (finalAnswers[q.id] === q.correctIndex ? 1 : 0),
        0
      );
      setSavingResult(true);
      try {
        await onComplete(score, questions.length, elapsedSec);
      } finally {
        setSavingResult(false);
      }
    },
    [finished, onComplete, questions]
  );

  // Countdown timer
  useEffect(() => {
    if (loading || finished || questions.length === 0) return;
    const interval = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(interval);
          void finishQuiz(answers, totalSeconds);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(interval);
  }, [loading, finished, questions.length, answers, totalSeconds, finishQuiz]);

  const handleCheckAnswer = useCallback(() => {
    if (selectedOption === null || !currentQuestion || checked) return;
    setAnswers((prev) => ({ ...prev, [currentQuestion.id]: selectedOption }));
    setChecked(true);
  }, [selectedOption, currentQuestion, checked]);

  const handleNext = useCallback(() => {
    if (!currentQuestion) return;
    const updatedAnswers =
      selectedOption !== null ? { ...answers, [currentQuestion.id]: selectedOption } : answers;

    if (currentIndex + 1 >= questions.length) {
      const elapsed = Math.max(1, totalSeconds - secondsLeft);
      void finishQuiz(updatedAnswers, elapsed);
      return;
    }

    setCurrentIndex((prev) => prev + 1);
    setSelectedOption(null);
    setChecked(false);
  }, [
    answers,
    currentIndex,
    currentQuestion,
    finishQuiz,
    questions.length,
    secondsLeft,
    selectedOption,
    totalSeconds,
  ]);

  // Keyboard shortcuts (1-4 to select, Enter to check / advance)
  useEffect(() => {
    if (loading || finished || !currentQuestion) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) {
        return;
      }
      if (!checked && ['1', '2', '3', '4'].includes(event.key)) {
        setSelectedOption(Number(event.key) - 1);
      } else if (event.key === 'Enter') {
        event.preventDefault();
        if (!checked && selectedOption !== null) {
          handleCheckAnswer();
        } else if (checked) {
          handleNext();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [loading, finished, currentQuestion, checked, selectedOption, handleCheckAnswer, handleNext]);

  const handleRetake = () => {
    setCurrentIndex(0);
    setSelectedOption(null);
    setChecked(false);
    setAnswers({});
    setSecondsLeft(totalSeconds);
    setFinished(false);
  };

  if (loading) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-12">
        <div className="bg-white border border-slate-200 rounded-xl p-8 space-y-5 animate-pulse">
          <div className="h-4 w-40 bg-slate-100 rounded" />
          <div className="h-7 w-5/6 bg-slate-100 rounded" />
          <div className="space-y-3 pt-4">
            {[1, 2, 3, 4].map((n) => (
              <div key={n} className="h-14 w-full bg-slate-100 rounded-lg" />
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (questions.length === 0) {
    return (
      <div className="max-w-2xl mx-auto px-4 sm:px-6 py-14">
        <div className="bg-white border border-slate-200 rounded-xl p-8 text-center space-y-4">
          <h2 className="text-xl font-bold text-slate-900">No questions available yet</h2>
          <p className="text-sm text-slate-600">
            This quiz does not have any published questions yet. Check back soon or add questions
            from the Admin studio.
          </p>
          <button
            type="button"
            onClick={onExit}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to Quizzes
          </button>
        </div>
      </div>
    );
  }

  if (finished) {
    const score = questions.reduce(
      (acc, q) => acc + (answers[q.id] === q.correctIndex ? 1 : 0),
      0
    );
    const accuracy = Math.round((score / questions.length) * 100);
    const elapsedSeconds = Math.max(1, totalSeconds - secondsLeft);

    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-10 space-y-8">
        <div className="bg-white border border-slate-200 rounded-xl p-7 sm:p-9 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-6">
            <div>
              <p className="text-xs text-slate-500">
                {quiz.category} · Completed Assessment
              </p>
              <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 mt-1">{quiz.title}</h1>
            </div>
            <div className="text-right">
              <p className="text-xs text-slate-500">Final Score</p>
              <p className="font-mono text-3xl font-bold text-slate-900 tabular-nums mt-0.5">
                {score} / {questions.length}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-4 border-b border-slate-200 pb-6">
            <div>
              <p className="text-xs text-slate-500">Accuracy</p>
              <p className="font-mono text-xl font-semibold text-slate-900 tabular-nums mt-1">
                {accuracy}%
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Time Taken</p>
              <p className="font-mono text-xl font-semibold text-slate-900 tabular-nums mt-1">
                {formatTime(elapsedSeconds)}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Record Status</p>
              <p className="text-sm font-medium text-[#059669] mt-1.5">
                {savingResult ? 'Saving to History...' : 'Saved to History'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={handleRetake}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg transition-colors cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              Retake Quiz
            </button>
            <button
              type="button"
              onClick={onExit}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              Back to Quiz Catalog
            </button>
          </div>
        </div>

        {/* Question-by-question answer review */}
        <section className="space-y-4">
          <h2 className="text-xl font-bold text-slate-900">Answer Review</h2>
          <div className="space-y-4">
            {questions.map((q, idx) => {
              const userChoice = answers[q.id];
              const isCorrect = userChoice === q.correctIndex;
              return (
                <div key={q.id} className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
                  <div className="flex items-start justify-between gap-4">
                    <p className="text-sm font-semibold text-slate-900 leading-relaxed">
                      <span className="font-mono text-slate-400 mr-2 tabular-nums">
                        {String(idx + 1).padStart(2, '0')}.
                      </span>
                      {q.prompt}
                    </p>
                    <span
                      className={`inline-flex items-center gap-1 text-xs font-semibold shrink-0 ${
                        isCorrect ? 'text-[#059669]' : 'text-[#DC2626]'
                      }`}
                    >
                      {isCorrect ? (
                        <>
                          <CheckCircle2 className="w-4 h-4" />
                          Correct
                        </>
                      ) : (
                        <>
                          <XCircle className="w-4 h-4" />
                          Incorrect
                        </>
                      )}
                    </span>
                  </div>

                  <div className="text-xs text-slate-600 space-y-1">
                    {!isCorrect && (
                      <p>
                        Your answer:{' '}
                        <span className="font-medium text-[#DC2626]">
                          {userChoice !== undefined
                            ? `${OPTION_LETTERS[userChoice]}. ${q.options[userChoice]}`
                            : 'Not answered'}
                        </span>
                      </p>
                    )}
                    <p>
                      Correct answer:{' '}
                      <span className="font-medium text-[#059669]">
                        {OPTION_LETTERS[q.correctIndex]}. {q.options[q.correctIndex]}
                      </span>
                    </p>
                  </div>

                  <p className="text-xs text-slate-600 bg-slate-50 border border-slate-100 rounded-lg p-3 leading-relaxed">
                    {q.explanation}
                  </p>
                </div>
              );
            })}
          </div>
        </section>
      </div>
    );
  }

  const progressPct = ((currentIndex + (checked ? 1 : 0)) / questions.length) * 100;
  const isCurrentCorrect = checked && selectedOption === currentQuestion.correctIndex;

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      {/* Top Quiz Control Bar */}
      <div className="flex items-center justify-between gap-4">
        <button
          type="button"
          onClick={onExit}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900 transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          Exit Quiz
        </button>

        <div className="flex items-center gap-4 text-xs sm:text-sm">
          <span className="font-mono text-slate-600 tabular-nums">
            Question {currentIndex + 1} / {questions.length}
          </span>
          <span
            className={`inline-flex items-center gap-1.5 font-mono font-medium tabular-nums ${
              secondsLeft <= 60 ? 'text-[#DC2626]' : 'text-slate-800'
            }`}
          >
            <Clock className="w-4 h-4" />
            {formatTime(secondsLeft)}
          </span>
        </div>
      </div>

      {/* Progress Track */}
      <div className="h-1.5 w-full bg-slate-200 rounded-full overflow-hidden">
        <div
          className="h-full bg-[#1D4ED8] transition-transform duration-300 origin-left"
          style={{ transform: `scaleX(${Math.max(0.04, progressPct / 100)})` }}
        />
      </div>

      {/* Question Card */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-6">
        <div>
          <p className="text-xs text-slate-500">
            {quiz.title} · {currentQuestion.difficulty}
          </p>
          <h1 className="mt-2.5 text-xl sm:text-2xl font-bold text-slate-900 leading-snug">
            {currentQuestion.prompt}
          </h1>
        </div>

        {/* Options */}
        <div className="space-y-3" role="radiogroup" aria-label="Answer options">
          {currentQuestion.options.map((optionText, idx) => {
            const isSelected = selectedOption === idx;
            const isCorrectOpt = idx === currentQuestion.correctIndex;

            let optionClasses =
              'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/60 text-slate-800';
            if (checked) {
              if (isCorrectOpt) {
                optionClasses = 'border-[#059669] bg-emerald-50/60 text-slate-900';
              } else if (isSelected && !isCorrectOpt) {
                optionClasses = 'border-[#DC2626] bg-red-50/60 text-slate-900';
              } else {
                optionClasses = 'border-slate-200 bg-white text-slate-400';
              }
            } else if (isSelected) {
              optionClasses = 'border-[#1D4ED8] bg-blue-50/50 text-slate-900 ring-1 ring-[#1D4ED8]';
            }

            return (
              <button
                key={idx}
                type="button"
                role="radio"
                aria-checked={isSelected}
                disabled={checked}
                onClick={() => setSelectedOption(idx)}
                className={`w-full text-left p-4 rounded-xl border transition-colors flex items-start gap-3.5 cursor-pointer disabled:cursor-default ${optionClasses}`}
              >
                <span
                  className={`font-mono text-xs font-semibold w-6 h-6 rounded-md flex items-center justify-center shrink-0 mt-0.5 border ${
                    checked && isCorrectOpt
                      ? 'bg-[#059669] border-[#059669] text-white'
                      : checked && isSelected && !isCorrectOpt
                      ? 'bg-[#DC2626] border-[#DC2626] text-white'
                      : isSelected
                      ? 'bg-[#1D4ED8] border-[#1D4ED8] text-white'
                      : 'bg-slate-50 border-slate-200 text-slate-600'
                  }`}
                >
                  {OPTION_LETTERS[idx]}
                </span>
                <span className="text-sm sm:text-base leading-relaxed flex-1">{optionText}</span>
                {checked && isCorrectOpt && (
                  <CheckCircle2 className="w-5 h-5 text-[#059669] shrink-0 mt-0.5" />
                )}
                {checked && isSelected && !isCorrectOpt && (
                  <XCircle className="w-5 h-5 text-[#DC2626] shrink-0 mt-0.5" />
                )}
              </button>
            );
          })}
        </div>

        {/* Immediate Explanation Feedback */}
        {checked && (
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
            <p
              className={`text-sm font-semibold inline-flex items-center gap-1.5 ${
                isCurrentCorrect ? 'text-[#059669]' : 'text-[#DC2626]'
              }`}
            >
              {isCurrentCorrect ? (
                <>
                  <CheckCircle2 className="w-4 h-4" />
                  Correct Answer
                </>
              ) : (
                <>
                  <XCircle className="w-4 h-4" />
                  Not quite — Correct answer is {OPTION_LETTERS[currentQuestion.correctIndex]}
                </>
              )}
            </p>
            <p className="text-sm text-slate-600 leading-relaxed">{currentQuestion.explanation}</p>
          </div>
        )}

        {/* Footer Actions */}
        <div className="pt-2 flex items-center justify-between gap-4">
          <p className="text-xs text-slate-400 hidden sm:block">
            Tip: Press 1–4 to choose, Enter to confirm
          </p>

          {!checked ? (
            <button
              type="button"
              disabled={selectedOption === null}
              onClick={handleCheckAnswer}
              className="ml-auto px-5 py-2.5 text-sm font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:bg-slate-300 disabled:cursor-not-allowed rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              Check Answer
            </button>
          ) : (
            <button
              type="button"
              onClick={handleNext}
              className="ml-auto inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              {currentIndex + 1 >= questions.length ? 'Finish & View Score' : 'Next Question'}
              <ArrowRight className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
