import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Check,
  CheckCircle2,
  ExternalLink,
  Globe,
  Loader2,
  Plus,
  Sparkles,
  Square,
  Zap,
} from 'lucide-react';
import {
  getChildExams,
  getDescendantExamIds,
  getFullExamPathLabel,
  getRootExams,
  sortExams,
} from '../../lib/examTree';
import {
  logAdminActivity,
  streamBulkQuestionFactory,
  type BulkFactoryQuestionPreview,
  type BulkFactorySource,
} from '../../lib/platformService';
import type { Exam, MockTest, Subject } from '../../types/platform';

interface AdminQuestionFactoryTabProps {
  exams: Exam[];
  subjects: Subject[];
  tests: MockTest[];
  onOpenQuestionBankForTest: (testId: string) => void;
  onNotify: (message: string, tone?: 'success' | 'error') => void;
}

interface TopicPresetGroup {
  id: string;
  label: string;
  isPrelims: boolean;
  topics: string[];
}

const BANKING_TOPIC_GROUPS: TopicPresetGroup[] = [
  {
    id: 'quant',
    label: 'Quantitative Aptitude',
    isPrelims: true,
    topics: [
      'Simplification & Approximation',
      'Number Series (Missing & Wrong)',
      'Quadratic Equations',
      'Data Interpretation (Tables & Charts)',
      'Arithmetic Word Problems',
    ],
  },
  {
    id: 'reasoning',
    label: 'Reasoning Ability',
    isPrelims: true,
    topics: [
      'Only-a-Few Syllogisms',
      'Coded Inequalities',
      'Linear & Circular Seating Puzzles',
      'Floor & Box Puzzles',
      'Blood Relations & Direction Sense',
    ],
  },
  {
    id: 'english',
    label: 'English Language',
    isPrelims: true,
    topics: [
      'Reading Comprehension',
      'Cloze Test',
      'Error Spotting & Grammar',
      'Sentence Rearrangement',
    ],
  },
  {
    id: 'ga',
    label: 'Banking & 2026 Financial Awareness',
    isPrelims: false,
    topics: [
      '2026 RBI Monetary Policy & Updates',
      'Banking Terminology & NPCI/UPI',
      'Union Budget & Government Schemes 2026',
    ],
  },
];

const ALL_PRELIMS_TOPICS = BANKING_TOPIC_GROUPS.filter((g) => g.isPrelims).flatMap(
  (g) => g.topics
);

const QUANTITY_PRESETS = [20, 40, 100, 300, 500, 1000];

