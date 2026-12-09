import type { User } from 'firebase/auth';
import { ArrowRight, PlayCircle, X } from 'lucide-react';
import type { ResolvedResumeTarget } from '../lib/sessionRestore';
import type {
  Exam,
  ExamMode,
  MockTest,
  PassPurchase,
  ScheduledTestEvent,
  SiteSettings,
  TestAttempt,
  UpscTreeNode,
  UserProfile,
} from '../types/platform';
import { UpscExplorerFlow, type ExplorerScreenView } from './UpscExplorerFlow';

interface HomePageProps {
  siteSettings: SiteSettings;
  upscNodes: UpscTreeNode[];
  legacyTests?: MockTest[];
  legacyExams?: Exam[];
  scheduledTests?: ScheduledTestEvent[];
  userAttempts: TestAttempt[];
  userPasses: PassPurchase[];
  resumeTarget?: ResolvedResumeTarget | null;
  loading: boolean;
  user: User | null;
  profile: UserProfile | null;
  isAdmin: boolean;
  seeding: boolean;
  todaySprintCompleted?: boolean;
  explorerView?: ExplorerScreenView;
  explorerPathIds?: string[];
  onExplorerChange?: (view: ExplorerScreenView, pathIds: string[]) => void;
  onStartUpscTest: (testNode: UpscTreeNode) => void;
  onStartDailySprint?: () => void;
  onOpenTestCalendar?: () => void;
  onEditHomeSettings?: () => void;
  onResumeDraft: (test: MockTest, mode: ExamMode) => void;
  onDismissResumeTarget?: () => void;
  onNavigatePasses: () => void;
  onSeedUpscTree: () => void;
}

export function HomePage({
  siteSettings,
  upscNodes,
  legacyTests = [],
  legacyExams = [],
  scheduledTests = [],
  userAttempts,
  userPasses,
  resumeTarget,
  loading,
  user,
  profile,
  isAdmin,
  seeding,
  todaySprintCompleted = false,
  explorerView,
  explorerPathIds,
  onExplorerChange,
  onStartUpscTest,
  onStartDailySprint,
  onOpenTestCalendar,
  onEditHomeSettings,
  onDismissResumeTarget,
  onNavigatePasses,
  onSeedUpscTree,
}: HomePageProps) {
  const resumableUpscNode =
    user && resumeTarget?.kind === 'in_progress_test' && resumeTarget.testId
      ? upscNodes.find((n) => n.id === resumeTarget.testId && n.nodeType === 'test') ?? null
      : null;

  return (
    <div className="min-h-[calc(100vh-4rem)] bg-[#FFFDF7] dark:bg-[#0B1120] transition-colors">
      {/* Main First Page & Step-by-Step Exam Explorer (Hero + Explore Exams right up top, Daily Quiz below) */}
      <UpscExplorerFlow
        siteSettings={siteSettings}
        nodes={upscNodes}
        legacyTests={legacyTests}
        legacyExams={legacyExams}
        scheduledTests={scheduledTests}
        loading={loading}
        userAttempts={userAttempts}
        userPasses={userPasses}
        profile={profile}
        isAdmin={isAdmin}
        seeding={seeding}
        todaySprintCompleted={todaySprintCompleted}
        controlledView={explorerView}
        controlledPathIds={explorerPathIds}
        onNavigationChange={onExplorerChange}
        onStartUpscTest={onStartUpscTest}
        onStartDailyQuiz={onStartDailySprint}
        onOpenTestCalendar={onOpenTestCalendar}
        onEditHomeSettings={onEditHomeSettings}
        onUnlockPass={onNavigatePasses}
        onSeedUpscTree={onSeedUpscTree}
      />

      {/* Quiet Returning-User Unfinished Test Resume Bar (placed below so Explore Exams always stays up top) */}
      {user && resumableUpscNode && resumeTarget && (
        <div className="max-w-4xl mx-auto px-4 sm:px-6 pb-8">
          <div className="rounded-2xl bg-[#0F172A] text-white px-4 py-3 flex flex-wrap items-center justify-between gap-3 border border-[#FACC15]/40">
            <div className="flex items-center gap-2.5 min-w-0">
              <PlayCircle className="w-4 h-4 text-[#FACC15] shrink-0" />
              <p className="text-xs sm:text-sm font-semibold truncate">
                Continue unfinished test:{' '}
                <strong className="text-[#FACC15]">{resumableUpscNode.title}</strong>
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => onStartUpscTest(resumableUpscNode)}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#FACC15] text-[#0F172A] text-xs font-extrabold cursor-pointer whitespace-nowrap"
              >
                Resume <ArrowRight className="w-3.5 h-3.5" />
              </button>
              {onDismissResumeTarget && (
                <button
                  type="button"
                  onClick={onDismissResumeTarget}
                  aria-label="Dismiss resume strip"
                  className="p-1 text-slate-400 hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
