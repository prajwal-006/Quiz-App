import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ChevronRight,
  FileText,
  Flame,
  GitBranch,
  Landmark,
  Layers,
  Loader2,
  Lock,
  Play,
  Sparkles,
  Target,
  Timer,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { UPSC_BOARD_ID } from '../lib/upscTreeService';
import { listActiveExamDrafts, type ExamSessionDraft } from '../lib/studyVault';
import {
  hasActivePass,
  type MockTest,
  type PassPurchase,
  type SiteSettings,
  type TestAttempt,
  type UpscTreeNode,
  type UserProfile,
} from '../types/platform';

interface UpscExplorerFlowProps {
  siteSettings?: SiteSettings;
  nodes: UpscTreeNode[];
  legacyTests?: MockTest[];
  loading: boolean;
  userAttempts: TestAttempt[];
  userPasses: PassPurchase[];
  profile: UserProfile | null;
  isAdmin: boolean;
  seeding: boolean;
  todaySprintCompleted?: boolean;
  onStartUpscTest: (testNode: UpscTreeNode) => void;
  onStartDailyQuiz?: () => void;
  onUnlockPass: () => void;
  onSeedUpscTree: () => void;
}

type ScreenView = 'portal' | 'exams' | 'branch';

export function UpscExplorerFlow({
  siteSettings,
  nodes,
  legacyTests = [],
  loading,
  userAttempts,
  userPasses,
  profile,
  isAdmin,
  seeding,
  todaySprintCompleted = false,
  onStartUpscTest,
  onStartDailyQuiz,
  onUnlockPass,
  onSeedUpscTree,
}: UpscExplorerFlowProps) {
  const [view, setView] = useState<ScreenView>('portal');
  const [pathIds, setPathIds] = useState<string[]>([]);
  const [activeCategoryId, setActiveCategoryId] = useState<string | null>(null);
  const [activeSubjectTag, setActiveSubjectTag] = useState<string>('all');

  const hasPass = useMemo(() => {
    if (isAdmin || hasActivePass(profile)) return true;
    const now = Date.now();
    return userPasses.some(
      (p) => p.status === 'active' && p.validUntil && p.validUntil.toMillis() > now
    );
  }, [isAdmin, profile, userPasses]);

  const nodesById = useMemo(() => new Map(nodes.map((n) => [n.id, n])), [nodes]);

  // Live paused/in-progress exam drafts for "Resume Test" badges on dashboard & test cards
  const activeDrafts = useMemo<ExamSessionDraft[]>(
    () => listActiveExamDrafts(profile?.uid),
    [profile?.uid, userAttempts.length, view]
  );

  const draftByTestId = useMemo(() => {
    const map = new Map<string, ExamSessionDraft>();
    for (const d of activeDrafts) {
      const existing = map.get(d.testId);
      if (!existing || d.updatedAt > existing.updatedAt) {
        map.set(d.testId, d);
      }
    }
    return map;
  }, [activeDrafts]);

  const topResumableEntry = useMemo(() => {
    for (const draft of activeDrafts) {
      const node = nodesById.get(draft.testId);
      if (node && node.nodeType === 'test' && node.isPublished !== false) {
        return { draft, node };
      }
    }
    return null;
  }, [activeDrafts, nodesById]);

  const sortNodes = (list: UpscTreeNode[]) =>
    [...list].sort(
      (a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0) || a.title.localeCompare(b.title)
    );

  // Top-level Exam cards displayed on Page 2
  const topExamNodes = useMemo(() => {
    const rawExams = sortNodes(
      nodes.filter(
        (n) =>
          n.nodeType === 'exam' &&
          (n.parentId === UPSC_BOARD_ID || !n.parentId || !nodesById.has(n.parentId))
      )
    );

    const hasNewDefaultUpsc = rawExams.some((e) => e.id === 'exam_upsc');
    const hasLegacySeed = rawExams.some(
      (e) => e.id === 'exam_upsc_capf' || e.id === 'exam_upsc_cds'
    );
    if (!hasNewDefaultUpsc && hasLegacySeed) {
      return rawExams
        .filter((e) => e.id !== 'exam_upsc_capf' && e.id !== 'exam_upsc_cds')
        .map((e) =>
          e.id === 'exam_upsc_cse'
            ? {
                ...e,
                title: 'UPSC',
                shortCode: 'UPSC',
                description:
                  'Union Public Service Commission — Full-Length Mocks, Sectional Tests & Previous Year Papers.',
              }
            : e
        );
    }

    return rawExams;
  }, [nodes, nodesById]);

  const childrenByParent = useMemo(() => {
    const map = new Map<string, UpscTreeNode[]>();
    for (const n of nodes) {
      if (n.nodeType === 'board') continue;
      const arr = map.get(n.parentId) || [];
      arr.push(n);
      map.set(n.parentId, arr);
    }
    return map;
  }, [nodes]);

  // Count all playable tests nested at any depth beneath a node
  const countDescendantTests = (nodeId: string): number => {
    const seen = new Set<string>();
    const queue = [nodeId];
    let total = 0;
    while (queue.length > 0) {
      const id = queue.shift()!;
      if (seen.has(id)) continue;
      seen.add(id);
      const kids = childrenByParent.get(id) || [];
      for (const kid of kids) {
        if (kid.nodeType === 'test') {
          total += 1;
        } else {
          queue.push(kid.id);
        }
      }
    }
    return total;
  };

  // Count direct child tracks (sub-exams + test series tabs)
  const countDirectTracks = (nodeId: string): number =>
    (childrenByParent.get(nodeId) || []).filter(
      (c) => c.nodeType === 'sub_exam' || c.nodeType === 'exam' || c.nodeType === 'category'
    ).length;

  const pathNodes = useMemo(
    () =>
      pathIds
        .map((id) => {
          const matchFromTop = topExamNodes.find((e) => e.id === id);
          return matchFromTop || nodesById.get(id);
        })
        .filter((n): n is UpscTreeNode => Boolean(n)),
    [pathIds, topExamNodes, nodesById]
  );

  const currentNode = pathNodes.length > 0 ? pathNodes[pathNodes.length - 1] : null;

  const directSubExams = useMemo(
    () =>
      currentNode
        ? sortNodes(
            (childrenByParent.get(currentNode.id) || []).filter(
              (c) => c.nodeType === 'sub_exam' || c.nodeType === 'exam'
            )
          )
        : [],
    [currentNode, childrenByParent]
  );

  const directCategories = useMemo(
    () =>
      currentNode
        ? sortNodes(
            (childrenByParent.get(currentNode.id) || []).filter((c) => c.nodeType === 'category')
          )
        : [],
    [currentNode, childrenByParent]
  );

  const directTests = useMemo(
    () =>
      currentNode
        ? sortNodes(
            (childrenByParent.get(currentNode.id) || []).filter((c) => c.nodeType === 'test')
          )
        : [],
    [currentNode, childrenByParent]
  );

  // Nearest exam/sub_exam ancestor for marking fallback on tests
  const nearestExamWithMarking = useMemo(() => {
    for (let i = pathNodes.length - 1; i >= 0; i -= 1) {
      const n = pathNodes[i];
      if ((n.nodeType === 'exam' || n.nodeType === 'sub_exam') && n.defaultMarking) {
        return n;
      }
    }
    return null;
  }, [pathNodes]);

  const bestAttemptByTestId = useMemo(() => {
    const map = new Map<string, TestAttempt>();
    userAttempts.forEach((a) => {
      const prev = map.get(a.testId);
      if (!prev || a.score > prev.score) map.set(a.testId, a);
    });
    return map;
  }, [userAttempts]);

  const goToPortal = () => {
    setView('portal');
    setPathIds([]);
    setActiveCategoryId(null);
    setActiveSubjectTag('all');
  };

  const goToExams = () => {
    setView('exams');
    setPathIds([]);
    setActiveCategoryId(null);
    setActiveSubjectTag('all');
  };

  const enterNode = (nodeId: string) => {
    setView('branch');
    setPathIds((prev) => [...prev, nodeId]);
    setActiveCategoryId(null);
    setActiveSubjectTag('all');
  };

  const jumpToPathIndex = (index: number) => {
    setView('branch');
    setPathIds((prev) => prev.slice(0, index + 1));
    setActiveCategoryId(null);
    setActiveSubjectTag('all');
  };

  const handleBack = () => {
    setActiveCategoryId(null);
    setActiveSubjectTag('all');
    if (view === 'branch') {
      if (pathIds.length > 1) {
        setPathIds((prev) => prev.slice(0, -1));
      } else {
        setPathIds([]);
        setView('exams');
      }
    } else if (view === 'exams') {
      setView('portal');
    }
  };

  // Resolve currently active horizontal section tab (defaults to first section left-to-right)
  const resolvedCategoryId = useMemo(() => {
    if (directCategories.length === 0) return null;
    if (activeCategoryId === '__all__') return '__all__';
    if (activeCategoryId && directCategories.some((c) => c.id === activeCategoryId)) {
      return activeCategoryId;
    }
    return directCategories[0].id;
  }, [directCategories, activeCategoryId]);

  const activeCategoryNode = useMemo(
    () =>
      resolvedCategoryId && resolvedCategoryId !== '__all__'
        ? directCategories.find((c) => c.id === resolvedCategoryId) ?? null
        : null,
    [directCategories, resolvedCategoryId]
  );

  // All tests belonging to the currently selected horizontal section tab (strictly following Admin order)
  const testsForSelectedSection = useMemo(() => {
    if (directCategories.length === 0) return [];
    if (resolvedCategoryId === '__all__') {
      const catRank = new Map(directCategories.map((c, idx) => [c.id, idx]));
      return nodes
        .filter((n) => n.nodeType === 'test' && catRank.has(n.parentId))
        .sort(
          (a, b) =>
            (catRank.get(a.parentId) ?? 0) - (catRank.get(b.parentId) ?? 0) ||
            (a.sortOrder ?? 0) - (b.sortOrder ?? 0) ||
            a.title.localeCompare(b.title)
        );
    }
    if (!resolvedCategoryId) return [];
    return sortNodes(
      (childrenByParent.get(resolvedCategoryId) || []).filter((c) => c.nodeType === 'test')
    );
  }, [directCategories, resolvedCategoryId, nodes, childrenByParent]);

  // Distinct subject/section tags inside the active section tab (for secondary horizontal filter)
  const subjectSectionTags = useMemo(() => {
    const tags = new Set<string>();
    testsForSelectedSection.forEach((t) => {
      const tag = t.sectionTag?.trim();
      if (tag) tags.add(tag);
    });
    return Array.from(tags);
  }, [testsForSelectedSection]);

  const displayedSectionTests = useMemo(() => {
    if (activeSubjectTag === 'all' || !subjectSectionTags.includes(activeSubjectTag)) {
      return testsForSelectedSection;
    }
    return testsForSelectedSection.filter(
      (t) => (t.sectionTag?.trim() || '') === activeSubjectTag
    );
  }, [testsForSelectedSection, activeSubjectTag, subjectSectionTags]);

  const totalDirectCategoryTests = useMemo(
    () => directCategories.reduce((sum, cat) => sum + countDescendantTests(cat.id), 0),
    [directCategories, childrenByParent]
  );

  // Admin-controlled Daily Quiz resolution (supports any Exam Tree test, legacy test, or Auto 5-Q Quiz)
  const dailyQuizEnabled = siteSettings?.dailyQuizEnabled !== false;
  const resolvedDailyQuizMeta = useMemo(() => {
    const targetId = siteSettings?.dailyQuizTestId?.trim();
    if (targetId) {
      const treeTest = nodes.find(
        (n) => n.id === targetId && n.nodeType === 'test' && n.isPublished !== false
      );
      if (treeTest) {
        const qCount = Array.isArray(treeTest.questions) ? treeTest.questions.length : 0;
        return {
          title: siteSettings?.dailyQuizTitle?.trim() || "Take Today's Daily Quiz",
          subtitle:
            siteSettings?.dailyQuizSubtitle?.trim() ||
            treeTest.title,
          statsLabel: `${qCount} Qs · ${treeTest.durationMinutes ?? 15} Mins`,
        };
      }
      const legacyMatch = legacyTests.find((t) => t.id === targetId && t.isPublished);
      if (legacyMatch) {
        return {
          title: siteSettings?.dailyQuizTitle?.trim() || "Take Today's Daily Quiz",
          subtitle: siteSettings?.dailyQuizSubtitle?.trim() || legacyMatch.title,
          statsLabel: `${legacyMatch.questionCount} Qs · ${legacyMatch.durationMinutes} Mins`,
        };
      }
    }
    return {
      title: siteSettings?.dailyQuizTitle?.trim() || "Take Today's Daily Quiz",
      subtitle:
        siteSettings?.dailyQuizSubtitle?.trim() ||
        '5 quick exam-grade questions to keep your daily preparation sharp.',
      statsLabel: '5 Qs · 3 Mins',
    };
  }, [siteSettings, nodes, legacyTests]);

  const todayFormatted = useMemo(
    () =>
      new Date().toLocaleDateString('en-IN', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
      }),
    []
  );

  const streakDays = profile?.currentStreakDays ?? 0;

  const categoryIcon = (type?: string) => {
    if (type === 'full') return Target;
    if (type === 'pyp') return FileText;
    return Layers;
  };

  const renderTestRows = (tests: UpscTreeNode[], emptyLabel: string) => {
    if (tests.length === 0) {
      return (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center">
          <p className="text-sm font-medium text-slate-600 dark:text-slate-400">{emptyLabel}</p>
        </div>
      );
    }

    return (
      <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        {tests.map((testNode, idx) => {
          const isMainsTest =
            testNode.testStage === 'mains_qcab' ||
            ((!Array.isArray(testNode.questions) || testNode.questions.length === 0) &&
              Array.isArray(testNode.mainsPrompts) &&
              testNode.mainsPrompts.length > 0);
          const qCount = isMainsTest
            ? Array.isArray(testNode.mainsPrompts)
              ? testNode.mainsPrompts.length
              : 0
            : Array.isArray(testNode.questions)
            ? testNode.questions.length
            : 0;
          const pos =
            testNode.marksPerCorrect ?? nearestExamWithMarking?.defaultMarking?.positive ?? 2;
          const neg =
            testNode.negativeMarks ?? nearestExamWithMarking?.defaultMarking?.negative ?? 0.66;
          const totalMarks =
            testNode.totalMarks ??
            (isMainsTest && Array.isArray(testNode.mainsPrompts)
              ? testNode.mainsPrompts.reduce((sum, p) => sum + p.marks, 0)
              : Math.round(qCount * pos * 100) / 100);
          const duration = testNode.durationMinutes ?? 60;
          const isFree = testNode.isFree !== false;
          const unlocked = isFree || hasPass;
          const best = bestAttemptByTestId.get(testNode.id);
          const activeDraft = draftByTestId.get(testNode.id);
          const draftAnswered = activeDraft ? Object.keys(activeDraft.answers || {}).length : 0;
          const draftTotal = activeDraft?.totalQuestions || qCount;
          const draftMinsLeft = activeDraft
            ? Math.max(1, Math.ceil((activeDraft.secondsLeft || 0) / 60))
            : 0;
          const parentCat = nodesById.get(testNode.parentId);
          const testNumLabel = String(idx + 1).padStart(2, '0');

          return (
            <div
              key={testNode.id}
              className="p-5 sm:p-6 hover:bg-[#FFFDF7] dark:hover:bg-slate-800/50 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            >
              <div className="flex items-start gap-4 min-w-0">
                <div
                  aria-label={`Test ${testNumLabel}`}
                  className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[#0F172A] dark:text-[#FACC15] font-mono tabular-nums text-xs font-extrabold flex items-center justify-center shrink-0 mt-0.5"
                >
                  {testNumLabel}
                </div>

                <div className="space-y-1.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span
                      className={`font-bold ${
                        isFree
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-amber-700 dark:text-[#FACC15]'
                      }`}
                    >
                      {isFree ? 'Free' : 'Pro Pass'}
                    </span>
                    {isMainsTest && (
                      <>
                        <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">
                          ·
                        </span>
                        <span className="font-bold text-indigo-700 dark:text-indigo-300">
                          Mains QCAB
                        </span>
                      </>
                    )}
                    {resolvedCategoryId === '__all__' && parentCat && (
                      <>
                        <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">
                          ·
                        </span>
                        <span className="text-slate-600 dark:text-slate-300 font-medium">
                          {parentCat.title}
                        </span>
                      </>
                    )}
                    {testNode.sectionTag && (
                      <>
                        <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">
                          ·
                        </span>
                        <span className="text-slate-600 dark:text-slate-300 font-medium">
                          {testNode.sectionTag}
                        </span>
                      </>
                    )}
                    {activeDraft && (
                      <>
                        <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">
                          ·
                        </span>
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#FEF9C3] dark:bg-amber-500/20 border border-[#FACC15]/70 text-[#0F172A] dark:text-[#FACC15] font-mono tabular-nums font-bold text-[11px]">
                          <Timer className="w-3 h-3" />
                          Resume · {draftAnswered}/{draftTotal} Answered
                          {activeDraft.mode === 'timed' ? ` · ${draftMinsLeft}m left` : ''}
                        </span>
                      </>
                    )}
                    {best && (
                      <>
                        <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">
                          ·
                        </span>
                        <span className="inline-flex items-center gap-1 font-semibold text-emerald-700 dark:text-emerald-400 font-mono tabular-nums">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Best {best.score}/{best.maxScore}
                        </span>
                      </>
                    )}
                  </div>

                  <h3 className="text-base sm:text-lg font-bold text-[#0F172A] dark:text-white">
                    {testNode.title}
                  </h3>

                  {testNode.description && (
                    <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2">
                      {testNode.description}
                    </p>
                  )}

                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                    <span>
                      {qCount} {isMainsTest ? 'Prompts' : 'Qs'}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{totalMarks} Marks</span>
                    <span aria-hidden="true">·</span>
                    <span>{duration} Mins</span>
                    {!isMainsTest && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>
                          +{pos} / -{neg}
                        </span>
                      </>
                    )}
                  </div>
                </div>
              </div>

              <div className="shrink-0">
                {unlocked ? (
                  <motion.button
                    type="button"
                    whileHover={{ scale: 1.02 }}
                    whileTap={{ scale: 0.98 }}
                    disabled={qCount === 0}
                    onClick={() => onStartUpscTest(testNode)}
                    className={`w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl font-bold text-sm transition-colors cursor-pointer whitespace-nowrap disabled:opacity-50 ${
                      activeDraft
                        ? 'bg-[#0F172A] hover:bg-slate-800 text-[#FACC15] dark:bg-[#FACC15] dark:hover:bg-[#EAB308] dark:text-[#0F172A]'
                        : 'bg-[#FACC15] hover:bg-[#EAB308] text-[#0F172A]'
                    }`}
                  >
                    <Play className="w-4 h-4 fill-current" />
                    <span>
                      {activeDraft
                        ? 'Resume Test'
                        : isMainsTest
                        ? 'Open QCAB'
                        : best
                        ? 'Re-Attempt Fresh'
                        : 'Start Test'}
                    </span>
                  </motion.button>
                ) : (
                  <button
                    type="button"
                    onClick={onUnlockPass}
                    className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#0F172A] hover:bg-slate-800 text-[#FACC15] font-bold text-sm transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Lock className="w-4 h-4" />
                    <span>Unlock Pro Pass</span>
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    );
  };

  return (
    <section
      className={`max-w-5xl mx-auto px-4 sm:px-6 ${
        view === 'portal' ? 'pt-6 sm:pt-10 pb-12' : 'py-8 sm:py-12'
      }`}
    >
      {/* Dynamic Clickable Breadcrumb Trail */}
      {view !== 'portal' && (
        <div className="mb-8 flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200/80 dark:border-slate-800">
          <nav
            aria-label="Exam navigation breadcrumb"
            className="flex flex-wrap items-center gap-1.5 text-xs sm:text-sm font-medium"
          >
            <button
              type="button"
              onClick={goToPortal}
              className="text-slate-500 dark:text-slate-400 hover:text-[#0F172A] dark:hover:text-white transition-colors cursor-pointer whitespace-nowrap"
            >
              Explore Exams
            </button>

            <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />

            <button
              type="button"
              onClick={goToExams}
              className={`transition-colors cursor-pointer whitespace-nowrap ${
                view === 'exams'
                  ? 'text-[#0F172A] dark:text-white font-bold'
                  : 'text-slate-500 dark:text-slate-400 hover:text-[#0F172A] dark:hover:text-white'
              }`}
            >
              Exams
            </button>

            {pathNodes.map((node, idx) => {
              const isCurrent = idx === pathNodes.length - 1;
              return (
                <span key={node.id} className="inline-flex items-center gap-1.5">
                  <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  {isCurrent ? (
                    <span className="text-[#0F172A] dark:text-white font-bold whitespace-nowrap">
                      {node.title}
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => jumpToPathIndex(idx)}
                      className="text-slate-500 dark:text-slate-400 hover:text-[#0F172A] dark:hover:text-white transition-colors cursor-pointer whitespace-nowrap"
                    >
                      {node.title}
                    </button>
                  )}
                </span>
              );
            })}
          </nav>

          <button
            type="button"
            onClick={handleBack}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#0F172A] dark:text-slate-100 bg-white dark:bg-slate-900 hover:bg-[#FEF9C3] dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back
          </button>
        </div>
      )}

      {/* Loading State */}
      {loading ? (
        <div className="max-w-xl mx-auto w-full rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-12 text-center space-y-3">
          <Loader2 className="w-6 h-6 animate-spin text-[#EAB308] mx-auto" />
          <p className="text-sm font-medium text-slate-600 dark:text-slate-300">Loading exams...</p>
        </div>
      ) : (
        <AnimatePresence mode="wait">
          {/* ============================================================== */}
          {/* PAGE 1 — TOP THEME + EXPLORE EXAMS, DAILY QUIZ DIRECTLY BELOW  */}
          {/* ============================================================== */}
          {view === 'portal' && (
            <motion.div
              key="screen-portal"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, x: -24 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              className="w-full max-w-4xl mx-auto space-y-6"
            >
              {/* 1. UP TOP: SIGNATURE THEME + EXPLORE EXAMS CENTERPIECE */}
              <div className="relative rounded-[2rem] bg-[#0F172A] text-white border border-slate-800 overflow-hidden shadow-xl">
                {/* Architectural Hairline Golden Accent & Meridian Compass Emblem */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r from-transparent via-[#FACC15] to-transparent"
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute -top-24 -right-24 h-80 w-80 rounded-full bg-[#FACC15]/12 blur-3xl"
                />
                <svg
                  aria-hidden="true"
                  viewBox="0 0 260 260"
                  className="pointer-events-none hidden md:block absolute right-6 top-1/2 -translate-y-1/2 w-56 h-56 opacity-[0.16]"
                >
                  <circle cx="130" cy="130" r="110" fill="none" stroke="#FACC15" strokeWidth="1" />
                  <circle
                    cx="130"
                    cy="130"
                    r="82"
                    fill="none"
                    stroke="#FACC15"
                    strokeWidth="0.75"
                    strokeDasharray="3 5"
                  />
                  <circle cx="130" cy="130" r="46" fill="none" stroke="#FACC15" strokeWidth="0.8" />
                  <line x1="130" y1="8" x2="130" y2="252" stroke="#FACC15" strokeWidth="0.75" />
                  <line x1="8" y1="130" x2="252" y2="130" stroke="#FACC15" strokeWidth="0.75" />
                  <polygon
                    points="130,36 141,119 224,130 141,141 130,224 119,141 36,130 119,119"
                    fill="none"
                    stroke="#FACC15"
                    strokeWidth="1.2"
                  />
                  <circle cx="130" cy="130" r="6" fill="#FACC15" />
                </svg>

                <div className="relative p-7 sm:p-10 md:p-12 space-y-8">
                  {/* Quiet Top Motto Line — Coaching Identity + Today's Date */}
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-medium text-slate-300">
                    <span className="text-[#FACC15] font-semibold">
                      Guided Coaching for All Competitive Exams
                    </span>
                    <span aria-hidden="true" className="text-slate-600">
                      ·
                    </span>
                    <span className="font-mono tabular-nums text-slate-400">{todayFormatted}</span>
                  </div>

                  {/* Crisp Focal Theme Headline */}
                  <div className="max-w-2xl space-y-3">
                    <h1 className="font-display text-3xl sm:text-5xl font-extrabold tracking-tight text-white leading-[1.08] text-balance">
                      Prepare with Purpose.{' '}
                      <span className="text-[#FACC15]">Rise with Clarity.</span>
                    </h1>
                    <p className="text-sm sm:text-base text-slate-300 leading-relaxed max-w-xl">
                      Structured coaching, disciplined practice, and clear exam paths — built to
                      take you from foundation to selection.
                    </p>
                  </div>

                  {/* Primary Explore Exams Action Strip */}
                  <div className="pt-2 flex flex-col sm:flex-row sm:items-center gap-4">
                    <motion.button
                      type="button"
                      onClick={goToExams}
                      whileHover={{ y: -2 }}
                      whileTap={{ scale: 0.99 }}
                      transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                      className="group inline-flex items-center justify-between sm:justify-start gap-4 px-6 py-4 rounded-2xl bg-[#FACC15] hover:bg-[#EAB308] text-[#0F172A] font-extrabold text-base sm:text-lg shadow-lg shadow-[#FACC15]/20 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FACC15] focus-visible:ring-offset-2 focus-visible:ring-offset-[#0F172A]"
                    >
                      <span className="inline-flex items-center gap-2.5 whitespace-nowrap">
                        <Landmark className="w-5 h-5 shrink-0" />
                        <span>Explore Exams</span>
                      </span>
                      <ArrowRight className="w-5 h-5 shrink-0 transition-transform duration-150 group-hover:translate-x-1" />
                    </motion.button>

                    <span className="text-xs text-slate-400">
                      Step inside to browse exams, sections, and tests
                    </span>
                  </div>
                </div>
              </div>

              {/* 2. DIRECTLY BELOW: ADMIN-CONTROLLABLE DAILY QUIZ */}
              {dailyQuizEnabled && onStartDailyQuiz && (
                <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-[#EAB308] dark:hover:border-[#FACC15]/70 px-6 py-5 sm:px-7 sm:py-6 flex flex-col sm:flex-row sm:items-center justify-between gap-5 transition-colors">
                  <div className="flex items-start gap-4 min-w-0">
                    <div className="w-12 h-12 rounded-2xl bg-[#FEF9C3] dark:bg-amber-500/15 border border-[#FDE047] dark:border-[#FACC15]/30 text-[#0F172A] dark:text-[#FACC15] flex items-center justify-center shrink-0">
                      <Timer className="w-5 h-5" />
                    </div>

                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                        <span className="font-sans font-bold text-amber-700 dark:text-[#FACC15]">
                          Daily Quiz
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{resolvedDailyQuizMeta.statsLabel}</span>
                        {streakDays > 0 && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="inline-flex items-center gap-1 font-sans font-bold text-orange-600 dark:text-orange-400">
                              <Flame className="w-3.5 h-3.5" />
                              {streakDays}d streak
                            </span>
                          </>
                        )}
                      </div>

                      <h2 className="font-display text-lg sm:text-xl font-extrabold text-[#0F172A] dark:text-white leading-snug">
                        {resolvedDailyQuizMeta.title}
                      </h2>

                      <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                        {resolvedDailyQuizMeta.subtitle}
                      </p>
                    </div>
                  </div>

                  <motion.button
                    type="button"
                    whileHover={{ scale: 1.02 }}
                    whileTap={{ scale: 0.98 }}
                    onClick={onStartDailyQuiz}
                    className={`w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl text-sm font-extrabold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      todaySprintCompleted
                        ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/30 hover:bg-emerald-100'
                        : 'bg-[#0F172A] dark:bg-[#FACC15] hover:bg-slate-800 dark:hover:bg-[#EAB308] text-[#FACC15] dark:text-[#0F172A]'
                    }`}
                  >
                    {todaySprintCompleted ? (
                      <>
                        <CheckCircle2 className="w-4 h-4" />
                        <span>Done Today · Retake</span>
                      </>
                    ) : (
                      <>
                        <span>Take Daily Quiz</span>
                        <ArrowRight className="w-4 h-4" />
                      </>
                    )}
                  </motion.button>
                </div>
              )}

              {/* 3. ACTIVE PAUSED TEST RESUME STRIP (only appears if learner paused a test mid-way) */}
              {topResumableEntry && (
                <div className="rounded-2xl bg-[#FEFCE8] dark:bg-amber-950/25 border border-[#FACC15]/70 dark:border-[#FACC15]/40 px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs font-mono tabular-nums text-amber-800 dark:text-[#FACC15] font-bold">
                      <span className="inline-flex items-center gap-1">
                        <Timer className="w-3.5 h-3.5" />
                        Resume Test
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {Object.keys(topResumableEntry.draft.answers || {}).length}/
                        {topResumableEntry.draft.totalQuestions ||
                          topResumableEntry.node.questions?.length ||
                          0}{' '}
                        Answered
                      </span>
                      {topResumableEntry.draft.mode === 'timed' && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>
                            {Math.max(1, Math.ceil((topResumableEntry.draft.secondsLeft || 0) / 60))}m
                            left
                          </span>
                        </>
                      )}
                    </div>
                    <p className="text-sm sm:text-base font-extrabold text-[#0F172A] dark:text-white truncate">
                      {topResumableEntry.node.title}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => onStartUpscTest(topResumableEntry.node)}
                    className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#0F172A] hover:bg-slate-800 text-[#FACC15] dark:bg-[#FACC15] dark:hover:bg-[#EAB308] dark:text-[#0F172A] font-extrabold text-sm transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Play className="w-4 h-4 fill-current" />
                    <span>Resume Now</span>
                  </button>
                </div>
              )}
            </motion.div>
          )}

          {/* ============================================================== */}
          {/* PAGE 2 — TOP-LEVEL EXAMS GRID                                  */}
          {/* ============================================================== */}
          {view === 'exams' && (
            <motion.div
              key="screen-exams"
              initial={{ opacity: 0, x: 24 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -24 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              className="space-y-8"
            >
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
                <div className="space-y-1">
                  <h2 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-[#0F172A] dark:text-white">
                    Select Your Exam
                  </h2>
                  <p className="text-sm text-slate-600 dark:text-slate-400">
                    Choose an exam below to explore sub-exams, test series, and practice papers.
                  </p>
                </div>
                <p className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                  {topExamNodes.length} {topExamNodes.length === 1 ? 'exam' : 'exams'} available
                </p>
              </div>

              {topExamNodes.length === 0 ? (
                <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center space-y-4">
                  <div className="w-12 h-12 rounded-2xl bg-[#0F172A] dark:bg-[#FACC15] text-[#FACC15] dark:text-[#0F172A] flex items-center justify-center mx-auto">
                    <Landmark className="w-6 h-6" />
                  </div>
                  <div className="space-y-1">
                    <h3 className="text-lg font-bold text-[#0F172A] dark:text-white">UPSC</h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      No exams published yet.
                    </p>
                  </div>
                  {isAdmin && (
                    <button
                      type="button"
                      disabled={seeding}
                      onClick={onSeedUpscTree}
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#FACC15] hover:bg-[#EAB308] text-[#0F172A] font-bold text-xs transition-colors cursor-pointer disabled:opacity-60"
                    >
                      {seeding ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Sparkles className="w-4 h-4" />
                      )}
                      <span>{seeding ? 'Setting up UPSC...' : 'Publish Default UPSC Exam'}</span>
                    </button>
                  )}
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                  {topExamNodes.map((exam, idx) => {
                    const testCount = countDescendantTests(exam.id);
                    const trackCount = countDirectTracks(exam.id);
                    const pos = exam.defaultMarking?.positive ?? 2;
                    const neg = exam.defaultMarking?.negative ?? 0.66;
                    const indexLabel = String(idx + 1).padStart(2, '0');

                    return (
                      <motion.button
                        key={exam.id}
                        type="button"
                        whileHover={{ y: -3 }}
                        whileTap={{ scale: 0.99 }}
                        transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                        onClick={() => enterNode(exam.id)}
                        className="group text-left rounded-2xl border border-slate-200 dark:border-slate-800 hover:border-[#0F172A] dark:hover:border-[#FACC15] bg-white dark:bg-slate-900 p-6 transition-all hover:shadow-md flex flex-col justify-between gap-6 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FACC15]"
                      >
                        <div className="space-y-4">
                          <div className="flex items-center justify-between gap-3">
                            <div className="w-11 h-11 rounded-xl bg-[#0F172A] dark:bg-[#FACC15] text-[#FACC15] dark:text-[#0F172A] flex items-center justify-center shrink-0">
                              <Landmark className="w-5 h-5" />
                            </div>
                            <span className="text-xs font-mono tabular-nums font-semibold text-slate-400">
                              {indexLabel}
                            </span>
                          </div>

                          <div className="space-y-1.5">
                            <h3 className="font-display text-xl font-extrabold text-[#0F172A] dark:text-white group-hover:text-amber-700 dark:group-hover:text-[#FACC15] transition-colors">
                              {exam.title}
                            </h3>
                            {exam.description && (
                              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed line-clamp-2">
                                {exam.description}
                              </p>
                            )}
                          </div>
                        </div>

                        <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 text-xs font-mono tabular-nums text-slate-500">
                            <span>
                              {trackCount} {trackCount === 1 ? 'Track' : 'Tracks'}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>
                              {testCount} {testCount === 1 ? 'Test' : 'Tests'}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>
                              +{pos}/-{neg}
                            </span>
                          </div>
                          <span className="w-8 h-8 rounded-lg bg-[#FEF9C3] group-hover:bg-[#FACC15] text-[#0F172A] flex items-center justify-center shrink-0 transition-colors">
                            <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5" />
                          </span>
                        </div>
                      </motion.button>
                    );
                  })}
                </div>
              )}
            </motion.div>
          )}

          {/* ============================================================== */}
          {/* DYNAMIC RECURSIVE BRANCH VIEW (Sub-Exams, Series Tabs & Tests) */}
          {/* ============================================================== */}
          {view === 'branch' && currentNode && (
            <motion.div
              key={`screen-branch-${currentNode.id}`}
              initial={{ opacity: 0, x: 24 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -24 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              className="space-y-8"
            >
              <div className="space-y-1">
                <p className="text-xs font-semibold text-amber-700 dark:text-[#FACC15]">
                  {pathNodes.map((n) => n.title).join(' · ')}
                </p>
                <h2 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-[#0F172A] dark:text-white">
                  {currentNode.nodeType === 'category'
                    ? currentNode.title
                    : directSubExams.length > 0 && directCategories.length === 0
                    ? `Select Sub-Exam`
                    : `Explore ${currentNode.title}`}
                </h2>
              </div>

              {/* 1. Nested Sub-Exams (if present under current Exam / Sub-Exam) */}
              {directSubExams.length > 0 && (
                <div className="space-y-3">
                  {directCategories.length > 0 && (
                    <h3 className="text-xs font-bold text-slate-500 dark:text-slate-400">
                      Sub-Exams &amp; Stages
                    </h3>
                  )}
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                    {directSubExams.map((sub, idx) => {
                      const subTests = countDescendantTests(sub.id);
                      const subTracks = countDirectTracks(sub.id);
                      const pos = sub.defaultMarking?.positive ?? 2;
                      const neg = sub.defaultMarking?.negative ?? 0.66;
                      const subIndexLabel = String(idx + 1).padStart(2, '0');

                      return (
                        <motion.button
                          key={sub.id}
                          type="button"
                          whileHover={{ y: -3 }}
                          whileTap={{ scale: 0.99 }}
                          transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                          onClick={() => enterNode(sub.id)}
                          className="group text-left rounded-2xl border border-slate-200 dark:border-slate-800 hover:border-[#0F172A] dark:hover:border-[#FACC15] bg-white dark:bg-slate-900 p-6 transition-all hover:shadow-md flex flex-col justify-between gap-6 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FACC15]"
                        >
                          <div className="space-y-3.5">
                            <div className="flex items-center justify-between gap-3">
                              <div className="w-11 h-11 rounded-xl bg-[#0F172A] dark:bg-[#FACC15] text-[#FACC15] dark:text-[#0F172A] flex items-center justify-center">
                                <GitBranch className="w-5 h-5" />
                              </div>
                              <span className="text-xs font-mono tabular-nums font-semibold text-slate-400">
                                {subIndexLabel}
                              </span>
                            </div>
                            <div className="space-y-1.5">
                              <h3 className="text-lg font-extrabold text-[#0F172A] dark:text-white group-hover:text-amber-700 dark:group-hover:text-[#FACC15] transition-colors">
                                {sub.title}
                              </h3>
                              {sub.description && (
                                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed line-clamp-2">
                                  {sub.description}
                                </p>
                              )}
                            </div>
                          </div>

                          <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5 text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                              <span>
                                {subTracks} {subTracks === 1 ? 'Track' : 'Tracks'}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span>
                                {subTests} {subTests === 1 ? 'Test' : 'Tests'}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span>
                                +{pos}/-{neg}
                              </span>
                            </div>
                            <span className="w-8 h-8 rounded-lg bg-[#FEF9C3] group-hover:bg-[#FACC15] text-[#0F172A] flex items-center justify-center shrink-0 transition-colors">
                              <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5" />
                            </span>
                          </div>
                        </motion.button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* 2. Horizontal Left-to-Right Section Tabs + Instant Tests Display */}
              {directCategories.length > 0 && (
                <div className="space-y-5">
                  {/* Horizontal Left-to-Right Section Tab Bar */}
                  <div className="border-b border-slate-200 dark:border-slate-800">
                    <div
                      role="tablist"
                      aria-label="Exam sections"
                      className="flex items-center gap-2 overflow-x-auto pb-3 -mb-px scrollbar-thin"
                    >
                      {directCategories.map((cat) => {
                        const Icon = categoryIcon(cat.categoryType);
                        const count = countDescendantTests(cat.id);
                        const isActive = resolvedCategoryId === cat.id;

                        return (
                          <button
                            key={cat.id}
                            type="button"
                            role="tab"
                            aria-selected={isActive}
                            onClick={() => {
                              setActiveCategoryId(cat.id);
                              setActiveSubjectTag('all');
                            }}
                            className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer whitespace-nowrap shrink-0 border ${
                              isActive
                                ? 'bg-[#0F172A] dark:bg-[#FACC15] text-[#FACC15] dark:text-[#0F172A] border-[#0F172A] dark:border-[#FACC15] shadow-xs'
                                : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:border-[#0F172A] dark:hover:border-[#FACC15] hover:text-[#0F172A] dark:hover:text-white'
                            }`}
                          >
                            <Icon className="w-4 h-4 shrink-0" />
                            <span>{cat.title}</span>
                            <span
                              className={`text-[11px] font-mono tabular-nums ${
                                isActive
                                  ? 'text-[#FACC15]/85 dark:text-[#0F172A]/80'
                                  : 'text-slate-400 dark:text-slate-500'
                              }`}
                            >
                              {count}
                            </span>
                          </button>
                        );
                      })}

                      {directCategories.length > 1 && (
                        <button
                          type="button"
                          role="tab"
                          aria-selected={resolvedCategoryId === '__all__'}
                          onClick={() => {
                            setActiveCategoryId('__all__');
                            setActiveSubjectTag('all');
                          }}
                          className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer whitespace-nowrap shrink-0 border ${
                            resolvedCategoryId === '__all__'
                              ? 'bg-[#0F172A] dark:bg-[#FACC15] text-[#FACC15] dark:text-[#0F172A] border-[#0F172A] dark:border-[#FACC15] shadow-xs'
                              : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:border-[#0F172A] dark:hover:border-[#FACC15] hover:text-[#0F172A] dark:hover:text-white'
                          }`}
                        >
                          <span>All Tests</span>
                          <span
                            className={`text-[11px] font-mono tabular-nums ${
                              resolvedCategoryId === '__all__'
                                ? 'text-[#FACC15]/85 dark:text-[#0F172A]/80'
                                : 'text-slate-400 dark:text-slate-500'
                            }`}
                          >
                            {totalDirectCategoryTests}
                          </span>
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Active Section Description & Optional Horizontal Subject Strip */}
                  <div className="space-y-3">
                    {activeCategoryNode?.description && (
                      <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400">
                        {activeCategoryNode.description}
                      </p>
                    )}

                    {subjectSectionTags.length > 1 && (
                      <div
                        role="tablist"
                        aria-label="Subject sections"
                        className="flex items-center gap-1.5 overflow-x-auto pb-1"
                      >
                        <button
                          type="button"
                          role="tab"
                          aria-selected={activeSubjectTag === 'all'}
                          onClick={() => setActiveSubjectTag('all')}
                          className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                            activeSubjectTag === 'all'
                              ? 'bg-[#FEF9C3] dark:bg-amber-500/20 text-[#0F172A] dark:text-[#FACC15] border border-[#FACC15]/80'
                              : 'bg-slate-100 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 border border-transparent hover:text-[#0F172A] dark:hover:text-white'
                          }`}
                        >
                          All Sections ({testsForSelectedSection.length})
                        </button>
                        {subjectSectionTags.map((tag) => {
                          const tagCount = testsForSelectedSection.filter(
                            (t) => (t.sectionTag?.trim() || '') === tag
                          ).length;
                          const selected = activeSubjectTag === tag;
                          return (
                            <button
                              key={tag}
                              type="button"
                              role="tab"
                              aria-selected={selected}
                              onClick={() => setActiveSubjectTag(tag)}
                              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                                selected
                                  ? 'bg-[#FEF9C3] dark:bg-amber-500/20 text-[#0F172A] dark:text-[#FACC15] border border-[#FACC15]/80'
                                  : 'bg-slate-100 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 border border-transparent hover:text-[#0F172A] dark:hover:text-white'
                              }`}
                            >
                              {tag}{' '}
                              <span className="font-mono tabular-nums opacity-75">({tagCount})</span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* All Tests inside Selected Horizontal Section */}
                  <motion.div
                    key={`${resolvedCategoryId}-${activeSubjectTag}`}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                  >
                    {renderTestRows(
                      displayedSectionTests,
                      `No tests published in ${activeCategoryNode?.title || 'this section'} yet.`
                    )}
                  </motion.div>
                </div>
              )}

              {/* 3. Direct Category View Fallback (if navigated directly into a category node) */}
              {currentNode.nodeType === 'category' &&
                renderTestRows(
                  directTests,
                  `No tests published in ${currentNode.title} yet.`
                )}

              {/* Empty state for an Exam/Sub-Exam that has neither Sub-Exams nor Test Series Tabs */}
              {currentNode.nodeType !== 'category' &&
                directSubExams.length === 0 &&
                directCategories.length === 0 && (
                  <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center">
                    <p className="text-sm font-medium text-slate-600 dark:text-slate-400">
                      No sub-exams or test series created under {currentNode.title} yet.
                    </p>
                  </div>
                )}
            </motion.div>
          )}
        </AnimatePresence>
      )}
    </section>
  );
}
