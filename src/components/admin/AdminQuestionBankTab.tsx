import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  Edit3,
  FileSpreadsheet,
  Loader2,
  Plus,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  addQuestionToTest,
  bulkImportQuestions,
  deleteQuestionFromTest,
  fetchQuestionsForTest,
  parseQuestionsCsv,
  updateQuestionInTest,
  type ParsedCsvQuestionRow,
} from '../../lib/platformService';
import type { Exam, MockTest, Subject, TestQuestion } from '../../types/platform';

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
  const [mode, setMode] = useState<'manage' | 'csv'>('manage');
  const [examFilter, setExamFilter] = useState<string>('all');
  const [subjectFilter, setSubjectFilter] = useState<string>('all');
  const [selectedTestId, setSelectedTestId] = useState<string>(initialTestId || tests[0]?.id || '');
  const [topicSearch, setTopicSearch] = useState('');

  const [questions, setQuestions] = useState<TestQuestion[]>([]);
  const [loadingQuestions, setLoadingQuestions] = useState(false);
  const [draft, setDraft] = useState<QuestionDraft | null>(null);
  const [saving, setSaving] = useState(false);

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
    } else if (!selectedTestId && tests.length > 0) {
      setSelectedTestId(tests[0].id);
      setCsvFallbackTestId(tests[0].id);
    }
  }, [initialTestId, tests, selectedTestId]);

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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedTest?.id]);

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
    link.download = 'prashna_questions_template.csv';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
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
          <h2 className="text-xl font-bold text-slate-900">Question Bank & CSV Uploader</h2>
          <p className="text-sm text-slate-600 mt-0.5">
            Add topic-tagged MCQs with explanations, or bulk-import hundreds of questions via CSV.
          </p>
        </div>

        <div className="inline-flex bg-slate-100 p-1 rounded-lg border border-slate-200 self-start">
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
                        <p className="text-xs font-mono text-slate-500">
                          Q{idx + 1} · <span className="font-semibold text-[#1D4ED8]">{q.topic}</span>
                        </p>
                        <p className="text-sm font-semibold text-slate-900 mt-1">{q.prompt}</p>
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
