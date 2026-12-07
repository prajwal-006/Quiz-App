import { useMemo } from 'react';
import {
  BarChart3,
  BookOpen,
  BrainCircuit,
  Calculator,
  CalendarCheck,
  ChevronLeft,
  ChevronRight,
  Compass,
  Flame,
  Gift,
  Home,
  Layers,
  Lock,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Ticket,
  Trophy,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { getRootExams, sortExams } from '../lib/examTree';
import {
  EXAM_CATEGORY_LABELS,
  getActivePassScopes,
  getDaysRemaining,
  hasActivePass,
  type AppRoute,
  type Exam,
  type PassPurchase,
  type SiteSettings,
  type UserProfile,
} from '../types/platform';

interface EdTechSidebarProps {
  siteSettings: SiteSettings;
  route: AppRoute;
  profile: UserProfile | null;
  userPasses: PassPurchase[];
  exams: Exam[];
  isAdmin: boolean;
  walletBalanceInr: number;
  collapsed: boolean;
  mobileOpen: boolean;
  hasDailyQuiz: boolean;
  onToggleCollapse: () => void;
  onCloseMobile: () => void;
  onNavigate: (route: AppRoute) => void;
  onLaunchDailyQuiz: () => void;
  onOpenFormulaSheet: () => void;
  onOpenSearch: () => void;
  onOpenPermissions?: () => void;
}

interface SidebarActionItem {
  id: string;
  label: string;
  icon: typeof Home;
  active?: boolean;
  badge?: string;
  badgeTone?: 'emerald' | 'blue' | 'amber';
  onClick: () => void;
}

export function EdTechSidebar({
  siteSettings,
  route,
  profile,
  userPasses,
  exams,
  isAdmin,
  walletBalanceInr,
  collapsed,
  mobileOpen,
  hasDailyQuiz,
  onToggleCollapse,
  onCloseMobile,
  onNavigate,
  onLaunchDailyQuiz,
  onOpenFormulaSheet,
  onOpenSearch,
  onOpenPermissions,
}: EdTechSidebarProps) {
  const activePass = hasActivePass(profile);
  const daysLeft = getDaysRemaining(profile);
  const referralEnabled = siteSettings.referralEnabled !== false;
  const referrerReward = siteSettings.referralReferrerRewardInr ?? 30;

  // Determine exact purchased course scopes (strictly no course mismatch)
  const passScopes = useMemo(
    () => getActivePassScopes(profile, userPasses),
    [profile, userPasses]
  );

  const hasCourseAccess = isAdmin || passScopes.hasAnyActive;
  const hasAllAccess = isAdmin || passScopes.hasAllAccess;
  const hasBanking = hasAllAccess || passScopes.categories.includes('banking');
  const hasUpsc = hasAllAccess || passScopes.categories.includes('upsc_psc');
  const hasSsc = hasAllAccess || passScopes.categories.includes('ssc');

  const rootExams = useMemo(
    () => getRootExams(sortExams(exams.filter((e) => e.isActive))),
    [exams]
  );
  const bankingRoot = useMemo(
    () =>
      rootExams.find(
        (e) => e.category === 'banking' || e.name.toLowerCase().includes('bank')
      ) ?? null,
    [rootExams]
  );
  const upscRoot = useMemo(
    () =>
      rootExams.find(
        (e) =>
          e.category === 'upsc_psc' ||
          e.name.toLowerCase().includes('upsc') ||
          e.name.toLowerCase().includes('psc')
      ) ?? null,
    [rootExams]
  );
  const sscRoot = useMemo(
    () =>
      rootExams.find(
        (e) => e.category === 'ssc' || e.name.toLowerCase().includes('ssc')
      ) ?? null,
    [rootExams]
  );

  const enrolledBadgeLabel = useMemo(() => {
    if (isAdmin) return 'All Courses Unlocked';
    if (passScopes.hasAllAccess) return 'All-Access Pass';
    if (passScopes.categories.length === 0) return '';
    return passScopes.categories.map((c) => EXAM_CATEGORY_LABELS[c].replace(' Exams', '')).join(' + ');
  }, [isAdmin, passScopes]);

  const go = (target: AppRoute) => {
    onNavigate(target);
    onCloseMobile();
  };

  // BASIC SIDEBAR (Only essential items for users who have NOT purchased any course yet)
  const basicItems: SidebarActionItem[] = [
    {
      id: 'home',
      label: 'Explore Exams',
      icon: Home,
      active: route.view === 'home' || route.view === 'exam',
      onClick: () => go({ view: 'home' }),
    },
    {
      id: 'passes',
      label: 'Course Passes',
      icon: Ticket,
      active: route.view === 'passes',
      badge: 'UNLOCK',
      badgeTone: 'blue',
      onClick: () => go({ view: 'passes' }),
    },
    ...(referralEnabled
      ? [
          {
            id: 'refer',
            label: 'Refer & Earn',
            icon: Gift,
            active: route.view === 'refer',
            badge: walletBalanceInr > 0 ? `₹${walletBalanceInr}` : `₹${referrerReward}`,
            badgeTone: 'amber' as const,
            onClick: () => go({ view: 'refer' }),
          },
        ]
      : []),
  ];

  // FULL COURSE-SCOPED SIDEBAR (Only shown when user has purchased a course pass or is Admin)
  const enrolledLearningItems: SidebarActionItem[] = [
    {
      id: 'home',
      label: 'Exams & Mocks',
      icon: Home,
      active: route.view === 'home' || route.view === 'exam' || route.view === 'analysis',
      onClick: () => go({ view: 'home' }),
    },
    ...(hasBanking && bankingRoot
      ? [
          {
            id: 'course_banking_q',
            label: 'Banking Questions',
            icon: Layers,
            active: route.view === 'exam' && route.examId === bankingRoot.id,
            badge: 'BANK',
            badgeTone: 'blue' as const,
            onClick: () => go({ view: 'exam', examId: bankingRoot.id }),
          },
        ]
      : []),
    ...(hasUpsc && upscRoot
      ? [
          {
            id: 'course_upsc_q',
            label: 'UPSC Questions',
            icon: Layers,
            active: route.view === 'exam' && route.examId === upscRoot.id,
            badge: 'UPSC',
            badgeTone: 'amber' as const,
            onClick: () => go({ view: 'exam', examId: upscRoot.id }),
          },
        ]
      : []),
    ...(hasSsc && sscRoot
      ? [
          {
            id: 'course_ssc_q',
            label: 'SSC Questions',
            icon: Layers,
            active: route.view === 'exam' && route.examId === sscRoot.id,
            badge: 'SSC',
            badgeTone: 'blue' as const,
            onClick: () => go({ view: 'exam', examId: sscRoot.id }),
          },
        ]
      : []),
    {
      id: 'doubt_solver',
      label: 'AI Doubt Solver',
      icon: BrainCircuit,
      active: route.view === 'doubt_solver',
      badge: 'GEMINI',
      badgeTone: 'blue',
      onClick: () => go({ view: 'doubt_solver' }),
    },
    {
      id: 'planner',
      label: 'AI Study Coach & Plan',
      icon: Sparkles,
      active: route.view === 'planner',
      badge: 'AI',
      badgeTone: 'emerald',
      onClick: () => go({ view: 'planner' }),
    },
  ];

  const enrolledProgressItems: SidebarActionItem[] = [
    {
      id: 'history',
      label: 'Analytics & History',
      icon: BarChart3,
      active: route.view === 'history',
      onClick: () => go({ view: 'history' }),
    },
    {
      id: 'revision',
      label: 'Revision Notebook',
      icon: BookOpen,
      active: route.view === 'revision',
      onClick: () => go({ view: 'revision' }),
    },
    {
      id: 'leaderboard',
      label: 'Leaderboard',
      icon: Trophy,
      active: route.view === 'leaderboard',
      onClick: () => go({ view: 'leaderboard' }),
    },
  ];

  // Course-Specific Toolkit — strictly matched to purchased course(s), zero mismatch!
  const enrolledToolkitItems: SidebarActionItem[] = [
    ...(hasBanking
      ? [
          {
            id: 'formulas',
            label: 'Banking Formulas',
            icon: Calculator,
            badge: 'TRICKS',
            badgeTone: 'amber' as const,
            onClick: () => {
              onCloseMobile();
              onOpenFormulaSheet();
            },
          },
        ]
      : []),
    ...(hasBanking && hasDailyQuiz
      ? [
          {
            id: 'daily',
            label: 'Daily Banking Dose',
            icon: Flame,
            badge: 'DAILY',
            badgeTone: 'emerald' as const,
            onClick: () => {
              onCloseMobile();
              onLaunchDailyQuiz();
            },
          },
        ]
      : []),
    ...(hasUpsc
      ? [
          {
            id: 'upsc_strategy',
            label: 'UPSC Prelims & CSAT',
            icon: Compass,
            badge: 'GUIDE',
            badgeTone: 'amber' as const,
            onClick: () =>
              go({
                view: 'doubt_solver',
                focusCategory: 'upsc_psc',
                initialPrompt:
                  'Give me a high-yield UPSC Prelims & CSAT revision checklist covering Polity, Economy, Environment, and Modern History.',
              }),
          },
        ]
      : []),
    {
      id: 'search',
      label: 'Quick Search',
      icon: Search,
      badge: '⌘K',
      badgeTone: 'blue',
      onClick: () => {
        onCloseMobile();
        onOpenSearch();
      },
    },
  ];

  const enrolledAccountItems: SidebarActionItem[] = [
    {
      id: 'passes',
      label: 'My Course Pass',
      icon: Ticket,
      active: route.view === 'passes',
      badge: activePass ? `${daysLeft}d` : 'ACTIVE',
      badgeTone: 'emerald',
      onClick: () => go({ view: 'passes' }),
    },
    ...(referralEnabled
      ? [
          {
            id: 'refer',
            label: 'Refer & Earn',
            icon: Gift,
            active: route.view === 'refer',
            badge: walletBalanceInr > 0 ? `₹${walletBalanceInr}` : `₹${referrerReward}`,
            badgeTone: 'amber' as const,
            onClick: () => go({ view: 'refer' }),
          },
        ]
      : []),
  ];

  const renderSection = (title: string, items: SidebarActionItem[], compact: boolean) => {
    if (items.length === 0) return null;
    return (
      <div className="space-y-1">
        {!compact && (
          <p className="px-3 pt-2 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
            {title}
          </p>
        )}
        {items.map((item) => {
          const Icon = item.icon;
          const badgeStyle =
            item.badgeTone === 'emerald'
              ? 'bg-teal-50 text-[#0D9488] border-teal-200/80'
              : item.badgeTone === 'amber'
              ? 'bg-amber-50 text-amber-700 border-amber-200/80'
              : 'bg-indigo-50 text-[#4F46E5] border-indigo-200/80';

          return (
            <button
              key={item.id}
              type="button"
              onClick={item.onClick}
              title={compact ? item.label : undefined}
              className={`w-full flex items-center ${
                compact ? 'justify-center px-2' : 'justify-between px-3'
              } py-2.5 rounded-xl text-[13px] font-semibold transition-all cursor-pointer group ${
                item.active
                  ? 'bg-[#4F46E5] text-white shadow-sm'
                  : 'text-slate-600 hover:bg-indigo-50/60 hover:text-slate-900'
              }`}
            >
              <span className="inline-flex items-center gap-2.5 min-w-0">
                <Icon
                  className={`w-[18px] h-[18px] shrink-0 ${
                    item.active ? 'text-white' : 'text-slate-500 group-hover:text-[#4F46E5]'
                  }`}
                />
                {!compact && <span className="truncate">{item.label}</span>}
              </span>

              {!compact && item.badge && (
                <span
                  className={`px-1.5 py-0.5 text-[10px] font-mono font-bold rounded-md border shrink-0 ${
                    item.active
                      ? 'bg-white/20 text-white border-white/30'
                      : badgeStyle
                  }`}
                >
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>
    );
  };

  const renderSidebarBody = (compact: boolean) => (
    <div className="flex-1 overflow-y-auto px-2.5 py-4 space-y-4">
      {hasCourseAccess ? (
        <>
          {!compact && enrolledBadgeLabel && (
            <div className="mx-1 px-3.5 py-3 rounded-2xl bg-gradient-to-br from-indigo-50 via-white to-teal-50/70 border border-indigo-100 space-y-1">
              <p className="text-[10px] font-semibold text-[#4F46E5]">
                Active Course Track
              </p>
              <p className="text-xs font-bold text-slate-900 truncate">{enrolledBadgeLabel}</p>
            </div>
          )}

          {renderSection('AI & Course Hub', enrolledLearningItems, compact)}

          <div className="border-t border-slate-100 pt-2">
            {renderSection('Progress & Revision', enrolledProgressItems, compact)}
          </div>

          <div className="border-t border-slate-100 pt-2">
            {renderSection('Course Toolkit', enrolledToolkitItems, compact)}
          </div>

          <div className="border-t border-slate-100 pt-2">
            {renderSection('Account & Rewards', enrolledAccountItems, compact)}
          </div>
        </>
      ) : (
        <>
          {renderSection('Menu', basicItems, compact)}

          {!compact && (
            <div className="mx-1 mt-4 p-3.5 rounded-2xl bg-indigo-50/50 border border-indigo-100 space-y-2.5">
              <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
                <Lock className="w-3.5 h-3.5 text-[#4F46E5]" />
                <span>Unlock Full Study Suite</span>
              </div>
              <p className="text-[11px] text-slate-600 leading-relaxed">
                Enroll in a course pass to unlock Gemini AI Doubt Solver, Personalized AI Study
                Timetable, Formula Sheets, Analytics &amp; Revision Notebook.
              </p>
              <button
                type="button"
                onClick={() => go({ view: 'passes' })}
                className="w-full py-2 px-3 text-xs font-semibold text-white bg-[#4F46E5] hover:bg-[#4338CA] rounded-xl transition-colors cursor-pointer"
              >
                Explore Course Passes
              </button>
            </div>
          )}
        </>
      )}

      {isAdmin && (
        <div className="border-t border-slate-100 pt-2">
          {renderSection(
            'Management',
            [
              {
                id: 'admin',
                label: 'Admin Panel',
                icon: ShieldCheck,
                active: route.view === 'admin',
                onClick: () => go({ view: 'admin' }),
              },
            ],
            compact
          )}
        </div>
      )}
    </div>
  );

  return (
    <>
      {/* Desktop Sticky Modern EdTech Left Sidebar */}
      <aside
        className={`hidden lg:flex flex-col shrink-0 bg-white border-r border-slate-200 sticky top-16 h-[calc(100vh-4rem)] transition-[width] duration-200 z-20 ${
          collapsed ? 'w-[72px]' : 'w-60'
        }`}
        aria-label="Primary EdTech navigation"
      >
        {renderSidebarBody(collapsed)}

        {/* Bottom Device Permissions & Sidebar Collapse Controls */}
        <div className="p-2.5 border-t border-slate-100 shrink-0 space-y-1">
          {onOpenPermissions && (
            <button
              type="button"
              onClick={onOpenPermissions}
              className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold text-slate-600 hover:text-[#4F46E5] hover:bg-indigo-50/60 rounded-lg transition-colors cursor-pointer"
              title="Manage Device Permissions"
            >
              <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
              {!collapsed && <span>Device Permissions</span>}
            </button>
          )}
          <button
            type="button"
            onClick={onToggleCollapse}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? (
              <ChevronRight className="w-4 h-4" />
            ) : (
              <>
                <ChevronLeft className="w-4 h-4" />
                <span>Collapse Menu</span>
              </>
            )}
          </button>
        </div>
      </aside>

      {/* Mobile Slide-Over Drawer */}
      <AnimatePresence>
        {mobileOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={onCloseMobile}
              className="fixed inset-0 bg-slate-950/50 backdrop-blur-[2px]"
            />
            <motion.aside
              initial={{ x: -280 }}
              animate={{ x: 0 }}
              exit={{ x: -280 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              className="relative w-72 max-w-[82vw] bg-white h-full shadow-2xl flex flex-col z-10"
            >
              <div className="px-4 h-16 border-b border-slate-200 flex items-center justify-between">
                <span className="font-display text-lg font-bold text-slate-900 inline-flex items-center gap-2">
                  <CalendarCheck className="w-4 h-4 text-[#1D4ED8]" />
                  {siteSettings.siteTitle || 'ScoreVault'}
                </span>
                <button
                  type="button"
                  onClick={onCloseMobile}
                  aria-label="Close navigation menu"
                  className="p-2 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              {renderSidebarBody(false)}
              {onOpenPermissions && (
                <div className="p-3 border-t border-slate-100 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      onCloseMobile();
                      onOpenPermissions();
                    }}
                    className="w-full flex items-center justify-center gap-2 px-3 py-2.5 text-xs font-semibold text-slate-700 hover:text-[#4F46E5] bg-slate-50 hover:bg-indigo-50/70 border border-slate-200 rounded-xl cursor-pointer"
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5" />
                    Device Permissions
                  </button>
                </div>
              )}
            </motion.aside>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}
