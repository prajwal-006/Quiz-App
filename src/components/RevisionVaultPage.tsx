import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Bookmark,
  BookOpen,
  CheckCircle2,
  Layers,
  Play,
  Printer,
  RotateCcw,
  StickyNote,
  Trash2,
  XCircle,
} from 'lucide-react';
import {
  loadStudyVault,
  markVaultQuestionMastered,
  removeVaultQuestion,
  updateVaultQuestionNote,
  type SavedVaultQuestion,
} from '../lib/studyVault';

interface RevisionVaultPageProps {
  userId?: string | null;
  onBrowseExams: () => void;
  onOpenFormulaSheet: () => void;
}

const OPTION_LETTERS = ['A', 'B', 'C', 'D'] as const;

export function RevisionVaultPage({
  userId,
  onBrowseExams,
  onOpenFormulaSheet,
}: RevisionVaultPageProps) {
  const [items, setItems] = useState<SavedVaultQuestion[]>(() => loadStudyVault(userId));
  const [tab, setTab] = useState<'mistakes' | 'bookmarks' | 'mastered'>('mistakes');
  const [examFilter, setExamFilter] = useState<string>('all');
  const [topicFilter, setTopicFilter] = useState<string>('all');

  // Interactive Mistake Drill State
  const [drillQueue, setDrillQueue] = useState<SavedVaultQuestion[] | null>(null);
  const [drillIndex, setDrillIndex] = useState(0);
  const [drillPicked, setDrillPicked] = useState<number | null>(null);
  const [drillCorrectCount, setDrillCorrectCount] = useState(0);

  // Spaced-Repetition Flashcard Flip Mode State
  const [flashQueue, setFlashQueue] = useState<SavedVaultQuestion[] | null>(null);
  const [flashIndex, setFlashIndex] = useState(0);
  const [flashFlipped, setFlashFlipped] = useState(false);

  // Inline Note Editing State
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState('');

  useEffect(() => {
    setItems(loadStudyVault(userId));
  }, [userId]);

  useEffect(() => {
    if (!flashQueue) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        e.preventDefault();
        setFlashFlipped((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [flashQueue]);

  const activeMistakes = useMemo(
    () => items.filter((i) => i.isMistake && !i.mastered),
    [items]
  );
  const bookmarkedList = useMemo(() => items.filter((i) => i.isBookmarked), [items]);
  const masteredList = useMemo(() => items.filter((i) => i.mastered), [items]);

  const currentTabList =
    tab === 'mistakes' ? activeMistakes : tab === 'bookmarks' ? bookmarkedList : masteredList;

  const examNames = useMemo(() => {
    const set = new Set<string>();
    currentTabList.forEach((i) => set.add(i.examName));
    return Array.from(set).sort();
  }, [currentTabList]);

  const examFilteredList = useMemo(() => {
    if (examFilter === 'all') return currentTabList;
    return currentTabList.filter((i) => i.examName === examFilter);
  }, [currentTabList, examFilter]);

  const topics = useMemo(() => {
    const set = new Set<string>();
    examFilteredList.forEach((i) => set.add(i.topic));
    return Array.from(set).sort();
  }, [examFilteredList]);

  const filteredList = useMemo(() => {
    if (topicFilter === 'all') return examFilteredList;
    return examFilteredList.filter((i) => i.topic === topicFilter);
  }, [examFilteredList, topicFilter]);

  const startDrill = (queue: SavedVaultQuestion[]) => {
    if (queue.length === 0) return;
    setDrillQueue(queue);
    setDrillIndex(0);
    setDrillPicked(null);
    setDrillCorrectCount(0);
  };

  const handleDrillPick = (optIdx: number) => {
    if (!drillQueue || drillPicked !== null) return;
    const current = drillQueue[drillIndex];
    setDrillPicked(optIdx);
    if (optIdx === current.correctIndex) {
      setDrillCorrectCount((c) => c + 1);
      if (current.isMistake && !current.mastered) {
        setItems(markVaultQuestionMastered(userId, current.id, true));
      }
    }
  };

  const handleNextDrill = () => {
    if (!drillQueue) return;
    if (drillIndex + 1 < drillQueue.length) {
      setDrillIndex((i) => i + 1);
      setDrillPicked(null);
    } else {
      setDrillQueue(null);
    }
  };

  // Interactive Drill Screen
  if (drillQueue && drillQueue[drillIndex]) {
    const q = drillQueue[drillIndex];
    const isAnswered = drillPicked !== null;
    const isRight = drillPicked === q.correctIndex;

    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-10 space-y-6">
        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="text-xs font-mono text-slate-500 tabular-nums">
              Revision Drill · Card {drillIndex + 1} of {drillQueue.length} · Score{' '}
              {drillCorrectCount}/{drillIndex + (isAnswered ? 1 : 0)}
            </p>
            <h1 className="text-xl font-bold text-slate-900 mt-1">
              {q.topic} · {q.examName}
            </h1>
          </div>
          <button
            type="button"
            onClick={() => setDrillQueue(null)}
            className="px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
          >
            Exit Drill
          </button>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-6">
          <h2 className="text-lg font-semibold text-slate-900 leading-relaxed whitespace-pre-line">
            {q.prompt}
          </h2>

          <div className="space-y-3">
            {q.options.map((opt, idx) => {
              let style =
                'border-slate-200 bg-white hover:border-slate-300 text-slate-800';
              if (isAnswered) {
                if (idx === q.correctIndex) {
                  style = 'border-emerald-300 bg-emerald-50 text-[#059669] font-semibold';
                } else if (idx === drillPicked) {
                  style = 'border-red-300 bg-red-50 text-[#DC2626] font-semibold';
                } else {
                  style = 'border-slate-100 bg-slate-50/50 text-slate-500';
                }
              }

              return (
                <button
                  key={idx}
                  type="button"
                  disabled={isAnswered}
                  onClick={() => handleDrillPick(idx)}
                  className={`w-full text-left p-4 rounded-xl border flex items-start gap-3 transition-colors cursor-pointer disabled:cursor-default ${style}`}
                >
                  <span className="font-mono text-xs font-semibold mt-0.5">
                    {OPTION_LETTERS[idx]}.
                  </span>
                  <span className="text-sm leading-relaxed flex-1">{opt}</span>
                </button>
              );
            })}
          </div>

          {isAnswered && (
            <div className="space-y-4 pt-3 border-t border-slate-100">
              <div className="flex items-center gap-2 text-sm font-semibold">
                {isRight ? (
                  <>
                    <CheckCircle2 className="w-4 h-4 text-[#059669]" />
                    <span className="text-[#059669]">
                      Correct — marked as Mastered in your Revision Vault!
                    </span>
                  </>
                ) : (
                  <>
                    <XCircle className="w-4 h-4 text-[#DC2626]" />
                    <span className="text-[#DC2626]">
                      Keep practicing — correct option is {OPTION_LETTERS[q.correctIndex]}.
                    </span>
                  </>
                )}
              </div>

              <div className="p-4 rounded-lg bg-slate-50 border border-slate-100 text-xs text-slate-700 leading-relaxed">
                <strong className="text-slate-900">Explanation:</strong> {q.explanation}
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={handleNextDrill}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg cursor-pointer"
                >
                  {drillIndex + 1 < drillQueue.length ? 'Next Question' : 'Finish Drill'}
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  // Spaced-Repetition Flashcard Flip Mode Screen
  if (flashQueue && flashQueue[flashIndex]) {
    const card = flashQueue[flashIndex];
    const advanceFlash = (markMastered: boolean) => {
      if (markMastered && !card.mastered) {
        setItems(markVaultQuestionMastered(userId, card.id, true));
      }
      if (flashIndex + 1 < flashQueue.length) {
        setFlashIndex((i) => i + 1);
        setFlashFlipped(false);
      } else {
        setFlashQueue(null);
        setFlashFlipped(false);
      }
    };

    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-10 space-y-6">
        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="text-xs font-mono text-slate-500 tabular-nums">
              Flashcard Recall Mode · Card {flashIndex + 1} of {flashQueue.length}
            </p>
            <h1 className="text-xl font-bold text-slate-900 mt-1">
              {card.topic} · {card.examName}
            </h1>
          </div>
          <button
            type="button"
            onClick={() => setFlashQueue(null)}
            className="px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
          >
            Exit Flashcards
          </button>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-6">
          <div className="space-y-4">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#1D4ED8]">
              {flashFlipped ? 'Answer & Concept' : 'Recall Prompt (Press Space or Click Flip)'}
            </p>
            <h2 className="text-lg font-semibold text-slate-900 leading-relaxed whitespace-pre-line">
              {card.prompt}
            </h2>

            {!flashFlipped ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs pt-2">
                {card.options.map((opt, idx) => (
                  <div
                    key={idx}
                    className="px-3.5 py-2.5 rounded-lg border border-slate-200 bg-slate-50 text-slate-700"
                  >
                    <span className="font-mono font-semibold mr-2">{OPTION_LETTERS[idx]}.</span>
                    {opt}
                  </div>
                ))}
              </div>
            ) : (
              <div className="space-y-4 pt-2 border-t border-slate-100">
                <div className="p-4 rounded-xl border border-emerald-200 bg-emerald-50/70 text-sm text-[#059669] font-semibold">
                  Correct Answer: {OPTION_LETTERS[card.correctIndex]}.{' '}
                  {card.options[card.correctIndex]}
                </div>
                <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-700 leading-relaxed">
                  <strong className="text-slate-900">Explanation:</strong> {card.explanation}
                </div>
                {card.note && (
                  <div className="p-3.5 rounded-lg bg-amber-50/70 border border-amber-200 text-xs text-amber-950">
                    <strong className="text-[#B45309]">My Note:</strong> {card.note}
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
            {!flashFlipped ? (
              <button
                type="button"
                onClick={() => setFlashFlipped(true)}
                className="w-full py-3 px-5 text-sm font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg cursor-pointer"
              >
                Flip Card to Reveal Answer
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => advanceFlash(false)}
                  className="flex-1 py-2.5 px-4 text-xs sm:text-sm font-semibold text-[#B45309] bg-amber-50 hover:bg-amber-100 border border-amber-200 rounded-lg cursor-pointer"
                >
                  Review Again Later
                </button>
                <button
                  type="button"
                  onClick={() => advanceFlash(true)}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 px-4 text-xs sm:text-sm font-semibold text-white bg-[#059669] hover:bg-emerald-700 rounded-lg cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  Got It — Mark Mastered
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10 space-y-8">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-slate-900">My Revision Notebook</h1>
          <p className="text-sm text-slate-600 mt-1">
            Wrong answers, bookmarks, and personal study notes organized by Exam &amp; Subject—drill
            via MCQ or Flashcard recall.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 print:hidden">
          <button
            type="button"
            onClick={onOpenFormulaSheet}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-lg cursor-pointer whitespace-nowrap"
          >
            <BookOpen className="w-4 h-4 text-[#1D4ED8]" />
            Formula Sheet
          </button>

          {filteredList.length > 0 && (
            <>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-medium text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-lg cursor-pointer whitespace-nowrap"
              >
                <Printer className="w-4 h-4" />
                Print Sheet
              </button>
              <button
                type="button"
                onClick={() => {
                  setFlashQueue(filteredList);
                  setFlashIndex(0);
                  setFlashFlipped(false);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-semibold text-[#1D4ED8] bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg cursor-pointer whitespace-nowrap"
              >
                <Layers className="w-4 h-4" />
                Flashcards ({filteredList.length})
              </button>
              <button
                type="button"
                onClick={() => startDrill(filteredList)}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                <Play className="w-4 h-4" />
                MCQ Drill ({filteredList.length})
              </button>
            </>
          )}
        </div>
      </div>

      {/* Vault KPI Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-3 bg-white border border-slate-200 rounded-xl divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
        <div className="p-5">
          <p className="text-xs text-slate-500">Mistakes Pending Revision</p>
          <p className="mt-1.5 font-mono text-2xl font-bold text-[#DC2626] tabular-nums">
            {activeMistakes.length}
          </p>
        </div>
        <div className="p-5">
          <p className="text-xs text-slate-500">Saved Bookmarks</p>
          <p className="mt-1.5 font-mono text-2xl font-bold text-[#1D4ED8] tabular-nums">
            {bookmarkedList.length}
          </p>
        </div>
        <div className="p-5">
          <p className="text-xs text-slate-500">Mastered Questions</p>
          <p className="mt-1.5 font-mono text-2xl font-bold text-[#059669] tabular-nums">
            {masteredList.length}
          </p>
        </div>
      </section>

      {/* Tabs + Topic Filter */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg border border-slate-200">
          {(
            [
              { id: 'mistakes', label: `Mistakes (${activeMistakes.length})` },
              { id: 'bookmarks', label: `Bookmarks (${bookmarkedList.length})` },
              { id: 'mastered', label: `Mastered (${masteredList.length})` },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                setTab(t.id);
                setExamFilter('all');
                setTopicFilter('all');
              }}
              className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                tab === t.id ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {examNames.length > 0 && (
            <select
              value={examFilter}
              onChange={(e) => {
                setExamFilter(e.target.value);
                setTopicFilter('all');
              }}
              className="px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
            >
              <option value="all">All Exams ({currentTabList.length})</option>
              {examNames.map((exName) => (
                <option key={exName} value={exName}>
                  {exName}
                </option>
              ))}
            </select>
          )}
          {topics.length > 0 && (
            <select
              value={topicFilter}
              onChange={(e) => setTopicFilter(e.target.value)}
              className="px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
            >
              <option value="all">All Subjects / Topics ({examFilteredList.length})</option>
              {topics.map((topic) => (
                <option key={topic} value={topic}>
                  {topic}
                </option>
              ))}
            </select>
          )}
        </div>
      </div>

      {/* Vault List */}
      {filteredList.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-4">
          <h2 className="text-lg font-bold text-slate-900">
            {tab === 'mistakes'
              ? 'Zero unmastered mistakes right now'
              : tab === 'bookmarks'
              ? 'No bookmarked questions yet'
              : 'No mastered questions logged yet'}
          </h2>
          <p className="text-sm text-slate-600 max-w-md mx-auto">
            Attempt any mock test—wrong answers automatically land here so you can drill and master
            weak concepts before exam day.
          </p>
          <button
            type="button"
            onClick={onBrowseExams}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg cursor-pointer"
          >
            Attempt a Mock Test
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredList.map((item) => (
            <div
              key={item.id}
              className="bg-white border border-slate-200 rounded-xl p-6 space-y-4"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1">
                  <p className="text-xs text-slate-500">
                    <strong className="text-slate-900">{item.topic}</strong> · {item.examName} ·{' '}
                    {item.testTitle}
                  </p>
                  <p className="text-sm sm:text-base font-semibold text-slate-900 leading-relaxed whitespace-pre-line">
                    {item.prompt}
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {item.isBookmarked && (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#1D4ED8]">
                      <Bookmark className="w-3.5 h-3.5 fill-current" />
                      Bookmarked
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      setItems(markVaultQuestionMastered(userId, item.id, !item.mastered))
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md cursor-pointer"
                  >
                    {item.mastered ? (
                      <>
                        <RotateCcw className="w-3 h-3" />
                        Re-open
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="w-3.5 h-3.5 text-[#059669]" />
                        Mark Mastered
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => setItems(removeVaultQuestion(userId, item.id))}
                    className="p-1.5 text-slate-400 hover:text-[#DC2626] rounded cursor-pointer"
                    aria-label="Remove from vault"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                {item.options.map((opt, idx) => (
                  <div
                    key={idx}
                    className={`px-3 py-2 rounded-lg border ${
                      idx === item.correctIndex
                        ? 'border-emerald-200 bg-emerald-50/70 text-[#059669] font-medium'
                        : idx === item.lastSelectedOption
                        ? 'border-red-200 bg-red-50/70 text-[#DC2626]'
                        : 'border-slate-100 bg-slate-50/50 text-slate-600'
                    }`}
                  >
                    <span className="font-mono font-semibold mr-2">{OPTION_LETTERS[idx]}.</span>
                    {opt}
                  </div>
                ))}
              </div>

              <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-100 text-xs text-slate-700 leading-relaxed">
                <strong className="text-slate-900">Explanation:</strong> {item.explanation}
              </div>

              {/* Personal Study Note Display / Inline Editor */}
              {editingNoteId === item.id ? (
                <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 space-y-2.5 print:hidden">
                  <textarea
                    rows={2}
                    value={noteDraft}
                    onChange={(e) => setNoteDraft(e.target.value)}
                    placeholder="Add a personal shortcut, formula, or mistake reminder..."
                    className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#1D4ED8] resize-none"
                  />
                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setEditingNoteId(null)}
                      className="px-3 py-1.5 text-xs font-medium text-slate-600 cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setItems(updateVaultQuestionNote(userId, item.id, noteDraft));
                        setEditingNoteId(null);
                      }}
                      className="px-3.5 py-1.5 text-xs font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg cursor-pointer"
                    >
                      Save Note
                    </button>
                  </div>
                </div>
              ) : item.note ? (
                <div className="p-3.5 rounded-lg bg-amber-50/70 border border-amber-200 text-xs text-amber-950 flex items-start justify-between gap-3">
                  <div>
                    <strong className="text-[#B45309]">My Note:</strong> {item.note}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingNoteId(item.id);
                      setNoteDraft(item.note || '');
                    }}
                    className="text-[11px] font-semibold text-[#1D4ED8] hover:underline shrink-0 cursor-pointer print:hidden"
                  >
                    Edit Note
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setEditingNoteId(item.id);
                    setNoteDraft('');
                  }}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-[#1D4ED8] cursor-pointer print:hidden"
                >
                  <StickyNote className="w-3.5 h-3.5" />
                  Add personal revision note
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
