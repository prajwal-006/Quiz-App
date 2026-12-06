import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  Edit3,
  FileSpreadsheet,
  Loader2,
  Lock,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Unlock,
  Upload,
  X,
} from 'lucide-react';
import {
  addQuestionToTest,
  bulkImportQuestions,
  deleteQuestionFromTest,
  fetchQuestionsForTest,
  generateAiQuestions,
  parseQuestionsCsv,
  publishGeneratedQuestions,
  updateQuestionInTest,
  updateTestFreePreviewCount,
  type ParsedCsvQuestionRow,
} from '../../lib/platformService';
import type {
  Exam,
  GeneratedDraftQuestion,
  MockTest,
  Subject,
  TestQuestion,
} from '../../types/platform';

interface AdminQuestionBankTabProps {
  exams: Exam[];
  subjects: Subject[];
  tests: MockTest[];
  initialTestId?: string;
  onNotify: (message: string, tone?: 'success' | 'error') => void;
}

const OPTION_LETTERS = ['A', 'B', 'C', 'D'] as const;

interface QuestionDraft {
  id?: string;
  topic: string;
  prompt: string;
  options: [string, string, string, string];
  correctIndex: number;
  explanation: string;
}

const EMPTY_Q_DRAFT: QuestionDraft = {
  topic: '',
  prompt: '',
  options: ['', '', '', ''],
  correctIndex: 0,
  explanation: '',
};

