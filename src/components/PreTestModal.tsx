import { useState } from 'react';
import { BookOpen, Check, Clock, Play, Timer, X } from 'lucide-react';
import { motion } from 'motion/react';
import type { ExamMode, MockTest } from '../types/platform';

interface PreTestModalProps {
  test: MockTest | null;
  examName: string;
  onClose: () => void;
  onBegin: (test: MockTest, mode: ExamMode) => void;
}

export function PreTestModal({ test, examName, onClose, onBegin }: PreTestModalProps) {
  const [selectedMode, setSelectedMode] = useState<ExamMode>('timed');

  if (!test) return null;

  const totalMarks = Number((test.questionCount * test.positiveMarks).toFixed(2));

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/50 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pretest-modal-title"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.97 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
        className="w-full max-w-xl bg-white border border-slate-200 rounded-xl shadow-xl overflow-hidden"
      >
        <div className="px-6 py-5 border-b border-slate-200 flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-[#1D4ED8]">{examName}</p>
            <h2 id="pretest-modal-title" className="text-xl font-bold text-slate-900 mt-0.5">
              {test.title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close test setup"
            className="p-2 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-6">
          {/* Test Rules Summary */}
          <div className="grid grid-cols-4 gap-3 bg-slate-50 border border-slate-200 rounded-lg p-4 text-xs">
            <div>
              <p className="text-slate-500">Questions</p>
              <p className="font-mono font-semibold text-slate-900 tabular-nums mt-0.5">
                {test.questionCount}
              </p>
            </div>
            <div>
              <p className="text-slate-500">Max Marks</p>
              <p className="font-mono font-semibold text-slate-900 tabular-nums mt-0.5">
                {totalMarks}
              </p>
            </div>
            <div>
              <p className="text-slate-500">Duration</p>
              <p className="font-mono font-semibold text-slate-900 tabular-nums mt-0.5">
                {test.durationMinutes} min
              </p>
            </div>
            <div>
              <p className="text-slate-500">Marking</p>
              <p className="font-mono font-semibold text-slate-900 tabular-nums mt-0.5">
                +{test.positiveMarks} / -{test.negativeMarks}
              </p>
            </div>
          </div>

          {/* Mode Selector */}
          <div className="space-y-3">
            <p className="text-xs font-semibold text-slate-700">Choose Your Test Mode</p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <button
                type="button"
                onClick={() => setSelectedMode('timed')}
                className={`text-left p-4 rounded-xl border transition-all cursor-pointer ${
                  selectedMode === 'timed'
                    ? 'border-[#1D4ED8] bg-blue-50/40 ring-1 ring-[#1D4ED8]'
                    : 'border-slate-200 hover:border-slate-300 bg-white'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-2 text-sm font-bold text-slate-900">
                    <Timer className="w-4 h-4 text-[#1D4ED8]" />
                    Timed Exam Mode
                  </span>
                  {selectedMode === 'timed' && <Check className="w-4 h-4 text-[#1D4ED8]" />}
                </div>
                <p className="mt-2 text-xs text-slate-600 leading-relaxed">
                  Runs a strict <span className="font-mono">{test.durationMinutes}:00</span>{' '}
                  countdown and auto-submits when the clock reaches zero. Best for real exam pacing.
                </p>
              </button>

              <button
                type="button"
                onClick={() => setSelectedMode('practice')}
                className={`text-left p-4 rounded-xl border transition-all cursor-pointer ${
                  selectedMode === 'practice'
                    ? 'border-[#1D4ED8] bg-blue-50/40 ring-1 ring-[#1D4ED8]'
                    : 'border-slate-200 hover:border-slate-300 bg-white'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-2 text-sm font-bold text-slate-900">
                    <BookOpen className="w-4 h-4 text-[#059669]" />
                    Practice Mode
                  </span>
                  {selectedMode === 'practice' && <Check className="w-4 h-4 text-[#1D4ED8]" />}
                </div>
                <p className="mt-2 text-xs text-slate-600 leading-relaxed">
                  No countdown limit. Tracks elapsed time cleanly so you can think deeply and learn
                  without clock pressure.
                </p>
              </button>
            </div>
          </div>

          <p className="text-xs text-slate-500 flex items-center gap-2">
            <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            Keyboard shortcuts: Press 1–4 to choose, S to Save & Next, M to Mark for Review, F for
            Focus Mode.
          </p>
        </div>

        <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-slate-700 hover:text-slate-900 rounded-lg cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => onBegin(test, selectedMode)}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
          >
            <Play className="w-4 h-4" />
            Begin Test
          </button>
        </div>
      </motion.div>
    </div>
  );
}