export function AdminQuestionFactoryTab({
  exams,
  subjects,
  tests,
  onOpenQuestionBankForTest,
  onNotify,
}: AdminQuestionFactoryTabProps) {
  const sortedExams = useMemo(() => sortExams(exams), [exams]);
  const rootCategories = useMemo(() => getRootExams(sortedExams), [sortedExams]);

  // Step 1: Cascading Exam -> Organization -> Sub-Exam -> Target Test
  const [selectedCategoryId, setSelectedCategoryId] = useState('');
  const [selectedOrgId, setSelectedOrgId] = useState('');
  const [selectedSubExamId, setSelectedSubExamId] = useState('');
  const [selectedTestId, setSelectedTestId] = useState('');

  // Step 2: Topics & Subject
  const [selectedTopics, setSelectedTopics] = useState<string[]>([
    'Simplification & Approximation',
    'Number Series (Missing & Wrong)',
    'Quadratic Equations',
    'Only-a-Few Syllogisms',
  ]);
  const [customTopicInput, setCustomTopicInput] = useState('');

  // Step 3: Quantity & Latest 2026 Trends
  const [totalQuestions, setTotalQuestions] = useState<number>(60);
  const [includeLatestTrends, setIncludeLatestTrends] = useState<boolean>(true);

  // Step 4: Live Generation & Stream State
  const [running, setRunning] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');
  const [batchIndex, setBatchIndex] = useState(0);
  const [totalBatches, setTotalBatches] = useState(0);
  const [savedCount, setSavedCount] = useState(0);
  const [requestedCount, setRequestedCount] = useState(0);
  const [skippedDuplicates, setSkippedDuplicates] = useState(0);
  const [latestTestTotal, setLatestTestTotal] = useState<number | null>(null);
  const [previewQuestions, setPreviewQuestions] = useState<BulkFactoryQuestionPreview[]>([]);
  const [groundedSources, setGroundedSources] = useState<BulkFactorySource[]>([]);
  const [completedTestId, setCompletedTestId] = useState<string | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  // Auto-default Category -> Organization -> Sub-Exam -> Test (prioritizing Bank -> SBI -> Clerk)
  useEffect(() => {
    if (rootCategories.length === 0) return;
    if (!selectedCategoryId || !rootCategories.some((c) => c.id === selectedCategoryId)) {
      const bankRoot =
        rootCategories.find(
          (c) => c.category === 'banking' || c.name.toLowerCase().includes('bank')
        ) ?? rootCategories[0];
      setSelectedCategoryId(bankRoot.id);
    }
  }, [rootCategories, selectedCategoryId]);

  const orgOptions = useMemo(
    () => (selectedCategoryId ? getChildExams(sortedExams, selectedCategoryId) : []),
    [sortedExams, selectedCategoryId]
  );

  useEffect(() => {
    if (orgOptions.length === 0) {
      setSelectedOrgId('');
      return;
    }
    if (!selectedOrgId || !orgOptions.some((o) => o.id === selectedOrgId)) {
      const sbiOrg =
        orgOptions.find((o) => o.name.toLowerCase().includes('sbi')) ?? orgOptions[0];
      setSelectedOrgId(sbiOrg.id);
    }
  }, [orgOptions, selectedOrgId]);

  const subExamOptions = useMemo(
    () => (selectedOrgId ? getChildExams(sortedExams, selectedOrgId) : []),
    [sortedExams, selectedOrgId]
  );

  useEffect(() => {
    if (subExamOptions.length === 0) {
      setSelectedSubExamId('');
      return;
    }
    if (!selectedSubExamId || !subExamOptions.some((s) => s.id === selectedSubExamId)) {
      const clerkExam =
        subExamOptions.find((s) => s.name.toLowerCase().includes('clerk')) ?? subExamOptions[0];
      setSelectedSubExamId(clerkExam.id);
    }
  }, [subExamOptions, selectedSubExamId]);

  // Resolve active exam node (supports 3-level, 2-level, or 1-level hierarchies gracefully)
  const effectiveExamId = selectedSubExamId || selectedOrgId || selectedCategoryId;

  const availableTests = useMemo(() => {
    if (!effectiveExamId) return tests;
    const direct = tests.filter((t) => t.examId === effectiveExamId);
    if (direct.length > 0) return direct;
    const subtree = getDescendantExamIds(sortedExams, effectiveExamId);
    return tests.filter((t) => subtree.has(t.examId));
  }, [effectiveExamId, tests, sortedExams]);

  useEffect(() => {
    if (availableTests.length === 0) {
      setSelectedTestId('');
      return;
    }
    if (!selectedTestId || !availableTests.some((t) => t.id === selectedTestId)) {
      setSelectedTestId(availableTests[0].id);
    }
  }, [availableTests, selectedTestId]);

  const selectedTest = useMemo(
    () => tests.find((t) => t.id === selectedTestId) ?? null,
    [tests, selectedTestId]
  );

  const resolvedExamPath = useMemo(() => {
    const nodeId = selectedTest?.examId || effectiveExamId;
    if (!nodeId) return 'Bank Exam → SBI Exam → Clerk Exam';
    return getFullExamPathLabel(sortedExams, nodeId);
  }, [selectedTest, effectiveExamId, sortedExams]);

  const resolvedSubjectName = useMemo(() => {
    if (selectedTest?.subjectId) {
      const sub = subjects.find((s) => s.id === selectedTest.subjectId);
      if (sub) return sub.name;
    }
    if (selectedTest?.sectionLabel) return selectedTest.sectionLabel;
    return 'Banking Aptitude & Reasoning';
  }, [selectedTest, subjects]);

  const toggleTopic = (topic: string) => {
    setSelectedTopics((prev) =>
      prev.includes(topic) ? prev.filter((t) => t !== topic) : [...prev, topic]
    );
  };

  const handleAddCustomTopic = () => {
    const clean = customTopicInput.trim().slice(0, 80);
    if (clean.length < 2) return;
    if (!selectedTopics.includes(clean)) {
      setSelectedTopics((prev) => [...prev, clean]);
    }
    setCustomTopicInput('');
  };

  const clampedTotal = Math.max(20, Math.min(1000, Math.floor(Number(totalQuestions) || 20)));
  const plannedBatches = Math.ceil(clampedTotal / 20);

  const handleStartGeneration = async () => {
    if (!selectedTest) {
      onNotify('Please select a target test first.', 'error');
      return;
    }
    if (selectedTopics.length === 0) {
      onNotify('Select at least one topic to generate questions.', 'error');
      return;
    }

    const controller = new AbortController();
    abortRef.current = controller;

    setRunning(true);
    setErrorBanner(null);
    setCompletedTestId(null);
    setPreviewQuestions([]);
    setGroundedSources([]);
    setSavedCount(0);
    setRequestedCount(clampedTotal);
    setSkippedDuplicates(0);
    setBatchIndex(0);
    setTotalBatches(plannedBatches);
    setLatestTestTotal(selectedTest.questionCount);
    setStatusMessage('Initializing AI Question Factory...');

    let finalSaved = 0;

    try {
      await streamBulkQuestionFactory(
        {
          examPath: resolvedExamPath,
          testId: selectedTest.id,
          subject: resolvedSubjectName,
          topics: selectedTopics,
          totalQuestions: clampedTotal,
          includeLatestTrends,
        },
        (evt) => {
          if (evt.type === 'start') {
            setTotalBatches(evt.totalBatches);
            setRequestedCount(evt.totalRequested);
            setLatestTestTotal(evt.existingCount);
            setStatusMessage(
              `Starting ${evt.totalBatches} safe batch${evt.totalBatches === 1 ? '' : 'es'} of up to 20 questions each...`
            );
          } else if (evt.type === 'status') {
            setStatusMessage(evt.message);
          } else if (evt.type === 'trends') {
            setGroundedSources(evt.sources || []);
            setStatusMessage('2026 exam trends loaded. Generating Batch 1...');
          } else if (evt.type === 'batch') {
            finalSaved = evt.savedCount;
            setBatchIndex(evt.batchIndex);
            setTotalBatches(evt.totalBatches);
            setSavedCount(evt.savedCount);
            setSkippedDuplicates(evt.skippedDuplicates);
            setLatestTestTotal(evt.newTestQuestionCount);
            setPreviewQuestions((prev) => [...evt.questions, ...prev].slice(0, 60));
            setStatusMessage(
              evt.batchIndex < evt.totalBatches
                ? `Saved ${evt.savedCount} / ${evt.totalRequested} questions... generating Batch ${evt.batchIndex + 1} of ${evt.totalBatches}`
                : `Saved ${evt.savedCount} / ${evt.totalRequested} questions! Finalizing...`
            );
          } else if (evt.type === 'done') {
            finalSaved = evt.savedCount;
            setSavedCount(evt.savedCount);
            setSkippedDuplicates(evt.skippedDuplicates);
            setLatestTestTotal(evt.newTestQuestionCount);
            setCompletedTestId(evt.testId);
            if (evt.sources && evt.sources.length > 0) {
              setGroundedSources(evt.sources);
            }
            setStatusMessage(
              evt.aborted
                ? `Stopped early. Saved ${evt.savedCount} questions directly into Firestore.`
                : `Completed! Saved ${evt.savedCount} new questions directly into "${selectedTest.title}".`
            );
          } else if (evt.type === 'error') {
            setErrorBanner(evt.error);
            setStatusMessage('Generation paused due to an error.');
          }
        },
        controller.signal
      );

      if (finalSaved > 0) {
        onNotify(`Saved ${finalSaved} AI-generated questions into "${selectedTest.title}".`);
        void logAdminActivity({
          action: `AI Factory generated ${finalSaved} questions`,
          category: 'manage_questions',
          targetLabel: selectedTest.title,
          details: `${resolvedExamPath} · ${selectedTopics.slice(0, 4).join(', ')}${
            includeLatestTrends ? ' · 2026 Grounded' : ''
          }`,
        });
      }
    } catch (err) {
      if ((err as { name?: string })?.name === 'AbortError') {
        setStatusMessage(`Generation stopped. ${finalSaved} questions already saved to Firestore.`);
        setCompletedTestId(selectedTest.id);
        onNotify(`Stopped AI Factory (${finalSaved} questions kept in test).`);
      } else {
        const msg = err instanceof Error ? err.message : 'Bulk generation failed.';
        setErrorBanner(msg);
        onNotify(msg, 'error');
      }
    } finally {
      setRunning(false);
      abortRef.current = null;
    }
  };

  const handleStopGeneration = () => {
    abortRef.current?.abort();
  };

  const progressPct =
    requestedCount > 0 ? Math.min(100, Math.round((savedCount / requestedCount) * 100)) : 0;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900 inline-flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-[#1D4ED8]" />
            Auto-Generate Questions (AI Factory)
          </h2>
          <p className="text-sm text-slate-600 mt-0.5">
            Generate 20 to 1,000 authentic exam questions in safe 20-question batches with automatic
            deduplication, shortcut solutions, and direct Firestore saving.
          </p>
        </div>

        {selectedTest && (
          <button
            type="button"
            onClick={() => onOpenQuestionBankForTest(selectedTest.id)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-lg cursor-pointer whitespace-nowrap self-start sm:self-auto"
          >
            Inspect Target Test ({selectedTest.questionCount} Qs)
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {/* STEP 1: Cascading Exam -> Organization -> Sub-Exam -> Target Test */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="w-6 h-6 rounded-full bg-[#1D4ED8] text-white text-xs font-bold flex items-center justify-center">
              1
            </span>
            <h3 className="text-sm font-bold text-slate-900">
              Select Exam → Organization → Sub-Exam → Target Test
            </h3>
          </div>
          <span className="text-xs font-mono text-[#1D4ED8] font-semibold truncate max-w-full">
            {resolvedExamPath}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="space-y-1">
            <label className="text-[11px] font-semibold text-slate-600">Exam Category</label>
            <select
              value={selectedCategoryId}
              disabled={running}
              onChange={(e) => setSelectedCategoryId(e.target.value)}
              className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#1D4ED8] disabled:opacity-60"
            >
              {rootCategories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <label className="text-[11px] font-semibold text-slate-600">Organization</label>
            <select
              value={selectedOrgId}
              disabled={running || orgOptions.length === 0}
              onChange={(e) => setSelectedOrgId(e.target.value)}
              className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#1D4ED8] disabled:opacity-60"
            >
              {orgOptions.length === 0 ? (
                <option value="">Direct under category</option>
              ) : (
                orgOptions.map((org) => (
                  <option key={org.id} value={org.id}>
                    {org.name}
                  </option>
                ))
              )}
            </select>
          </div>

          <div className="space-y-1">
            <label className="text-[11px] font-semibold text-slate-600">Sub-Exam</label>
            <select
              value={selectedSubExamId}
              disabled={running || subExamOptions.length === 0}
              onChange={(e) => setSelectedSubExamId(e.target.value)}
              className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#1D4ED8] disabled:opacity-60"
            >
              {subExamOptions.length === 0 ? (
                <option value="">Direct tests on organization</option>
              ) : (
                subExamOptions.map((sub) => (
                  <option key={sub.id} value={sub.id}>
                    {sub.name}
                  </option>
                ))
              )}
            </select>
          </div>

          <div className="space-y-1">
            <label className="text-[11px] font-semibold text-slate-600">Target Test</label>
            <select
              value={selectedTestId}
              disabled={running || availableTests.length === 0}
              onChange={(e) => setSelectedTestId(e.target.value)}
              className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#1D4ED8] disabled:opacity-60"
            >
              {availableTests.length === 0 ? (
                <option value="">No tests found in this track</option>
              ) : (
                availableTests.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.title} ({t.questionCount} Qs)
                  </option>
                ))
              )}
            </select>
          </div>
        </div>
      </section>

      {/* STEP 2: Topics Selection */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="w-6 h-6 rounded-full bg-[#1D4ED8] text-white text-xs font-bold flex items-center justify-center">
              2
            </span>
            <h3 className="text-sm font-bold text-slate-900">
              Choose Exam Topics ({selectedTopics.length} selected)
            </h3>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={running}
              onClick={() => setSelectedTopics(ALL_PRELIMS_TOPICS)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-50 rounded-lg cursor-pointer whitespace-nowrap"
            >
              <Zap className="w-3.5 h-3.5" />
              Select All Prelims Topics
            </button>
            <button
              type="button"
              disabled={running}
              onClick={() =>
                setSelectedTopics(BANKING_TOPIC_GROUPS.flatMap((g) => g.topics))
              }
              className="px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 disabled:opacity-50 rounded-lg cursor-pointer whitespace-nowrap"
            >
              Select All + 2026 GA
            </button>
            <button
              type="button"
              disabled={running}
              onClick={() => setSelectedTopics([])}
              className="px-2.5 py-1.5 text-xs font-medium text-slate-500 hover:text-slate-800 cursor-pointer"
            >
              Clear
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {BANKING_TOPIC_GROUPS.map((group) => (
            <div
              key={group.id}
              className="border border-slate-200 rounded-lg p-3.5 space-y-2.5 bg-slate-50/40"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-800">{group.label}</span>
                <button
                  type="button"
                  disabled={running}
                  onClick={() => {
                    const allChecked = group.topics.every((t) => selectedTopics.includes(t));
                    if (allChecked) {
                      setSelectedTopics((prev) => prev.filter((t) => !group.topics.includes(t)));
                    } else {
                      setSelectedTopics((prev) =>
                        Array.from(new Set([...prev, ...group.topics]))
                      );
                    }
                  }}
                  className="text-[11px] font-semibold text-[#1D4ED8] hover:underline cursor-pointer"
                >
                  {group.topics.every((t) => selectedTopics.includes(t))
                    ? 'Uncheck group'
                    : 'Check group'}
                </button>
              </div>
              <div className="space-y-1.5">
                {group.topics.map((topic) => {
                  const checked = selectedTopics.includes(topic);
                  return (
                    <label
                      key={topic}
                      className={`flex items-center gap-2.5 px-2.5 py-1.5 rounded-md text-xs cursor-pointer transition-colors ${
                        checked
                          ? 'bg-blue-50 text-slate-900 font-semibold'
                          : 'text-slate-700 hover:bg-white'
                      }`}
                    >
                      <input
                        type="checkbox"
                        disabled={running}
                        checked={checked}
                        onChange={() => toggleTopic(topic)}
                        className="accent-[#1D4ED8] rounded"
                      />
                      <span>{topic}</span>
                    </label>
                  );
                })}
              </div>
            </div>
          ))}
        </div>

        {/* Custom Topic Adder */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-2 border-t border-slate-100">
          <input
            type="text"
            disabled={running}
            value={customTopicInput}
            onChange={(e) => setCustomTopicInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleAddCustomTopic();
              }
            }}
            placeholder="Add any custom topic (e.g. Boats & Streams, Indian Polity, Static GK)..."
            className="flex-1 px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#1D4ED8]"
          />
          <button
            type="button"
            disabled={running || customTopicInput.trim().length < 2}
            onClick={handleAddCustomTopic}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 disabled:opacity-50 rounded-lg cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Topic
          </button>
        </div>

        {/* Display any custom topics added */}
        {selectedTopics.some(
          (t) => !BANKING_TOPIC_GROUPS.some((g) => g.topics.includes(t))
        ) && (
          <div className="flex flex-wrap gap-1.5">
            {selectedTopics
              .filter((t) => !BANKING_TOPIC_GROUPS.some((g) => g.topics.includes(t)))
              .map((custom) => (
                <button
                  key={custom}
                  type="button"
                  disabled={running}
                  onClick={() => toggleTopic(custom)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold bg-blue-50 text-[#1D4ED8] border border-blue-200 rounded-md cursor-pointer"
                >
                  <Check className="w-3 h-3" />
                  {custom} ×
                </button>
              ))}
          </div>
        )}
      </section>

      {/* STEP 3 & 4: Volume, 2026 Trends Toggle & Launch */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-5">
        <div className="flex items-center gap-2">
          <span className="w-6 h-6 rounded-full bg-[#1D4ED8] text-white text-xs font-bold flex items-center justify-center">
            3
          </span>
          <h3 className="text-sm font-bold text-slate-900">
            Configure Batch Volume &amp; Latest 2026 Exam Trends
          </h3>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-6 space-y-2.5">
            <label className="text-xs font-semibold text-slate-700">
              Number of Questions to Generate (20 – 1,000)
            </label>
            <div className="flex flex-wrap items-center gap-2">
              {QUANTITY_PRESETS.map((qty) => (
                <button
                  key={qty}
                  type="button"
                  disabled={running}
                  onClick={() => setTotalQuestions(qty)}
                  className={`px-3 py-1.5 text-xs font-mono font-semibold rounded-lg border transition-colors cursor-pointer ${
                    clampedTotal === qty
                      ? 'bg-[#1D4ED8] text-white border-[#1D4ED8]'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-blue-50'
                  }`}
                >
                  {qty}
                </button>
              ))}
              <input
                type="number"
                min={20}
                max={1000}
                step={20}
                disabled={running}
                value={totalQuestions}
                onChange={(e) => setTotalQuestions(Number(e.target.value))}
                className="w-24 px-2.5 py-1.5 text-xs font-mono font-semibold bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#1D4ED8]"
              />
            </div>
            <p className="text-[11px] text-slate-500">
              Automatically split into{' '}
              <strong className="text-slate-800">
                {plannedBatches} safe batch{plannedBatches === 1 ? '' : 'es'}
              </strong>{' '}
              of 20 questions each with duplicate filtering and direct Firestore writes.
            </p>
          </div>

          <div className="lg:col-span-6">
            <label className="flex items-start gap-3 p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 cursor-pointer hover:border-[#1D4ED8]/40 transition-colors">
              <input
                type="checkbox"
                disabled={running}
                checked={includeLatestTrends}
                onChange={(e) => setIncludeLatestTrends(e.target.checked)}
                className="mt-0.5 accent-[#1D4ED8] w-4 h-4 shrink-0"
              />
              <div className="space-y-0.5">
                <span className="text-xs font-bold text-slate-900 inline-flex items-center gap-1.5">
                  <Globe className="w-3.5 h-3.5 text-[#1D4ED8]" />
                  Include Latest 2026 Exam Trends (Google Search Grounding)
                </span>
                <p className="text-[11px] text-slate-600 leading-relaxed">
                  Grounds Banking/Financial Awareness and exam difficulty patterns in live 2026 RBI
                  updates, schemes, and current SBI/IBPS question trends.
                </p>
              </div>
            </label>
          </div>
        </div>

        {/* Action Bar */}
        <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-slate-600">
            Target:{' '}
            <strong className="text-slate-900">
              {selectedTest ? selectedTest.title : 'Select a test above'}
            </strong>
          </div>

          <div className="flex items-center gap-2.5">
            {running ? (
              <button
                type="button"
                onClick={handleStopGeneration}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-xs sm:text-sm font-semibold text-white bg-[#DC2626] hover:bg-red-700 rounded-lg cursor-pointer"
              >
                <Square className="w-3.5 h-3.5 fill-current" />
                Stop After Current Batch
              </button>
            ) : (
              <button
                type="button"
                disabled={!selectedTest || selectedTopics.length === 0}
                onClick={() => void handleStartGeneration()}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-xs sm:text-sm font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-50 rounded-lg transition-colors cursor-pointer"
              >
                <Sparkles className="w-4 h-4" />
                Start Auto-Generation ({clampedTotal} Questions)
              </button>
            )}
          </div>
        </div>
      </section>

      {/* LIVE PROGRESS & RESULTS PANEL */}
      {(running || savedCount > 0 || errorBanner) && (
        <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                {running ? (
                  <Loader2 className="w-4 h-4 text-[#1D4ED8] animate-spin" />
                ) : errorBanner ? (
                  <span className="text-[#DC2626]">Generation Interrupted</span>
                ) : (
                  <CheckCircle2 className="w-4 h-4 text-[#059669]" />
                )}
                <span>
                  Saved {savedCount} / {requestedCount || clampedTotal} questions
                  {totalBatches > 0 ? ` (Batch ${batchIndex} of ${totalBatches})` : ''}
                </span>
              </div>
              <p className="text-xs text-slate-600">{statusMessage}</p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {skippedDuplicates > 0 && (
                <span className="px-2.5 py-1 text-[11px] font-mono font-semibold text-amber-800 bg-amber-50 border border-amber-200 rounded-md">
                  {skippedDuplicates} duplicates skipped
                </span>
              )}
              {latestTestTotal !== null && (
                <span className="px-2.5 py-1 text-[11px] font-mono font-semibold text-slate-700 bg-slate-100 rounded-md">
                  Test Total: {latestTestTotal} Qs
                </span>
              )}
              {completedTestId && (
                <button
                  type="button"
                  onClick={() => onOpenQuestionBankForTest(completedTestId)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-[#059669] hover:bg-emerald-700 rounded-lg cursor-pointer"
                >
                  View Updated Test
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Live Progress Bar */}
          <div className="space-y-1">
            <div className="h-2.5 w-full bg-slate-100 rounded-full overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-300 ${
                  errorBanner ? 'bg-amber-500' : running ? 'bg-[#1D4ED8]' : 'bg-[#059669]'
                }`}
                style={{ width: `${Math.max(running ? 4 : 0, progressPct)}%` }}
              />
            </div>
            <div className="flex items-center justify-between text-[11px] font-mono text-slate-500">
              <span>{progressPct}% complete</span>
              <span>Model: gemini-4-hydrogen · Structured Schema</span>
            </div>
          </div>

          {errorBanner && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-[#DC2626] font-medium">
              {errorBanner}
            </div>
          )}

          {/* Grounded 2026 Sources */}
          {groundedSources.length > 0 && (
            <div className="pt-3 border-t border-slate-100 space-y-1.5">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                2026 Google Search Grounding Sources
              </p>
              <div className="flex flex-wrap gap-2">
                {groundedSources.map((src) => (
                  <a
                    key={src.uri}
                    href={src.uri}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-[#1D4ED8] bg-blue-50 hover:bg-blue-100 rounded-md max-w-xs truncate"
                  >
                    <ExternalLink className="w-3 h-3 shrink-0" />
                    <span className="truncate">{src.title}</span>
                  </a>
                ))}
              </div>
            </div>
          )}

          {/* Newly Added Questions Live Preview */}
          {previewQuestions.length > 0 && (
            <div className="pt-3 border-t border-slate-100 space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Live Preview of Newly Saved Questions (Latest {previewQuestions.length})
                </h4>
              </div>

              <div className="space-y-2.5 max-h-[420px] overflow-y-auto pr-1">
                {previewQuestions.map((q, idx) => {
                  const opts = [q.optionA, q.optionB, q.optionC, q.optionD];
                  return (
                    <div
                      key={q.id}
                      className="border border-slate-200 rounded-lg p-3.5 bg-slate-50/50 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <span className="font-mono font-semibold text-[#1D4ED8]">
                          #{previewQuestions.length - idx} · {q.topic}
                        </span>
                        <span className="font-mono font-semibold text-[#059669]">
                          Ans: {String.fromCharCode(65 + q.correctIndex)}
                        </span>
                      </div>
                      <p className="text-xs font-semibold text-slate-900 whitespace-pre-line">
                        {q.prompt}
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[11px]">
                        {opts.map((opt, optIdx) => (
                          <div
                            key={optIdx}
                            className={`px-2.5 py-1 rounded border ${
                              optIdx === q.correctIndex
                                ? 'bg-emerald-50 border-emerald-300 text-emerald-900 font-semibold'
                                : 'bg-white border-slate-200 text-slate-600'
                            }`}
                          >
                            <span className="font-mono mr-1.5">
                              ({String.fromCharCode(65 + optIdx)})
                            </span>
                            {opt}
                          </div>
                        ))}
                      </div>
                      <p className="text-[11px] text-slate-600 bg-white border border-slate-100 rounded p-2">
                        <strong className="text-slate-800">Shortcut Solution:</strong>{' '}
                        {q.explanation}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
