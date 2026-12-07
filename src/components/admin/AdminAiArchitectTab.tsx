import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  ClipboardCheck,
  Globe,
  Loader2,
  Play,
  Plus,
  Save,
  Sparkles,
  Trash2,
  Wand2,
} from 'lucide-react';
import {
  bulkApproveTestQuestions,
  deleteQuestionFromTest,
  executeAiExamArchitectStream,
  fetchQuestionsForTest,
  planAiExamArchitect,
  saveAiArchitectTestBundle,
  updateQuestionReviewItem,
  type AiArchitectBlueprint,
} from '../../lib/platformService';
import type {
  Exam,
  GeneratedDraftQuestion,
  MockTest,
  TestQuestion,
} from '../../types/platform';

interface AdminAiArchitectTabProps {
  exams: Exam[];
  tests: MockTest[];
  initialCommand?: string;
  onClearInitialCommand?: () => void;
  onOpenQuestionBankForTest: (testId: string) => void;
  onNotify: (message: string, tone?: 'success' | 'error') => void;
}

const QUICK_COMMANDS = [
  {
    label: 'SBI Clerk Prelims Full Mock (30 Qs)',
    prompt:
      'Create a 30-question SBI Clerk Prelims full-length mock test with strict 20-minute sectional locks (English, Numerical Ability, Reasoning), +1/-0.25 marking, and exam-hall shortcuts.',
  },
  {
    label: 'UPSC CSE GS-I Multi-Statement Drill (15 Qs)',
    prompt:
      'Create a 15-question UPSC CSE Prelims GS-I Polity & Economy drill with multi-statement, pair-matching, and assertion-reason questions (+2/-0.66 marking).',
  },
  {
    label: '2026 Banking Current Affairs Speed Blitz (12 Qs)',
    prompt:
      'Create a 12-question 2026 Banking & RBI Monetary Policy Current Affairs Speed Blitz (gamified_sprint) using latest verified 2025-2026 Indian financial news.',
  },
  {
    label: 'SSC CGL Tier 1 Quant + Reasoning (20 Qs)',
    prompt:
      'Create a 20-question SSC CGL Tier 1 sectional test covering Quantitative Aptitude (Trigonometry, Geometry, Arithmetic) and General Intelligence with +2/-0.50 marking.',
  },
];

