import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Bookmark,
  BookOpen,
  CheckCircle2,
  Cloud,
  HelpCircle,
  Layers,
  Loader2,
  Play,
  Printer,
  RotateCcw,
  Sparkles,
  StickyNote,
  Target,
  Trash2,
  XCircle,
} from 'lucide-react';
import {
  deleteErrorNotebookEntry,
  fetchMistakeTwins,
  setErrorNotebookMastered,
  subscribeToErrorNotebook,
} from '../lib/errorNotebookService';
import {
  loadStudyVault,
  markVaultQuestionMastered,
  removeVaultQuestion,
  updateVaultQuestionNote,
  type SavedVaultQuestion,
} from '../lib/studyVault';
import type {
  DoubtDrawerQuestionContext,
  ErrorNotebookEntry,
  MistakeTwinQuestion,
  TestQuestion,
  UserProfile,
} from '../types/platform';

const UpscDoubtSolverDrawer = lazy(() => import('./analytics/UpscDoubtSolverDrawer'));

interface RevisionVaultPageProps {
  userId?: string | null;
  profile?: UserProfile | null;
  isUnlimited?: boolean;
  onSignIn?: () => void;
  onUpgradePass?: () => void;
  onBrowseExams: () => void;
  onOpenFormulaSheet: () => void;
  onReattemptErrorNotebook?: (questions: TestQuestion[]) => void;
}

interface UnifiedNotebookItem {
  id: string;
  source: 'cloud' | 'local';
  examName: string;
  topic: string;
  testTitle: string;
  prompt: string;
  statements?: string[];
  options: string[];
  correctIndex: number;
  explanation: string;
  shortcutTip?: string;
  lastSelectedOption?: number | null;
  confidenceTag?: string;
  isMistake: boolean;
  isBookmarked: boolean;
  mastered: boolean;
  note?: string;
  doubtNotes?: string;
}

const OPTION_LETTERS = ['A', 'B', 'C', 'D'] as const;