export function AdminQuestionBankTab({
  exams,
  subjects,
  tests,
  initialTestId,
  onNotify,
}: AdminQuestionBankTabProps) {
  const [mode, setMode] = useState<'manage' | 'ai' | 'csv'>('manage');
  const [examFilter, setExamFilter] = useState<string>('all');
  const [subjectFilter, setSubjectFilter] = useState<string>('all');
  const [selectedTestId, setSelectedTestId] = useState<string>(initialTestId || tests[0]?.id || '');
  const [topicSearch, setTopicSearch] = useState('');

  const [questions, setQuestions] = useState<TestQuestion[]>([]);
  const [loadingQuestions, setLoadingQuestions] = useState(false);
  const [draft, setDraft] = useState<QuestionDraft | null>(null);
  const [saving, setSaving] = useState(false);
  const [previewCountInput, setPreviewCountInput] = useState<number>(0);
  const [savingPreviewLimit, setSavingPreviewLimit] = useState(false);

  // AI Latest-Trend Generator state
  const [aiExamId, setAiExamId] = useState<string>(exams[0]?.id || '');
  const [aiSubjectId, setAiSubjectId] = useState<string>('');
  const [aiTargetTestId, setAiTargetTestId] = useState<string>(initialTestId || tests[0]?.id || '');
  const [aiTopic, setAiTopic] = useState<string>('Indian Polity — Fundamental Rights & Parliament');
  const [aiCount, setAiCount] = useState<number>(5);
  const [aiDifficulty, setAiDifficulty] = useState<'upsc_prelims' | 'moderate' | 'hard'>(
    'upsc_prelims'
  );
  const [generatingAi, setGeneratingAi] = useState(false);
  const [aiDrafts, setAiDrafts] = useState<GeneratedDraftQuestion[]>([]);
  const [publishingAi, setPublishingAi] = useState(false);

  // CSV uploader state
  const [csvText, setCsvText] = useState('');
  const [csvFallbackTestId, setCsvFallbackTestId] = useState<string>(
    initialTestId || tests[0]?.id || ''
  );
  const [importingCsv, setImportingCsv] = useState(false);

  useEffect(() => {
    if (initialTestId && tests.some((t) => t.id === initialTestId)) {
      setSelectedTestId(initialTestId);
      setCsvFallbackTestId(initialTestId);
      setAiTargetTestId(initialTestId);
    } else if (!selectedTestId && tests.length > 0) {
      setSelectedTestId(tests[0].id);
      setCsvFallbackTestId(tests[0].id);
      setAiTargetTestId(tests[0].id);
    }
  }, [initialTestId, tests, selectedTestId]);

  useEffect(() => {
    if (!aiExamId && exams.length > 0) {
      setAiExamId(exams[0].id);
    }
  }, [aiExamId, exams]);

  const filteredTestsForPicker = useMemo(() => {
    return tests.filter((t) => {
      if (examFilter !== 'all' && t.examId !== examFilter) return false;
      if (subjectFilter !== 'all' && t.subjectId !== subjectFilter) return false;
      return true;
    });
  }, [tests, examFilter, subjectFilter]);

  useEffect(() => {
    if (
      filteredTestsForPicker.length > 0 &&
      !filteredTestsForPicker.some((t) => t.id === selectedTestId)
    ) {
      setSelectedTestId(filteredTestsForPicker[0].id);
    }
  }, [filteredTestsForPicker, selectedTestId]);

  const selectedTest = useMemo(
    () => tests.find((t) => t.id === selectedTestId) ?? null,
    [tests, selectedTestId]
  );

  const loadSelectedTestQuestions = async (target: MockTest | null) => {
    if (!target) {
      setQuestions([]);
      return;
    }
    setLoadingQuestions(true);
    try {
      const list = await fetchQuestionsForTest(target, true);
      setQuestions(list);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to load questions.', 'error');
    } finally {
      setLoadingQuestions(false);
    }
  };

  useEffect(() => {
    void loadSelectedTestQuestions(selectedTest);
    setPreviewCountInput(selectedTest?.freePreviewCount ?? 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedTest?.id, selectedTest?.freePreviewCount]);

  const handleSaveFreePreviewLimit = async (targetCount: number) => {
    if (!selectedTest || selectedTest.isFreeSample) return;
    setSavingPreviewLimit(true);
    try {
      const saved = await updateTestFreePreviewCount(selectedTest, targetCount);
      setPreviewCountInput(saved);
      await loadSelectedTestQuestions(selectedTest);
      onNotify(
        saved === 0
          ? `All questions in "${selectedTest.title}" are now locked until Pass payment.`
          : `First ${saved} question${saved === 1 ? '' : 's'} unlocked for free attempt; remaining locked until Pass payment.`
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not update free preview limit.', 'error');
    } finally {
      setSavingPreviewLimit(false);
    }
  };

  const visibleQuestions = useMemo(() => {
    const q = topicSearch.trim().toLowerCase();
    if (!q) return questions;
    return questions.filter(
      (item) =>
        item.topic.toLowerCase().includes(q) ||
        item.prompt.toLowerCase().includes(q) ||
        item.explanation.toLowerCase().includes(q)
    );
  }, [questions, topicSearch]);

  const handleSaveQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTest || !draft) return;
    if (draft.prompt.trim().length < 5) {
      onNotify('Question prompt must be at least 5 characters.', 'error');
      return;
    }
    if (draft.options.some((o) => o.trim().length < 1)) {
      onNotify('All 4 options (A–D) are required.', 'error');
      return;
    }
    if (draft.explanation.trim().length < 5) {
      onNotify('Please provide a brief explanation (min 5 characters).', 'error');
      return;
    }

    setSaving(true);
    try {
      if (draft.id) {
        await updateQuestionInTest(selectedTest, draft.id, draft);
        onNotify('Question updated.');
      } else {
        await addQuestionToTest(selectedTest, draft, questions.length);
        onNotify('Question added to test.');
      }
      setDraft(null);
      await loadSelectedTestQuestions(selectedTest);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not save question.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteQuestion = async (qId: string) => {
    if (!selectedTest) return;
    try {
      await deleteQuestionFromTest(selectedTest, qId, questions.length);
      setQuestions((prev) => prev.filter((item) => item.id !== qId));
      onNotify('Question removed.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not delete question.', 'error');
    }
  };

  // CSV parsing & preview
  const testsById = useMemo(() => new Map(tests.map((t) => [t.id, t])), [tests]);
  const validTestIdSet = useMemo(() => new Set(tests.map((t) => t.id)), [tests]);

  const parsedRows: ParsedCsvQuestionRow[] = useMemo(() => {
    if (!csvText.trim()) return [];
    return parseQuestionsCsv(csvText, validTestIdSet, csvFallbackTestId || undefined);
  }, [csvText, validTestIdSet, csvFallbackTestId]);

  const validCsvRows = parsedRows.filter((r) => !r.error);
  const invalidCsvRows = parsedRows.filter((r) => Boolean(r.error));

  const handleDownloadSampleCsv = () => {
    const sampleTestId = csvFallbackTestId || tests[0]?.id || 'upsc_gs_full_sample';
    const header =
      'testId,topic,prompt,optionA,optionB,optionC,optionD,correctIndex,explanation';
    const sample1 = `${sampleTestId},Polity,"Which Article of the Indian Constitution deals with the Finance Commission?","Article 263","Article 280","Article 315","Article 324",1,"Article 280 provides for the constitution of a Finance Commission every five years."`;
    const sample2 = `${sampleTestId},Economy,"Which institution releases the Financial Stability Report in India?","SEBI","NITI Aayog","Reserve Bank of India","Ministry of Commerce",2,"The Reserve Bank of India publishes the biannual Financial Stability Report."`;
    const blob = new Blob([[header, sample1, sample2].join('\n')], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'scorevault_questions_template.csv';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  // AI Question Generator handlers
  const handleGenerateAi = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetTest = testsById.get(aiTargetTestId);
    if (!targetTest) {
      onNotify('Please select a target mock test before generating questions.', 'error');
      return;
    }
    const examObj = exams.find((ex) => ex.id === (aiExamId || targetTest.examId));
    const subObj = subjects.find((s) => s.id === (aiSubjectId || targetTest.subjectId));

    setGeneratingAi(true);
    try {
      const generated = await generateAiQuestions({
        examName: examObj?.name || 'UPSC Civil Services (CSE)',
        subjectName: subObj?.name || targetTest.sectionLabel || 'General Studies',
        topic: aiTopic.trim() || subObj?.name || 'General Studies',
        count: Math.max(1, Math.min(20, Math.floor(aiCount))),
        difficulty: aiDifficulty,
      });
      if (generated.length === 0) {
        onNotify('No questions were returned. Please try again with a clearer topic.', 'error');
      } else {
        setAiDrafts(generated);
        onNotify(
          `Drafted ${generated.length} latest-trend question(s). Review & click Approve & Publish.`
        );
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'AI question generation failed.', 'error');
    } finally {
      setGeneratingAi(false);
    }
  };

  const handlePublishAiDrafts = async () => {
    const targetTest = testsById.get(aiTargetTestId);
    if (!targetTest || aiDrafts.length === 0) return;

    const invalid = aiDrafts.find(
      (q) =>
        q.prompt.trim().length < 5 ||
        q.options.some((o) => o.trim().length < 1) ||
        q.explanation.trim().length < 5
    );
    if (invalid) {
      onNotify('Every drafted question needs a prompt, 4 options, and an explanation.', 'error');
      return;
    }

    setPublishingAi(true);
    try {
      const count = await publishGeneratedQuestions(targetTest, aiDrafts);
      onNotify(`Published ${count} AI-drafted question(s) directly into "${targetTest.title}".`);
      setAiDrafts([]);
      setSelectedTestId(targetTest.id);
      await loadSelectedTestQuestions(targetTest);
      setMode('manage');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not publish drafted questions.', 'error');
    } finally {
      setPublishingAi(false);
    }
  };

  const handleCsvFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setCsvText(reader.result);
      }
    };
    reader.readAsText(file);
  };

  const handleImportCsv = async () => {
    if (validCsvRows.length === 0) {
      onNotify('No valid CSV rows ready to import.', 'error');
      return;
    }
    setImportingCsv(true);
    try {
      const importedCount = await bulkImportQuestions(parsedRows, testsById);
      onNotify(`Imported ${importedCount} question(s) into Firestore.`);
      setCsvText('');
      if (selectedTest) {
        await loadSelectedTestQuestions(selectedTest);
      }
      setMode('manage');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'CSV import failed.', 'error');
    } finally {
      setImportingCsv(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900">
            AI Generator, Question Bank & CSV Uploader
          </h2>
          <p className="text-sm text-slate-600 mt-0.5">
            Draft latest-trend analytical MCQs with AI, edit manually, or bulk-import via CSV.
          </p>
        </div>

        <div className="inline-flex flex-wrap bg-slate-100 p-1 rounded-lg border border-slate-200 self-start">
          <button
            type="button"
            onClick={() => setMode('manage')}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
              mode === 'manage' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            Question Manager
          </button>
          <button
            type="button"
            onClick={() => setMode('ai')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
              mode === 'ai' ? 'bg-white text-[#1D4ED8] shadow-xs' : 'text-slate-600'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            AI Question Generator
          </button>
          <button
            type="button"
            onClick={() => setMode('csv')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
              mode === 'csv' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            CSV Bulk Uploader
          </button>
        </div>
      </div>

      {/* ================================================================== */}
      {/* QUESTION MANAGER MODE                                              */}
      {/* ================================================================== */}
      {mode === 'manage' && (
        <div className="space-y-5">
          {/* Filter Bar */}
          <div className="bg-white border border-slate-200 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                Filter Exam
              </label>
              <select
                value={examFilter}
                onChange={(e) => {
                  setExamFilter(e.target.value);
                  setSubjectFilter('all');
                }}
                className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg"
              >
                <option value="all">All Exams</option>
                {exams.map((ex) => (
                  <option key={ex.id} value={ex.id}>
                    {ex.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                Filter Subject
              </label>
              <select
                value={subjectFilter}
                onChange={(e) => setSubjectFilter(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg"
              >
                <option value="all">All Subjects</option>
                {subjects
                  .filter(
                    (s) => examFilter === 'all' || s.examId === examFilter || s.examId === 'global'
                  )
                  .map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                Active Mock Test
              </label>
              <select
                value={selectedTestId}
                onChange={(e) => setSelectedTestId(e.target.value)}
                className="w-full px-3 py-2 text-xs font-medium bg-white border border-slate-200 rounded-lg"
              >
                {filteredTestsForPicker.length === 0 ? (
                  <option value="">No tests match filter</option>
                ) : (
                  filteredTestsForPicker.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.title} ({t.questionCount} Qs)
                    </option>
                  ))
                )}
              </select>
            </div>
          </div>

          {/* Per-Test Free Attempt Access Control (Main Admin & Authorized Sub-Admins) */}
          {selectedTest && (
            <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <div
                  className={`p-2 rounded-lg shrink-0 ${
                    selectedTest.isFreeSample
                      ? 'bg-emerald-50 text-[#059669]'
                      : (selectedTest.freePreviewCount ?? 0) > 0
                      ? 'bg-blue-50 text-[#1D4ED8]'
                      : 'bg-amber-50 text-[#D97706]'
                  }`}
                >
                  {selectedTest.isFreeSample || (selectedTest.freePreviewCount ?? 0) > 0 ? (
                    <Unlock className="w-4 h-4" />
                  ) : (
                    <Lock className="w-4 h-4" />
                  )}
                </div>
                <div>
                  <p className="text-xs font-bold text-slate-900">
                    Free Attempt Question Access Control
                  </p>
                  <p className="text-[11px] text-slate-600 mt-0.5">
                    {selectedTest.isFreeSample
                      ? 'This entire test is marked as a Full Free Sample (all questions unlocked).'
                      : (selectedTest.freePreviewCount ?? 0) > 0
                      ? `Learners without a Pass can attempt Questions 1–${Math.min(
                          selectedTest.freePreviewCount ?? 0,
                          questions.length || selectedTest.questionCount
                        )} free. Questions ${(selectedTest.freePreviewCount ?? 0) + 1}+ remain locked until payment.`
                      : 'All questions are currently locked for non-Pass users. Set 1, 2, or more free preview questions to let learners try before paying.'}
                  </p>
                </div>
              </div>

              {!selectedTest.isFreeSample && (
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {[0, 1, 2, 3, 5].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      disabled={savingPreviewLimit}
                      onClick={() => void handleSaveFreePreviewLimit(preset)}
                      className={`px-2.5 py-1.5 text-xs font-mono font-semibold rounded-lg border transition-colors cursor-pointer disabled:opacity-50 ${
                        (selectedTest.freePreviewCount ?? 0) === preset
                          ? 'bg-[#1D4ED8] text-white border-[#1D4ED8]'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-white hover:border-slate-300'
                      }`}
                    >
                      {preset === 0 ? 'Lock All' : `${preset} Free`}
                    </button>
                  ))}
                  <div className="inline-flex items-center gap-1.5 pl-1 border-l border-slate-200">
                    <input
                      type="number"
                      min={0}
                      max={Math.max(100, questions.length)}
                      value={previewCountInput}
                      onChange={(e) =>
                        setPreviewCountInput(
                          Math.max(0, Math.min(100, Math.floor(Number(e.target.value) || 0)))
                        )
                      }
                      aria-label="Custom free preview question count"
                      className="w-16 px-2 py-1.5 text-xs font-mono text-center bg-white border border-slate-300 rounded-lg"
                    />
                    <button
                      type="button"
                      disabled={
                        savingPreviewLimit ||
                        previewCountInput === (selectedTest.freePreviewCount ?? 0)
                      }
                      onClick={() => void handleSaveFreePreviewLimit(previewCountInput)}
                      className="px-3 py-1.5 text-xs font-semibold text-white bg-[#0F172A] hover:bg-slate-800 disabled:opacity-40 rounded-lg cursor-pointer"
                    >
                      {savingPreviewLimit ? 'Saving...' : 'Apply'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={topicSearch}
                onChange={(e) => setTopicSearch(e.target.value)}
                placeholder="Search by topic tag or question text..."
                className="w-full pl-9 pr-3 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#1D4ED8]"
              />
            </div>

            <button
              type="button"
              disabled={!selectedTest}
              onClick={() => setDraft({ ...EMPTY_Q_DRAFT, options: ['', '', '', ''] })}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:bg-slate-300 rounded-lg cursor-pointer self-start sm:self-auto"
            >
              <Plus className="w-4 h-4" />
              Add Question
            </button>
          </div>

          {/* Add / Edit Question Form */}
          {draft && selectedTest && (
            <form
              onSubmit={(e) => void handleSaveQuestion(e)}
              className="bg-white border border-[#1D4ED8]/40 rounded-xl p-6 space-y-4"
            >
              <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                <h3 className="text-sm font-bold text-slate-900">
                  {draft.id ? 'Edit Question' : `Add Question to "${selectedTest.title}"`}
                </h3>
                <button
                  type="button"
                  onClick={() => setDraft(null)}
                  className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Topic Tag (Used in Weak-Area Analytics)
                  </label>
                  <input
                    type="text"
                    required
                    value={draft.topic}
                    onChange={(e) => setDraft({ ...draft, topic: e.target.value })}
                    placeholder="e.g., Polity, Economy, Quant, Reasoning"
                    className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#1D4ED8]"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Question Prompt
                  </label>
                  <textarea
                    rows={2}
                    required
                    value={draft.prompt}
                    onChange={(e) => setDraft({ ...draft, prompt: e.target.value })}
                    placeholder="Enter the full MCQ question statement..."
                    className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#1D4ED8]"
                  />
                </div>
              </div>

              <div className="space-y-2.5">
                <p className="text-xs font-semibold text-slate-700">
                  Options (Select the radio button for the correct answer)
                </p>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {OPTION_LETTERS.map((letter, idx) => (
                    <div
                      key={letter}
                      className={`flex items-center gap-2.5 p-2.5 rounded-lg border ${
                        draft.correctIndex === idx
                          ? 'border-[#059669] bg-emerald-50/40'
                          : 'border-slate-200 bg-white'
                      }`}
                    >
                      <input
                        type="radio"
                        name="correctIndex"
                        checked={draft.correctIndex === idx}
                        onChange={() => setDraft({ ...draft, correctIndex: idx })}
                        className="w-4 h-4 accent-[#059669] shrink-0 cursor-pointer"
                        aria-label={`Mark Option ${letter} as correct`}
                      />
                      <span className="font-mono text-xs font-bold text-slate-500 w-4">
                        {letter}
                      </span>
                      <input
                        type="text"
                        required
                        value={draft.options[idx]}
                        onChange={(e) => {
                          const next: [string, string, string, string] = [...draft.options] as [
                            string,
                            string,
                            string,
                            string,
                          ];
                          next[idx] = e.target.value;
                          setDraft({ ...draft, options: next });
                        }}
                        placeholder={`Option ${letter}`}
                        className="flex-1 text-sm bg-transparent focus:outline-none"
                      />
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Detailed Solution / Explanation
                </label>
                <textarea
                  rows={2}
                  required
                  value={draft.explanation}
                  onChange={(e) => setDraft({ ...draft, explanation: e.target.value })}
                  placeholder="Explain why the correct option is right..."
                  className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#1D4ED8]"
                />
              </div>

              <div className="flex justify-end gap-3 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setDraft(null)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 text-xs font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-60 rounded-lg cursor-pointer"
                >
                  {saving ? 'Saving...' : 'Save Question'}
                </button>
              </div>
            </form>
          )}

          {/* Question List */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            {loadingQuestions ? (
              <div className="p-10 flex items-center justify-center gap-2 text-sm text-slate-500">
                <Loader2 className="w-4 h-4 animate-spin text-[#1D4ED8]" />
                Loading questions...
              </div>
            ) : !selectedTest ? (
              <p className="p-8 text-sm text-slate-500 text-center">
                Create or select a mock test to manage its questions.
              </p>
            ) : visibleQuestions.length === 0 ? (
              <p className="p-8 text-sm text-slate-500 text-center">
                No questions found for "{selectedTest.title}". Click "Add Question" or switch to CSV
                Bulk Uploader.
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {visibleQuestions.map((q, idx) => (
                  <div key={q.id} className="p-5 space-y-3">
                    <div className="flex items-start justify-between gap-4">
                      <div>
                        <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-slate-500">
                          <span>
                            Q{idx + 1} · <span className="font-semibold text-[#1D4ED8]">{q.topic}</span>
                          </span>
                          {!selectedTest.isFreeSample && (
                            <span
                              className={`inline-flex items-center gap-1 font-sans text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded ${
                                idx < (selectedTest.freePreviewCount ?? 0)
                                  ? 'bg-emerald-50 text-[#059669] border border-emerald-200'
                                  : 'bg-amber-50 text-[#B45309] border border-amber-200'
                              }`}
                            >
                              {idx < (selectedTest.freePreviewCount ?? 0) ? (
                                <>
                                  <Unlock className="w-2.5 h-2.5" />
                                  Free Preview
                                </>
                              ) : (
                                <>
                                  <Lock className="w-2.5 h-2.5" />
                                  Locked · Pass Only
                                </>
                              )}
                            </span>
                          )}
                        </div>
                        <p className="text-sm font-semibold text-slate-900 mt-1 whitespace-pre-line">
                          {q.prompt}
                        </p>
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            setDraft({
                              id: q.id,
                              topic: q.topic,
                              prompt: q.prompt,
                              options: [...q.options] as [string, string, string, string],
                              correctIndex: q.correctIndex,
                              explanation: q.explanation,
                            })
                          }
                          className="inline-flex items-center gap-1 text-xs font-semibold text-[#1D4ED8] cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteQuestion(q.id)}
                          className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-[#DC2626] cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Delete
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                      {q.options.map((opt, optIdx) => (
                        <div
                          key={optIdx}
                          className={`px-3 py-2 rounded-lg border ${
                            optIdx === q.correctIndex
                              ? 'border-[#059669]/40 bg-emerald-50/50 text-slate-900 font-semibold'
                              : 'border-slate-100 bg-slate-50/60 text-slate-600'
                          }`}
                        >
                          <span className="font-mono mr-2">{OPTION_LETTERS[optIdx]}.</span>
                          {opt}
                        </div>
                      ))}
                    </div>

                    <p className="text-xs text-slate-600">
                      <span className="font-semibold text-slate-800">Explanation:</span>{' '}
                      {q.explanation}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ================================================================== */}
      {/* AI LATEST-TREND QUESTION GENERATOR MODE                            */}
      {/* ================================================================== */}
      {mode === 'ai' && (
        <div className="space-y-6">
          <form
            onSubmit={(e) => void handleGenerateAi(e)}
            className="bg-white border border-slate-200 rounded-xl p-6 space-y-5"
          >
            <div className="pb-4 border-b border-slate-100">
              <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#1D4ED8] mb-1">
                <Sparkles className="w-4 h-4" />
                Latest UPSC 2023–2025 & Modern Exam Pattern Engine
              </div>
              <h3 className="text-base font-bold text-slate-900">
                Auto-Generate Analytical MCQs with Explanations
              </h3>
              <p className="text-xs text-slate-600 mt-1">
                Generates Statement-I / Statement-II, &ldquo;How many of the above pairs are
                correctly matched&rdquo;, and multi-statement elimination questions. Review and edit
                every draft before publishing to Firestore.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Exam</label>
                <select
                  value={aiExamId}
                  onChange={(e) => {
                    const nextExamId = e.target.value;
                    setAiExamId(nextExamId);
                    setAiSubjectId('');
                    const firstTest = tests.find((t) => t.examId === nextExamId);
                    if (firstTest) setAiTargetTestId(firstTest.id);
                  }}
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
                >
                  {exams.map((ex) => (
                    <option key={ex.id} value={ex.id}>
                      {ex.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Subject
                </label>
                <select
                  value={aiSubjectId}
                  onChange={(e) => setAiSubjectId(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
                >
                  <option value="">Mixed / Auto from Test</option>
                  {subjects
                    .filter((s) => !aiExamId || s.examId === aiExamId || s.examId === 'global')
                    .map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Target Mock Test (Destination)
                </label>
                <select
                  required
                  value={aiTargetTestId}
                  onChange={(e) => setAiTargetTestId(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-medium bg-white border border-slate-300 rounded-lg"
                >
                  {tests.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.title} ({t.questionCount} Qs)
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Topic / Focus Area
                </label>
                <input
                  type="text"
                  required
                  value={aiTopic}
                  onChange={(e) => setAiTopic(e.target.value)}
                  placeholder="e.g., Monetary Policy & RBI Tools, Wetlands & Ramsar Sites, Data Interpretation"
                  className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#1D4ED8]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Difficulty / Style
                </label>
                <select
                  value={aiDifficulty}
                  onChange={(e) =>
                    setAiDifficulty(e.target.value as 'upsc_prelims' | 'moderate' | 'hard')
                  }
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
                >
                  <option value="upsc_prelims">UPSC Prelims (Latest Pair / Statement Trend)</option>
                  <option value="moderate">Moderate Standard (SSC / Banking Prelims)</option>
                  <option value="hard">Hard Analytical (Mains / PO Level)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Count (1–20)
                </label>
                <input
                  type="number"
                  min={1}
                  max={20}
                  value={aiCount}
                  onChange={(e) => setAiCount(Number(e.target.value))}
                  className="w-full px-3.5 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                />
              </div>
            </div>

            <div className="flex justify-end pt-2 border-t border-slate-100">
              <button
                type="submit"
                disabled={generatingAi || !aiTargetTestId}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-60 rounded-lg cursor-pointer"
              >
                {generatingAi ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Generating {aiCount} Latest-Trend Questions...
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4" />
                    Auto-Generate Questions (Latest Trend)
                  </>
                )}
              </button>
            </div>
          </form>

          {/* Editable AI Draft Preview & One-Click Approve/Publish Panel */}
          {aiDrafts.length > 0 && (
            <div className="bg-white border border-[#1D4ED8]/40 rounded-xl overflow-hidden">
              <div className="px-6 py-4 bg-blue-50/50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    Review & Edit Generated Questions ({aiDrafts.length})
                  </h3>
                  <p className="text-xs text-slate-600 mt-0.5">
                    Publishing into:{' '}
                    <span className="font-semibold text-slate-900">
                      {testsById.get(aiTargetTestId)?.title || aiTargetTestId}
                    </span>
                  </p>
                </div>

                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setAiDrafts([])}
                    disabled={publishingAi}
                    className="px-3.5 py-2 text-xs font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
                  >
                    Discard All
                  </button>
                  <button
                    type="button"
                    disabled={publishingAi}
                    onClick={() => void handlePublishAiDrafts()}
                    className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#059669] hover:bg-emerald-700 disabled:opacity-60 rounded-lg cursor-pointer"
                  >
                    {publishingAi ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        Publishing...
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Approve & Publish All ({aiDrafts.length})
                      </>
                    )}
                  </button>
                </div>
              </div>

              <div className="divide-y divide-slate-200">
                {aiDrafts.map((q, qIdx) => (
                  <div key={qIdx} className="p-6 space-y-4">
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5 flex-1">
                        <span className="font-mono text-xs font-bold text-[#1D4ED8]">
                          Draft Q{qIdx + 1}
                        </span>
                        <input
                          type="text"
                          value={q.topic}
                          onChange={(e) => {
                            const next = [...aiDrafts];
                            next[qIdx] = { ...next[qIdx], topic: e.target.value };
                            setAiDrafts(next);
                          }}
                          className="px-2.5 py-1 text-xs font-medium border border-slate-200 rounded-md focus:outline-none focus:border-[#1D4ED8]"
                          placeholder="Topic tag"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => setAiDrafts((prev) => prev.filter((_, i) => i !== qIdx))}
                        className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-[#DC2626] cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Remove
                      </button>
                    </div>

                    <textarea
                      rows={4}
                      value={q.prompt}
                      onChange={(e) => {
                        const next = [...aiDrafts];
                        next[qIdx] = { ...next[qIdx], prompt: e.target.value };
                        setAiDrafts(next);
                      }}
                      className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#1D4ED8]"
                    />

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                      {OPTION_LETTERS.map((letter, optIdx) => (
                        <div
                          key={letter}
                          className={`flex items-center gap-2 p-2.5 rounded-lg border ${
                            q.correctIndex === optIdx
                              ? 'border-[#059669] bg-emerald-50/40'
                              : 'border-slate-200 bg-white'
                          }`}
                        >
                          <input
                            type="radio"
                            name={`ai-correct-${qIdx}`}
                            checked={q.correctIndex === optIdx}
                            onChange={() => {
                              const next = [...aiDrafts];
                              next[qIdx] = { ...next[qIdx], correctIndex: optIdx };
                              setAiDrafts(next);
                            }}
                            className="w-4 h-4 accent-[#059669] shrink-0 cursor-pointer"
                          />
                          <span className="font-mono text-xs font-bold text-slate-500">
                            {letter}
                          </span>
                          <input
                            type="text"
                            value={q.options[optIdx] || ''}
                            onChange={(e) => {
                              const next = [...aiDrafts];
                              const nextOpts: [string, string, string, string] = [
                                ...next[qIdx].options,
                              ] as [string, string, string, string];
                              nextOpts[optIdx] = e.target.value;
                              next[qIdx] = { ...next[qIdx], options: nextOpts };
                              setAiDrafts(next);
                            }}
                            className="flex-1 text-xs bg-transparent focus:outline-none"
                          />
                        </div>
                      ))}
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                        Explanation
                      </label>
                      <textarea
                        rows={2}
                        value={q.explanation}
                        onChange={(e) => {
                          const next = [...aiDrafts];
                          next[qIdx] = { ...next[qIdx], explanation: e.target.value };
                          setAiDrafts(next);
                        }}
                        className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-[#1D4ED8]"
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ================================================================== */}
      {/* CSV BULK UPLOADER MODE                                             */}
      {/* ================================================================== */}
      {mode === 'csv' && (
        <div className="space-y-5">
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-100">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Bulk Import Questions from CSV
                </h3>
                <p className="text-xs text-slate-600 mt-0.5">
                  Columns:{' '}
                  <code className="font-mono text-slate-800">
                    testId,topic,prompt,optionA,optionB,optionC,optionD,correctIndex,explanation
                  </code>{' '}
                  (correctIndex accepts 0–3 or A–D).
                </p>
              </div>
              <button
                type="button"
                onClick={handleDownloadSampleCsv}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                Download Sample CSV
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Default Target Test (Used if CSV testId cell is blank)
                </label>
                <select
                  value={csvFallbackTestId}
                  onChange={(e) => setCsvFallbackTestId(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
                >
                  {tests.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.title} (ID: {t.id})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Upload .csv File
                </label>
                <label className="flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold text-[#1D4ED8] bg-blue-50 hover:bg-blue-100 border border-dashed border-[#1D4ED8]/40 rounded-lg cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  Choose CSV File
                  <input
                    type="file"
                    accept=".csv,text/csv"
                    onChange={handleCsvFileUpload}
                    className="hidden"
                  />
                </label>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Or Paste CSV Content Directly
              </label>
              <textarea
                rows={7}
                value={csvText}
                onChange={(e) => setCsvText(e.target.value)}
                placeholder="testId,topic,prompt,optionA,optionB,optionC,optionD,correctIndex,explanation"
                className="w-full px-3.5 py-2.5 text-xs font-mono bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:border-[#1D4ED8]"
              />
            </div>

            {/* Validation Preview */}
            {parsedRows.length > 0 && (
              <div className="space-y-3 pt-2 border-t border-slate-100">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-4 text-xs font-mono tabular-nums">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-[#059669]">
                      <CheckCircle2 className="w-4 h-4" />
                      {validCsvRows.length} Valid
                    </span>
                    {invalidCsvRows.length > 0 && (
                      <span className="inline-flex items-center gap-1.5 font-semibold text-[#DC2626]">
                        <AlertCircle className="w-4 h-4" />
                        {invalidCsvRows.length} With Errors
                      </span>
                    )}
                  </div>

                  <button
                    type="button"
                    disabled={validCsvRows.length === 0 || importingCsv}
                    onClick={() => void handleImportCsv()}
                    className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:bg-slate-300 rounded-lg cursor-pointer"
                  >
                    {importingCsv ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        Importing...
                      </>
                    ) : (
                      <>Import {validCsvRows.length} Valid Question(s)</>
                    )}
                  </button>
                </div>

                <div className="overflow-x-auto border border-slate-200 rounded-lg max-h-72 overflow-y-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-slate-600 border-b border-slate-200 sticky top-0">
                      <tr>
                        <th className="px-3 py-2 font-semibold">Row</th>
                        <th className="px-3 py-2 font-semibold">Status</th>
                        <th className="px-3 py-2 font-semibold">Test ID</th>
                        <th className="px-3 py-2 font-semibold">Topic</th>
                        <th className="px-3 py-2 font-semibold">Prompt</th>
                        <th className="px-3 py-2 font-semibold">Ans</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {parsedRows.map((row) => (
                        <tr
                          key={row.rowNumber}
                          className={row.error ? 'bg-red-50/50' : 'bg-white'}
                        >
                          <td className="px-3 py-2 font-mono text-slate-500">{row.rowNumber}</td>
                          <td className="px-3 py-2">
                            {row.error ? (
                              <span className="text-[#DC2626] font-semibold">{row.error}</span>
                            ) : (
                              <span className="text-[#059669] font-semibold">Ready</span>
                            )}
                          </td>
                          <td className="px-3 py-2 font-mono text-slate-700">{row.testId}</td>
                          <td className="px-3 py-2 text-slate-700">{row.topic}</td>
                          <td className="px-3 py-2 text-slate-800 max-w-xs truncate">
                            {row.prompt}
                          </td>
                          <td className="px-3 py-2 font-mono font-semibold text-slate-900">
                            {OPTION_LETTERS[row.correctIndex] ?? row.correctIndex}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
