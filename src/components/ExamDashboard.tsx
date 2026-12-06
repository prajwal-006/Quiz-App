import { useEffect, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  ArrowRight,
  Calculator,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  FolderTree,
  Home,
  Lock,
  Play,
  Search,
  Unlock,
  Users,
} from 'lucide-react';
import { motion } from 'motion/react';
import {
  getChildExams,
  getDescendantExamIds,
  getExamAncestors,
  getNodeTypeLabel,
  sortExams,
} from '../lib/examTree';
import { estimateTestRewardXp } from '../lib/gamification';
import {
  EXAM_CATEGORY_LABELS,
  getActivePassScopes,
  hasPassAccessForCategory,
  resolveExamCategory,
  type Exam,
  type ExamCategory,
  type LegalSectionId,
  type MockTest,
  type PassPurchase,
  type Subject,
  type TestAttempt,
  type TestType,
  type UserProfile,
} from '../types/platform';
import { QuizCover } from './QuizCover';
import { TestCommentsSection } from './TestCommentsSection';

interface ExamDashboardProps {
  exam: Exam;
  allExams: Exam[];
  subjects: Subject[];
  tests: MockTest[];
  userAttempts: TestAttempt[];
  userPasses: PassPurchase[];
  attemptCountsByTest: Record<string, number>;
  user: User | null;
  profile: UserProfile | null;
  isAdmin: boolean;
  onBack: () => void;
  onOpenExam: (examId: string) => void;
  onStartTest: (test: MockTest) => void;
  onUnlockPass: (testTitle: string, category?: ExamCategory) => void;
  onSignIn: () => void;
  onOpenLegal: (section: LegalSectionId) => void;
  onOpenFormulaSheet?: () => void;
  initialTab?: TestType;
}

const ORDERED_TABS: { id: TestType; label: string }[] = [
  { id: 'subject', label: 'Topic-Wise Tests' },
  { id: 'sectional', label: 'Sectional Tests' },
  { id: 'full', label: 'Full-Length Tests' },
  { id: 'pyp', label: 'Previous Year Papers (PYP)' },
];

