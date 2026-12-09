import { useMemo } from 'react';
import {
  Bell,
  CalendarCheck,
  ChevronLeft,
  ChevronRight,
  Flame,
  Gift,
  Settings,
  Trophy,
  User as UserIcon,
  X,
} from 'lucide-react';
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
  unreadNotificationsCount?: number;
  totalNotificationsCount?: number;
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
  onOpenSearch?: () => void;
  onOpenPermissions?: () => void;
}

interface SidebarActionItem {
  id: string;
  label: string;
  icon: typeof Trophy;
  active?: boolean;
  metaText?: string;
  metaTone?: 'emerald' | 'alert' | 'muted';
  onClick: () => void;
}

/**
 * Symmetrical Left Sidebar:
 * Study & Tools (including a clean Notifications button opening all anonymous notifications) at top;
 * Account & Settings anchored at the bottom (Settings always last).
 */
export function EdTechSidebar({
  siteSettings,
  route,
  profile,
  userPasses,
  unreadNotificationsCount = 0,
  totalNotificationsCount = 0,
  isAdmin,
  walletBalanceInr,
  collapsed,
  mobileOpen,
  hasDailyQuiz,
  onToggleCollapse,
  onCloseMobile,
  onNavigate,
  onLaunchDailyQuiz,
}: EdTechSidebarProps) {
  const referralEnabled = siteSettings.referralEnabled !== false;
  const calendarEnabled = siteSettings.calendarEnabled !== false;
  const leaderboardEnabled = siteSettings.leaderboardEnabled !== false;

  const passScopes = useMemo(
    () => getActivePassScopes(profile, userPasses),
    [profile, userPasses]
  );

  const hasCourseAccess = isAdmin || passScopes.hasAnyActive;

  const go = (target: AppRoute) => {
    onNavigate(target);
    onCloseMobile();
  };

  const notifBadgeText =
    unreadNotificationsCount > 0
      ? unreadNotificationsCount > 9
        ? '9+'
        : String(unreadNotificationsCount)
      : totalNotificationsCount > 0
      ? String(totalNotificationsCount)
      : undefined;

  // Top zone: Study & daily tools in neat symmetrical order
  const studyItems: SidebarActionItem[] = [];
  if (hasDailyQuiz) {
    studyItems.push({
      id: 'daily',
      label: 'Daily Quiz',
      icon: Flame,
      onClick: () => {
        onCloseMobile();
        onLaunchDailyQuiz();
      },
    });
  }
  if (calendarEnabled) {
    studyItems.push({
      id: 'planner',
      label: 'Test Calendar',
      icon: CalendarCheck,
      active: route.view === 'planner',
      onClick: () => go({ view: 'planner' }),
    });
  }
  studyItems.push({
    id: 'notifications',
    label: 'Notifications',
    icon: Bell,
    active: route.view === 'notifications',
    metaText: notifBadgeText,
    metaTone: unreadNotificationsCount > 0 ? 'alert' : 'muted',
    onClick: () => go({ view: 'notifications' }),
  });
  if (hasCourseAccess && leaderboardEnabled) {
    studyItems.push({
      id: 'leaderboard',
      label: 'Leaderboard',
      icon: Trophy,
      active: route.view === 'leaderboard',
      onClick: () => go({ view: 'leaderboard' }),
    });
  }
  if (referralEnabled) {
    studyItems.push({
      id: 'refer',
      label: 'Refer & Earn',
      icon: Gift,
      active: route.view === 'refer',
      metaText: walletBalanceInr > 0 ? `₹${walletBalanceInr}` : undefined,
      metaTone: 'emerald',
      onClick: () => go({ view: 'refer' }),
    });
  }

  // Bottom zone: Account & preferences — Settings is strictly last
  const accountItems: SidebarActionItem[] = [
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
  ];

  const renderActionButton = (item: SidebarActionItem, compact: boolean) => {
    const Icon = item.icon;
    const isUnreadAlert = item.metaTone === 'alert';
    return (
      <button
        key={item.id}
        type="button"
        onClick={item.onClick}
        title={compact ? item.label : undefined}
        className={`relative h-10 flex items-center rounded-xl text-[13px] font-semibold transition-colors cursor-pointer group ${
          compact ? 'w-10 mx-auto justify-center px-0' : 'w-full justify-between px-3'
        } ${
          item.active
            ? 'bg-[#FACC15] text-[#0F172A] font-bold shadow-xs'
            : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/80 hover:text-slate-950 dark:hover:text-white'
        }`}
      >
        <span className="inline-flex items-center gap-3 min-w-0">
          <Icon
            className={`w-[18px] h-[18px] shrink-0 ${
              item.active
                ? 'text-[#0F172A]'
                : 'text-slate-500 dark:text-slate-400 group-hover:text-slate-900 dark:group-hover:text-[#FACC15]'
            }`}
          />
          {!compact && <span className="truncate whitespace-nowrap">{item.label}</span>}
        </span>

        {compact && isUnreadAlert && item.metaText && (
          <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-red-600 text-white font-mono text-[9px] font-extrabold tabular-nums flex items-center justify-center">
            {item.metaText}
          </span>
        )}

        {!compact && item.metaText && (
          <span
            className={`font-mono text-[11px] font-bold tabular-nums shrink-0 ${
              item.active
                ? 'text-[#0F172A]'
                : isUnreadAlert
                ? 'text-red-600 dark:text-red-400'
                : item.metaTone === 'emerald'
                ? 'text-emerald-700 dark:text-emerald-400'
                : 'text-slate-400 dark:text-slate-500'
            }`}
          >
            {item.metaText}
          </span>
        )}
      </button>
    );
  };

  const renderSidebarBody = (compact: boolean) => (
    <div className="flex-1 flex flex-col justify-between overflow-y-auto px-3 py-4 gap-6">
      {/* Upper group: Study & Tools */}
      <div className="space-y-1.5">
        {!compact && (
          <p className="px-3 pb-1 text-[11px] font-semibold text-slate-400 dark:text-slate-500">
            Study &amp; Tools
          </p>
        )}
        {studyItems.map((item) => renderActionButton(item, compact))}
      </div>

      {/* Lower group: Account — Settings always last */}
      <div className="pt-3 border-t border-slate-100 dark:border-slate-800/80 space-y-1.5">
        {!compact && (
          <p className="px-3 pb-1 text-[11px] font-semibold text-slate-400 dark:text-slate-500">
            Account
          </p>
        )}
        {accountItems.map((item) => renderActionButton(item, compact))}
      </div>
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
        {renderSidebarBody(collapsed)}

        {/* Symmetrical Collapse Toggle */}
        <div className="px-3 py-2.5 border-t border-slate-100 dark:border-slate-800/80 shrink-0">
          <button
            type="button"
            onClick={onToggleCollapse}
            className={`h-9 flex items-center justify-center gap-2 rounded-xl text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer ${
              collapsed ? 'w-10 mx-auto px-0' : 'w-full px-3'
            }`}
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? (
              <ChevronRight className="w-4 h-4" />
            ) : (
              <>
                <ChevronLeft className="w-4 h-4" />
                <span className="whitespace-nowrap">Collapse Menu</span>
              </>
            )}
          </button>
        </div>
      </aside>

      {/* Mobile Slide-Over Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            onClick={onCloseMobile}
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-[2px] transition-opacity duration-150"
          />
          <aside className="relative w-72 max-w-[82vw] bg-white dark:bg-slate-950 h-full shadow-2xl flex flex-col z-10 transition-transform duration-150">
            <div className="px-4 h-16 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between shrink-0">
              <span className="font-display text-base font-bold text-slate-950 dark:text-white">
                {siteSettings.siteTitle || 'ScoreVault'}
              </span>
              <button
                type="button"
                onClick={onCloseMobile}
                aria-label="Close menu"
                className="h-9 w-9 inline-flex items-center justify-center text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            {renderSidebarBody(false)}
          </aside>
        </div>
      )}
    </>
  );
}