export function AdminAiArchitectTab({
  exams,
  tests,
  initialCommand,
  onClearInitialCommand,
  onOpenQuestionBankForTest,
  onNotify,
}: AdminAiArchitectTabProps) {
  const [subTab, setSubTab] = useState<'architect' | 'review'>('architect');
  const [command, setCommand] = useState(initialCommand || '');
  const [planning, setPlanning] = useState(false);
  const [blueprint, setBlueprint] = useState<AiArchitectBlueprint | null>(null);
  const [executing, setExecuting] = useState(false);
  const [progressMsg, setProgressMsg] = useState('');
  const [progressCounts, setProgressCounts] = useState({ generated: 0, target: 0 });
  const [generatedQuestions, setGeneratedQuestions] = useState<GeneratedDraftQuestion[]>([]);
  const [savingBundle, setSavingBundle] = useState(false);

  // Draft Review & Bulk Quality Gate state
  const [reviewTestId, setReviewTestId] = useState<string>('');
  const [reviewQuestions, setReviewQuestions] = useState<TestQuestion[]>([]);
  const [reviewLoading, setReviewLoading] = useState(false);
  const [activeReviewIdx, setActiveReviewIdx] = useState(0);
  const [savingItem, setSavingItem] = useState(false);
  const [bulkApproving, setBulkApproving] = useState(false);
  const [editPrompt, setEditPrompt] = useState('');
  const [editOptions, setEditOptions] = useState<[string, string, string, string]>(['', '', '', '']);
  const [editCorrectIndex, setEditCorrectIndex] = useState(0);
  const [editExplanation, setEditExplanation] = useState('');
  const [editShortcutTip, setEditShortcutTip] = useState('');

  useEffect(() => {
    if (initialCommand) {
      setSubTab('architect');
      setCommand(initialCommand);
      onClearInitialCommand?.();
    }
  }, [initialCommand, onClearInitialCommand]);

  const sortedTestsForReview = useMemo(() => {
    return [...tests].sort((a, b) => Number(a.isPublished) - Number(b.isPublished));
  }, [tests]);

  useEffect(() => {
    if (!reviewTestId && sortedTestsForReview.length > 0) {
      setReviewTestId(sortedTestsForReview[0].id);
    }
  }, [reviewTestId, sortedTestsForReview]);

  const loadReviewTest = useCallback(
    async (testId: string) => {
      const target = tests.find((t) => t.id === testId);
      if (!target) {
        setReviewQuestions([]);
        return;
      }
      setReviewLoading(true);
      try {
        const list = await fetchQuestionsForTest(target, true);
        setReviewQuestions(list);
        setActiveReviewIdx(0);
      } catch (err) {
        onNotify(err instanceof Error ? err.message : 'Failed to load questions.', 'error');
      } finally {
        setReviewLoading(false);
      }
    },
    [tests, onNotify]
  );

  useEffect(() => {
    if (subTab === 'review' && reviewTestId) {
      void loadReviewTest(reviewTestId);
    }
  }, [subTab, reviewTestId, loadReviewTest]);

  const activeReviewQuestion = reviewQuestions[activeReviewIdx] || null;

  useEffect(() => {
    if (!activeReviewQuestion) return;
    setEditPrompt(activeReviewQuestion.prompt);
    setEditOptions([...activeReviewQuestion.options] as [string, string, string, string]);
    setEditCorrectIndex(activeReviewQuestion.correctIndex);
    setEditExplanation(activeReviewQuestion.explanation);
    setEditShortcutTip(activeReviewQuestion.shortcutTip || '');
  }, [activeReviewQuestion]);

  const handlePlan = async (customCmd?: string) => {
    const text = (customCmd ?? command).trim();
    if (!text) return;
    if (customCmd) setCommand(customCmd);
    setPlanning(true);
    setGeneratedQuestions([]);
    try {
      const plan = await planAiExamArchitect(text);
      setBlueprint(plan);
      onNotify('Blueprint generated! Review or adjust settings, then generate questions.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'AI planning failed.', 'error');
    } finally {
      setPlanning(false);
    }
  };

  const handleExecuteBlueprint = async () => {
    if (!blueprint) return;
    setExecuting(true);
    setGeneratedQuestions([]);
    setProgressMsg('Starting batched Gemini generation...');
    setProgressCounts({ generated: 0, target: blueprint.totalQuestions });
    try {
      const result = await executeAiExamArchitectStream(blueprint, (ev) => {
        setProgressMsg(ev.statusText);
        setProgressCounts({ generated: ev.generatedCount, target: ev.totalTarget });
      });
      setGeneratedQuestions(result.questions);
      onNotify(
        `Generated ${result.questions.length} structured questions${
          result.groundedWithSearch ? ' (grounded with Google Search)' : ''
        }! Ready to publish or save to Draft Review.`
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Question generation failed.', 'error');
    } finally {
      setExecuting(false);
    }
  };

  const handleSaveBundle = async (publishImmediately: boolean) => {
    if (!blueprint || generatedQuestions.length === 0) return;
    setSavingBundle(true);
    try {
      const saved = await saveAiArchitectTestBundle({
        blueprint,
        questions: generatedQuestions,
        publishImmediately,
        existingExams: exams,
      });
      onNotify(
        publishImmediately
          ? `Published "${blueprint.testTitle}" with ${saved.savedQuestions} live questions!`
          : `Saved "${blueprint.testTitle}" (${saved.savedQuestions} draft Qs) into Quality Gate.`
      );
      setReviewTestId(saved.testId);
      setGeneratedQuestions([]);
      setBlueprint(null);
      if (!publishImmediately) {
        setSubTab('review');
      } else {
        onOpenQuestionBankForTest(saved.testId);
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to save test bundle.', 'error');
    } finally {
      setSavingBundle(false);
    }
  };

  const handleSaveReviewQuestion = useCallback(
    async (statusOverride?: 'draft' | 'approved') => {
      if (!activeReviewQuestion) return;
      setSavingItem(true);
      try {
        const nextStatus = statusOverride ?? activeReviewQuestion.status ?? 'approved';
        await updateQuestionReviewItem(activeReviewQuestion.testId, activeReviewQuestion.id, {
          prompt: editPrompt.trim(),
          options: editOptions,
          correctIndex: editCorrectIndex,
          explanation: editExplanation.trim(),
          shortcutTip: editShortcutTip.trim(),
          status: nextStatus,
          isPublished: nextStatus === 'approved',
        });
        setReviewQuestions((prev) =>
          prev.map((q, idx) =>
            idx === activeReviewIdx
              ? {
                  ...q,
                  prompt: editPrompt.trim(),
                  options: [...editOptions] as [string, string, string, string],
                  correctIndex: editCorrectIndex,
                  explanation: editExplanation.trim(),
                  shortcutTip: editShortcutTip.trim(),
                  status: nextStatus,
                }
              : q
          )
        );
        onNotify(statusOverride === 'approved' ? 'Question approved!' : 'Question updated.');
        if (statusOverride === 'approved' && activeReviewIdx + 1 < reviewQuestions.length) {
          setActiveReviewIdx((i) => i + 1);
        }
      } catch (err) {
        onNotify(err instanceof Error ? err.message : 'Could not update question.', 'error');
      } finally {
        setSavingItem(false);
      }
    },
    [
      activeReviewQuestion,
      activeReviewIdx,
      editPrompt,
      editOptions,
      editCorrectIndex,
      editExplanation,
      editShortcutTip,
      reviewQuestions.length,
      onNotify,
    ]
  );

  const handleDeleteReviewQuestion = useCallback(async () => {
    if (!activeReviewQuestion) return;
    const parentTest = tests.find((t) => t.id === activeReviewQuestion.testId);
    if (!parentTest) return;
    setSavingItem(true);
    try {
      await deleteQuestionFromTest(parentTest, activeReviewQuestion.id, reviewQuestions.length);
      setReviewQuestions((prev) => prev.filter((_, idx) => idx !== activeReviewIdx));
      setActiveReviewIdx((i) => Math.max(0, i - 1));
      onNotify('Question rejected and removed.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Delete failed.', 'error');
    } finally {
      setSavingItem(false);
    }
  }, [activeReviewQuestion, activeReviewIdx, tests, reviewQuestions.length, onNotify]);

  const handleBulkApproveAll = async () => {
    if (!reviewTestId || reviewQuestions.length === 0) return;
    setBulkApproving(true);
    try {
      const ids = reviewQuestions.map((q) => q.id);
      await bulkApproveTestQuestions(reviewTestId, ids, true);
      setReviewQuestions((prev) => prev.map((q) => ({ ...q, status: 'approved', isPublished: true })));
      onNotify(`Approved ${ids.length} questions and published the test live!`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Bulk approve failed.', 'error');
    } finally {
      setBulkApproving(false);
    }
  };

  // Keyboard triage shortcuts in Review Queue (J/K navigate, A approve, X reject)
  useEffect(() => {
    if (subTab !== 'review' || reviewQuestions.length === 0) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
      const key = e.key.toLowerCase();
      if (key === 'j') {
        e.preventDefault();
        setActiveReviewIdx((i) => Math.min(reviewQuestions.length - 1, i + 1));
      } else if (key === 'k') {
        e.preventDefault();
        setActiveReviewIdx((i) => Math.max(0, i - 1));
      } else if (key === 'a') {
        e.preventDefault();
        void handleSaveReviewQuestion('approved');
      } else if (key === 'x') {
        e.preventDefault();
        void handleDeleteReviewQuestion();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [subTab, reviewQuestions.length, handleSaveReviewQuestion, handleDeleteReviewQuestion]);

  const approvedCount = reviewQuestions.filter((q) => q.status !== 'draft').length;

  return (
    <div className="space-y-6">
      {/* Header + Sub-Tab Toggle */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-[#0F172A] flex items-center gap-2">
            <Wand2 className="w-5 h-5 text-[#CA8A04]" />
            Zero-Drudgery AI Exam &amp; Test Architect
          </h2>
          <p className="text-sm text-slate-600 mt-0.5">
            Describe any Indian exam or mock test in plain English — Gemini plans sections, fetches 2026 trends, generates structured MCQs, and loads them into your Draft Quality Gate.
          </p>
        </div>

        <div className="inline-flex items-center gap-1 p-1 bg-[#FEF9C3] border border-[#FDE68A] rounded-xl self-start">
          <button
            type="button"
            onClick={() => setSubTab('architect')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-lg transition-colors cursor-pointer ${
              subTab === 'architect'
                ? 'bg-[#0F172A] text-[#FACC15]'
                : 'text-[#0F172A] hover:bg-[#FEF08A]'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            AI Test Architect
          </button>
          <button
            type="button"
            onClick={() => setSubTab('review')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-lg transition-colors cursor-pointer ${
              subTab === 'review'
                ? 'bg-[#0F172A] text-[#FACC15]'
                : 'text-[#0F172A] hover:bg-[#FEF08A]'
            }`}
          >
            <ClipboardCheck className="w-3.5 h-3.5" />
            Draft Review Queue
          </button>
        </div>
      </div>

      {subTab === 'architect' ? (
        <div className="space-y-6">
          {/* Plain-English Command Box */}
          <div className="bg-white border border-[#FDE68A] rounded-2xl p-6 space-y-4 shadow-2xs">
            <div className="flex flex-wrap gap-2">
              {QUICK_COMMANDS.map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  disabled={planning || executing}
                  onClick={() => void handlePlan(preset.prompt)}
                  className="px-3 py-1.5 text-xs font-semibold text-[#0F172A] bg-[#FEF9C3] hover:bg-[#FEF08A] border border-[#FDE68A] rounded-xl transition-colors cursor-pointer"
                >
                  {preset.label}
                </button>
              ))}
            </div>

            <div className="space-y-2">
              <label className="text-xs font-bold text-[#0F172A] block">
                Tell ScoreVault AI what exam or mock test to build
              </label>
              <textarea
                rows={3}
                value={command}
                onChange={(e) => setCommand(e.target.value)}
                placeholder='e.g. "Create a 50-question IBPS PO Prelims mock test with strict 20-minute sectional timers, 2 DI sets, 2 seating puzzles, and +1/-0.25 marking."'
                className="w-full px-4 py-3 text-sm bg-[#FFFDF7] border border-slate-200 rounded-xl focus:outline-none focus:border-[#0F172A]"
              />
            </div>

            <div className="flex items-center justify-end">
              <button
                type="button"
                disabled={planning || executing || !command.trim()}
                onClick={() => void handlePlan()}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-bold text-[#0F172A] bg-[#FACC15] hover:bg-[#EAB308] disabled:opacity-50 rounded-xl transition-colors cursor-pointer"
              >
                {planning ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Sparkles className="w-4 h-4" />
                )}
                {planning ? 'Designing Blueprint...' : 'Plan Exam Blueprint'}
              </button>
            </div>
          </div>

          {/* Editable Blueprint Preview */}
          {blueprint && (
            <div className="bg-white border-2 border-[#FACC15] rounded-2xl p-6 space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-mono font-bold text-[#CA8A04]">
                    {blueprint.categoryName} → {blueprint.organizationName} → {blueprint.subExamName}
                  </p>
                  <h3 className="text-lg font-bold text-[#0F172A] mt-0.5">{blueprint.testTitle}</h3>
                  <p className="text-xs text-slate-600 mt-1">{blueprint.testDescription}</p>
                </div>
                <span className="font-mono text-xs font-bold px-3 py-1 rounded-lg bg-[#0F172A] text-[#FACC15]">
                  {blueprint.totalQuestions} Qs · {blueprint.durationMinutes}m · +{blueprint.positiveMarks}/-{blueprint.negativeMarks}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                <label className="space-y-1">
                  <span className="font-semibold text-slate-700">Test Title</span>
                  <input
                    type="text"
                    value={blueprint.testTitle}
                    onChange={(e) => setBlueprint({ ...blueprint, testTitle: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-semibold text-slate-700">Duration (mins)</span>
                  <input
                    type="number"
                    min={3}
                    max={180}
                    value={blueprint.durationMinutes}
                    onChange={(e) =>
                      setBlueprint({ ...blueprint, durationMinutes: Number(e.target.value) || 20 })
                    }
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl font-mono"
                  />
                </label>
                <label className="flex items-center gap-2 p-3 rounded-xl bg-[#FFFDF7] border border-slate-200 cursor-pointer self-end">
                  <input
                    type="checkbox"
                    checked={blueprint.useSearchGrounding}
                    onChange={(e) =>
                      setBlueprint({ ...blueprint, useSearchGrounding: e.target.checked })
                    }
                  />
                  <Globe className="w-4 h-4 text-[#CA8A04]" />
                  <span className="font-semibold text-[#0F172A]">Google Search Trends</span>
                </label>
                <label className="flex items-center gap-2 p-3 rounded-xl bg-[#FFFDF7] border border-slate-200 cursor-pointer self-end">
                  <input
                    type="checkbox"
                    checked={!blueprint.allowSectionSwitching}
                    onChange={(e) =>
                      setBlueprint({ ...blueprint, allowSectionSwitching: !e.target.checked })
                    }
                  />
                  <span className="font-semibold text-[#0F172A]">Strict Sectional Lock</span>
                </label>
              </div>

              {/* Question Count, Topics & Sectional Timers */}
              <div className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                  <label className="space-y-1">
                    <span className="font-semibold text-slate-700">Total Questions</span>
                    <input
                      type="number"
                      min={5}
                      max={100}
                      value={blueprint.totalQuestions}
                      onChange={(e) =>
                        setBlueprint({
                          ...blueprint,
                          totalQuestions: Math.max(5, Math.min(100, Number(e.target.value) || 15)),
                        })
                      }
                      className="w-full px-3 py-2 border border-slate-200 rounded-xl font-mono"
                    />
                  </label>
                  <label className="sm:col-span-2 space-y-1">
                    <span className="font-semibold text-slate-700">Topics (comma-separated)</span>
                    <input
                      type="text"
                      value={blueprint.topics.join(', ')}
                      onChange={(e) =>
                        setBlueprint({
                          ...blueprint,
                          topics: e.target.value
                            .split(',')
                            .map((s) => s.trim())
                            .filter(Boolean),
                        })
                      }
                      className="w-full px-3 py-2 border border-slate-200 rounded-xl"
                    />
                  </label>
                </div>

                {blueprint.sectionalTimers && blueprint.sectionalTimers.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-xs font-bold text-[#0F172A]">Sectional Timers</p>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {blueprint.sectionalTimers.map((sec, idx) => (
                        <div
                          key={`${sec.section}_${idx}`}
                          className="p-3 rounded-xl bg-[#FFFDF7] border border-[#FDE68A] flex items-center justify-between gap-3 text-xs"
                        >
                          <span className="font-bold text-[#0F172A] truncate">{sec.section}</span>
                          <div className="flex items-center gap-2 shrink-0 font-mono">
                            <input
                              type="number"
                              min={5}
                              max={120}
                              value={sec.durationMinutes}
                              onChange={(e) => {
                                const val = Math.max(5, Math.min(120, Number(e.target.value) || 20));
                                const nextTimers = blueprint.sectionalTimers.map((s, i) =>
                                  i === idx ? { ...s, durationMinutes: val } : s
                                );
                                setBlueprint({
                                  ...blueprint,
                                  sectionalTimers: nextTimers,
                                  durationMinutes: nextTimers.reduce(
                                    (sum, s) => sum + s.durationMinutes,
                                    0
                                  ),
                                });
                              }}
                              className="w-16 px-2 py-1 border border-slate-200 rounded-lg text-center bg-white"
                            />
                            <span className="text-slate-500">min</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Execution Controls & Progress */}
              {executing ? (
                <div className="p-4 rounded-xl bg-[#0F172A] text-white space-y-2">
                  <div className="flex items-center justify-between text-xs font-mono">
                    <span className="inline-flex items-center gap-2 text-[#FACC15] font-bold">
                      <Loader2 className="w-4 h-4 animate-spin" />
                      {progressMsg}
                    </span>
                    <span className="tabular-nums">
                      {progressCounts.generated}/{progressCounts.target} Qs
                    </span>
                  </div>
                  <div className="h-2 w-full bg-slate-800 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-[#FACC15] transition-all duration-300"
                      style={{
                        width: `${Math.max(
                          8,
                          Math.round(
                            (progressCounts.generated / Math.max(1, progressCounts.target)) * 100
                          )
                        )}%`,
                      }}
                    />
                  </div>
                </div>
              ) : (
                <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setBlueprint(null)}
                    className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-[#0F172A] cursor-pointer"
                  >
                    Discard Blueprint
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleExecuteBlueprint()}
                    className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-bold text-white bg-[#0F172A] hover:bg-slate-800 rounded-xl cursor-pointer"
                  >
                    <Play className="w-4 h-4 text-[#FACC15] fill-current" />
                    Generate All {blueprint.totalQuestions} Questions
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Generated Draft Preview & Publish / Save Actions */}
          {generatedQuestions.length > 0 && blueprint && (
            <div className="bg-white border border-emerald-200 rounded-2xl p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-base font-bold text-[#0F172A] flex items-center gap-2">
                    <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                    {generatedQuestions.length} Verified Draft Questions Ready
                  </h3>
                  <p className="text-xs text-slate-600 mt-0.5">
                    Includes explanations, shortcut tips, and authentic question formats. Publish immediately or inspect in Draft Review Queue.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={savingBundle}
                    onClick={() => void handleSaveBundle(false)}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-bold text-[#0F172A] bg-[#FEF9C3] hover:bg-[#FEF08A] border border-[#FACC15] rounded-xl cursor-pointer"
                  >
                    <ClipboardCheck className="w-4 h-4" />
                    Save to Draft Quality Gate
                  </button>
                  <button
                    type="button"
                    disabled={savingBundle}
                    onClick={() => void handleSaveBundle(true)}
                    className="inline-flex items-center gap-1.5 px-5 py-2.5 text-xs font-bold text-[#0F172A] bg-[#FACC15] hover:bg-[#EAB308] rounded-xl cursor-pointer"
                  >
                    {savingBundle ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Plus className="w-4 h-4" />
                    )}
                    Publish Live Immediately
                  </button>
                </div>
              </div>

              <div className="max-h-72 overflow-y-auto space-y-2 pr-1">
                {generatedQuestions.slice(0, 10).map((q, i) => (
                  <div
                    key={`gen_${i}`}
                    className="p-3 rounded-xl bg-[#FFFDF7] border border-slate-200 text-xs space-y-1"
                  >
                    <p className="font-bold text-[#0F172A]">
                      Q{i + 1}. [{q.topic}] {q.prompt}
                    </p>
                    <p className="text-emerald-700 font-semibold">
                      Ans: {q.options[q.correctIndex]}
                    </p>
                    {q.shortcutTip && (
                      <p className="text-slate-600">Shortcut: {q.shortcutTip}</p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      ) : (
        /* SUB-TAB 2: DRAFT REVIEW & BULK QUALITY GATE */
        <div className="space-y-5">
          <div className="bg-white border border-slate-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3 flex-1 min-w-0">
              <label className="text-xs font-bold text-[#0F172A] shrink-0">Select Test:</label>
              <select
                value={reviewTestId}
                onChange={(e) => setReviewTestId(e.target.value)}
                className="flex-1 min-w-[220px] px-3 py-2 text-xs font-semibold bg-[#FFFDF7] border border-slate-200 rounded-xl"
              >
                {sortedTestsForReview.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.isPublished ? '[LIVE] ' : '[DRAFT] '}
                    {t.title} ({t.questionCount} Qs)
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <span className="font-mono text-xs text-slate-600 tabular-nums">
                {approvedCount}/{reviewQuestions.length} approved
              </span>
              <button
                type="button"
                disabled={bulkApproving || reviewQuestions.length === 0}
                onClick={() => void handleBulkApproveAll()}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-[#0F172A] bg-[#FACC15] hover:bg-[#EAB308] disabled:opacity-50 rounded-xl cursor-pointer whitespace-nowrap"
              >
                {bulkApproving ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <CheckCircle2 className="w-3.5 h-3.5" />
                )}
                Bulk Approve All &amp; Publish
              </button>
            </div>
          </div>

          <p className="text-[11px] font-mono text-slate-500">
            Keyboard shortcuts (outside text inputs): <kbd className="px-1.5 py-0.5 bg-slate-100 rounded">J</kbd> Next ·{' '}
            <kbd className="px-1.5 py-0.5 bg-slate-100 rounded">K</kbd> Prev ·{' '}
            <kbd className="px-1.5 py-0.5 bg-slate-100 rounded">A</kbd> Approve ·{' '}
            <kbd className="px-1.5 py-0.5 bg-slate-100 rounded">X</kbd> Reject/Delete
          </p>

          {reviewLoading ? (
            <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center text-sm text-slate-500">
              Loading questions for review...
            </div>
          ) : !activeReviewQuestion ? (
            <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center text-sm text-slate-500">
              No questions found in this test yet.
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              {/* Left Question List */}
              <div className="lg:col-span-4 bg-white border border-slate-200 rounded-2xl p-3 max-h-[540px] overflow-y-auto space-y-1.5">
                {reviewQuestions.map((q, idx) => {
                  const active = idx === activeReviewIdx;
                  const isDraft = q.status === 'draft';
                  return (
                    <button
                      key={q.id}
                      type="button"
                      onClick={() => setActiveReviewIdx(idx)}
                      className={`w-full text-left px-3 py-2.5 rounded-xl border text-xs transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#0F172A] text-white border-[#0F172A]'
                          : 'bg-[#FFFDF7] text-[#0F172A] border-slate-200 hover:border-[#EAB308]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono font-bold">Q{idx + 1}</span>
                        <span
                          className={`text-[10px] font-bold ${
                            isDraft
                              ? active
                                ? 'text-[#FACC15]'
                                : 'text-amber-700'
                              : 'text-emerald-500'
                          }`}
                        >
                          {isDraft ? 'DRAFT' : 'APPROVED'}
                        </span>
                      </div>
                      <p className={`mt-1 line-clamp-2 ${active ? 'text-slate-200' : 'text-slate-600'}`}>
                        {q.prompt}
                      </p>
                    </button>
                  );
                })}
              </div>

              {/* Right Inline Editor */}
              <div className="lg:col-span-8 bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
                <div className="flex items-center justify-between gap-3">
                  <span className="font-mono text-xs font-bold text-[#CA8A04]">
                    Question {activeReviewIdx + 1} of {reviewQuestions.length} · {activeReviewQuestion.topic}
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={savingItem}
                      onClick={() => void handleDeleteReviewQuestion()}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-bold text-red-700 bg-red-50 hover:bg-red-100 rounded-lg cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Reject (X)
                    </button>
                    <button
                      type="button"
                      disabled={savingItem}
                      onClick={() => void handleSaveReviewQuestion()}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-bold text-[#0F172A] bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
                    >
                      <Save className="w-3.5 h-3.5" />
                      Save Edit
                    </button>
                    <button
                      type="button"
                      disabled={savingItem}
                      onClick={() => void handleSaveReviewQuestion('approved')}
                      className="inline-flex items-center gap-1 px-4 py-1.5 text-xs font-bold text-[#0F172A] bg-[#FACC15] hover:bg-[#EAB308] rounded-lg cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" />
                      Approve (A)
                    </button>
                  </div>
                </div>

                <label className="block space-y-1 text-xs">
                  <span className="font-bold text-slate-700">Question Prompt</span>
                  <textarea
                    rows={3}
                    value={editPrompt}
                    onChange={(e) => setEditPrompt(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl"
                  />
                </label>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {editOptions.map((opt, idx) => (
                    <div key={idx} className="space-y-1 text-xs">
                      <label className="flex items-center justify-between">
                        <span className="font-bold text-slate-700">
                          Option {['A', 'B', 'C', 'D'][idx]}
                        </span>
                        <input
                          type="radio"
                          name="correctIdx"
                          checked={editCorrectIndex === idx}
                          onChange={() => setEditCorrectIndex(idx)}
                        />
                      </label>
                      <input
                        type="text"
                        value={opt}
                        onChange={(e) => {
                          const next = [...editOptions] as [string, string, string, string];
                          next[idx] = e.target.value;
                          setEditOptions(next);
                        }}
                        className={`w-full px-3 py-2 text-xs border rounded-xl ${
                          editCorrectIndex === idx
                            ? 'border-emerald-500 bg-emerald-50/40 font-semibold'
                            : 'border-slate-200'
                        }`}
                      />
                    </div>
                  ))}
                </div>

                <label className="block space-y-1 text-xs">
                  <span className="font-bold text-slate-700">Detailed Explanation</span>
                  <textarea
                    rows={2}
                    value={editExplanation}
                    onChange={(e) => setEditExplanation(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl"
                  />
                </label>

                <label className="block space-y-1 text-xs">
                  <span className="font-bold text-[#CA8A04]">Exam-Hall Shortcut Tip</span>
                  <input
                    type="text"
                    value={editShortcutTip}
                    onChange={(e) => setEditShortcutTip(e.target.value)}
                    placeholder="Add a 1-line speed trick or elimination rule..."
                    className="w-full px-3 py-2 text-xs border border-[#FDE68A] bg-[#FFFDF7] rounded-xl"
                  />
                </label>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