export function ExamDashboard({
  exam,
  allExams,
  subjects,
  tests,
  userAttempts,
  userPasses,
  attemptCountsByTest,
  user,
  profile,
  isAdmin,
  onBack,
  onOpenExam,
  onStartTest,
  onUnlockPass,
  onSignIn,
  onOpenLegal,
  onOpenFormulaSheet,
  initialTab,
}: ExamDashboardProps) {
  const [activeTab, setActiveTab] = useState<TestType>(initialTab || 'subject');
  const [search, setSearch] = useState('');
  const [selectedSubjectFilter, setSelectedSubjectFilter] = useState<string>('all');
  const [collapsedSubjects, setCollapsedSubjects] = useState<Set<string>>(new Set());

  const examCategory = useMemo(() => resolveExamCategory(exam, allExams), [exam, allExams]);
  const passScopes = useMemo(
    () => getActivePassScopes(profile, userPasses),
    [profile, userPasses]
  );
  const activePass = hasPassAccessForCategory(profile, userPasses, examCategory);
  const enrolledInDifferentCourse = passScopes.hasAnyActive && !activePass && !isAdmin;

  const activeExams = useMemo(() => sortExams(allExams.filter((e) => e.isActive)), [allExams]);
  const publishedTests = useMemo(() => tests.filter((t) => t.isPublished), [tests]);

  const ancestors = useMemo(() => getExamAncestors(allExams, exam.id), [allExams, exam.id]);
  const childExams = useMemo(() => getChildExams(activeExams, exam.id), [activeExams, exam.id]);
  const subtreeIds = useMemo(
    () => getDescendantExamIds(activeExams, exam.id),
    [activeExams, exam.id]
  );

  // Direct tests on this exam node
  const examTests = useMemo(
    () => publishedTests.filter((t) => t.examId === exam.id),
    [publishedTests, exam.id]
  );

  // Rolled-up tests across this node + descendants (for summary stats)
  const subtreeTests = useMemo(
    () => publishedTests.filter((t) => subtreeIds.has(t.examId)),
    [publishedTests, subtreeIds]
  );

  const examSubjects = useMemo(
    () => subjects.filter((s) => s.examId === exam.id || s.examId === 'global'),
    [subjects, exam.id]
  );

  const completedTestIds = useMemo(
    () => new Set(userAttempts.map((a) => a.testId)),
    [userAttempts]
  );

  const tabCounts = useMemo(
    () => ({
      subject: examTests.filter((t) => t.testType === 'subject').length,
      sectional: examTests.filter((t) => t.testType === 'sectional').length,
      full: examTests.filter((t) => t.testType === 'full').length,
      pyp: examTests.filter((t) => t.testType === 'pyp').length,
    }),
    [examTests]
  );

  // Show the 3 core tabs (Topic-Wise -> Sectional -> Full-Length), plus PYP only if PYP tests exist
  const visibleTabs = useMemo(
    () => ORDERED_TABS.filter((tab) => tab.id !== 'pyp' || tabCounts.pyp > 0),
    [tabCounts.pyp]
  );

  // Reset filters & default to requested tab (or Topic-Wise Tests) when switching exam nodes
  useEffect(() => {
    setSearch('');
    setSelectedSubjectFilter('all');
    setCollapsedSubjects(new Set());
    if (initialTab) {
      setActiveTab(initialTab);
      return;
    }
    if (tabCounts.subject > 0) {
      setActiveTab('subject');
    } else if (tabCounts.sectional > 0) {
      setActiveTab('sectional');
    } else if (tabCounts.full > 0) {
      setActiveTab('full');
    } else {
      setActiveTab('subject');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [exam.id, initialTab]);

  const filteredTests = useMemo(() => {
    const q = search.trim().toLowerCase();
    return examTests.filter((t) => {
      if (t.testType !== activeTab) return false;
      if (
        activeTab === 'subject' &&
        selectedSubjectFilter !== 'all' &&
        t.subjectId !== selectedSubjectFilter
      ) {
        return false;
      }
      if (!q) return true;
      return (
        t.title.toLowerCase().includes(q) ||
        t.description.toLowerCase().includes(q) ||
        t.sectionLabel.toLowerCase().includes(q) ||
        (t.topicLabel?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [examTests, activeTab, search, selectedSubjectFilter]);

  const subjectGroups = useMemo(() => {
    if (activeTab !== 'subject') return [];
    const groups: {
      subjectId: string;
      subjectName: string;
      description: string;
      tests: MockTest[];
    }[] = [];

    const visibleSubjects =
      selectedSubjectFilter === 'all'
        ? examSubjects
        : examSubjects.filter((s) => s.id === selectedSubjectFilter);

    visibleSubjects.forEach((sub) => {
      const subTests = filteredTests.filter((t) => t.subjectId === sub.id);
      if (subTests.length > 0 || search.trim() === '') {
        groups.push({
          subjectId: sub.id,
          subjectName: sub.name,
          description: sub.description,
          tests: subTests,
        });
      }
    });

    const assignedIds = new Set(examSubjects.map((s) => s.id));
    const uncategorized = filteredTests.filter((t) => !t.subjectId || !assignedIds.has(t.subjectId));
    if (uncategorized.length > 0 && selectedSubjectFilter === 'all') {
      groups.push({
        subjectId: 'general',
        subjectName: 'General Topic Tests',
        description: 'Topic-focused practice drills under this exam.',
        tests: uncategorized,
      });
    }

    return groups;
  }, [activeTab, examSubjects, filteredTests, selectedSubjectFilter, search]);

  const toggleAccordion = (subjectId: string) => {
    setCollapsedSubjects((prev) => {
      const next = new Set(prev);
      if (next.has(subjectId)) next.delete(subjectId);
      else next.add(subjectId);
      return next;
    });
  };

  const renderTestCard = (test: MockTest) => {
    const subjectName = subjects.find((s) => s.id === test.subjectId)?.name;
    const totalMarks = Number((test.questionCount * test.positiveMarks).toFixed(2));
    const canAttempt = test.isFreeSample || Boolean(test.isDailyDose) || activePass || isAdmin;
    const freePreviewCount =
      !canAttempt && !test.isFreeSample && !test.isDailyDose
        ? Math.min(test.questionCount, Math.max(0, Math.floor(test.freePreviewCount ?? 0)))
        : 0;
    const isCompleted = completedTestIds.has(test.id);
    const totalAttempts = attemptCountsByTest[test.id] ?? 0;
    const rewardXp = estimateTestRewardXp(test);

    return (
      <article
        key={test.id}
        className={`rounded-2xl p-6 flex flex-col justify-between gap-4 border transition-all ${
          isCompleted
            ? 'bg-teal-50/30 border-teal-200/80 hover:border-teal-300'
            : 'bg-white border-slate-200/85 hover:border-indigo-300'
        }`}
      >
        <div>
          <div className="flex items-center justify-between gap-3 text-xs">
            <span className="text-slate-600 truncate">
              <strong className="text-slate-900">{exam.shortCode}</strong>
              {' · '}
              {test.topicLabel || subjectName || test.sectionLabel || test.testType}
              {' · '}
              <span className="font-mono font-semibold text-amber-700 tabular-nums">
                +{rewardXp} XP
              </span>
            </span>

            {test.isFreeSample || test.isDailyDose ? (
              <span className="inline-flex items-center gap-1 font-semibold text-[#059669] whitespace-nowrap shrink-0">
                <Unlock className="w-3.5 h-3.5" />
                {test.isDailyDose ? 'DAILY FREE' : 'FREE SAMPLE'}
              </span>
            ) : canAttempt ? (
              <span className="inline-flex items-center gap-1 font-semibold text-[#059669] whitespace-nowrap shrink-0">
                <CheckCircle2 className="w-3.5 h-3.5" />
                UNLOCKED
              </span>
            ) : freePreviewCount > 0 ? (
              <span className="inline-flex items-center gap-1 font-semibold text-[#1D4ED8] whitespace-nowrap shrink-0">
                <Unlock className="w-3.5 h-3.5" />
                {freePreviewCount} FREE Q{freePreviewCount === 1 ? '' : 's'} · PASS FOR FULL
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 font-semibold text-[#B45309] whitespace-nowrap shrink-0">
                <Lock className="w-3.5 h-3.5 text-[#D97706]" />
                PASS REQUIRED
              </span>
            )}
          </div>

          <h3 className="mt-2.5 text-lg font-bold text-slate-900 leading-snug">{test.title}</h3>
          <p className="mt-1.5 text-sm text-slate-600 leading-relaxed line-clamp-2">
            {test.description}
          </p>

          {/* Quantitative Specs Row */}
          <div className="mt-4 pt-4 border-t border-slate-100 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div>
              <p className="text-slate-400">Questions</p>
              <p className="font-mono font-semibold text-slate-900 tabular-nums mt-0.5">
                {test.questionCount}
              </p>
            </div>
            <div>
              <p className="text-slate-400">Total Marks</p>
              <p className="font-mono font-semibold text-slate-900 tabular-nums mt-0.5">
                {totalMarks}
              </p>
            </div>
            <div>
              <p className="text-slate-400">Duration</p>
              <p className="font-mono font-semibold text-slate-900 tabular-nums mt-0.5 inline-flex items-center gap-1">
                <Clock className="w-3 h-3 text-slate-400" />
                {test.durationMinutes} min
              </p>
            </div>
            <div>
              <p className="text-slate-400">Negative Marking</p>
              <p className="font-mono font-semibold text-slate-900 tabular-nums mt-0.5">
                {test.negativeMarks > 0 ? `-${test.negativeMarks}` : 'None'}
              </p>
            </div>
          </div>
        </div>

        <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 text-xs font-mono text-slate-500 tabular-nums">
            <span className="inline-flex items-center gap-1">
              <Users className="w-3.5 h-3.5 text-slate-400" />
              {totalAttempts} {totalAttempts === 1 ? 'attempt' : 'attempts'}
            </span>
            {test.expectedCutoff ? (
              <>
                <span aria-hidden="true">·</span>
                <span>Cutoff {test.expectedCutoff}</span>
              </>
            ) : null}
            {isCompleted && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-[#059669] font-sans font-semibold">Attempted</span>
              </>
            )}
          </div>

          {canAttempt ? (
            <button
              type="button"
              disabled={test.questionCount === 0}
              onClick={() => onStartTest(test)}
              className="px-4 py-2 text-xs font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:bg-slate-300 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              {test.questionCount === 0
                ? 'No Questions Yet'
                : isCompleted
                ? 'Re-Attempt Test'
                : 'Start Test'}
            </button>
          ) : freePreviewCount > 0 ? (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onStartTest(test)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                <Unlock className="w-3.5 h-3.5" />
                Try {freePreviewCount} Free Q{freePreviewCount === 1 ? '' : 's'}
              </button>
              <button
                type="button"
                onClick={() => onUnlockPass(test.title, examCategory)}
                className="inline-flex items-center gap-1 px-3 py-2 text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                <Lock className="w-3 h-3 text-[#D97706]" />
                Unlock All
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => onUnlockPass(test.title, examCategory)}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              <Lock className="w-3.5 h-3.5" />
              {user
                ? enrolledInDifferentCourse
                  ? `Enroll in ${EXAM_CATEGORY_LABELS[examCategory]}`
                  : 'Unlock with Pass'
                : 'Register / Enroll'}
            </button>
          )}
        </div>
      </article>
    );
  };

  const completedInSubtree = subtreeTests.filter((t) => completedTestIds.has(t.id)).length;
  const showTestsSection = childExams.length === 0 || examTests.length > 0;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-8">
      {/* Interactive Multi-Level Breadcrumb Trail */}
      <div className="space-y-4">
        <nav aria-label="Exam hierarchy breadcrumb" className="flex flex-wrap items-center gap-1.5 text-sm">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 font-medium text-slate-600 hover:text-[#1D4ED8] transition-colors cursor-pointer"
          >
            <Home className="w-3.5 h-3.5" />
            All Exams
          </button>
          {ancestors.map((node, index) => {
            const isCurrent = index === ancestors.length - 1;
            return (
              <span key={node.id} className="inline-flex items-center gap-1.5">
                <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                {isCurrent ? (
                  <span className="font-semibold text-slate-900">{node.name}</span>
                ) : (
                  <button
                    type="button"
                    onClick={() => onOpenExam(node.id)}
                    className="font-medium text-slate-600 hover:text-[#1D4ED8] transition-colors cursor-pointer"
                  >
                    {node.name}
                  </button>
                )}
              </span>
            );
          })}
        </nav>

        {/* Exam Header Banner */}
        <div className="sv-hero-wash border border-indigo-100/90 rounded-3xl p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2 max-w-3xl">
            <p className="text-xs font-mono font-semibold text-[#4F46E5]">
              {exam.shortCode} · {getNodeTypeLabel(exam.nodeType)}
              {exam.badgeText ? ` · ${exam.badgeText}` : ''}
            </p>
            <h1 className="text-2xl sm:text-3xl font-bold text-slate-900">{exam.name}</h1>
            <p className="text-sm text-slate-600 leading-relaxed">{exam.description}</p>
            <div className="pt-2 flex flex-wrap items-center gap-2.5">
              {(() => {
                const nextUnplayed = subtreeTests.find(
                  (t) => !completedTestIds.has(t.id) && t.questionCount > 0
                );
                if (!nextUnplayed) return null;
                return (
                  <button
                    type="button"
                    onClick={() => onStartTest(nextUnplayed)}
                    className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#4F46E5] hover:bg-[#4338CA] rounded-xl transition-colors cursor-pointer"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    Play Next Stage ({nextUnplayed.title.slice(0, 28)}
                    {nextUnplayed.title.length > 28 ? '…' : ''})
                  </button>
                );
              })()}
              {examCategory === 'banking' && onOpenFormulaSheet && (
                <button
                  type="button"
                  onClick={onOpenFormulaSheet}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-[#4F46E5] bg-white hover:bg-indigo-50 border border-indigo-200/80 rounded-xl transition-colors cursor-pointer"
                >
                  <Calculator className="w-4 h-4" />
                  Banking Formulas &amp; Short Tricks
                </button>
              )}
            </div>
          </div>

          <div className="flex items-center gap-6 shrink-0 border-t lg:border-t-0 lg:border-l border-indigo-100 pt-4 lg:pt-0 lg:pl-6">
            {childExams.length > 0 ? (
              <div>
                <p className="text-xs text-slate-500">Sub-Exams</p>
                <p className="font-mono text-2xl font-bold text-slate-900 tabular-nums mt-0.5">
                  {childExams.length}
                </p>
              </div>
            ) : (
              <div>
                <p className="text-xs text-slate-500">Subjects</p>
                <p className="font-mono text-2xl font-bold text-slate-900 tabular-nums mt-0.5">
                  {examSubjects.length}
                </p>
              </div>
            )}
            <div>
              <p className="text-xs text-slate-500">Total Tests</p>
              <p className="font-mono text-2xl font-bold text-slate-900 tabular-nums mt-0.5">
                {subtreeTests.length}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Cleared</p>
              <p className="font-mono text-2xl font-bold text-[#0D9488] tabular-nums mt-0.5">
                {completedInSubtree}/{subtreeTests.length}
              </p>
            </div>
          </div>
        </div>

        {/* Course-Scoped Isolation Notice if learner holds a pass for a different course category */}
        {enrolledInDifferentCourse && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5 text-xs text-amber-950">
              <Lock className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <p className="leading-relaxed">
                <strong>Course Access Notice:</strong> Your current active pass covers{' '}
                <strong>
                  {passScopes.categories.map((c) => EXAM_CATEGORY_LABELS[c]).join(' + ')}
                </strong>
                . Paid mock tests under <strong>{EXAM_CATEGORY_LABELS[examCategory]}</strong> remain
                locked until you enroll in a {EXAM_CATEGORY_LABELS[examCategory]} or All-Access
                Pass.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onUnlockPass(exam.name, examCategory)}
              className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
            >
              Enroll in {EXAM_CATEGORY_LABELS[examCategory]}
            </button>
          </div>
        )}
      </div>

      {/* Sub-Exams Drill-Down Grid (e.g. inside Bank Exam -> SBI Exam; inside SBI Exam -> Clerk Exam, PO, CPO) */}
      {childExams.length > 0 && (
        <section className="space-y-5">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h2 className="text-xl font-bold text-slate-900 inline-flex items-center gap-2">
                <FolderTree className="w-5 h-5 text-[#1D4ED8]" />
                Select Exam inside {exam.name}
              </h2>
              <p className="text-sm text-slate-600 mt-1">
                Choose an exam below to access its topic-wise drills, sectional papers, and
                full-length mocks.
              </p>
            </div>
            <span className="font-mono text-xs text-slate-500 tabular-nums whitespace-nowrap">
              {childExams.length} {childExams.length === 1 ? 'available' : 'available'}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {childExams.map((child, idx) => {
              const childSubtreeIds = getDescendantExamIds(activeExams, child.id);
              const grandChildren = getChildExams(activeExams, child.id);
              const childTests = publishedTests.filter((t) => childSubtreeIds.has(t.examId));
              const childFreeCount = childTests.filter((t) => t.isFreeSample).length;
              const childCompleted = childTests.filter((t) => completedTestIds.has(t.id)).length;
              const childPct =
                childTests.length > 0 ? Math.round((childCompleted / childTests.length) * 100) : 0;

              return (
                <motion.article
                  key={child.id}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.18, delay: Math.min(idx * 0.04, 0.18) }}
                  onClick={() => onOpenExam(child.id)}
                  className="group bg-white border border-slate-200 hover:border-[#1D4ED8]/60 rounded-xl overflow-hidden flex flex-col transition-colors cursor-pointer"
                >
                  <QuizCover
                    coverKey={child.coverKey}
                    title={child.name}
                    category={child.category === 'banking' ? 'Economics' : 'History'}
                  />
                  <div className="p-6 flex-1 flex flex-col">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                      <span className="font-mono font-semibold text-[#1D4ED8]">
                        {child.shortCode}
                      </span>
                      {child.badgeText && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{child.badgeText}</span>
                        </>
                      )}
                      {grandChildren.length > 0 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">
                            {grandChildren.length}{' '}
                            {grandChildren.length === 1 ? 'Exam' : 'Exams'}
                          </span>
                        </>
                      )}
                    </div>

                    <h3 className="mt-2 text-xl font-bold text-slate-900 group-hover:text-[#1D4ED8] transition-colors">
                      {child.name}
                    </h3>
                    <p className="mt-2 text-sm text-slate-600 leading-relaxed flex-1">
                      {child.description}
                    </p>

                    {grandChildren.length > 0 && (
                      <div className="mt-4 pt-3 border-t border-slate-100 flex flex-wrap items-center gap-1.5">
                        {grandChildren.slice(0, 4).map((gc) => (
                          <button
                            key={gc.id}
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onOpenExam(gc.id);
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-slate-700 bg-slate-50 hover:bg-blue-50 hover:text-[#1D4ED8] border border-slate-200 rounded-md transition-colors cursor-pointer"
                          >
                            {gc.name}
                            <ChevronRight className="w-3 h-3 text-slate-400" />
                          </button>
                        ))}
                      </div>
                    )}

                    <div className="mt-4 pt-3 border-t border-slate-100 space-y-1.5">
                      <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-slate-500">
                        <span>Progress</span>
                        <span>
                          {childCompleted}/{childTests.length} tests ({childPct}%)
                        </span>
                      </div>
                      <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-[#1D4ED8] rounded-full transition-all"
                          style={{ width: `${childPct}%` }}
                        />
                      </div>
                    </div>

                    <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between gap-3 text-xs">
                      <span className="font-mono tabular-nums text-slate-600">
                        {childTests.length} Tests ·{' '}
                        <span className="text-[#059669] font-semibold">
                          {childFreeCount} Free
                        </span>
                      </span>
                      <span className="inline-flex items-center gap-1 font-semibold text-[#1D4ED8]">
                        Open {child.name}
                        <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
                      </span>
                    </div>
                  </div>
                </motion.article>
              );
            })}
          </div>
        </section>
      )}

      {/* Tests Section: Topic-Wise -> Sectional -> Full-Length */}
      {showTestsSection && (
        <section className="space-y-6">
          {/* Segmented Tab Bar + Search */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto max-w-full">
              {visibleTabs.map((tab) => {
                const isActive = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`relative px-3.5 py-2 text-xs sm:text-sm font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      isActive
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {tab.label}{' '}
                    <span className="font-mono text-xs text-slate-400 tabular-nums ml-1">
                      ({tabCounts[tab.id]})
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="relative w-full lg:w-72">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search tests or topics..."
                className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#1D4ED8]"
              />
            </div>
          </div>

          {/* Subject filter buttons when on Topic-Wise Tests tab */}
          {activeTab === 'subject' && examSubjects.length > 0 && (
            <div className="flex items-center gap-2 overflow-x-auto pb-1">
              <button
                type="button"
                onClick={() => setSelectedSubjectFilter('all')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  selectedSubjectFilter === 'all'
                    ? 'bg-[#1D4ED8] text-white border-[#1D4ED8]'
                    : 'bg-white text-slate-700 border-slate-200 hover:border-slate-300'
                }`}
              >
                All Subjects
              </button>
              {examSubjects.map((sub) => (
                <button
                  key={sub.id}
                  type="button"
                  onClick={() => setSelectedSubjectFilter(sub.id)}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    selectedSubjectFilter === sub.id
                      ? 'bg-[#1D4ED8] text-white border-[#1D4ED8]'
                      : 'bg-white text-slate-700 border-slate-200 hover:border-slate-300'
                  }`}
                >
                  {sub.name}
                </button>
              ))}
            </div>
          )}

          {/* Tests Content Area */}
          <motion.div
            key={`${exam.id}-${activeTab}-${selectedSubjectFilter}`}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.16 }}
          >
            {activeTab === 'subject' ? (
              subjectGroups.length === 0 ? (
                <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-600">
                  No topic-wise tests published under {exam.name} yet.
                </div>
              ) : (
                <div className="space-y-4">
                  {subjectGroups.map((group) => {
                    const isCollapsed = collapsedSubjects.has(group.subjectId);
                    return (
                      <section
                        key={group.subjectId}
                        className="bg-white border border-slate-200 rounded-xl overflow-hidden"
                      >
                        <button
                          type="button"
                          onClick={() => toggleAccordion(group.subjectId)}
                          className="w-full px-5 py-4 flex items-center justify-between gap-4 text-left hover:bg-slate-50/80 transition-colors cursor-pointer"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            {isCollapsed ? (
                              <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                            ) : (
                              <ChevronDown className="w-4 h-4 text-[#1D4ED8] shrink-0" />
                            )}
                            <div className="min-w-0">
                              <h2 className="text-base font-bold text-slate-900 truncate">
                                {group.subjectName}
                              </h2>
                              {group.description && (
                                <p className="text-xs text-slate-500 mt-0.5 truncate">
                                  {group.description}
                                </p>
                              )}
                            </div>
                          </div>
                          <span className="font-mono text-xs text-slate-500 tabular-nums shrink-0">
                            {group.tests.length} {group.tests.length === 1 ? 'test' : 'tests'}
                          </span>
                        </button>

                        {!isCollapsed && (
                          <div className="border-t border-slate-100 p-5 bg-[#F8FAFC]/60">
                            {group.tests.length === 0 ? (
                              <p className="text-xs text-slate-500 py-1">
                                New topic-wise tests for {group.subjectName} are coming soon.
                              </p>
                            ) : (
                              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                {group.tests.map(renderTestCard)}
                              </div>
                            )}
                          </div>
                        )}
                      </section>
                    );
                  })}
                </div>
              )
            ) : filteredTests.length === 0 ? (
              <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-600">
                No {visibleTabs.find((t) => t.id === activeTab)?.label.toLowerCase()} published yet
                under {exam.name}.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                {filteredTests.map(renderTestCard)}
              </div>
            )}
          </motion.div>
        </section>
      )}

      {/* Real-Time Learner Discussions & Comments on this Exam Track */}
      <TestCommentsSection
        scopeType="exam"
        scopeId={exam.id}
        scopeTitle={exam.name}
        user={user}
        displayName={profile?.displayName}
        onSignIn={onSignIn}
        onOpenLegal={onOpenLegal}
      />
    </div>
  );
}
