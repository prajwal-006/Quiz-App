import { useMemo, useState } from 'react';
import {
  CheckSquare,
  Copy,
  Edit3,
  Eye,
  EyeOff,
  FileQuestion,
  Plus,
  Search,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import {
  bulkUpdateTestPublish,
  deleteExam,
  deleteSubject,
  deleteTestWithQuestions,
  duplicateTest,
  upsertExam,
  upsertSubject,
  upsertTest,
} from '../../lib/platformService';
import type { Exam, MockTest, Subject, TestType } from '../../types/platform';
import { COVER_OPTIONS } from '../QuizCover';

interface AdminCurriculumTabProps {
  exams: Exam[];
  subjects: Subject[];
  tests: MockTest[];
  onOpenQuestionBankForTest: (testId: string) => void;
  onNotify: (message: string, tone?: 'success' | 'error') => void;
}

type SubTab = 'exams' | 'subjects' | 'tests';

interface ExamDraft {
  id?: string;
  name: string;
  shortCode: string;
  description: string;
  badgeText: string;
  coverKey: string;
  isActive: boolean;
  sortOrder: number;
}

interface SubjectDraft {
  id?: string;
  examId: string;
  name: string;
  description: string;
  sortOrder: number;
}

interface TestDraft {
  id?: string;
  examId: string;
  subjectId: string;
  title: string;
  description: string;
  testType: TestType;
  sectionLabel: string;
  durationMinutes: number;
  positiveMarks: number;
  negativeMarks: number;
  isFreeSample: boolean;
  isPublished: boolean;
  benchmarkAvgScore: number;
  benchmarkTopperScore: number;
}

export function AdminCurriculumTab({
  exams,
  subjects,
  tests,
  onOpenQuestionBankForTest,
  onNotify,
}: AdminCurriculumTabProps) {
  const [subTab, setSubTab] = useState<SubTab>('tests');

  // Exam state
  const [examDraft, setExamDraft] = useState<ExamDraft | null>(null);
  const [confirmDeleteExamId, setConfirmDeleteExamId] = useState<string | null>(null);

  // Subject state
  const [subjectDraft, setSubjectDraft] = useState<SubjectDraft | null>(null);
  const [subjectExamFilter, setSubjectExamFilter] = useState<string>('all');
  const [confirmDeleteSubjectId, setConfirmDeleteSubjectId] = useState<string | null>(null);

  // Test state
  const [testDraft, setTestDraft] = useState<TestDraft | null>(null);
  const [testSearch, setTestSearch] = useState('');
  const [testExamFilter, setTestExamFilter] = useState<string>('all');
  const [testTypeFilter, setTestTypeFilter] = useState<'all' | TestType>('all');
  const [selectedTestIds, setSelectedTestIds] = useState<string[]>([]);
  const [confirmDeleteTestId, setConfirmDeleteTestId] = useState<string | null>(null);

  const [saving, setSaving] = useState(false);

  const examsById = useMemo(() => new Map(exams.map((e) => [e.id, e])), [exams]);
  const subjectsById = useMemo(() => new Map(subjects.map((s) => [s.id, s])), [subjects]);

  const filteredSubjects = useMemo(() => {
    if (subjectExamFilter === 'all') return subjects;
    return subjects.filter((s) => s.examId === subjectExamFilter);
  }, [subjects, subjectExamFilter]);

  const filteredTests = useMemo(() => {
    const q = testSearch.trim().toLowerCase();
    return tests.filter((t) => {
      if (testExamFilter !== 'all' && t.examId !== testExamFilter) return false;
      if (testTypeFilter !== 'all' && t.testType !== testTypeFilter) return false;
      if (!q) return true;
      return (
        t.title.toLowerCase().includes(q) ||
        t.sectionLabel.toLowerCase().includes(q) ||
        (examsById.get(t.examId)?.name.toLowerCase().includes(q) ?? false)
      );
    });
  }, [tests, testSearch, testExamFilter, testTypeFilter, examsById]);

  const toggleTestSelection = (id: string) => {
    setSelectedTestIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const toggleSelectAllVisible = () => {
    const visibleIds = filteredTests.map((t) => t.id);
    const allSelected =
      visibleIds.length > 0 && visibleIds.every((id) => selectedTestIds.includes(id));
    if (allSelected) {
      setSelectedTestIds((prev) => prev.filter((id) => !visibleIds.includes(id)));
    } else {
      setSelectedTestIds(Array.from(new Set([...selectedTestIds, ...visibleIds])));
    }
  };

  // --- Exam Handlers ---
  const handleSaveExam = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!examDraft) return;
    if (examDraft.name.trim().length < 2 || examDraft.shortCode.trim().length < 2) {
      onNotify('Exam name and short code are required.', 'error');
      return;
    }
    setSaving(true);
    try {
      await upsertExam(examDraft);
      onNotify(examDraft.id ? 'Exam updated.' : 'Exam created.');
      setExamDraft(null);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not save exam.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteExam = async (exam: Exam) => {
    try {
      await deleteExam(exam.id);
      setConfirmDeleteExamId(null);
      onNotify(`Deleted exam "${exam.name}".`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not delete exam.', 'error');
    }
  };

  // --- Subject Handlers ---
  const handleSaveSubject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subjectDraft) return;
    if (subjectDraft.name.trim().length < 2) {
      onNotify('Subject name must be at least 2 characters.', 'error');
      return;
    }
    setSaving(true);
    try {
      await upsertSubject(subjectDraft);
      onNotify(subjectDraft.id ? 'Subject updated.' : 'Subject added.');
      setSubjectDraft(null);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not save subject.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteSubject = async (subject: Subject) => {
    try {
      await deleteSubject(subject.id);
      setConfirmDeleteSubjectId(null);
      onNotify(`Deleted subject "${subject.name}".`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not delete subject.', 'error');
    }
  };

  // --- Test Handlers ---
  const handleSaveTest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!testDraft) return;
    if (!testDraft.examId) {
      onNotify('Please create or select an Exam first.', 'error');
      return;
    }
    if (testDraft.title.trim().length < 3) {
      onNotify('Test title must be at least 3 characters.', 'error');
      return;
    }
    setSaving(true);
    try {
      await upsertTest(testDraft);
      onNotify(testDraft.id ? 'Mock test updated.' : 'New mock test created.');
      setTestDraft(null);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not save test.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDuplicateTest = async (test: MockTest) => {
    try {
      await duplicateTest(test);
      onNotify(`Duplicated "${test.title}" as an unpublished draft.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not duplicate test.', 'error');
    }
  };

  const handleDeleteTest = async (test: MockTest) => {
    try {
      await deleteTestWithQuestions(test.id);
      setConfirmDeleteTestId(null);
      setSelectedTestIds((prev) => prev.filter((id) => id !== test.id));
      onNotify(`Deleted "${test.title}" and its questions.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not delete test.', 'error');
    }
  };

  const handleBulkPublish = async (publish: boolean) => {
    if (selectedTestIds.length === 0) return;
    setSaving(true);
    try {
      await bulkUpdateTestPublish(selectedTestIds, publish);
      onNotify(
        `${publish ? 'Published' : 'Unpublished'} ${selectedTestIds.length} selected test(s).`
      );
      setSelectedTestIds([]);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Bulk action failed.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleBulkDelete = async () => {
    if (selectedTestIds.length === 0) return;
    setSaving(true);
    try {
      for (const id of selectedTestIds) {
        await deleteTestWithQuestions(id);
      }
      onNotify(`Deleted ${selectedTestIds.length} test(s).`);
      setSelectedTestIds([]);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Bulk delete failed.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const subjectsForDraftExam = useMemo(() => {
    if (!testDraft) return [];
    return subjects.filter((s) => s.examId === testDraft.examId || s.examId === 'global');
  }, [subjects, testDraft]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Exams, Subjects & Tests Builder</h2>
          <p className="text-sm text-slate-600 mt-0.5">
            Create unlimited exam tracks, organize subjects, and publish Full-Length, Sectional, or Subject-Wise tests.
          </p>
        </div>

        {/* Sub-tab Switcher */}
        <div className="inline-flex bg-slate-100 p-1 rounded-lg border border-slate-200 self-start">
          {(
            [
              { id: 'exams', label: `Exams (${exams.length})` },
              { id: 'subjects', label: `Subjects (${subjects.length})` },
              { id: 'tests', label: `Tests (${tests.length})` },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id)}
              className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                subTab === t.id
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* ================================================================== */}
      {/* EXAMS SUB-TAB                                                      */}
      {/* ================================================================== */}
      {subTab === 'exams' && (
        <div className="space-y-5">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() =>
                setExamDraft({
                  name: '',
                  shortCode: '',
                  description: '',
                  badgeText: 'Prelims & Mains',
                  coverKey: 'indian_history',
                  isActive: true,
                  sortOrder: exams.length + 1,
                })
              }
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Add Exam Track
            </button>
          </div>

          {examDraft && (
            <form
              onSubmit={(e) => void handleSaveExam(e)}
              className="bg-white border border-[#1D4ED8]/40 rounded-xl p-6 space-y-4"
            >
              <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                <h3 className="text-sm font-bold text-slate-900">
                  {examDraft.id ? 'Edit Exam Track' : 'New Exam Track'}
                </h3>
                <button
                  type="button"
                  onClick={() => setExamDraft(null)}
                  className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Exam Name
                  </label>
                  <input
                    type="text"
                    required
                    value={examDraft.name}
                    onChange={(e) => setExamDraft({ ...examDraft, name: e.target.value })}
                    placeholder="e.g., SSC CGL, UPSC CSE, CAPF AC"
                    className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#1D4ED8]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Short Code
                  </label>
                  <input
                    type="text"
                    required
                    value={examDraft.shortCode}
                    onChange={(e) =>
                      setExamDraft({ ...examDraft, shortCode: e.target.value.toUpperCase() })
                    }
                    placeholder="e.g., SSC-CGL"
                    className="w-full px-3.5 py-2 text-sm font-mono uppercase border border-slate-300 rounded-lg focus:outline-none focus:border-[#1D4ED8]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Description
                </label>
                <textarea
                  rows={2}
                  required
                  value={examDraft.description}
                  onChange={(e) => setExamDraft({ ...examDraft, description: e.target.value })}
                  placeholder="Describe syllabus coverage and test structure..."
                  className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#1D4ED8]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Subtitle / Stage Label
                  </label>
                  <input
                    type="text"
                    value={examDraft.badgeText}
                    onChange={(e) => setExamDraft({ ...examDraft, badgeText: e.target.value })}
                    placeholder="e.g., Tier I & Tier II"
                    className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#1D4ED8]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Cover Illustration
                  </label>
                  <select
                    value={examDraft.coverKey}
                    onChange={(e) => setExamDraft({ ...examDraft, coverKey: e.target.value })}
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#1D4ED8]"
                  >
                    {COVER_OPTIONS.map((opt) => (
                      <option key={opt.key} value={opt.key}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Sort Order
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={1000}
                    value={examDraft.sortOrder}
                    onChange={(e) =>
                      setExamDraft({ ...examDraft, sortOrder: Number(e.target.value) })
                    }
                    className="w-full px-3.5 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-[#1D4ED8]"
                  />
                </div>
              </div>

              <label className="inline-flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={examDraft.isActive}
                  onChange={(e) => setExamDraft({ ...examDraft, isActive: e.target.checked })}
                  className="w-4 h-4 accent-[#1D4ED8]"
                />
                Active & visible on Home Page
              </label>

              <div className="flex justify-end gap-3 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setExamDraft(null)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 text-xs font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-60 rounded-lg cursor-pointer"
                >
                  {saving ? 'Saving...' : 'Save Exam'}
                </button>
              </div>
            </form>
          )}

          <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
            {exams.length === 0 ? (
              <p className="p-8 text-sm text-slate-500 text-center">No exams created yet.</p>
            ) : (
              exams.map((exam) => {
                const countTests = tests.filter((t) => t.examId === exam.id).length;
                const countSubjects = subjects.filter((s) => s.examId === exam.id).length;
                return (
                  <div
                    key={exam.id}
                    className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 text-xs">
                        <span className="font-mono font-semibold text-[#1D4ED8]">
                          {exam.shortCode}
                        </span>
                        <span className="text-slate-300">·</span>
                        <span className={exam.isActive ? 'text-[#059669] font-semibold' : 'text-slate-400'}>
                          {exam.isActive ? 'Active' : 'Hidden'}
                        </span>
                        <span className="text-slate-300">·</span>
                        <span className="font-mono text-slate-500 tabular-nums">
                          {countSubjects} Subjects · {countTests} Tests
                        </span>
                      </div>
                      <h3 className="text-base font-bold text-slate-900 mt-1">{exam.name}</h3>
                      <p className="text-xs text-slate-600 mt-0.5 line-clamp-1">{exam.description}</p>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          setExamDraft({
                            id: exam.id,
                            name: exam.name,
                            shortCode: exam.shortCode,
                            description: exam.description,
                            badgeText: exam.badgeText,
                            coverKey: exam.coverKey,
                            isActive: exam.isActive,
                            sortOrder: exam.sortOrder,
                          })
                        }
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1D4ED8] hover:text-[#1E40AF] cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        Edit
                      </button>

                      {confirmDeleteExamId === exam.id ? (
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => void handleDeleteExam(exam)}
                            className="px-2.5 py-1 text-xs font-semibold text-white bg-[#DC2626] rounded-md cursor-pointer"
                          >
                            Confirm
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteExamId(null)}
                            className="text-xs text-slate-500 cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteExamId(exam.id)}
                          className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-[#DC2626] cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Delete
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* ================================================================== */}
      {/* SUBJECTS SUB-TAB                                                   */}
      {/* ================================================================== */}
      {subTab === 'subjects' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <select
              value={subjectExamFilter}
              onChange={(e) => setSubjectExamFilter(e.target.value)}
              className="px-3.5 py-2 text-xs font-medium bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#1D4ED8]"
            >
              <option value="all">All Exams ({subjects.length})</option>
              <option value="global">Global (All Exams)</option>
              {exams.map((ex) => (
                <option key={ex.id} value={ex.id}>
                  {ex.name}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() =>
                setSubjectDraft({
                  examId: exams[0]?.id ?? 'global',
                  name: '',
                  description: '',
                  sortOrder: subjects.length + 1,
                })
              }
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Add Subject
            </button>
          </div>

          {subjectDraft && (
            <form
              onSubmit={(e) => void handleSaveSubject(e)}
              className="bg-white border border-[#1D4ED8]/40 rounded-xl p-6 space-y-4"
            >
              <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                <h3 className="text-sm font-bold text-slate-900">
                  {subjectDraft.id ? 'Edit Subject' : 'New Subject'}
                </h3>
                <button
                  type="button"
                  onClick={() => setSubjectDraft(null)}
                  className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Linked Exam
                  </label>
                  <select
                    value={subjectDraft.examId}
                    onChange={(e) => setSubjectDraft({ ...subjectDraft, examId: e.target.value })}
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#1D4ED8]"
                  >
                    <option value="global">Global (Shared Across Exams)</option>
                    {exams.map((ex) => (
                      <option key={ex.id} value={ex.id}>
                        {ex.name} ({ex.shortCode})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Subject Name
                  </label>
                  <input
                    type="text"
                    required
                    value={subjectDraft.name}
                    onChange={(e) => setSubjectDraft({ ...subjectDraft, name: e.target.value })}
                    placeholder="e.g., Indian Polity, Quantitative Aptitude"
                    className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#1D4ED8]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Sort Order
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={1000}
                    value={subjectDraft.sortOrder}
                    onChange={(e) =>
                      setSubjectDraft({ ...subjectDraft, sortOrder: Number(e.target.value) })
                    }
                    className="w-full px-3.5 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-[#1D4ED8]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Topic Scope (Optional)
                </label>
                <input
                  type="text"
                  value={subjectDraft.description}
                  onChange={(e) =>
                    setSubjectDraft({ ...subjectDraft, description: e.target.value })
                  }
                  placeholder="e.g., Fundamental Rights, Parliament, Judiciary & Constitutional Bodies"
                  className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#1D4ED8]"
                />
              </div>

              <div className="flex justify-end gap-3 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setSubjectDraft(null)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 text-xs font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-60 rounded-lg cursor-pointer"
                >
                  {saving ? 'Saving...' : 'Save Subject'}
                </button>
              </div>
            </form>
          )}

          <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
            {filteredSubjects.length === 0 ? (
              <p className="p-8 text-sm text-slate-500 text-center">No subjects found.</p>
            ) : (
              filteredSubjects.map((sub) => {
                const examLabel =
                  sub.examId === 'global'
                    ? 'Global'
                    : examsById.get(sub.examId)?.name || sub.examId;
                const linkedTests = tests.filter((t) => t.subjectId === sub.id).length;
                return (
                  <div
                    key={sub.id}
                    className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div>
                      <p className="text-xs text-slate-500">
                        <span className="font-semibold text-slate-800">{examLabel}</span> ·{' '}
                        <span className="font-mono tabular-nums">{linkedTests} tests</span>
                      </p>
                      <h3 className="text-sm font-bold text-slate-900 mt-0.5">{sub.name}</h3>
                      {sub.description && (
                        <p className="text-xs text-slate-600 mt-0.5">{sub.description}</p>
                      )}
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          setSubjectDraft({
                            id: sub.id,
                            examId: sub.examId,
                            name: sub.name,
                            description: sub.description,
                            sortOrder: sub.sortOrder,
                          })
                        }
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1D4ED8] cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        Edit
                      </button>

                      {confirmDeleteSubjectId === sub.id ? (
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => void handleDeleteSubject(sub)}
                            className="px-2.5 py-1 text-xs font-semibold text-white bg-[#DC2626] rounded-md cursor-pointer"
                          >
                            Confirm
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteSubjectId(null)}
                            className="text-xs text-slate-500 cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteSubjectId(sub.id)}
                          className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-[#DC2626] cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Delete
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* ================================================================== */}
      {/* TESTS SUB-TAB (WITH BULK ACTIONS & DUPLICATE)                      */}
      {/* ================================================================== */}
      {subTab === 'tests' && (
        <div className="space-y-5">
          {/* Search + Filters + Create Button */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5 flex-1">
              <div className="relative flex-1 min-w-[200px] max-w-xs">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={testSearch}
                  onChange={(e) => setTestSearch(e.target.value)}
                  placeholder="Search tests..."
                  className="w-full pl-9 pr-3 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#1D4ED8]"
                />
              </div>

              <select
                value={testExamFilter}
                onChange={(e) => setTestExamFilter(e.target.value)}
                className="px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#1D4ED8]"
              >
                <option value="all">All Exams</option>
                {exams.map((ex) => (
                  <option key={ex.id} value={ex.id}>
                    {ex.name}
                  </option>
                ))}
              </select>

              <select
                value={testTypeFilter}
                onChange={(e) => setTestTypeFilter(e.target.value as 'all' | TestType)}
                className="px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#1D4ED8]"
              >
                <option value="all">All Test Types</option>
                <option value="full">Full-Length</option>
                <option value="sectional">Sectional</option>
                <option value="subject">Subject-Wise</option>
              </select>
            </div>

            <button
              type="button"
              onClick={() =>
                setTestDraft({
                  examId: exams[0]?.id ?? '',
                  subjectId: '',
                  title: '',
                  description: '',
                  testType: 'full',
                  sectionLabel: 'Full-Length Mock',
                  durationMinutes: 20,
                  positiveMarks: 2,
                  negativeMarks: 0.66,
                  isFreeSample: false,
                  isPublished: true,
                  benchmarkAvgScore: 4,
                  benchmarkTopperScore: 7.5,
                })
              }
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg cursor-pointer self-start lg:self-auto whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              Create Mock Test
            </button>
          </div>

          {/* Bulk Action Bar */}
          {selectedTestIds.length > 0 && (
            <div className="bg-[#0F172A] text-white rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
              <span className="font-mono tabular-nums font-semibold">
                {selectedTestIds.length} test(s) selected
              </span>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void handleBulkPublish(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#059669] hover:bg-emerald-600 rounded-md font-semibold cursor-pointer"
                >
                  <Eye className="w-3.5 h-3.5" />
                  Bulk Publish
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void handleBulkPublish(false)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-700 hover:bg-slate-600 rounded-md font-semibold cursor-pointer"
                >
                  <EyeOff className="w-3.5 h-3.5" />
                  Bulk Unpublish
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void handleBulkDelete()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#DC2626] hover:bg-red-700 rounded-md font-semibold cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Bulk Delete
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedTestIds([])}
                  className="px-2.5 py-1.5 text-slate-300 hover:text-white cursor-pointer"
                >
                  Clear
                </button>
              </div>
            </div>
          )}

          {/* Create/Edit Test Form */}
          {testDraft && (
            <form
              onSubmit={(e) => void handleSaveTest(e)}
              className="bg-white border border-[#1D4ED8]/40 rounded-xl p-6 space-y-4"
            >
              <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                <h3 className="text-sm font-bold text-slate-900">
                  {testDraft.id ? 'Edit Mock Test' : 'Create New Mock Test'}
                </h3>
                <button
                  type="button"
                  onClick={() => setTestDraft(null)}
                  className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Exam</label>
                  <select
                    required
                    value={testDraft.examId}
                    onChange={(e) =>
                      setTestDraft({ ...testDraft, examId: e.target.value, subjectId: '' })
                    }
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#1D4ED8]"
                  >
                    <option value="">Select Exam</option>
                    {exams.map((ex) => (
                      <option key={ex.id} value={ex.id}>
                        {ex.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Test Type
                  </label>
                  <select
                    value={testDraft.testType}
                    onChange={(e) =>
                      setTestDraft({ ...testDraft, testType: e.target.value as TestType })
                    }
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#1D4ED8]"
                  >
                    <option value="full">Full-Length Test</option>
                    <option value="sectional">Sectional Test</option>
                    <option value="subject">Subject-Wise Test</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Subject (Optional for Full-Length)
                  </label>
                  <select
                    value={testDraft.subjectId}
                    onChange={(e) => setTestDraft({ ...testDraft, subjectId: e.target.value })}
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#1D4ED8]"
                  >
                    <option value="">None / Mixed Syllabus</option>
                    {subjectsForDraftExam.map((sub) => (
                      <option key={sub.id} value={sub.id}>
                        {sub.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Test Title
                  </label>
                  <input
                    type="text"
                    required
                    value={testDraft.title}
                    onChange={(e) => setTestDraft({ ...testDraft, title: e.target.value })}
                    placeholder="e.g., UPSC Prelims GS Paper I — Full Mock 02"
                    className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#1D4ED8]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Section / Tag Label
                  </label>
                  <input
                    type="text"
                    value={testDraft.sectionLabel}
                    onChange={(e) => setTestDraft({ ...testDraft, sectionLabel: e.target.value })}
                    placeholder="e.g., GS Paper I / Quant"
                    className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#1D4ED8]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Test Description
                </label>
                <textarea
                  rows={2}
                  required
                  value={testDraft.description}
                  onChange={(e) => setTestDraft({ ...testDraft, description: e.target.value })}
                  placeholder="Outline difficulty level, pattern, and key topics tested..."
                  className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#1D4ED8]"
                />
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Duration (min)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={360}
                    required
                    value={testDraft.durationMinutes}
                    onChange={(e) =>
                      setTestDraft({ ...testDraft, durationMinutes: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    + Marks
                  </label>
                  <input
                    type="number"
                    step="0.25"
                    min={0.25}
                    max={100}
                    required
                    value={testDraft.positiveMarks}
                    onChange={(e) =>
                      setTestDraft({ ...testDraft, positiveMarks: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    - Negative
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min={0}
                    max={100}
                    required
                    value={testDraft.negativeMarks}
                    onChange={(e) =>
                      setTestDraft({ ...testDraft, negativeMarks: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Seed Avg Score
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    min={0}
                    value={testDraft.benchmarkAvgScore}
                    onChange={(e) =>
                      setTestDraft({ ...testDraft, benchmarkAvgScore: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Seed Topper
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    min={0}
                    value={testDraft.benchmarkTopperScore}
                    onChange={(e) =>
                      setTestDraft({ ...testDraft, benchmarkTopperScore: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-6 pt-1">
                <label className="inline-flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={testDraft.isFreeSample}
                    onChange={(e) =>
                      setTestDraft({ ...testDraft, isFreeSample: e.target.checked })
                    }
                    className="w-4 h-4 accent-[#059669]"
                  />
                  Mark as FREE SAMPLE (open to everyone)
                </label>
                <label className="inline-flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={testDraft.isPublished}
                    onChange={(e) => setTestDraft({ ...testDraft, isPublished: e.target.checked })}
                    className="w-4 h-4 accent-[#1D4ED8]"
                  />
                  Published (live for learners)
                </label>
              </div>

              <div className="flex justify-end gap-3 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setTestDraft(null)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 text-xs font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-60 rounded-lg cursor-pointer"
                >
                  {saving ? 'Saving...' : 'Save Mock Test'}
                </button>
              </div>
            </form>
          )}

          {/* Tests List with Select All */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between text-xs text-slate-600">
              <button
                type="button"
                onClick={toggleSelectAllVisible}
                className="inline-flex items-center gap-2 font-semibold text-slate-700 hover:text-slate-900 cursor-pointer"
              >
                {filteredTests.length > 0 &&
                filteredTests.every((t) => selectedTestIds.includes(t.id)) ? (
                  <CheckSquare className="w-4 h-4 text-[#1D4ED8]" />
                ) : (
                  <Square className="w-4 h-4 text-slate-400" />
                )}
                Select All Visible ({filteredTests.length})
              </button>
              <span className="font-mono text-[11px] text-slate-500">
                Click "Questions" to add MCQs or import CSV
              </span>
            </div>

            {filteredTests.length === 0 ? (
              <p className="p-8 text-sm text-slate-500 text-center">No tests match your filter.</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {filteredTests.map((test) => {
                  const selected = selectedTestIds.includes(test.id);
                  const exam = examsById.get(test.examId);
                  const subject = subjectsById.get(test.subjectId);

                  return (
                    <div
                      key={test.id}
                      className={`p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 ${
                        selected ? 'bg-blue-50/40' : ''
                      }`}
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        <button
                          type="button"
                          onClick={() => toggleTestSelection(test.id)}
                          className="mt-0.5 text-slate-400 hover:text-[#1D4ED8] cursor-pointer shrink-0"
                          aria-label={`Select ${test.title}`}
                        >
                          {selected ? (
                            <CheckSquare className="w-4 h-4 text-[#1D4ED8]" />
                          ) : (
                            <Square className="w-4 h-4" />
                          )}
                        </button>

                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2 text-xs">
                            <span className="font-mono font-semibold text-[#1D4ED8]">
                              {exam?.shortCode || 'EXAM'}
                            </span>
                            <span className="text-slate-300">·</span>
                            <span className="capitalize text-slate-600">{test.testType}</span>
                            {subject && (
                              <>
                                <span className="text-slate-300">·</span>
                                <span className="text-slate-600">{subject.name}</span>
                              </>
                            )}
                            <span className="text-slate-300">·</span>
                            <span
                              className={
                                test.isFreeSample
                                  ? 'font-semibold text-[#059669]'
                                  : 'font-semibold text-slate-700'
                              }
                            >
                              {test.isFreeSample ? 'FREE SAMPLE' : 'PASS REQUIRED'}
                            </span>
                            <span className="text-slate-300">·</span>
                            <span
                              className={
                                test.isPublished ? 'text-[#059669]' : 'text-[#D97706] font-semibold'
                              }
                            >
                              {test.isPublished ? 'Published' : 'Draft'}
                            </span>
                          </div>

                          <h3 className="text-sm font-bold text-slate-900 mt-1">{test.title}</h3>
                          <p className="text-xs font-mono text-slate-500 mt-1 tabular-nums">
                            {test.questionCount} Qs · +{test.positiveMarks} / -{test.negativeMarks}{' '}
                            · {test.durationMinutes}m · ID: {test.id}
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-3 shrink-0 pl-7 lg:pl-0">
                        <button
                          type="button"
                          onClick={() => onOpenQuestionBankForTest(test.id)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
                        >
                          <FileQuestion className="w-3.5 h-3.5 text-[#1D4ED8]" />
                          Questions ({test.questionCount})
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            setTestDraft({
                              id: test.id,
                              examId: test.examId,
                              subjectId: test.subjectId,
                              title: test.title,
                              description: test.description,
                              testType: test.testType,
                              sectionLabel: test.sectionLabel,
                              durationMinutes: test.durationMinutes,
                              positiveMarks: test.positiveMarks,
                              negativeMarks: test.negativeMarks,
                              isFreeSample: test.isFreeSample,
                              isPublished: test.isPublished,
                              benchmarkAvgScore: test.benchmarkAvgScore,
                              benchmarkTopperScore: test.benchmarkTopperScore,
                            })
                          }
                          className="inline-flex items-center gap-1 text-xs font-semibold text-[#1D4ED8] cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          Edit
                        </button>

                        <button
                          type="button"
                          onClick={() => void handleDuplicateTest(test)}
                          className="inline-flex items-center gap-1 text-xs text-slate-600 hover:text-slate-900 cursor-pointer"
                          title="Duplicate test & questions"
                        >
                          <Copy className="w-3.5 h-3.5" />
                          Duplicate
                        </button>

                        {confirmDeleteTestId === test.id ? (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => void handleDeleteTest(test)}
                              className="px-2.5 py-1 text-xs font-semibold text-white bg-[#DC2626] rounded-md cursor-pointer"
                            >
                              Confirm
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteTestId(null)}
                              className="text-xs text-slate-500 cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteTestId(test.id)}
                            className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-[#DC2626] cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            Delete
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