export function RevisionVaultPage({
  userId,
  profile,
  isUnlimited = false,
  onSignIn,
  onUpgradePass,
  onBrowseExams,
  onOpenFormulaSheet,
  onReattemptErrorNotebook,
}: RevisionVaultPageProps) {
  const [localItems, setLocalItems] = useState<SavedVaultQuestion[]>(() => loadStudyVault(userId));
  const [cloudItems, setCloudItems] = useState<ErrorNotebookEntry[]>([]);
  const [tab, setTab] = useState<'mistakes' | 'bookmarks' | 'mastered'>('mistakes');
  const [examFilter, setExamFilter] = useState<string>('all');
  const [topicFilter, setTopicFilter] = useState<string>('all');

  // Inline AI Mistake-Twin State
  const [twinsByItemId, setTwinsByItemId] = useState<Record<string, MistakeTwinQuestion[]>>({});
  const [loadingTwinId, setLoadingTwinId] = useState<string | null>(null);
  const [twinErrorById, setTwinErrorById] = useState<Record<string, string>>({});
  const [twinPicks, setTwinPicks] = useState<Record<string, number>>({});
  const [activeDoubtContext, setActiveDoubtContext] =
    useState<DoubtDrawerQuestionContext | null>(null);

  // Interactive Mistake Drill State (fallback if no external launcher)
  const [drillQueue, setDrillQueue] = useState<UnifiedNotebookItem[] | null>(null);
  const [drillIndex, setDrillIndex] = useState(0);
  const [drillPicked, setDrillPicked] = useState<number | null>(null);
  const [drillCorrectCount, setDrillCorrectCount] = useState(0);

  // Spaced-Repetition Flashcard Flip Mode State
  const [flashQueue, setFlashQueue] = useState<UnifiedNotebookItem[] | null>(null);
  const [flashIndex, setFlashIndex] = useState(0);
  const [flashFlipped, setFlashFlipped] = useState(false);

  // Inline Note Editing State (local vault notes)
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState('');

  useEffect(() => {
    setLocalItems(loadStudyVault(userId));
  }, [userId]);

  useEffect(() => {
    if (!userId) {
      setCloudItems([]);
      return;
    }
    return subscribeToErrorNotebook(
      userId,
      (entries) => setCloudItems(entries),
      () => setCloudItems([])
    );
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

  // Merge Firestore Error Notebook + local Study Vault seamlessly (deduped by prompt/id)
  const items: UnifiedNotebookItem[] = useMemo(() => {
    const map = new Map<string, UnifiedNotebookItem>();

    cloudItems.forEach((c) => {
      map.set(c.id, {
        id: c.id,
        source: 'cloud',
        examName: c.examTag || 'UPSC',
        topic: c.topic || 'General Studies',
        testTitle: c.testTitle || 'UPSC Mock Test',
        prompt: c.prompt,
        statements: c.statements,
        options: c.options,
        correctIndex: c.correctIndex,
        explanation: c.explanation,
        shortcutTip: c.shortcutTip,
        confidenceTag: c.confidenceTag,
        isMistake: true,
        isBookmarked: false,
        mastered: Boolean(c.mastered),
        doubtNotes: c.doubtNotes,
      });
    });

    localItems.forEach((l) => {
      const existing = map.get(l.id);
      if (existing) {
        existing.isBookmarked = existing.isBookmarked || l.isBookmarked;
        existing.note = l.note || existing.note;
        existing.lastSelectedOption = l.lastSelectedOption;
      } else {
        map.set(l.id, {
          id: l.id,
          source: 'local',
          examName: l.examName || 'UPSC',
          topic: l.topic || 'General Studies',
          testTitle: l.testTitle || 'UPSC Mock Test',
          prompt: l.prompt,
          options: l.options,
          correctIndex: l.correctIndex,
          explanation: l.explanation,
          lastSelectedOption: l.lastSelectedOption,
          isMistake: l.isMistake,
          isBookmarked: l.isBookmarked,
          mastered: l.mastered,
          note: l.note,
        });
      }
    });

    return Array.from(map.values());
  }, [cloudItems, localItems]);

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

  const handleToggleMastered = (item: UnifiedNotebookItem) => {
    const nextMastered = !item.mastered;
    if (item.source === 'cloud' && userId) {
      void setErrorNotebookMastered(userId, item.id, nextMastered);
    }
    setLocalItems(markVaultQuestionMastered(userId, item.id, nextMastered));
  };

  const handleRemoveItem = (item: UnifiedNotebookItem) => {
    if (item.source === 'cloud' && userId) {
      void deleteErrorNotebookEntry(userId, item.id);
    }
    setLocalItems(removeVaultQuestion(userId, item.id));
  };

  const handleGenerateTwins = async (item: UnifiedNotebookItem) => {
    setLoadingTwinId(item.id);
    setTwinErrorById((prev) => ({ ...prev, [item.id]: '' }));
    try {
      const twins = await fetchMistakeTwins({
        prompt: item.prompt,
        topic: item.topic,
        explanation: item.explanation,
        examTag: item.examName,
        statements: item.statements,
      });
      setTwinsByItemId((prev) => ({ ...prev, [item.id]: twins }));
    } catch (err) {
      setTwinErrorById((prev) => ({
        ...prev,
        [item.id]: err instanceof Error ? err.message : 'Unable to generate twin questions.',
      }));
    } finally {
      setLoadingTwinId(null);
    }
  };

  const handleReattemptMistakes = (queue: UnifiedNotebookItem[]) => {
    if (queue.length === 0) return;
    if (onReattemptErrorNotebook) {
      const converted: TestQuestion[] = queue.slice(0, 25).map((item, idx) => ({
        id: item.id,
        testId: 'error_notebook_reattempt',
        examId: 'exam_upsc',
        subjectId: '',
        topic: item.topic,
        prompt: item.prompt,
        statements: item.statements,
        options: [
          item.options[0] ?? '',
          item.options[1] ?? '',
          item.options[2] ?? '',
          item.options[3] ?? '',
        ],
        correctIndex: item.correctIndex,
        explanation: item.explanation,
        shortcutTip: item.shortcutTip,
        orderIndex: idx,
        isFreeSample: true,
        isPublished: true,
      }));
      onReattemptErrorNotebook(converted);
      return;
    }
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
        handleToggleMastered(current);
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
            <p className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
              Error Notebook Drill · Card {drillIndex + 1} of {drillQueue.length} · Score{' '}
              {drillCorrectCount}/{drillIndex + (isAnswered ? 1 : 0)}
            </p>
            <h1 className="text-xl font-bold text-[#0F172A] dark:text-white mt-1">
              {q.topic} · {q.examName}
            </h1>
          </div>
          <button
            type="button"
            onClick={() => setDrillQueue(null)}
            className="px-3.5 py-2 text-xs font-bold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-700 cursor-pointer"
          >
            Exit Drill
          </button>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 sm:p-8 space-y-6">
          <h2 className="text-lg font-semibold text-[#0F172A] dark:text-white leading-relaxed whitespace-pre-line">
            {q.prompt}
          </h2>

          <div className="space-y-3">
            {q.options.map((opt, idx) => {
              let style =
                'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/60 hover:border-[#EAB308] text-slate-800 dark:text-slate-100';
              if (isAnswered) {
                if (idx === q.correctIndex) {
                  style =
                    'border-emerald-400 bg-emerald-50 dark:bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 font-semibold';
                } else if (idx === drillPicked) {
                  style =
                    'border-red-400 bg-red-50 dark:bg-red-500/15 text-red-700 dark:text-red-300 font-semibold';
                } else {
                  style =
                    'border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40 text-slate-500';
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
                  <span className="font-mono text-xs font-bold mt-0.5">
                    {OPTION_LETTERS[idx]}.
                  </span>
                  <span className="text-sm leading-relaxed flex-1">{opt}</span>
                </button>
              );
            })}
          </div>

          {isAnswered && (
            <div className="space-y-4 pt-3 border-t border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2 text-sm font-semibold">
                {isRight ? (
                  <>
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                    <span className="text-emerald-700 dark:text-emerald-300">
                      Correct — marked as Mastered in your Error Notebook!
                    </span>
                  </>
                ) : (
                  <>
                    <XCircle className="w-4 h-4 text-red-600 dark:text-red-400" />
                    <span className="text-red-700 dark:text-red-300">
                      Keep practicing — correct option is {OPTION_LETTERS[q.correctIndex]}.
                    </span>
                  </>
                )}
              </div>

              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                <strong className="text-[#0F172A] dark:text-white">Explanation:</strong>{' '}
                {q.explanation}
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={handleNextDrill}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-extrabold text-[#0F172A] bg-[#FACC15] hover:bg-[#EAB308] rounded-xl cursor-pointer"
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
        handleToggleMastered(card);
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
            <p className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
              Flashcard Recall Mode · Card {flashIndex + 1} of {flashQueue.length}
            </p>
            <h1 className="text-xl font-bold text-[#0F172A] dark:text-white mt-1">
              {card.topic} · {card.examName}
            </h1>
          </div>
          <button
            type="button"
            onClick={() => setFlashQueue(null)}
            className="px-3.5 py-2 text-xs font-bold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-700 cursor-pointer"
          >
            Exit Flashcards
          </button>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 sm:p-8 space-y-6">
          <div className="space-y-4">
            <p className="text-xs font-bold uppercase tracking-wider text-amber-700 dark:text-[#FACC15]">
              {flashFlipped ? 'Answer & Concept' : 'Recall Prompt (Press Space or Click Flip)'}
            </p>
            <h2 className="text-lg font-semibold text-[#0F172A] dark:text-white leading-relaxed whitespace-pre-line">
              {card.prompt}
            </h2>

            {!flashFlipped ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs pt-2">
                {card.options.map((opt, idx) => (
                  <div
                    key={idx}
                    className="px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 text-slate-700 dark:text-slate-200"
                  >
                    <span className="font-mono font-bold mr-2">{OPTION_LETTERS[idx]}.</span>
                    {opt}
                  </div>
                ))}
              </div>
            ) : (
              <div className="space-y-4 pt-2 border-t border-slate-100 dark:border-slate-800">
                <div className="p-4 rounded-xl border border-emerald-300 dark:border-emerald-500/40 bg-emerald-50 dark:bg-emerald-500/15 text-sm text-emerald-800 dark:text-emerald-300 font-semibold">
                  Correct Answer: {OPTION_LETTERS[card.correctIndex]}.{' '}
                  {card.options[card.correctIndex]}
                </div>
                <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                  <strong className="text-[#0F172A] dark:text-white">Explanation:</strong>{' '}
                  {card.explanation}
                </div>
                {card.note && (
                  <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/30 text-xs text-amber-950 dark:text-amber-200">
                    <strong>My Note:</strong> {card.note}
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
            {!flashFlipped ? (
              <button
                type="button"
                onClick={() => setFlashFlipped(true)}
                className="w-full py-3 px-5 text-sm font-extrabold text-[#0F172A] bg-[#FACC15] hover:bg-[#EAB308] rounded-xl cursor-pointer"
              >
                Flip Card to Reveal Answer
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => advanceFlash(false)}
                  className="flex-1 py-2.5 px-4 text-xs sm:text-sm font-bold text-amber-800 dark:text-amber-200 bg-amber-50 dark:bg-amber-500/15 hover:bg-amber-100 border border-amber-200 dark:border-amber-500/30 rounded-xl cursor-pointer"
                >
                  Review Again Later
                </button>
                <button
                  type="button"
                  onClick={() => advanceFlash(true)}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 px-4 text-xs sm:text-sm font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl cursor-pointer"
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
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-[#0F172A] dark:bg-[#FACC15] text-[#FACC15] dark:text-[#0F172A] text-[11px] font-black uppercase tracking-wider mb-2">
            <Cloud className="w-3.5 h-3.5" />
            Auto-Synced UPSC Error Notebook
          </div>
          <h1 className="text-3xl font-extrabold text-[#0F172A] dark:text-white tracking-tight">
            My Error &amp; Revision Notebook
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Wrong answers and Guess-tagged traps automatically land here—filter by exam/subject,
            re-attempt in 1 click, or spawn AI Mistake-Twin drills.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 print:hidden">
          <button
            type="button"
            onClick={onOpenFormulaSheet}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-bold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl cursor-pointer whitespace-nowrap"
          >
            <BookOpen className="w-4 h-4 text-[#EAB308]" />
            Formula Sheet
          </button>

          {filteredList.length > 0 && (
            <>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl cursor-pointer whitespace-nowrap"
              >
                <Printer className="w-4 h-4" />
                Print
              </button>
              <button
                type="button"
                onClick={() => {
                  setFlashQueue(filteredList);
                  setFlashIndex(0);
                  setFlashFlipped(false);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-bold text-[#0F172A] dark:text-white bg-amber-50 dark:bg-slate-800 hover:bg-amber-100 dark:hover:bg-slate-700 border border-amber-200 dark:border-slate-700 rounded-xl cursor-pointer whitespace-nowrap"
              >
                <Layers className="w-4 h-4 text-[#EAB308]" />
                Flashcards ({filteredList.length})
              </button>
              <button
                type="button"
                onClick={() => handleReattemptMistakes(filteredList)}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-extrabold text-[#0F172A] bg-[#FACC15] hover:bg-[#EAB308] rounded-xl transition-colors whitespace-nowrap cursor-pointer shadow-sm"
              >
                <Target className="w-4 h-4" />
                Re-Attempt My Mistakes ({filteredList.length})
              </button>
            </>
          )}
        </div>
      </div>

      {/* Vault KPI Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl divide-y sm:divide-y-0 sm:divide-x divide-slate-200 dark:divide-slate-800">
        <div className="p-5">
          <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
            Mistakes &amp; Guesses Pending
          </p>
          <p className="mt-1.5 font-mono text-2xl font-black text-red-600 dark:text-red-400 tabular-nums">
            {activeMistakes.length}
          </p>
        </div>
        <div className="p-5">
          <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
            Saved Bookmarks
          </p>
          <p className="mt-1.5 font-mono text-2xl font-black text-[#0F172A] dark:text-[#FACC15] tabular-nums">
            {bookmarkedList.length}
          </p>
        </div>
        <div className="p-5">
          <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
            Mastered Concepts
          </p>
          <p className="mt-1.5 font-mono text-2xl font-black text-emerald-600 dark:text-emerald-400 tabular-nums">
            {masteredList.length}
          </p>
        </div>
      </section>

      {/* Tabs + Exam/Subject Filters */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="inline-flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800">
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
              className={`px-3.5 py-1.5 text-xs font-bold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                tab === t.id
                  ? 'bg-[#0F172A] dark:bg-[#FACC15] text-[#FACC15] dark:text-[#0F172A] shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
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
              className="px-3 py-2 text-xs font-semibold bg-white dark:bg-slate-900 text-[#0F172A] dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl"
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
              className="px-3 py-2 text-xs font-semibold bg-white dark:bg-slate-900 text-[#0F172A] dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl"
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
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-10 text-center space-y-4">
          <h2 className="text-lg font-bold text-[#0F172A] dark:text-white">
            {tab === 'mistakes'
              ? 'Zero unmastered mistakes right now'
              : tab === 'bookmarks'
              ? 'No bookmarked questions yet'
              : 'No mastered questions logged yet'}
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto">
            Attempt any UPSC mock test—wrong answers and Guess-tagged questions automatically sync
            here so you can re-attempt them before exam day.
          </p>
          <button
            type="button"
            onClick={onBrowseExams}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-extrabold text-[#0F172A] bg-[#FACC15] hover:bg-[#EAB308] rounded-xl cursor-pointer"
          >
            <Play className="w-4 h-4" />
            Attempt a UPSC Paper
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredList.map((item) => {
            const twins = twinsByItemId[item.id];
            const twinLoading = loadingTwinId === item.id;
            const twinErr = twinErrorById[item.id];

            return (
              <div
                key={item.id}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="px-2 py-0.5 rounded-md bg-amber-100 dark:bg-amber-500/20 text-amber-900 dark:text-[#FACC15] font-bold">
                        {item.examName}
                      </span>
                      <span className="font-bold text-[#0F172A] dark:text-slate-100">
                        {item.topic}
                      </span>
                      <span className="text-slate-400">· {item.testTitle}</span>
                      {item.confidenceTag === 'guess' && (
                        <span className="px-2 py-0.5 rounded-md bg-red-100 dark:bg-red-500/20 text-red-700 dark:text-red-300 font-bold">
                          Tagged: Guess
                        </span>
                      )}
                    </div>
                    <p className="text-sm sm:text-base font-semibold text-[#0F172A] dark:text-white leading-relaxed whitespace-pre-line">
                      {item.prompt}
                    </p>
                    {item.statements && item.statements.length > 0 && (
                      <ol className="list-decimal list-inside space-y-1 text-xs text-slate-700 dark:text-slate-300 pt-1">
                        {item.statements.map((st, sIdx) => (
                          <li key={sIdx}>{st}</li>
                        ))}
                      </ol>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0 print:hidden">
                    {item.isBookmarked && (
                      <span className="inline-flex items-center gap-1 text-xs font-bold text-amber-700 dark:text-[#FACC15]">
                        <Bookmark className="w-3.5 h-3.5 fill-current" />
                        Saved
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        const opts = item.options.slice(0, 4);
                        while (opts.length < 4) opts.push('N/A');
                        setActiveDoubtContext({
                          questionId: item.id,
                          examTag: item.examName || 'UPSC',
                          testTitle: item.testTitle || 'UPSC Mock Test',
                          subjectTag: item.topic || 'General Studies',
                          questionStem: item.prompt,
                          statements: item.statements,
                          options: opts as [string, string, string, string],
                          correctIndex: item.correctIndex,
                          userSelectedOption: item.lastSelectedOption ?? null,
                          confidenceTag:
                            item.confidenceTag === 'sure' ||
                            item.confidenceTag === 'fifty_fifty' ||
                            item.confidenceTag === 'guess'
                              ? item.confidenceTag
                              : 'untagged',
                          explanation: item.explanation,
                          shortcutTip: item.shortcutTip,
                        });
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-extrabold text-[#FACC15] bg-[#0F172A] hover:bg-slate-800 dark:bg-slate-800 dark:hover:bg-slate-700 border border-slate-700 rounded-lg cursor-pointer"
                    >
                      <HelpCircle className="w-3.5 h-3.5" />
                      Ask Doubt
                    </button>
                    <button
                      type="button"
                      disabled={twinLoading}
                      onClick={() => void handleGenerateTwins(item)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-extrabold text-[#0F172A] bg-[#FACC15] hover:bg-[#EAB308] disabled:opacity-60 rounded-lg cursor-pointer"
                    >
                      {twinLoading ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Sparkles className="w-3.5 h-3.5" />
                      )}
                      Generate 3 Twin Questions
                    </button>
                    <button
                      type="button"
                      onClick={() => handleToggleMastered(item)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg cursor-pointer"
                    >
                      {item.mastered ? (
                        <>
                          <RotateCcw className="w-3 h-3" />
                          Re-open
                        </>
                      ) : (
                        <>
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                          Mastered
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRemoveItem(item)}
                      className="p-1.5 text-slate-400 hover:text-red-600 rounded cursor-pointer"
                      aria-label="Remove from notebook"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                  {item.options.map((opt, idx) => (
                    <div
                      key={idx}
                      className={`px-3 py-2 rounded-xl border ${
                        idx === item.correctIndex
                          ? 'border-emerald-300 dark:border-emerald-500/40 bg-emerald-50 dark:bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 font-semibold'
                          : idx === item.lastSelectedOption
                          ? 'border-red-300 dark:border-red-500/40 bg-red-50 dark:bg-red-500/15 text-red-700 dark:text-red-300'
                          : 'border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      <span className="font-mono font-bold mr-2">{OPTION_LETTERS[idx]}.</span>
                      {opt}
                    </div>
                  ))}
                </div>

                <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800 text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                  <strong className="text-[#0F172A] dark:text-white">Explanation:</strong>{' '}
                  {item.explanation}
                </div>

                {item.doubtNotes && (
                  <div className="p-3.5 rounded-xl bg-[#0F172A]/[0.03] dark:bg-slate-950/70 border border-amber-300/70 dark:border-[#FACC15]/30 text-xs text-slate-700 dark:text-slate-200 space-y-1">
                    <p className="text-[11px] font-extrabold uppercase tracking-wider text-amber-800 dark:text-[#FACC15] flex items-center gap-1.5">
                      <HelpCircle className="w-3.5 h-3.5" />
                      Saved UPSC Doubt Clarifications
                    </p>
                    <p className="whitespace-pre-line leading-relaxed">{item.doubtNotes}</p>
                  </div>
                )}

                {twinErr && (
                  <p className="text-xs font-semibold text-red-600 dark:text-red-400">{twinErr}</p>
                )}

                {/* Inline AI Mistake-Twin 3-Question Mini-Drill */}
                {twins && twins.length > 0 && (
                  <div className="rounded-xl border border-amber-300 dark:border-[#FACC15]/40 bg-amber-50/60 dark:bg-amber-500/10 p-4 space-y-4">
                    <p className="text-xs font-extrabold uppercase tracking-wider text-amber-900 dark:text-[#FACC15] flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5" />
                      AI Mistake-Twin Drill (3 Conceptual Variants)
                    </p>
                    <div className="space-y-4">
                      {twins.map((tw, tIdx) => {
                        const pickKey = `${item.id}_${tIdx}`;
                        const picked = twinPicks[pickKey];
                        const answered = picked !== undefined;
                        return (
                          <div
                            key={tIdx}
                            className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 space-y-2.5"
                          >
                            <p className="text-xs font-bold text-[#0F172A] dark:text-white leading-relaxed">
                              Twin {tIdx + 1}: {tw.prompt}
                            </p>
                            {tw.statements && tw.statements.length > 0 && (
                              <ol className="list-decimal list-inside text-xs text-slate-600 dark:text-slate-300 space-y-0.5">
                                {tw.statements.map((st, sIdx) => (
                                  <li key={sIdx}>{st}</li>
                                ))}
                              </ol>
                            )}
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                              {tw.options.map((opt, oIdx) => {
                                let cls =
                                  'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 text-slate-800 dark:text-slate-200 hover:border-[#EAB308]';
                                if (answered) {
                                  if (oIdx === tw.correctIndex) {
                                    cls =
                                      'border-emerald-400 bg-emerald-50 dark:bg-emerald-500/20 text-emerald-800 dark:text-emerald-300 font-semibold';
                                  } else if (oIdx === picked) {
                                    cls =
                                      'border-red-400 bg-red-50 dark:bg-red-500/20 text-red-700 dark:text-red-300';
                                  } else {
                                    cls =
                                      'border-slate-100 dark:border-slate-800 text-slate-400 opacity-70';
                                  }
                                }
                                return (
                                  <button
                                    key={oIdx}
                                    type="button"
                                    disabled={answered}
                                    onClick={() =>
                                      setTwinPicks((prev) => ({ ...prev, [pickKey]: oIdx }))
                                    }
                                    className={`text-left px-3 py-2 rounded-lg border text-xs transition-colors cursor-pointer disabled:cursor-default ${cls}`}
                                  >
                                    <span className="font-mono font-bold mr-1.5">
                                      {OPTION_LETTERS[oIdx]}.
                                    </span>
                                    {opt}
                                  </button>
                                );
                              })}
                            </div>
                            {answered && (
                              <p className="text-[11px] text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-800/70 p-2.5 rounded-lg">
                                <strong className="text-[#0F172A] dark:text-white">
                                  Key Takeaway:
                                </strong>{' '}
                                {tw.explanation}
                              </p>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Personal Study Note Display / Inline Editor */}
                {editingNoteId === item.id ? (
                  <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-2.5 print:hidden">
                    <textarea
                      rows={2}
                      value={noteDraft}
                      onChange={(e) => setNoteDraft(e.target.value)}
                      placeholder="Add a personal elimination trick or UPSC syllabus pointer..."
                      className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-900 text-[#0F172A] dark:text-white border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:border-[#EAB308] resize-none"
                    />
                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setEditingNoteId(null)}
                        className="px-3 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setLocalItems(updateVaultQuestionNote(userId, item.id, noteDraft));
                          setEditingNoteId(null);
                        }}
                        className="px-3.5 py-1.5 text-xs font-extrabold text-[#0F172A] bg-[#FACC15] hover:bg-[#EAB308] rounded-lg cursor-pointer"
                      >
                        Save Note
                      </button>
                    </div>
                  </div>
                ) : item.note ? (
                  <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/30 text-xs text-amber-950 dark:text-amber-200 flex items-start justify-between gap-3">
                    <div>
                      <strong>My Note:</strong> {item.note}
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingNoteId(item.id);
                        setNoteDraft(item.note || '');
                      }}
                      className="text-[11px] font-bold text-amber-800 dark:text-[#FACC15] hover:underline shrink-0 cursor-pointer print:hidden"
                    >
                      Edit
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingNoteId(item.id);
                      setNoteDraft('');
                    }}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 dark:text-slate-400 hover:text-[#0F172A] dark:hover:text-[#FACC15] cursor-pointer print:hidden"
                  >
                    <StickyNote className="w-3.5 h-3.5" />
                    Add personal revision note
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Lazy-Loaded UPSC Doubt Solver Drawer (Error Notebook) */}
      {activeDoubtContext && (
        <Suspense fallback={null}>
          <UpscDoubtSolverDrawer
            questionContext={activeDoubtContext}
            userId={userId}
            profile={profile}
            isUnlimited={isUnlimited}
            onClose={() => setActiveDoubtContext(null)}
            onSignIn={onSignIn}
            onUpgradePass={onUpgradePass}
            onSavedToNotebook={(qId, summary) => {
              setLocalItems(updateVaultQuestionNote(userId, qId, summary.slice(0, 600)));
            }}
          />
        </Suspense>
      )}
    </div>
  );
}
