import { lazy, Suspense, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  HelpCircle,
  Loader2,
  Sparkles,
  XCircle,
} from 'lucide-react';
import { fetchMistakeTwins } from '../../lib/errorNotebookService';
import type {
  DoubtDrawerQuestionContext,
  GradedResult,
  MistakeTwinQuestion,
  UserProfile,
} from '../../types/platform';

const UpscDoubtSolverDrawer = lazy(() => import('./UpscDoubtSolverDrawer'));

interface AutopsySolutionsTwinsTabProps {
  result: GradedResult;
  examName: string;
  testTitle?: string;
  userId?: string | null;
  profile?: UserProfile | null;
  isUnlimited?: boolean;
  isGuest: boolean;
  onSignInToSave: () => void;
  onUpgradePass?: () => void;
}

const LETTERS = ['A', 'B', 'C', 'D'] as const;

export default function AutopsySolutionsTwinsTab({
  result,
  examName,
  testTitle,
  userId,
  profile,
  isUnlimited = false,
  isGuest,
  onSignInToSave,
  onUpgradePass,
}: AutopsySolutionsTwinsTabProps) {
  const [filter, setFilter] = useState<'all' | 'incorrect' | 'guess' | 'skipped' | 'correct'>('all');
  const [twinsByQuestionId, setTwinsByQuestionId] = useState<Record<string, MistakeTwinQuestion[]>>({});
  const [loadingTwinId, setLoadingTwinId] = useState<string | null>(null);
  const [twinErrorById, setTwinErrorById] = useState<Record<string, string>>({});
  const [twinPicks, setTwinPicks] = useState<Record<string, number>>({});
  const [activeDoubtContext, setActiveDoubtContext] =
    useState<DoubtDrawerQuestionContext | null>(null);

  const filteredSolutions = useMemo(() => {
    return result.solutions.filter((s) => {
      if (filter === 'incorrect') return s.outcome === 'incorrect';
      if (filter === 'guess') return s.confidenceTag === 'guess';
      if (filter === 'skipped') return s.outcome === 'skipped';
      if (filter === 'correct') return s.outcome === 'correct';
      return true;
    });
  }, [result.solutions, filter]);

  const handleGenerateTwins = async (sol: GradedResult['solutions'][number]) => {
    if (isGuest) {
      onSignInToSave();
      return;
    }
    setLoadingTwinId(sol.id);
    setTwinErrorById((prev) => ({ ...prev, [sol.id]: '' }));
    try {
      const twins = await fetchMistakeTwins({
        prompt: sol.prompt,
        topic: sol.topic,
        explanation: sol.explanation,
        examTag: examName,
        statements: sol.statements,
      });
      setTwinsByQuestionId((prev) => ({ ...prev, [sol.id]: twins }));
    } catch (err) {
      setTwinErrorById((prev) => ({
        ...prev,
        [sol.id]: err instanceof Error ? err.message : 'Unable to generate Mistake-Twin questions.',
      }));
    } finally {
      setLoadingTwinId(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100/80 dark:bg-slate-900">
          {(
            [
              { id: 'all', label: `All (${result.solutions.length})` },
              { id: 'incorrect', label: `Wrong (${result.incorrectCount})` },
              {
                id: 'guess',
                label: `Guesses (${result.solutions.filter((s) => s.confidenceTag === 'guess').length})`,
              },
              { id: 'skipped', label: `Skipped (${result.skippedCount})` },
              { id: 'correct', label: `Correct (${result.correctCount})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                filter === tab.id
                  ? 'bg-[#0F172A] text-[#FACC15] dark:bg-[#FACC15] dark:text-[#0F172A]'
                  : 'text-slate-600 dark:text-slate-400 hover:text-[#0F172A] dark:hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Solution Cards */}
      <div className="space-y-4">
        {filteredSolutions.map((sol, idx) => {
          const twins = twinsByQuestionId[sol.id];
          const isLoadingTwins = loadingTwinId === sol.id;
          const twinErr = twinErrorById[sol.id];

          return (
            <article
              key={sol.id}
              className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-4"
            >
              {/* Meta Strip */}
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono font-extrabold text-[#0F172A] dark:text-white">
                    Q{idx + 1}
                  </span>
                  <span className="font-semibold text-amber-700 dark:text-[#FACC15]">
                    {sol.topic}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded font-bold ${
                      sol.outcome === 'correct'
                        ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
                        : sol.outcome === 'incorrect'
                        ? 'bg-red-50 text-red-700 dark:bg-red-950/50 dark:text-red-300'
                        : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                    }`}
                  >
                    {sol.outcome === 'correct'
                      ? 'Correct'
                      : sol.outcome === 'incorrect'
                      ? 'Incorrect'
                      : 'Skipped'}
                  </span>
                  {sol.confidenceTag && (
                    <span className="px-2 py-0.5 rounded border border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                      {sol.confidenceTag === 'sure'
                        ? '100% Sure'
                        : sol.confidenceTag === 'fifty_fifty'
                        ? '50:50 Logic'
                        : 'Guess'}
                    </span>
                  )}
                  <span className="inline-flex items-center gap-1 font-mono text-slate-500 dark:text-slate-400">
                    <Clock className="w-3 h-3" />
                    {sol.timeSpentSeconds}s
                  </span>
                </div>

                {/* Ask Doubt & Mistake-Twin Actions */}
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setActiveDoubtContext({
                        questionId: sol.id,
                        examTag: examName || 'UPSC CSE',
                        testTitle: testTitle || 'UPSC Mock Test',
                        subjectTag: sol.topic || 'General Studies',
                        conceptTitle: sol.conceptTitle || sol.pyqTag,
                        questionStem: sol.prompt,
                        statements: sol.statements,
                        options: sol.options,
                        correctIndex: sol.correctIndex,
                        userSelectedOption: sol.selectedOption,
                        confidenceTag: sol.confidenceTag ?? 'untagged',
                        explanation: sol.explanation,
                        shortcutTip: sol.shortcutTip,
                      })
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#0F172A] hover:bg-slate-800 dark:bg-slate-800 dark:hover:bg-slate-700 text-[#FACC15] border border-slate-700 text-xs font-extrabold transition-colors cursor-pointer"
                  >
                    <HelpCircle className="w-3.5 h-3.5" />
                    Ask Doubt
                  </button>

                  <button
                    type="button"
                    disabled={isLoadingTwins}
                    onClick={() => void handleGenerateTwins(sol)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#FACC15] hover:bg-[#EAB308] text-[#0F172A] text-xs font-extrabold transition-colors cursor-pointer disabled:opacity-60"
                  >
                    {isLoadingTwins ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        Generating 3 Twins...
                      </>
                    ) : (
                      <>
                        <Sparkles className="w-3.5 h-3.5" />
                        {twins ? 'Regenerate 3 Twins' : 'Generate 3 Twin Questions'}
                      </>
                    )}
                  </button>
                </div>
              </div>

              <h3 className="text-sm sm:text-base font-bold text-[#0F172A] dark:text-white leading-relaxed whitespace-pre-line">
                {sol.prompt}
              </h3>

              {sol.statements && sol.statements.length > 0 && (
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-3.5 space-y-1.5 text-xs text-slate-700 dark:text-slate-300">
                  {sol.statements.map((st, sIdx) => (
                    <p key={sIdx}>
                      <strong className="font-mono text-amber-700 dark:text-[#FACC15] mr-1.5">
                        {sIdx + 1}.
                      </strong>
                      {st}
                    </p>
                  ))}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                {sol.options.map((opt, optIdx) => {
                  const isCorrectOpt = optIdx === sol.correctIndex;
                  const isPickedWrong = optIdx === sol.selectedOption && !isCorrectOpt;
                  return (
                    <div
                      key={optIdx}
                      className={`px-3.5 py-2.5 rounded-xl border ${
                        isCorrectOpt
                          ? 'border-emerald-300 dark:border-emerald-700 bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300 font-semibold'
                          : isPickedWrong
                          ? 'border-red-300 dark:border-red-700 bg-red-50/70 dark:bg-red-950/30 text-red-700 dark:text-red-300 font-semibold'
                          : 'border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40 text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      <span className="font-mono font-bold mr-2">{LETTERS[optIdx]}.</span>
                      {opt}
                    </div>
                  );
                })}
              </div>

              <div className="p-3.5 rounded-xl bg-[#FAF8F5] dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                <strong className="text-[#0F172A] dark:text-white">UPSC Explanation:</strong>{' '}
                {sol.explanation}
              </div>

              {twinErr && (
                <p className="text-xs font-semibold text-red-600 dark:text-red-400">{twinErr}</p>
              )}

              {/* Interactive Inline AI Mistake-Twin Mini-Drill */}
              {twins && twins.length > 0 && (
                <div className="mt-3 rounded-2xl border-2 border-[#FACC15]/70 bg-[#FEFCE8]/70 dark:bg-slate-950 p-4 sm:p-5 space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-extrabold uppercase tracking-wider text-amber-800 dark:text-[#FACC15] flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5" />
                      AI Mistake-Twin Drill ({twins.length} Concept Twins)
                    </p>
                  </div>

                  <div className="space-y-4">
                    {twins.map((twin, tIdx) => {
                      const pickKey = `${sol.id}_${tIdx}`;
                      const picked = twinPicks[pickKey];
                      const answered = picked !== undefined;
                      return (
                        <div
                          key={pickKey}
                          className="rounded-xl border border-amber-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3"
                        >
                          <p className="text-xs font-bold text-[#0F172A] dark:text-white leading-relaxed">
                            <span className="font-mono text-amber-700 dark:text-[#FACC15] mr-1.5">
                              Twin {tIdx + 1}:
                            </span>
                            {twin.prompt}
                          </p>
                          {twin.statements && twin.statements.length > 0 && (
                            <div className="text-xs text-slate-600 dark:text-slate-300 space-y-1 pl-2 border-l-2 border-[#FACC15]">
                              {twin.statements.map((st, sIdx) => (
                                <p key={sIdx}>
                                  <strong>{sIdx + 1}.</strong> {st}
                                </p>
                              ))}
                            </div>
                          )}
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            {twin.options.map((opt, oIdx) => {
                              let cls =
                                'border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950 text-slate-800 dark:text-slate-200 hover:border-[#0F172A] dark:hover:border-[#FACC15]';
                              if (answered) {
                                if (oIdx === twin.correctIndex) {
                                  cls =
                                    'border-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 font-bold';
                                } else if (oIdx === picked) {
                                  cls =
                                    'border-red-400 bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300 font-bold';
                                } else {
                                  cls =
                                    'border-slate-200 dark:border-slate-800 opacity-60 text-slate-500';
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
                                    {LETTERS[oIdx]}.
                                  </span>
                                  {opt}
                                </button>
                              );
                            })}
                          </div>
                          {answered && (
                            <div className="pt-2 border-t border-slate-100 dark:border-slate-800 text-xs space-y-1">
                              <p
                                className={`font-bold flex items-center gap-1.5 ${
                                  picked === twin.correctIndex
                                    ? 'text-emerald-700 dark:text-emerald-400'
                                    : 'text-red-600 dark:text-red-400'
                                }`}
                              >
                                {picked === twin.correctIndex ? (
                                  <>
                                    <CheckCircle2 className="w-3.5 h-3.5" /> Concept Mastered!
                                  </>
                                ) : (
                                  <>
                                    <XCircle className="w-3.5 h-3.5" /> Correct option is{' '}
                                    {LETTERS[twin.correctIndex]}.
                                  </>
                                )}
                              </p>
                              <p className="text-slate-600 dark:text-slate-300">
                                {twin.explanation}
                              </p>
                              {twin.trapNote && (
                                <p className="text-amber-800 dark:text-[#FACC15] font-medium">
                                  Examiner Trap: {twin.trapNote}
                                </p>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </article>
          );
        })}
      </div>

      {/* Lazy-Loaded UPSC Doubt Solver Drawer (Post-Test Solutions Only) */}
      {activeDoubtContext && (
        <Suspense fallback={null}>
          <UpscDoubtSolverDrawer
            questionContext={activeDoubtContext}
            userId={userId}
            profile={profile}
            isUnlimited={isUnlimited}
            onClose={() => setActiveDoubtContext(null)}
            onSignIn={onSignInToSave}
            onUpgradePass={onUpgradePass}
          />
        </Suspense>
      )}
    </div>
  );
}
