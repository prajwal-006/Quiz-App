import type { User } from 'firebase/auth';
import type { ResolvedResumeTarget } from '../lib/sessionRestore';
import type {
  Exam,
  ExamMode,
  MockTest,
  PassPlan,
  PassPurchase,
  SiteSettings,
  Subject,
  TestAttempt,
  TestType,
  UserProfile,
} from '../types/platform';
import { ExamQuestTree } from './ExamQuestTree';

interface HomePageProps {
  siteSettings: SiteSettings;
  exams: Exam[];
  subjects: Subject[];
  tests: MockTest[];
  passPlans: PassPlan[];
  userAttempts: TestAttempt[];
  userPasses: PassPurchase[];
  attemptCountsByTest: Record<string, number>;
  resumeTarget?: ResolvedResumeTarget | null;
  loading: boolean;
  user: User | null;
  profile: UserProfile | null;
  isAdmin: boolean;
  seeding: boolean;
  onSignIn: () => void;
  onOpenExam: (examId: string, initialTab?: TestType) => void;
  onStartTest: (test: MockTest) => void;
  onStartBlitz: (test: MockTest) => void;
  onResumeDraft: (test: MockTest, mode: ExamMode) => void;
  onDismissResumeTarget?: () => void;
  onOpenFormulaSheet: () => void;
  onOpenDoubtSolver: () => void;
  onOpenStudyCoach: () => void;
  onBuyPlan: (plan: PassPlan) => void;
  onNavigatePasses: () => void;
  onOpenSearch: () => void;
  onSeedDemoData: () => void;
  onSeedAllSixCategories?: () => void;
}

export function HomePage({
  siteSettings,
  exams,
  subjects,
  tests,
  userAttempts,
  userPasses,
  attemptCountsByTest,
  profile,
  isAdmin,
  seeding,
  onOpenExam,
  onStartTest,
  onStartBlitz,
  onNavigatePasses,
  onSeedDemoData,
  onSeedAllSixCategories,
}: HomePageProps) {
  return (
    <ExamQuestTree
      exams={exams}
      subjects={subjects}
      tests={tests}
      siteSettings={siteSettings}
      userAttempts={userAttempts}
      userPasses={userPasses}
      attemptCountsByTest={attemptCountsByTest}
      profile={profile}
      isAdmin={isAdmin}
      seeding={seeding}
      onSelectExamRoute={(examId) => onOpenExam(examId)}
      onStartTest={onStartTest}
      onStartBlitz={onStartBlitz}
      onUnlockPass={() => onNavigatePasses()}
      onSeedQuestTree={onSeedAllSixCategories || onSeedDemoData}
    />
  );
}
