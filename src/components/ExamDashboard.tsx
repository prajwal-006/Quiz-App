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
  Zap,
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
  onStartBlitz?: (test: MockTest) => void;
  onUnlockPass: (testTitle: string, category?: ExamCategory) => void;
  onSignIn: () => void;
  onOpenLegal: (section: LegalSectionId) => void;
  onOpenFormulaSheet?: () => void;
  initialTab?: TestType;
}

type CatalogFilterTab = 'all' | 'full' | 'sectional' | 'subject' | 'gamified';

const CATALOG_TABS: { id: CatalogFilterTab; label: string }[] = [
  { id: 'all', label: 'All Tests' },
  { id: 'full', label: 'Full-Length Mocks' },
  { id: 'sectional', label: 'Sectional Tests' },
  { id: 'subject', label: 'Topic-Wise Drills' },
  { id: 'gamified', label: 'Gamified & PYP' },
];

function mapInitialTab(tab?: TestType): CatalogFilterTab {
  if (!tab) return 'all';
  if (tab === 'full') return 'full';
  if (tab === 'sectional') return 'sectional';
  if (tab === 'subject') return 'subject';
  return 'gamified';
}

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
  onStartBlitz,
  onUnlockPass,
  onSignIn,
  onOpenLegal,
  onOpenFormulaSheet,
  initialTab,
}: ExamDashboardProps) {
  const [activeTab, setActiveTab] = useState<CatalogFilterTab>(() => mapInitialTab(initialTab));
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

  // Direct tests on this node (or rolled up if leaf has none)
  const examTests = useMemo(
    () => publishedTests.filter((t) => t.examId === exam.id),
    [publishedTests, exam.id]
  );
  const subtreeTests = useMemo(
    () => publishedTests.filter((t) => subtreeIds.has(t.examId)),
    [publishedTests, subtreeIds]
  );

  const displayTestsPool = examTests.length > 0 ? examTests : subtreeTests;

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
      all: displayTestsPool.length,
      full: displayTestsPool.filter((t) => t.testType === 'full').length,
      sectional: displayTestsPool.filter((t) => t.testType === 'sectional').length,
      subject: displayTestsPool.filter((t) => t.testType === 'subject').length,
      gamified: displayTestsPool.filter(
        (t) => t.testType === 'gamified_sprint' || t.testType === 'pyp'
      ).length,
    }),
    [displayTestsPool]
  );

  useEffect(() => {
    setSearch('');
    setSelectedSubjectFilter('all');
    setCollapsedSubjects(new Set());
    setActiveTab(mapInitialTab(initialTab));
  }, [exam.id, initialTab]);

  const filteredTests = useMemo(() => {
    const q = search.trim().toLowerCase();
    return displayTestsPool.filter((t) => {
      if (activeTab === 'full' && t.testType !== 'full') return false;
      if (activeTab === 'sectional' && t.testType !== 'sectional') return false;
      if (activeTab === 'subject' && t.testType !== 'subject') return false;
      if (activeTab === 'gamified' && t.testType !== 'gamified_sprint' && t.testType !== 'pyp') {
        return false;
      }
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
  }, [displayTestsPool, activeTab, search, selectedSubjectFilter]);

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
      if (subTests.length > 0) {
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
        subjectName: 'Topic-Wise Practice Drills',
        description: 'Focused chapter and topic drills for this exam.',
        tests: uncategorized,
      });
    }

    return groups;
  }, [activeTab, examSubjects, filteredTests, selectedSubjectFilter]);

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
    const isBlitz = test.testType === 'gamified_sprint';

    return (
      <article
        key={test.id}
        className={`rounded-2xl p-6 flex flex-col justify-between gap-4 border transition-all ${
          isCompleted
            ? 'bg-emerald-50/30 border-emerald-200/80 hover:border-emerald-300'
            : 'bg-white border-slate-200/90 hover:border-[#EAB308]'
        }`}
      >
        <div>
          <div className="flex items-center justify-between gap-3 text-xs">
            <span className="text-slate-600 truncate">
              <strong className="text-[#0F172A]">{exam.shortCode}</strong>
              {' · '}
              {test.topicLabel || subjectName || test.sectionLabel || test.testType}
              {' · '}
              <span className="font-mono font-bold text-[#CA8A04] tabular-nums">
                +{rewardXp} XP
              </span>
            </span>

            {test.isFreeSample || test.isDailyDose ? (
              <span className="inline-flex items-center gap-1 font-bold text-emerald-700 whitespace-nowrap shrink-0">
                <Unlock className="w-3.5 h-3.5" />
                {test.isDailyDose ? 'DAILY FREE' : 'FREE MOCK'}
              </span>
            ) : canAttempt ? (
              <span className="inline-flex items-center gap-1 font-bold text-emerald-700 whitespace-nowrap shrink-0">
                <CheckCircle2 className="w-3.5 h-3.5" />
                UNLOCKED
              </span>
            ) : freePreviewCount > 0 ? (
              <span className="inline-flex items-center gap-1 font-bold text-[#CA8A04] whitespace-nowrap shrink-0">
                <Unlock className="w-3.5 h-3.5" />
                {freePreviewCount} FREE Q{freePreviewCount === 1 ? '' : 's'}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 font-bold text-amber-800 whitespace-nowrap shrink-0">
                <Lock className="w-3.5 h-3.5 text-[#CA8A04]" />
                PASS REQUIRED
              </span>
            )}
          </div>

          <h3 className="mt-2.5 text-lg font-bold text-[#0F172A] leading-snug">{test.title}</h3>
          <p className="mt-1.5 text-sm text-slate-600 leading-relaxed line-clamp-2">
            {test.description}
          </p>

          {/* Zero-Pill Unboxed Quantitative Specs Row */}
          <div className="mt-4 pt-4 border-t border-slate-100 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div>
              <p className="text-slate-400">Questions</p>
              <p className="font-mono font-bold text-[#0F172A] tabular-nums mt-0.5">
                {test.questionCount}
              </p>
            </div>
            <div>
              <p className="text-slate-400">Total Marks</p>
              <p className="font-mono font-bold text-[#0F172A] tabular-nums mt-0.5">
                {totalMarks}
              </p>
            </div>
            <div>
              <p className="text-slate-400">Duration</p>
              <p className="font-mono font-bold text-[#0F172A] tabular-nums mt-0.5 inline-flex items-center gap-1">
                <Clock className="w-3 h-3 text-slate-400" />
                {test.durationMinutes} min
              </p>
            </div>
            <div>
              <p className="text-slate-400">Marking</p>
              <p className="font-mono font-bold text-[#0F172A] tabular-nums mt-0.5">
                +{test.positiveMarks} / {test.negativeMarks > 0 ? `-${test.negativeMarks}` : '0'}
              </p>
            </div>
          </div>
        </div>

        <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-xs font-mono text-slate-500 tabular-nums">
            <span className="inline-flex items-center gap-1">
              <Users className="w-3.5 h-3.5 text-slate-400" />
              {totalAttempts}
            </span>
            {test.allowSectionSwitching === false && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-sans font-semibold text-slate-600">Sectional Timer Lock</span>
              </>
            )}
            {isCompleted && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-emerald-700 font-sans font-bold">Completed</span>
              </>
            )}
          </div>

          {canAttempt ? (
            <div className="flex items-center gap-2">
              {isBlitz && onStartBlitz && (
                <button
                  type="button"
                  disabled={test.questionCount === 0}
                  onClick={() => onStartBlitz(test)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-[#0F172A] bg-[#FACC15] hover:bg-[#EAB308] disabled:bg-slate-200 rounded-xl transition-colors whitespace-nowrap cursor-pointer"
                >
                  <Zap className="w-3.5 h-3.5" />
                  Launch Speed Blitz
                </button>
              )}
              <button
                type="button"
                disabled={test.questionCount === 0}
                onClick={() => onStartTest(test)}
                className={`px-4 py-2 text-xs font-bold rounded-xl transition-colors whitespace-nowrap cursor-pointer ${
                  isBlitz
                    ? 'text-white bg-[#0F172A] hover:bg-slate-800'
                    : 'text-[#0F172A] bg-[#FACC15] hover:bg-[#EAB308] disabled:bg-slate-200'
                }`}
              >
                {test.questionCount === 0
                  ? 'Coming Soon'
                  : isCompleted
                  ? 'Re-Attempt'
                  : isBlitz
                  ? 'CBT Mode'
                  : 'Start Mock'}
              </button>
            </div>
          ) : freePreviewCount > 0 ? (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onStartTest(test)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-[#0F172A] bg-[#FACC15] hover:bg-[#EAB308] rounded-xl transition-colors whitespace-nowrap cursor-pointer"
              >
                <Unlock className="w-3.5 h-3.5" />
                Try {freePreviewCount} Free Q{freePreviewCount === 1 ? '' : 's'}
              </button>
              <button
                type="button"
                onClick={() => onUnlockPass(test.title, examCategory)}
                className="inline-flex items-center gap-1 px-3 py-2 text-xs font-bold text-white bg-[#0F172A] hover:bg-slate-800 rounded-xl transition-colors whitespace-nowrap cursor-pointer"
              >
                <Lock className="w-3 h-3 text-[#FACC15]" />
                Unlock
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => onUnlockPass(test.title, examCategory)}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-[#0F172A] hover:bg-slate-800 rounded-xl transition-colors whitespace-nowrap cursor-pointer"
            >
              <Lock className="w-3.5 h-3.5 text-[#FACC15]" />
              {user
                ? enrolledInDifferentCourse
                  ? `Unlock ${EXAM_CATEGORY_LABELS[examCategory]}`
                  : 'Unlock with Pass'
                : 'Sign In to Unlock'}
            </button>
          )}
        </div>
      </article>
    );
  };

  const completedInSubtree = subtreeTests.filter((t) => completedTestIds.has(t.id)).length;
  const showTestsSection = displayTestsPool.length > 0 || childExams.length === 0;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-8">
      {/* Interactive 4-Level Breadcrumb Trail */}
      <div className="space-y-4">
        <nav aria-label="Exam hierarchy breadcrumb" className="flex flex-wrap items-center gap-1.5 text-sm">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 font-semibold text-slate-600 hover:text-[#0F172A] transition-colors cursor-pointer"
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
                  <span className="font-bold text-[#0F172A]">{node.name}</span>
                ) : (
                  <button
                    type="button"
                    onClick={() => onOpenExam(node.id)}
                    className="font-semibold text-slate-600 hover:text-[#0F172A] transition-colors cursor-pointer"
                  >
                    {node.name}
                  </button>
                )}
              </span>
            );
          })}
        </nav>

        {/* Exam Header Banner */}
        <div className="sv-hero-wash border border-[#FDE68A] rounded-3xl p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2 max-w-3xl">
            <p className="text-xs font-mono font-bold text-[#CA8A04]">
              {exam.shortCode} · {getNodeTypeLabel(exam.nodeType)}
              {exam.badgeText ? ` · ${exam.badgeText}` : ''}
            </p>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-[#0F172A]">{exam.name}</h1>
            <p className="text-sm text-slate-700 leading-relaxed">{exam.description}</p>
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
                    className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-bold text-[#0F172A] bg-[#FACC15] hover:bg-[#EAB308] rounded-xl transition-colors cursor-pointer"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    Play Next ({nextUnplayed.title.slice(0, 28)}
                    {nextUnplayed.title.length > 28 ? '…' : ''})
                  </button>
                );
              })()}
              {examCategory === 'banking' && onOpenFormulaSheet && (
                <button
                  type="button"
                  onClick={onOpenFormulaSheet}
                  className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-bold text-[#0F172A] bg-white hover:bg-[#FEF9C3] border border-[#FDE68A] rounded-xl transition-colors cursor-pointer"
                >
                  <Calculator className="w-4 h-4 text-[#CA8A04]" />
                  Banking Formulas &amp; Short Tricks
                </button>
              )}
            </div>
          </div>

          <div className="flex items-center gap-6 shrink-0 border-t lg:border-t-0 lg:border-l border-[#FDE68A] pt-4 lg:pt-0 lg:pl-6">
            <div>
              <p className="text-xs text-slate-500">
                {childExams.length > 0 ? 'Sub-Exams' : 'Subjects'}
              </p>
              <p className="font-mono text-2xl font-bold text-[#0F172A] tabular-nums mt-0.5">
                {childExams.length > 0 ? childExams.length : examSubjects.length}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Total Tests</p>
              <p className="font-mono text-2xl font-bold text-[#0F172A] tabular-nums mt-0.5">
                {subtreeTests.length}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Cleared</p>
              <p className="font-mono text-2xl font-bold text-emerald-700 tabular-nums mt-0.5">
                {completedInSubtree}/{subtreeTests.length}
              </p>
            </div>
          </div>
        </div>

        {/* Strict Category Scope Notice */}
        {enrolledInDifferentCourse && (
          <div className="rounded-2xl border border-[#FACC15] bg-[#FEF9C3] px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5 text-xs text-[#0F172A]">
              <Lock className="w-4 h-4 text-[#CA8A04] shrink-0 mt-0.5" />
              <p className="leading-relaxed">
                <strong>Category-Scoped Pass:</strong> Your active pass unlocks{' '}
                <strong>
                  {passScopes.categories.map((c) => EXAM_CATEGORY_LABELS[c]).join(' + ')}
                </strong>
                . Paid mock tests under <strong>{EXAM_CATEGORY_LABELS[examCategory]}</strong> require a{' '}
                {EXAM_CATEGORY_LABELS[examCategory]} or All-Access Pro Pass.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onUnlockPass(exam.name, examCategory)}
              className="px-4 py-2 text-xs font-bold text-white bg-[#0F172A] hover:bg-slate-800 rounded-xl whitespace-nowrap shrink-0 cursor-pointer"
            >
              Unlock {EXAM_CATEGORY_LABELS[examCategory]}
            </button>
          </div>
        )}
      </div>

      {/* Child Exam Nodes Drill-Down Grid */}
      {childExams.length > 0 && (
        <section className="space-y-4">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h2 className="text-xl font-bold text-[#0F172A] inline-flex items-center gap-2">
                <FolderTree className="w-5 h-5 text-[#CA8A04]" />
                Select Exam inside {exam.name}
              </h2>
              <p className="text-sm text-slate-600 mt-0.5">
                Drill into a sub-exam for full mocks, sectional tests, topic drills, and Speed Blitz rounds.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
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
                  transition={{ duration: 0.16, delay: Math.min(idx * 0.04, 0.18) }}
                  onClick={() => onOpenExam(child.id)}
                  className="group bg-white border border-slate-200 hover:border-[#EAB308] rounded-2xl overflow-hidden flex flex-col transition-all cursor-pointer"
                >
                  <QuizCover
                    coverKey={child.coverKey}
                    title={child.name}
                    category={child.category === 'banking' ? 'Economics' : 'History'}
                  />
                  <div className="p-5 flex-1 flex flex-col">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                      <span className="font-mono font-bold text-[#CA8A04]">{child.shortCode}</span>
                      {child.badgeText && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{child.badgeText}</span>
                        </>
                      )}
                    </div>
                    <h3 className="mt-1.5 text-lg font-bold text-[#0F172A] group-hover:text-[#CA8A04] transition-colors">
                      {child.name}
                    </h3>
                    <p className="mt-1.5 text-xs text-slate-600 leading-relaxed flex-1">
                      {child.description}
                    </p>

                    {grandChildren.length > 0 && (
                      <div className="mt-3 pt-3 border-t border-slate-100 flex flex-wrap items-center gap-1.5">
                        {grandChildren.slice(0, 4).map((gc) => (
                          <button
                            key={gc.id}
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onOpenExam(gc.id);
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-[#0F172A] bg-[#FFFDF7] hover:bg-[#FEF9C3] border border-[#FDE68A] rounded-lg transition-colors cursor-pointer"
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
                          {childCompleted}/{childTests.length} ({childPct}%)
                        </span>
                      </div>
                      <div className="h-1.5 w-full bg-[#FEF08A] rounded-full overflow-hidden">
                        <div
                          className="h-full bg-[#0F172A] rounded-full transition-all"
                          style={{ width: `${childPct}%` }}
                        />
                      </div>
                    </div>

                    <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
                      <span className="font-mono tabular-nums text-slate-600">
                        {childTests.length} Tests ·{' '}
                        <span className="text-emerald-700 font-bold">{childFreeCount} Free</span>
                      </span>
                      <span className="inline-flex items-center gap-1 font-bold text-[#0F172A]">
                        Open
                        <ArrowRight className="w-3.5 h-3.5" />
                      </span>
                    </div>
                  </div>
                </motion.article>
              );
            })}
          </div>
        </section>
      )}

      {/* 5-Tab Organized Mock Tests Section */}
      {showTestsSection && (
        <section className="space-y-5">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex items-center gap-1 p-1 bg-[#FEF9C3]/70 border border-[#FDE68A] rounded-xl overflow-x-auto max-w-full">
              {CATALOG_TABS.map((tab) => {
                const isActive = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`px-3.5 py-2 text-xs sm:text-sm font-bold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      isActive
                        ? 'bg-[#0F172A] text-[#FACC15] shadow-xs'
                        : 'text-slate-700 hover:text-[#0F172A]'
                    }`}
                  >
                    {tab.label}
                    <span
                      className={`font-mono text-xs tabular-nums ml-1.5 ${
                        isActive ? 'text-slate-300' : 'text-slate-500'
                      }`}
                    >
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
                placeholder="Filter tests or topics..."
                className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-[#0F172A]"
              />
            </div>
          </div>

          {activeTab === 'subject' && examSubjects.length > 0 && (
            <div className="flex items-center gap-2 overflow-x-auto pb-1">
              <button
                type="button"
                onClick={() => setSelectedSubjectFilter('all')}
                className={`px-3 py-1.5 text-xs font-bold rounded-xl border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  selectedSubjectFilter === 'all'
                    ? 'bg-[#FACC15] text-[#0F172A] border-[#EAB308]'
                    : 'bg-white text-slate-700 border-slate-200 hover:border-[#EAB308]'
                }`}
              >
                All Subjects
              </button>
              {examSubjects.map((sub) => (
                <button
                  key={sub.id}
                  type="button"
                  onClick={() => setSelectedSubjectFilter(sub.id)}
                  className={`px-3 py-1.5 text-xs font-bold rounded-xl border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    selectedSubjectFilter === sub.id
                      ? 'bg-[#FACC15] text-[#0F172A] border-[#EAB308]'
                      : 'bg-white text-slate-700 border-slate-200 hover:border-[#EAB308]'
                  }`}
                >
                  {sub.name}
                </button>
              ))}
            </div>
          )}

          <motion.div
            key={`${exam.id}-${activeTab}-${selectedSubjectFilter}`}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.16 }}
          >
            {activeTab === 'subject' && subjectGroups.length > 0 ? (
              <div className="space-y-4">
                {subjectGroups.map((group) => {
                  const isCollapsed = collapsedSubjects.has(group.subjectId);
                  return (
                    <section
                      key={group.subjectId}
                      className="bg-white border border-slate-200 rounded-2xl overflow-hidden"
                    >
                      <button
                        type="button"
                        onClick={() => toggleAccordion(group.subjectId)}
                        className="w-full px-5 py-4 flex items-center justify-between gap-4 text-left hover:bg-[#FFFDF7] transition-colors cursor-pointer"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          {isCollapsed ? (
                            <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                          ) : (
                            <ChevronDown className="w-4 h-4 text-[#CA8A04] shrink-0" />
                          )}
                          <div className="min-w-0">
                            <h2 className="text-base font-bold text-[#0F172A] truncate">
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
                        <div className="border-t border-slate-100 p-5 bg-[#FFFDF7]/60">
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            {group.tests.map(renderTestCard)}
                          </div>
                        </div>
                      )}
                    </section>
                  );
                })}
              </div>
            ) : filteredTests.length === 0 ? (
              <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center text-sm text-slate-600">
                No tests match this filter under {exam.name} yet.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                {filteredTests.map(renderTestCard)}
              </div>
            )}
          </motion.div>
        </section>
      )}

      {/* Learner Discussions & Comments */}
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
