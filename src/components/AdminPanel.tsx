import { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Pencil,
  Plus,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  addQuestionToQuiz,
  createQuiz,
  deleteQuestionFromQuiz,
  fetchQuizQuestions,
  isBootstrapAdminEmail,
  toggleQuizPublished,
  updateQuestionInQuiz,
} from '../lib/quizService';
import {
  QUESTION_DIFFICULTIES,
  QUIZ_CATEGORIES,
  QUIZ_DIFFICULTIES,
  SCHEMA_LIMITS,
  type QuestionDifficulty,
  type Quiz,
  type QuizCategory,
  type QuizDifficulty,
  type QuizQuestion,
} from '../types/quiz';
import { COVER_OPTIONS } from './QuizCover';

interface AdminPanelProps {
  user: User;
  quizzes: Quiz[];
  seeding: boolean;
  onSeedStarterQuizzes: () => Promise<void>;
}

const OPTION_LETTERS = ['A', 'B', 'C', 'D'] as const;

export function AdminPanel({
  user,
  quizzes,
  seeding,
  onSeedStarterQuizzes,
}: AdminPanelProps) {
  const [activeTab, setActiveTab] = useState<'questions' | 'quizzes'>('questions');
  const [selectedQuizId, setSelectedQuizId] = useState<string>(quizzes[0]?.id ?? '');
  const [questions, setQuestions] = useState<QuizQuestion[]>([]);
  const [loadingQuestions, setLoadingQuestions] = useState(false);

  // Question form state
  const [editingQuestionId, setEditingQuestionId] = useState<string | null>(null);
  const [prompt, setPrompt] = useState('');
  const [options, setOptions] = useState<[string, string, string, string]>(['', '', '', '']);
  const [correctIndex, setCorrectIndex] = useState(0);
  const [explanation, setExplanation] = useState('');
  const [questionDifficulty, setQuestionDifficulty] = useState<QuestionDifficulty>('Medium');
  const [savingQuestion, setSavingQuestion] = useState(false);

  // New quiz form state
  const [quizTitle, setQuizTitle] = useState('');
  const [quizDesc, setQuizDesc] = useState('');
  const [quizCategory, setQuizCategory] = useState<QuizCategory>('General');
  const [quizDifficulty, setQuizDifficulty] = useState<QuizDifficulty>('Intermediate');
  const [quizDuration, setQuizDuration] = useState(6);
  const [quizCoverKey, setQuizCoverKey] = useState<string>('motif_general');
  const [quizPublished, setQuizPublished] = useState(true);
  const [savingQuiz, setSavingQuiz] = useState(false);

  // Feedback banner
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

  const selectedQuiz = quizzes.find((q) => q.id === selectedQuizId) ?? quizzes[0] ?? null;

  useEffect(() => {
    if (!selectedQuizId && quizzes.length > 0) {
      setSelectedQuizId(quizzes[0].id);
    }
  }, [quizzes, selectedQuizId]);

  const loadQuestions = async (quizId: string) => {
    setLoadingQuestions(true);
    try {
      const data = await fetchQuizQuestions(quizId, isBootstrapAdminEmail(user.email));
      setQuestions(data);
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to load questions.',
      });
    } finally {
      setLoadingQuestions(false);
    }
  };

  useEffect(() => {
    if (selectedQuiz) {
      void loadQuestions(selectedQuiz.id);
    } else {
      setQuestions([]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedQuiz?.id]);

  const resetQuestionForm = () => {
    setEditingQuestionId(null);
    setPrompt('');
    setOptions(['', '', '', '']);
    setCorrectIndex(0);
    setExplanation('');
    setQuestionDifficulty('Medium');
  };

  const handleEditQuestion = (q: QuizQuestion) => {
    setEditingQuestionId(q.id);
    setPrompt(q.prompt);
    setOptions([q.options[0], q.options[1], q.options[2], q.options[3]]);
    setCorrectIndex(q.correctIndex);
    setExplanation(q.explanation);
    setQuestionDifficulty(q.difficulty);
    setFeedback(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSaveQuestion = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!selectedQuiz) return;

    setFeedback(null);
    setSavingQuestion(true);
    try {
      if (editingQuestionId) {
        await updateQuestionInQuiz(selectedQuiz.id, editingQuestionId, {
          prompt,
          options,
          correctIndex,
          explanation,
          difficulty: questionDifficulty,
        });
        setFeedback({ type: 'success', text: 'Question updated successfully.' });
      } else {
        await addQuestionToQuiz(
          user.uid,
          selectedQuiz,
          {
            prompt,
            options,
            correctIndex,
            explanation,
            difficulty: questionDifficulty,
          },
          questions.length
        );
        setFeedback({
          type: 'success',
          text: `New question added to "${selectedQuiz.title}".`,
        });
      }
      resetQuestionForm();
      await loadQuestions(selectedQuiz.id);
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to save question.',
      });
    } finally {
      setSavingQuestion(false);
    }
  };

  const handleDeleteQuestion = async (questionId: string) => {
    if (!selectedQuiz) return;
    setFeedback(null);
    try {
      await deleteQuestionFromQuiz(selectedQuiz, questionId, questions.length);
      if (editingQuestionId === questionId) {
        resetQuestionForm();
      }
      await loadQuestions(selectedQuiz.id);
      setFeedback({ type: 'success', text: 'Question removed from quiz.' });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to delete question.',
      });
    }
  };

  const handleCreateQuiz = async (event: React.FormEvent) => {
    event.preventDefault();
    setFeedback(null);
    setSavingQuiz(true);
    try {
      const newQuizId = await createQuiz(user.uid, {
        title: quizTitle,
        description: quizDesc,
        category: quizCategory,
        difficulty: quizDifficulty,
        durationMinutes: quizDuration,
        coverKey: quizCoverKey,
        isPublished: quizPublished,
      });
      setQuizTitle('');
      setQuizDesc('');
      setQuizDuration(6);
      setSelectedQuizId(newQuizId);
      setActiveTab('questions');
      setFeedback({
        type: 'success',
        text: 'Quiz created! You can now add questions to it below.',
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to create quiz.',
      });
    } finally {
      setSavingQuiz(false);
    }
  };

  const handleTogglePublish = async (quiz: Quiz) => {
    setFeedback(null);
    try {
      await toggleQuizPublished(quiz);
      setFeedback({
        type: 'success',
        text: `"${quiz.title}" is now ${quiz.isPublished ? 'hidden as Draft' : 'Published live'}.`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Could not update publish status.',
      });
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10 space-y-8">
      {/* Admin Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-200 pb-6">
        <div>
          <p className="text-xs font-medium text-slate-500">Admin Studio · {user.email}</p>
          <h1 className="text-3xl font-bold text-slate-900 mt-1">Quiz & Question Manager</h1>
        </div>

        <div className="flex items-center gap-3">
          {/* Interactive Tab Switcher */}
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => setActiveTab('questions')}
              className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                activeTab === 'questions'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Manage Questions
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('quizzes')}
              className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                activeTab === 'quizzes'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Manage Quizzes ({quizzes.length})
            </button>
          </div>
        </div>
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div
          className={`px-4 py-3 rounded-lg border text-sm flex items-center justify-between gap-3 ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-[#059669]'
              : 'bg-red-50 border-red-200 text-[#DC2626]'
          }`}
        >
          <span>{feedback.text}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            aria-label="Dismiss notification"
            className="p-1 hover:opacity-75 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* TAB 1: MANAGE QUESTIONS */}
      {activeTab === 'questions' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left: Quiz Selector List */}
          <aside className="lg:col-span-4 bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="p-4 border-b border-slate-200 flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-slate-900">Select Quiz</h2>
              <button
                type="button"
                onClick={() => setActiveTab('quizzes')}
                className="text-xs font-semibold text-[#1D4ED8] hover:underline whitespace-nowrap cursor-pointer"
              >
                + New Quiz
              </button>
            </div>

            {quizzes.length === 0 ? (
              <div className="p-5 space-y-3 text-sm text-slate-600">
                <p>No quizzes exist yet. Seed starter quizzes or create your first quiz.</p>
                <button
                  type="button"
                  disabled={seeding}
                  onClick={() => void onSeedStarterQuizzes()}
                  className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg transition-colors cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  {seeding ? 'Seeding...' : 'Seed 6 Starter Quizzes'}
                </button>
              </div>
            ) : (
              <ul className="divide-y divide-slate-100 max-h-[540px] overflow-y-auto">
                {quizzes.map((q) => {
                  const isSelected = selectedQuiz?.id === q.id;
                  return (
                    <li key={q.id}>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedQuizId(q.id);
                          resetQuestionForm();
                        }}
                        className={`w-full text-left px-4 py-3.5 transition-colors cursor-pointer ${
                          isSelected ? 'bg-blue-50/70 text-slate-900' : 'hover:bg-slate-50 text-slate-700'
                        }`}
                      >
                        <p className="text-sm font-semibold leading-snug">{q.title}</p>
                        <p className="text-xs text-slate-500 mt-1">
                          {q.category} · <span className="font-mono tabular-nums">{q.questionCount} Qs</span> ·{' '}
                          {q.isPublished ? 'Published' : 'Draft'}
                        </p>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </aside>

          {/* Right: Add / Edit Question Form + Existing Questions List */}
          <div className="lg:col-span-8 space-y-8">
            {selectedQuiz ? (
              <>
                <form
                  onSubmit={handleSaveQuestion}
                  className="bg-white border border-slate-200 rounded-xl p-6 space-y-5"
                >
                  <div className="flex items-center justify-between gap-4 border-b border-slate-100 pb-4">
                    <div>
                      <h2 className="text-lg font-bold text-slate-900">
                        {editingQuestionId ? 'Edit Question' : 'Add New Question'}
                      </h2>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Target quiz: <span className="font-medium text-slate-700">{selectedQuiz.title}</span>
                      </p>
                    </div>
                    {editingQuestionId && (
                      <button
                        type="button"
                        onClick={resetQuestionForm}
                        className="text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
                      >
                        Cancel Edit
                      </button>
                    )}
                  </div>

                  <div>
                    <label htmlFor="q-prompt" className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Question Prompt
                    </label>
                    <textarea
                      id="q-prompt"
                      required
                      minLength={SCHEMA_LIMITS.questionPromptMin}
                      maxLength={SCHEMA_LIMITS.questionPromptMax}
                      rows={3}
                      value={prompt}
                      onChange={(e) => setPrompt(e.target.value)}
                      placeholder="Write a clear, unambiguous question..."
                      className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#1D4ED8]"
                    />
                  </div>

                  {/* 4 Options with Correct Radio Selector */}
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-slate-700">
                        Answer Options (select the correct answer)
                      </span>
                      <span className="text-xs text-slate-500">
                        Correct: Option {OPTION_LETTERS[correctIndex]}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {options.map((opt, idx) => (
                        <div
                          key={idx}
                          className={`p-3 rounded-lg border transition-colors ${
                            correctIndex === idx
                              ? 'border-[#059669] bg-emerald-50/40'
                              : 'border-slate-200 bg-white'
                          }`}
                        >
                          <div className="flex items-center justify-between mb-1.5">
                            <label
                              htmlFor={`opt-${idx}`}
                              className="text-xs font-mono font-semibold text-slate-700"
                            >
                              Option {OPTION_LETTERS[idx]}
                            </label>
                            <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 cursor-pointer">
                              <input
                                type="radio"
                                name="correctOption"
                                checked={correctIndex === idx}
                                onChange={() => setCorrectIndex(idx)}
                                className="accent-[#059669]"
                              />
                              Correct
                            </label>
                          </div>
                          <input
                            id={`opt-${idx}`}
                            type="text"
                            required
                            maxLength={SCHEMA_LIMITS.optionMax}
                            value={opt}
                            onChange={(e) => {
                              const next = [...options] as [string, string, string, string];
                              next[idx] = e.target.value;
                              setOptions(next);
                            }}
                            placeholder={`Enter choice ${OPTION_LETTERS[idx]}...`}
                            className="w-full px-2.5 py-1.5 text-sm bg-white border border-slate-200 rounded-md focus:outline-none focus:border-[#1D4ED8]"
                          />
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div className="sm:col-span-2">
                      <label htmlFor="q-explanation" className="block text-xs font-semibold text-slate-700 mb-1.5">
                        Answer Explanation
                      </label>
                      <input
                        id="q-explanation"
                        type="text"
                        required
                        minLength={SCHEMA_LIMITS.explanationMin}
                        maxLength={SCHEMA_LIMITS.explanationMax}
                        value={explanation}
                        onChange={(e) => setExplanation(e.target.value)}
                        placeholder="Briefly explain why the correct option is right..."
                        className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#1D4ED8]"
                      />
                    </div>

                    <div>
                      <label htmlFor="q-diff" className="block text-xs font-semibold text-slate-700 mb-1.5">
                        Difficulty
                      </label>
                      <select
                        id="q-diff"
                        value={questionDifficulty}
                        onChange={(e) => setQuestionDifficulty(e.target.value as QuestionDifficulty)}
                        className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:border-[#1D4ED8]"
                      >
                        {QUESTION_DIFFICULTIES.map((d) => (
                          <option key={d} value={d}>
                            {d}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="pt-2 flex justify-end">
                    <button
                      type="submit"
                      disabled={savingQuestion}
                      className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
                    >
                      {savingQuestion ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          Saving...
                        </>
                      ) : editingQuestionId ? (
                        'Update Question'
                      ) : (
                        <>
                          <Plus className="w-4 h-4" />
                          Add Question to Quiz
                        </>
                      )}
                    </button>
                  </div>
                </form>

                {/* Existing Questions in Selected Quiz */}
                <section className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-lg font-bold text-slate-900">
                      Questions in "{selectedQuiz.title}" ({questions.length})
                    </h3>
                  </div>

                  {loadingQuestions ? (
                    <div className="bg-white border border-slate-200 rounded-xl p-6 text-sm text-slate-500">
                      Loading questions...
                    </div>
                  ) : questions.length === 0 ? (
                    <div className="bg-white border border-slate-200 rounded-xl p-6 text-sm text-slate-600">
                      No questions in this quiz yet. Use the form above to add the first question.
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {questions.map((q, idx) => (
                        <div
                          key={q.id}
                          className="bg-white border border-slate-200 rounded-xl p-5 space-y-3"
                        >
                          <div className="flex items-start justify-between gap-4">
                            <div>
                              <p className="text-xs text-slate-500">
                                Q{idx + 1} · {q.difficulty}
                              </p>
                              <p className="text-sm font-semibold text-slate-900 mt-1 leading-relaxed">
                                {q.prompt}
                              </p>
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => handleEditQuestion(q)}
                                aria-label="Edit question"
                                className="p-2 text-slate-500 hover:text-[#1D4ED8] hover:bg-blue-50 rounded-lg transition-colors cursor-pointer"
                              >
                                <Pencil className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleDeleteQuestion(q.id)}
                                aria-label="Delete question"
                                className="p-2 text-slate-500 hover:text-[#DC2626] hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                            {q.options.map((opt, oIdx) => (
                              <div
                                key={oIdx}
                                className={`px-3 py-2 rounded-lg border flex items-center gap-2 ${
                                  oIdx === q.correctIndex
                                    ? 'border-emerald-200 bg-emerald-50/50 text-[#059669] font-medium'
                                    : 'border-slate-100 bg-slate-50/60 text-slate-600'
                                }`}
                              >
                                <span className="font-mono font-semibold">{OPTION_LETTERS[oIdx]}.</span>
                                <span className="flex-1">{opt}</span>
                                {oIdx === q.correctIndex && (
                                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                                )}
                              </div>
                            ))}
                          </div>

                          <p className="text-xs text-slate-500 leading-relaxed">
                            Explanation: {q.explanation}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              </>
            ) : (
              <div className="bg-white border border-slate-200 rounded-xl p-8 text-sm text-slate-600">
                Create or seed a quiz first to begin adding questions.
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: MANAGE QUIZZES */}
      {activeTab === 'quizzes' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Create Quiz Form */}
          <form
            onSubmit={handleCreateQuiz}
            className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-4"
          >
            <h2 className="text-lg font-bold text-slate-900">Create New Quiz</h2>

            <div>
              <label htmlFor="quiz-title" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Quiz Title
              </label>
              <input
                id="quiz-title"
                type="text"
                required
                minLength={SCHEMA_LIMITS.quizTitleMin}
                maxLength={SCHEMA_LIMITS.quizTitleMax}
                value={quizTitle}
                onChange={(e) => setQuizTitle(e.target.value)}
                placeholder="e.g. Indian Polity & Constitution"
                className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#1D4ED8]"
              />
            </div>

            <div>
              <label htmlFor="quiz-desc" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Short Description
              </label>
              <textarea
                id="quiz-desc"
                required
                rows={3}
                minLength={SCHEMA_LIMITS.quizDescMin}
                maxLength={SCHEMA_LIMITS.quizDescMax}
                value={quizDesc}
                onChange={(e) => setQuizDesc(e.target.value)}
                placeholder="Describe what topics this quiz covers..."
                className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#1D4ED8]"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="quiz-cat" className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Category
                </label>
                <select
                  id="quiz-cat"
                  value={quizCategory}
                  onChange={(e) => setQuizCategory(e.target.value as QuizCategory)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:border-[#1D4ED8]"
                >
                  {QUIZ_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="quiz-diff" className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Difficulty
                </label>
                <select
                  id="quiz-diff"
                  value={quizDifficulty}
                  onChange={(e) => setQuizDifficulty(e.target.value as QuizDifficulty)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:border-[#1D4ED8]"
                >
                  {QUIZ_DIFFICULTIES.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="quiz-dur" className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Duration (min)
                </label>
                <input
                  id="quiz-dur"
                  type="number"
                  min={1}
                  max={120}
                  required
                  value={quizDuration}
                  onChange={(e) => setQuizDuration(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-200 rounded-lg focus:outline-none focus:border-[#1D4ED8]"
                />
              </div>

              <div>
                <label htmlFor="quiz-cover" className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Cover Art
                </label>
                <select
                  id="quiz-cover"
                  value={quizCoverKey}
                  onChange={(e) => setQuizCoverKey(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:border-[#1D4ED8]"
                >
                  {COVER_OPTIONS.map((opt) => (
                    <option key={opt.key} value={opt.key}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <label className="flex items-center gap-2 text-sm text-slate-700 cursor-pointer pt-1">
              <input
                type="checkbox"
                checked={quizPublished}
                onChange={(e) => setQuizPublished(e.target.checked)}
                className="accent-[#1D4ED8] w-4 h-4"
              />
              Publish immediately to learner catalog
            </label>

            <button
              type="submit"
              disabled={savingQuiz}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 text-sm font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
            >
              {savingQuiz ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Creating Quiz...
                </>
              ) : (
                <>
                  <Plus className="w-4 h-4" />
                  Create Quiz
                </>
              )}
            </button>
          </form>

          {/* Existing Quizzes Table */}
          <div className="lg:col-span-7 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900">All Quizzes ({quizzes.length})</h2>
              <button
                type="button"
                disabled={seeding}
                onClick={() => void onSeedStarterQuizzes()}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1D4ED8] hover:underline cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                {seeding ? 'Seeding...' : 'Seed Missing Starter Quizzes'}
              </button>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
              {quizzes.length === 0 ? (
                <div className="p-6 text-sm text-slate-600">No quizzes created yet.</div>
              ) : (
                quizzes.map((q) => (
                  <div
                    key={q.id}
                    className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-slate-900 truncate">{q.title}</p>
                      <p className="text-xs text-slate-500 mt-1">
                        {q.category} · {q.difficulty} ·{' '}
                        <span className="font-mono tabular-nums">{q.questionCount} Qs</span> ·{' '}
                        <span className={q.isPublished ? 'text-[#059669] font-medium' : 'text-slate-500'}>
                          {q.isPublished ? 'Published' : 'Draft'}
                        </span>
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedQuizId(q.id);
                          setActiveTab('questions');
                        }}
                        className="px-3 py-1.5 text-xs font-semibold text-[#1D4ED8] hover:bg-blue-50 border border-slate-200 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                      >
                        Edit Questions
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleTogglePublish(q)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 border border-slate-200 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                      >
                        {q.isPublished ? (
                          <>
                            <EyeOff className="w-3.5 h-3.5" />
                            Unpublish
                          </>
                        ) : (
                          <>
                            <Eye className="w-3.5 h-3.5" />
                            Publish
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
