import { useCallback, useState } from 'react';
import {
  CheckCircle2,
  FileQuestion,
  Layers,
  LayoutDashboard,
  Palette,
  ShieldCheck,
  Ticket,
  Users,
  XCircle,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import type {
  Exam,
  MockTest,
  PassPlan,
  PassPurchase,
  SiteSettings,
  Subject,
  TestAttempt,
  UserProfile,
} from '../types/platform';
import { AdminAppearanceTab } from './admin/AdminAppearanceTab';
import { AdminCurriculumTab } from './admin/AdminCurriculumTab';
import { AdminOverviewTab } from './admin/AdminOverviewTab';
import { AdminPassPlansTab } from './admin/AdminPassPlansTab';
import { AdminQuestionBankTab } from './admin/AdminQuestionBankTab';
import { AdminUsersTab } from './admin/AdminUsersTab';

type AdminTabId = 'overview' | 'plans' | 'curriculum' | 'questions' | 'users' | 'appearance';

interface ToastMessage {
  id: number;
  message: string;
  tone: 'success' | 'error';
}

interface AdminControlPanelProps {
  siteSettings: SiteSettings;
  passPlans: PassPlan[];
  exams: Exam[];
  subjects: Subject[];
  tests: MockTest[];
  users: UserProfile[];
  passes: PassPurchase[];
  attempts: TestAttempt[];
  seeding: boolean;
  onSeedDemoData: () => void;
}

const NAV_TABS: { id: AdminTabId; label: string; icon: typeof LayoutDashboard }[] = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'plans', label: 'Pass Plans & Pricing', icon: Ticket },
  { id: 'curriculum', label: 'Exams, Subjects & Tests', icon: Layers },
  { id: 'questions', label: 'Question Bank & CSV', icon: FileQuestion },
  { id: 'users', label: 'Users & Passes', icon: Users },
  { id: 'appearance', label: 'Site & Announcements', icon: Palette },
];

export function AdminControlPanel({
  siteSettings,
  passPlans,
  exams,
  subjects,
  tests,
  users,
  passes,
  attempts,
  seeding,
  onSeedDemoData,
}: AdminControlPanelProps) {
  const [activeTab, setActiveTab] = useState<AdminTabId>('overview');
  const [focusedTestId, setFocusedTestId] = useState<string | undefined>(undefined);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const notify = useCallback((message: string, tone: 'success' | 'error' = 'success') => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setToasts((prev) => [...prev, { id, message, tone }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3600);
  }, []);

  const handleOpenQuestionBankForTest = (testId: string) => {
    setFocusedTestId(testId);
    setActiveTab('questions');
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8">
      <div className="flex flex-col lg:flex-row gap-8 items-start">
        {/* Desktop 256px Sidebar Navigation */}
        <aside className="hidden lg:flex lg:flex-col w-64 shrink-0 bg-white border border-slate-200 rounded-xl p-4 sticky top-24 space-y-4">
          <div className="px-2 pt-1 pb-3 border-b border-slate-100">
            <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1D4ED8]">
              <ShieldCheck className="w-4 h-4" />
              Admin Control Panel
            </p>
            <p className="text-xs text-slate-500 mt-1">
              Live Firestore CMS & Pass Management
            </p>
          </div>

          <nav className="space-y-1">
            {NAV_TABS.map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`w-full flex items-center gap-2.5 px-3 py-2.5 text-xs font-semibold rounded-lg transition-colors text-left cursor-pointer ${
                    active
                      ? 'bg-[#1D4ED8] text-white'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </nav>
        </aside>

        {/* Mobile Horizontal Tab Bar */}
        <div className="lg:hidden w-full overflow-x-auto pb-1">
          <div className="inline-flex gap-2">
            {NAV_TABS.map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border whitespace-nowrap cursor-pointer ${
                    active
                      ? 'bg-[#1D4ED8] text-white border-[#1D4ED8]'
                      : 'bg-white text-slate-600 border-slate-200'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Main Content Canvas */}
        <main className="flex-1 min-w-0 w-full">
          <AnimatePresence mode="wait">
            <motion.div
              key={activeTab}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
            >
              {activeTab === 'overview' && (
                <AdminOverviewTab
                  users={users}
                  passes={passes}
                  exams={exams}
                  subjects={subjects}
                  tests={tests}
                  attempts={attempts}
                  seeding={seeding}
                  onSeedDemoData={onSeedDemoData}
                />
              )}

              {activeTab === 'plans' && (
                <AdminPassPlansTab plans={passPlans} onNotify={notify} />
              )}

              {activeTab === 'curriculum' && (
                <AdminCurriculumTab
                  exams={exams}
                  subjects={subjects}
                  tests={tests}
                  onOpenQuestionBankForTest={handleOpenQuestionBankForTest}
                  onNotify={notify}
                />
              )}

              {activeTab === 'questions' && (
                <AdminQuestionBankTab
                  exams={exams}
                  subjects={subjects}
                  tests={tests}
                  initialTestId={focusedTestId}
                  onNotify={notify}
                />
              )}

              {activeTab === 'users' && (
                <AdminUsersTab
                  users={users}
                  plans={passPlans}
                  passes={passes}
                  attempts={attempts}
                  onNotify={notify}
                />
              )}

              {activeTab === 'appearance' && (
                <AdminAppearanceTab siteSettings={siteSettings} onNotify={notify} />
              )}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>

      {/* Instant Inline Toast Stack */}
      <div className="fixed bottom-5 right-5 z-50 flex flex-col gap-2 max-w-sm pointer-events-none">
        <AnimatePresence>
          {toasts.map((t) => (
            <motion.div
              key={t.id}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 8 }}
              className={`pointer-events-auto flex items-center gap-2.5 px-4 py-3 rounded-xl border shadow-lg text-xs font-semibold ${
                t.tone === 'error'
                  ? 'bg-red-50 border-red-200 text-[#DC2626]'
                  : 'bg-[#0F172A] border-slate-800 text-white'
              }`}
            >
              {t.tone === 'error' ? (
                <XCircle className="w-4 h-4 shrink-0" />
              ) : (
                <CheckCircle2 className="w-4 h-4 text-[#059669] shrink-0" />
              )}
              <span>{t.message}</span>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </div>
  );
}
