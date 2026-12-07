import { useMemo } from 'react';
import {
  Calculator,
  ChevronLeft,
  ChevronRight,
  Compass,
  FileText,
  Flame,
  Gift,
  Headphones,
  Info,
  Lock,
  Scale,
  Search,
  Shield,
  SlidersHorizontal,
  Sparkles,
  Trophy,
  User as UserIcon,
  X,
  Zap,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import {
  EXAM_CATEGORY_LABELS,
  getActivePassScopes,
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
  icon: typeof Trophy;
  active?: boolean;
  badge?: string;
  badgeTone?: 'emerald' | 'blue' | 'amber';
  onClick: () => void;
}

/**
 * Non-repetitive Profile, Toolkit & Important Links Sidebar.
 * Excludes links already present in the main top Navbar
 * (Exams, AI Doubt Solver, Revision Notebook, Workspace, Analytics, Passes, Admin)
 * and exam branches already displayed in the Exam Quest Tree.
 */
export function EdTechSidebar({
  siteSettings,
  route,
  profile,
  userPasses,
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
  const referralEnabled = siteSettings.referralEnabled !== false;
  const referrerReward = siteSettings.referralReferrerRewardInr ?? 30;

  const passScopes = useMemo(
    () => getActivePassScopes(profile, userPasses),
    [profile, userPasses]
  );

  const hasCourseAccess = isAdmin || passScopes.hasAnyActive;
  const hasAllAccess = isAdmin || passScopes.hasAllAccess;
  const hasBanking = hasAllAccess || passScopes.categories.includes('banking');
  const hasUpsc = hasAllAccess || passScopes.categories.includes('upsc_psc');

  const enrolledBadgeLabel = useMemo(() => {
    if (isAdmin) return 'All Courses Unlocked';
    if (passScopes.hasAllAccess) return 'All-Access Pass';
    if (passScopes.categories.length === 0) return '';
    return passScopes.categories
      .map((c) => EXAM_CATEGORY_LABELS[c].replace(' Exams', ''))
      .join(' + ');
  }, [isAdmin, passScopes]);

  const go = (target: AppRoute) => {
    onNavigate(target);
    onCloseMobile();
  };

  // Account & Quick Shortcuts (NOT in horizontal Navbar)
  const accountAndQuickItems: SidebarActionItem[] = [
    {
      id: 'profile',
      label: 'My Profile',
      icon: UserIcon,
      active: route.view === 'profile',
      badge: profile ? 'EDIT' : undefined,
      badgeTone: 'amber',
      onClick: () => go({ view: 'profile' }),
    },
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

  // Exclusive Study & Gamification Tools (NOT in main top Navbar)
  const studyBoostItems: SidebarActionItem[] = hasCourseAccess
    ? [
        {
          id: 'planner',
          label: 'AI Study Coach & Plan',
          icon: Sparkles,
          active: route.view === 'planner',
          badge: 'AI',
          badgeTone: 'emerald',
          onClick: () => go({ view: 'planner' }),
        },
        {
          id: 'leaderboard',
          label: 'All-India Leaderboard',
          icon: Trophy,
          active: route.view === 'leaderboard',
          badge: 'RANK',
          badgeTone: 'amber',
          onClick: () => go({ view: 'leaderboard' }),
        },
      ]
    : [];

  // Course-Specific Power Tools (NOT in main top Navbar)
  const courseToolkitItems: SidebarActionItem[] = hasCourseAccess
    ? [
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
      ]
    : [];

  // Essential Website Policies, Support & Compliance Links (NOT in main top Navbar)
  const importantLinksItems: SidebarActionItem[] = [
    {
      id: 'grievance',
      label: 'Support & Grievance',
      icon: Headphones,
      active: route.view === 'legal' && route.section === 'grievance',
      onClick: () => go({ view: 'legal', section: 'grievance' }),
    },
    {
      id: 'refund',
      label: 'Refund & Cancellation',
      icon: Scale,
      active: route.view === 'legal' && route.section === 'refund',
      onClick: () => go({ view: 'legal', section: 'refund' }),
    },
    {
      id: 'terms',
      label: 'Terms of Use',
      icon: FileText,
      active: route.view === 'legal' && route.section === 'terms',
      onClick: () => go({ view: 'legal', section: 'terms' }),
    },
    {
      id: 'privacy',
      label: 'Privacy Policy',
      icon: Shield,
      active: route.view === 'legal' && route.section === 'privacy',
      onClick: () => go({ view: 'legal', section: 'privacy' }),
    },
    {
      id: 'disclaimer',
      label: 'Exam Disclaimer',
      icon: Info,
      active: route.view === 'legal' && route.section === 'disclaimer',
      onClick: () => go({ view: 'legal', section: 'disclaimer' }),
    },
  ];

  const renderSection = (title: string, items: SidebarActionItem[], compact: boolean) => {
    if (items.length === 0) return null;
    return (
      <div className="space-y-1">
        {!compact && (
          <p className="px-3 pt-1.5 pb-1 text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
            {title}
          </p>
        )}
        {items.map((item) => {
          const Icon = item.icon;
          const badgeStyle =
            item.badgeTone === 'emerald'
              ? 'bg-emerald-50 text-emerald-700 border-emerald-200/80'
              : item.badgeTone === 'amber'
              ? 'bg-[#FEF9C3] text-amber-900 border-amber-300'
              : 'bg-slate-100 text-slate-800 border-slate-200';

          return (
            <motion.button
              key={item.id}
              type="button"
              whileHover={{ x: compact ? 0 : 2 }}
              whileTap={{ scale: 0.98 }}
              onClick={item.onClick}
              title={compact ? item.label : undefined}
              className={`w-full flex items-center ${
                compact ? 'justify-center px-2' : 'justify-between px-3'
              } py-2.5 rounded-xl text-[13px] font-semibold transition-colors cursor-pointer group ${
                item.active
                  ? 'bg-[#FACC15] text-[#0F172A] font-bold shadow-xs'
                  : 'text-slate-700 hover:bg-[#FEFCE8] hover:text-slate-950'
              }`}
            >
              <span className="inline-flex items-center gap-2.5 min-w-0">
                <Icon
                  className={`w-[18px] h-[18px] shrink-0 ${
                    item.active ? 'text-[#0F172A]' : 'text-slate-500 group-hover:text-amber-700'
                  }`}
                />
                {!compact && <span className="truncate">{item.label}</span>}
              </span>

              {!compact && item.badge && (
                <span
                  className={`px-1.5 py-0.5 text-[10px] font-mono font-bold rounded-md border shrink-0 ${
                    item.active
                      ? 'bg-[#0F172A] text-[#FACC15] border-[#0F172A]'
                      : badgeStyle
                  }`}
                >
                  {item.badge}
                </span>
              )}
            </motion.button>
          );
        })}
      </div>
    );
  };

  const renderSidebarBody = (compact: boolean) => (
    <div className="flex-1 overflow-y-auto px-2.5 py-4 space-y-4">
      {hasCourseAccess && !compact && enrolledBadgeLabel && (
        <div className="mx-1 px-3.5 py-3 rounded-2xl bg-gradient-to-br from-[#FEF9C3] via-[#FFFBEB] to-white border border-amber-200 space-y-1">
          <p className="text-[10px] font-extrabold uppercase tracking-wider text-amber-800 flex items-center gap-1">
            <Zap className="w-3 h-3 text-amber-600" />
            Active Track
          </p>
          <p className="text-xs font-bold text-slate-950 truncate">{enrolledBadgeLabel}</p>
        </div>
      )}

      {renderSection('Account & Quick Tools', accountAndQuickItems, compact)}

      {hasCourseAccess ? (
        <>
          <div className="border-t border-slate-100 pt-2">
            {renderSection('Arena & Coach', studyBoostItems, compact)}
          </div>

          {courseToolkitItems.length > 0 && (
            <div className="border-t border-slate-100 pt-2">
              {renderSection('Prep Toolkit', courseToolkitItems, compact)}
            </div>
          )}
        </>
      ) : (
        !compact && (
          <div className="mx-1 p-3.5 rounded-2xl bg-[#FFFBEB] border border-amber-200 space-y-1.5">
            <div className="flex items-center gap-1.5 text-xs font-bold text-slate-950">
              <Lock className="w-3.5 h-3.5 text-amber-700" />
              <span>Bonus Study Tools</span>
            </div>
            <p className="text-[11px] text-slate-700 leading-relaxed">
              Enrolled passes unlock AI Study Coach, All-India Leaderboard, Formula Sheets &amp;
              Daily Banking Dose right here.
            </p>
          </div>
        )
      )}

      <div className="border-t border-slate-100 pt-2">
        {renderSection('Important Links', importantLinksItems, compact)}
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Sticky Sidebar — Profile, Unique Tools & Important Links */}
      <aside
        className={`hidden lg:flex flex-col shrink-0 bg-white border-r border-amber-200/60 sticky top-16 h-[calc(100vh-4rem)] transition-[width] duration-200 z-20 ${
          collapsed ? 'w-[72px]' : 'w-60'
        }`}
        aria-label="ScoreVault profile and important links sidebar"
      >
        {renderSidebarBody(collapsed)}

        {/* Bottom Device Permissions & Collapse Controls */}
        <div className="p-2.5 border-t border-slate-100 shrink-0 space-y-1">
          {onOpenPermissions && (
            <button
              type="button"
              onClick={onOpenPermissions}
              className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold text-slate-600 hover:text-slate-950 hover:bg-[#FEFCE8] rounded-lg transition-colors cursor-pointer"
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
              <div className="px-4 h-16 border-b border-amber-200/70 flex items-center justify-between">
                <span className="font-display text-lg font-bold text-slate-950 inline-flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-amber-600" />
                  Profile &amp; Links
                </span>
                <button
                  type="button"
                  onClick={onCloseMobile}
                  aria-label="Close navigation menu"
                  className="p-2 text-slate-500 hover:text-slate-900 hover:bg-amber-50 rounded-lg cursor-pointer"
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
                    className="w-full flex items-center justify-center gap-2 px-3 py-2.5 text-xs font-semibold text-slate-700 hover:text-slate-950 bg-[#FFFBEB] hover:bg-[#FEF9C3] border border-amber-200 rounded-xl cursor-pointer"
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
