import { useMemo } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Flame,
  Gift,
  Search,
  Settings,
  Sparkles,
  Trophy,
  User as UserIcon,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import {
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
  metaText?: string;
  onClick: () => void;
}

/**
 * Clean Left Sidebar:
 * Focused Account & Study shortcuts without clutter.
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
  onOpenSearch,
}: EdTechSidebarProps) {
  const referralEnabled = siteSettings.referralEnabled !== false;

  const passScopes = useMemo(
    () => getActivePassScopes(profile, userPasses),
    [profile, userPasses]
  );

  const hasCourseAccess = isAdmin || passScopes.hasAnyActive;

  const go = (target: AppRoute) => {
    onNavigate(target);
    onCloseMobile();
  };

  // Top primary sidebar navigation
  const primaryItems: SidebarActionItem[] = [
    {
      id: 'profile',
      label: 'My Profile',
      icon: UserIcon,
      active: route.view === 'profile',
      onClick: () => go({ view: 'profile' }),
    },
    {
      id: 'settings',
      label: 'Settings',
      icon: Settings,
      active: route.view === 'settings',
      onClick: () => go({ view: 'settings' }),
    },
    {
      id: 'search',
      label: 'Quick Search',
      icon: Search,
      onClick: () => {
        onCloseMobile();
        onOpenSearch();
      },
    },
    ...(hasDailyQuiz
      ? [
          {
            id: 'daily',
            label: 'Daily Quiz',
            icon: Flame,
            onClick: () => {
              onCloseMobile();
              onLaunchDailyQuiz();
            },
          },
        ]
      : []),
    ...(referralEnabled
      ? [
          {
            id: 'refer',
            label: 'Refer & Earn',
            icon: Gift,
            active: route.view === 'refer',
            metaText: walletBalanceInr > 0 ? `₹${walletBalanceInr}` : undefined,
            onClick: () => go({ view: 'refer' }),
          },
        ]
      : []),
    ...(hasCourseAccess
      ? [
          {
            id: 'planner',
            label: 'AI Study Coach',
            icon: Sparkles,
            active: route.view === 'planner',
            onClick: () => go({ view: 'planner' }),
          },
          {
            id: 'leaderboard',
            label: 'Leaderboard',
            icon: Trophy,
            active: route.view === 'leaderboard',
            onClick: () => go({ view: 'leaderboard' }),
          },
        ]
      : []),
  ];

  const renderPrimaryList = (compact: boolean) => (
    <div className="space-y-1">
      {!compact && (
        <p className="px-3 pb-1 text-[11px] font-semibold text-slate-400 dark:text-slate-500">
          Account &amp; Tools
        </p>
      )}
      {primaryItems.map((item) => {
        const Icon = item.icon;
        return (
          <button
            key={item.id}
            type="button"
            onClick={item.onClick}
            title={compact ? item.label : undefined}
            className={`w-full flex items-center ${
              compact ? 'justify-center px-2' : 'justify-between px-3'
            } py-2.5 rounded-xl text-[13px] font-semibold transition-colors cursor-pointer group ${
              item.active
                ? 'bg-[#FACC15] text-[#0F172A] font-bold'
                : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/80 hover:text-slate-950 dark:hover:text-white'
            }`}
          >
            <span className="inline-flex items-center gap-2.5 min-w-0">
              <Icon
                className={`w-[17px] h-[17px] shrink-0 ${
                  item.active
                    ? 'text-[#0F172A]'
                    : 'text-slate-500 dark:text-slate-400 group-hover:text-slate-900 dark:group-hover:text-[#FACC15]'
                }`}
              />
              {!compact && <span className="truncate whitespace-nowrap">{item.label}</span>}
            </span>

            {!compact && item.metaText && (
              <span
                className={`font-mono text-[11px] font-semibold tabular-nums shrink-0 ${
                  item.active ? 'text-[#0F172A]' : 'text-emerald-700 dark:text-emerald-400'
                }`}
              >
                {item.metaText}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );

  return (
    <>
      {/* Desktop Sticky Left Sidebar */}
      <aside
        className={`hidden lg:flex flex-col shrink-0 bg-white dark:bg-slate-950 border-r border-slate-200/80 dark:border-slate-800 sticky top-16 h-[calc(100vh-4rem)] transition-[width] duration-200 z-20 ${
          collapsed ? 'w-[70px]' : 'w-60'
        }`}
        aria-label="Account navigation"
      >
        <div className="flex-1 overflow-y-auto px-2.5 py-4">{renderPrimaryList(collapsed)}</div>

        {/* Quiet Collapse Toggle */}
        <div className="px-2.5 py-2 border-t border-slate-100 dark:border-slate-800/80 shrink-0">
          <button
            type="button"
            onClick={onToggleCollapse}
            className="w-full flex items-center justify-center gap-2 px-3 py-1.5 text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? (
              <ChevronRight className="w-4 h-4" />
            ) : (
              <>
                <ChevronLeft className="w-3.5 h-3.5" />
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
              className="relative w-72 max-w-[82vw] bg-white dark:bg-slate-950 h-full shadow-2xl flex flex-col z-10"
            >
              <div className="px-4 h-16 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between shrink-0">
                <span className="font-display text-base font-bold text-slate-950 dark:text-white">
                  {siteSettings.siteTitle || 'ScoreVault'}
                </span>
                <button
                  type="button"
                  onClick={onCloseMobile}
                  aria-label="Close menu"
                  className="p-2 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="flex-1 overflow-y-auto px-2.5 py-4">{renderPrimaryList(false)}</div>
            </motion.aside>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}
