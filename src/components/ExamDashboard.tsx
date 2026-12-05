import { useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import { ArrowLeft, CheckCircle2, Clock, Lock, Search, Unlock } from 'lucide-react';
import { motion } from 'motion/react';
import {
  hasActivePass,
  type Exam,
  type MockTest,
  type Subject,
  type TestType,
  type UserProfile,
} from '../types/platform';

interface ExamDashboardProps {
  exam: Exam;
  subjects: Subject[];
  tests: MockTest[];
  user: User | null;
  profile: UserProfile | null;
  isAdmin: boolean;
  onBack: () => void;
  onStartTest: (test: MockTest) => void;
  onUnlockPass: (testTitle: string) => void;
}

const TABS: { id: TestType; label: string }[] = [
  { id: 'full', label: 'Full-Length Tests' },
  { id: 'sectional', label: 'Sectional Tests' },
  { id: 'subject', label: 'Subject-Wise Tests' },
];

export function ExamDashboard({
  exam,
  subjects,
  tests,
  user,
  profile,
  isAdmin,
  onBack,
  onStartTest,
  onUnlockPass,
}: ExamDashboardProps) {
  const [activeTab, setActiveTab] = useState<TestType>('full');
  const [search, setSearch] = useState('');
  const [selectedSubjectFilter, setSelectedSubjectFilter] = useState<string>('all');

  const activePass = hasActivePass(profile);

  const examTests = useMemo(
    () => tests.filter((t) => t.examId === exam.id && t.isPublished),
    [tests, exam.id]
  );

  const examSubjects = useMemo(
    () => subjects.filter((s) => s.examId === exam.id || s.examId === 'global'),
    [subjects, exam.id]
  );

  const tabCounts = useMemo(
    () => ({
      full: examTests.filter((t) => t.testType === 'full').length,
      sectional: examTests.filter((t) => t.testType === 'sectional').length,
      subject: examTests.filter((t) => t.testType === 'subject').length,
    }),
    [examTests]
  );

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
        t.sectionLabel.toLowerCase().includes(q)
      );
    });
  }, [examTests, activeTab, search, selectedSubjectFilter]);

  const subjectGroups = useMemo(() => {
    if (activeTab !== 'subject') return [];
    const groups: { subjectId: string; subjectName: string; description: string; tests: MockTest[] }[] = [];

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

    // Any subject-wise tests without a matching subject doc
    const assignedIds = new Set(examSubjects.map((s) => s.id));
    const uncategorized = filteredTests.filter((t) => !t.subjectId || !assignedIds.has(t.subjectId));
    if (uncategorized.length > 0 && selectedSubjectFilter === 'all') {
      groups.push({
        subjectId: 'general',
        subjectName: 'General Subject Tests',
        description: 'Topic-focused practice sets under this exam.',
        tests: uncategorized,
      });
    }

    return groups;
  }, [activeTab, examSubjects, filteredTests, selectedSubjectFilter, search]);

  const renderTestCard = (test: MockTest) => {
    const subjectName = subjects.find((s) => s.id === test.subjectId)?.name;
    const totalMarks = Number((test.questionCount * test.positiveMarks).toFixed(2));
    const canAttempt = test.isFreeSample || activePass || isAdmin;

    return (
      <article
        key={test.id}
        className="bg-white border border-slate-200 hover:border-slate-300 rounded-xl p-6 flex flex-col justify-between gap-4 transition-colors"
      >
        <div>
          <div className="flex items-center justify-between gap-3 text-xs">
            <span className="text-slate-600 truncate">
              <strong className="text-slate-900">{exam.shortCode}</strong>
              {' · '}
              {subjectName || test.sectionLabel || test.testType}
            </span>

            {test.isFreeSample ? (
              <span className="inline-flex items-center gap-1 font-semibold text-[#059669] whitespace-nowrap shrink-0">
                <Unlock className="w-3.5 h-3.5" />
                FREE SAMPLE
              </span>
            ) : canAttempt ? (
              <span className="inline-flex items-center gap-1 font-semibold text-[#059669] whitespace-nowrap shrink-0">
                <CheckCircle2 className="w-3.5 h-3.5" />
                {isAdmin && !activePass ? 'ADMIN ACCESS' : 'UNLOCKED'}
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

        <div className="pt-2 flex items-center justify-between gap-3">
          <span className="text-xs font-mono text-slate-500 tabular-nums">
            +{test.positiveMarks} correct / {test.negativeMarks > 0 ? `-${test.negativeMarks}` : '0'}{' '}
            wrong
          </span>

          {canAttempt ? (
            <button
              type="button"
              disabled={test.questionCount === 0}
              onClick={() => onStartTest(test)}
              className="px-4 py-2 text-xs font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:bg-slate-300 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              {test.questionCount === 0 ? 'No Questions Yet' : 'Start Test'}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onUnlockPass(test.title)}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              <Lock className="w-3.5 h-3.5" />
              {user ? 'Unlock with Pass' : 'Sign in / Buy Pass'}
            </button>
          )}
        </div>
      </article>
    );
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-8">
      {/* Breadcrumb & Exam Header */}
      <div className="space-y-4">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900 transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          All Exams
        </button>

        <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2 max-w-3xl">
            <p className="text-xs font-mono font-semibold text-[#1D4ED8]">
              {exam.shortCode} {exam.badgeText ? `· ${exam.badgeText}` : ''}
            </p>
            <h1 className="text-2xl sm:text-3xl font-bold text-slate-900">{exam.name}</h1>
            <p className="text-sm text-slate-600 leading-relaxed">{exam.description}</p>
          </div>

          <div className="flex items-center gap-6 shrink-0 border-t lg:border-t-0 lg:border-l border-slate-200 pt-4 lg:pt-0 lg:pl-6">
            <div>
              <p className="text-xs text-slate-500">Total Tests</p>
              <p className="font-mono text-2xl font-bold text-slate-900 tabular-nums mt-0.5">
                {examTests.length}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Subjects</p>
              <p className="font-mono text-2xl font-bold text-slate-900 tabular-nums mt-0.5">
                {examSubjects.length}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* 3-Tab Segmented Bar + Search */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto w-fit max-w-full">
          {TABS.map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`relative px-4 py-2 text-xs sm:text-sm font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  isActive ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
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

        <div className="relative w-full md:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search tests in this exam..."
            className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#1D4ED8]"
          />
        </div>
      </div>

      {/* Subject filter chips when on Subject-Wise tab */}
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
        key={`${activeTab}-${selectedSubjectFilter}`}
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.16 }}
      >
        {activeTab === 'subject' ? (
          subjectGroups.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-600">
              No subjects or subject-wise tests found for this exam yet.
            </div>
          ) : (
            <div className="space-y-8">
              {subjectGroups.map((group) => (
                <section key={group.subjectId} className="space-y-4">
                  <div className="border-b border-slate-200 pb-2.5 flex items-baseline justify-between gap-4">
                    <div>
                      <h2 className="text-lg font-bold text-slate-900">{group.subjectName}</h2>
                      {group.description && (
                        <p className="text-xs text-slate-500 mt-0.5">{group.description}</p>
                      )}
                    </div>
                    <span className="font-mono text-xs text-slate-500 tabular-nums shrink-0">
                      {group.tests.length} {group.tests.length === 1 ? 'test' : 'tests'}
                    </span>
                  </div>

                  {group.tests.length === 0 ? (
                    <p className="text-xs text-slate-500 py-2">
                      No subject-wise tests published under {group.subjectName} yet.
                    </p>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                      {group.tests.map(renderTestCard)}
                    </div>
                  )}
                </section>
              ))}
            </div>
          )
        ) : filteredTests.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-600">
            No {TABS.find((t) => t.id === activeTab)?.label.toLowerCase()} published yet under{' '}
            {exam.name}.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {filteredTests.map(renderTestCard)}
          </div>
        )}
      </motion.div>
    </div>
  );
}
