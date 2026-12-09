import { useEffect, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  ChevronDown,
  Download,
  Gift,
  LogOut,
  Megaphone,
  Menu,
  Moon,
  Settings,
  ShieldCheck,
  Sun,
  Ticket,
  User as UserIcon,
  Wallet,
  X,
} from 'lucide-react';
import { motion } from 'motion/react';
import {
  formatDateShort,
  getDaysRemaining,
  getGovernanceTierMeta,
  hasActivePass,
  type AdminAccessContext,
  type AppRoute,
  type SiteSettings,
  type UserProfile,
} from '../types/platform';

interface NavbarProps {
  siteSettings: SiteSettings;
  route: AppRoute;
  onNavigate: (route: AppRoute) => void;
  user: User | null;
  profile: UserProfile | null;
  isAdmin: boolean;
  adminAccess?: AdminAccessContext;
  authLoading: boolean;
  walletBalanceInr: number;
  onOpenMobileMenu: () => void;
  onSignIn: () => void;
  onSignOut: () => void;
  canInstallApp?: boolean;
  onInstallApp?: () => void;
  effectiveTheme?: 'light' | 'dark';
  onToggleTheme?: () => void;
}

export function Navbar({
  siteSettings,
  route,
  onNavigate,
  user,
  profile,
  isAdmin,
  adminAccess,
  authLoading,
  walletBalanceInr,
  onOpenMobileMenu,
  onSignIn,
  onSignOut,
  canInstallApp,
  onInstallApp,
  effectiveTheme = 'light',
  onToggleTheme,
}: NavbarProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [bannerDismissed, setBannerDismissed] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const activePass = hasActivePass(profile);
  const daysLeft = getDaysRemaining(profile);
  const expiryShort = formatDateShort(profile?.validUntil);
  const firstName = (
    profile?.displayName ||
    user?.displayName ||
    user?.email?.split('@')[0] ||
    (user?.phoneNumber ? `Student` : 'Account')
  )
    .split(' ')[0]
    .slice(0, 16);

  const hasUnlockedCourse = isAdmin || activePass;

  const navItems: { id: AppRoute['view']; label: string; target: AppRoute }[] = hasUnlockedCourse
    ? [
        { id: 'home', label: 'Exams', target: { view: 'home' } },
        { id: 'doubt_solver', label: 'AI Doubt Solver', target: { view: 'doubt_solver' } },
        { id: 'revision', label: 'Revision Notebook', target: { view: 'revision' } },
        { id: 'workspace', label: 'Workspace', target: { view: 'workspace' } },
        { id: 'history', label: 'Analytics', target: { view: 'history' } },
        { id: 'passes', label: 'Passes', target: { view: 'passes' } },
      ]
    : [
        { id: 'home', label: 'Exams', target: { view: 'home' } },
        { id: 'workspace', label: 'Workspace', target: { view: 'workspace' } },
        { id: 'passes', label: 'Passes', target: { view: 'passes' } },
      ];

  if (isAdmin) {
    navItems.push({ id: 'admin', label: 'Admin', target: { view: 'admin' } });
  }

  const showAnnouncement =
    Boolean(user) &&
    siteSettings.showAnnouncement &&
    siteSettings.announcementText.trim().length > 0 &&
    !bannerDismissed &&
    route.view !== 'runner' &&
    route.view !== 'admin';

  return (
    <div className="sticky top-0 z-30">
      {/* Slim Database-Driven Top Announcement Bar (signed-in users only) */}
      {showAnnouncement && (
        <div className="bg-[#0F172A] text-slate-100 text-xs">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 py-2 flex items-center justify-between gap-4">
            <p className="inline-flex items-center gap-2 truncate">
              <Megaphone className="w-3.5 h-3.5 text-[#FACC15] shrink-0" />
              <span className="truncate">{siteSettings.announcementText}</span>
            </p>
            <button
              type="button"
              onClick={() => setBannerDismissed(true)}
              aria-label="Dismiss announcement"
              className="text-slate-400 hover:text-white transition-colors shrink-0 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Strict 3-Zone Top Bar */}
      <header className="bg-white/95 dark:bg-slate-950/95 backdrop-blur-sm border-b border-amber-200/70 dark:border-slate-800 transition-colors">
        <div className="max-w-[1600px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4 sm:gap-6">
          {/* Zone 1: Mobile Drawer Button (signed-in only) + Single-line Wordmark */}
          <div className="flex items-center gap-2.5 shrink-0">
            {user && (
              <button
                type="button"
                onClick={onOpenMobileMenu}
                aria-label="Open navigation menu"
                className="lg:hidden p-2 -ml-1 text-slate-700 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white hover:bg-amber-50 dark:hover:bg-slate-800 rounded-lg cursor-pointer"
              >
                <Menu className="w-5 h-5" />
              </button>
            )}
            <button
              type="button"
              onClick={() => onNavigate({ view: 'home' })}
              className="inline-flex items-center gap-2 font-display text-xl font-bold tracking-tight text-slate-950 dark:text-white hover:text-amber-700 dark:hover:text-[#FACC15] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span className="w-7 h-7 rounded-lg bg-[#FACC15] text-[#0F172A] font-display font-extrabold text-sm inline-flex items-center justify-center shadow-xs">
                SV
              </span>
              <span>{siteSettings.siteTitle || 'ScoreVault'}</span>
            </button>
          </div>

          {/* Zone 2: Navigation Links (shown only after signing in) */}
          {user && (
            <nav className="flex items-center gap-4 sm:gap-6 text-sm font-medium text-slate-600 dark:text-slate-400 overflow-x-auto">
              {navItems.map((item) => {
                const isActive =
                  route.view === item.id ||
                  (item.id === 'home' &&
                    (route.view === 'exam' || route.view === 'analysis' || route.view === 'blitz'));
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onNavigate(item.target)}
                    className={`relative py-5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      isActive
                        ? 'text-slate-950 dark:text-white font-bold'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white'
                    }`}
                  >
                    {item.label}
                    {isActive && (
                      <motion.span
                        layoutId="nav-underline"
                        transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                        className="absolute inset-x-0 bottom-0 h-[3px] rounded-t-full bg-[#EAB308]"
                      />
                    )}
                  </button>
                );
              })}
            </nav>
          )}

          {/* Zone 3: Theme Toggle (signed-in) + Optional Install App Button + Single Account / Auth Action */}
          <div className="flex items-center gap-2 shrink-0" ref={menuRef}>
            {user && onToggleTheme && (
              <button
                type="button"
                onClick={onToggleTheme}
                aria-label={effectiveTheme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
                title={effectiveTheme === 'dark' ? 'Light Mode' : 'Dark Mode'}
                className="p-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-[#FACC15] hover:bg-amber-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                {effectiveTheme === 'dark' ? (
                  <Sun className="w-4 h-4" />
                ) : (
                  <Moon className="w-4 h-4" />
                )}
              </button>
            )}
            {user && canInstallApp && onInstallApp && (
              <button
                type="button"
                onClick={onInstallApp}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold text-[#0F172A] bg-[#FEF9C3] hover:bg-[#FEF08A] border border-amber-300 rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 shrink-0" />
                <span>Install App</span>
              </button>
            )}
            {authLoading ? (
              <div className="h-9 w-32 rounded-xl bg-amber-50 dark:bg-slate-800 animate-pulse" />
            ) : !user ? (
              <button
                type="button"
                onClick={onSignIn}
                className="px-4 py-2 text-sm font-bold text-[#0F172A] bg-[#FACC15] hover:bg-[#EAB308] rounded-xl shadow-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Sign In
              </button>
            ) : (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setMenuOpen((prev) => !prev)}
                  aria-expanded={menuOpen}
                  className="inline-flex items-center gap-2.5 px-3 py-1.5 text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100 bg-[#FFFBEB] dark:bg-slate-900 hover:bg-[#FEF9C3] dark:hover:bg-slate-800 border border-amber-200 dark:border-slate-700 rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {user.photoURL ? (
                    <img
                      src={user.photoURL}
                      alt={firstName}
                      referrerPolicy="no-referrer"
                      className="w-6 h-6 rounded-full object-cover shrink-0"
                    />
                  ) : (
                    <span className="w-6 h-6 rounded-full bg-[#0F172A] dark:bg-[#FACC15] text-[#FACC15] dark:text-[#0F172A] text-xs font-bold flex items-center justify-center shrink-0">
                      {firstName.charAt(0).toUpperCase()}
                    </span>
                  )}
                  <span className="max-w-[110px] truncate">{firstName}</span>
                  {activePass && (
                    <>
                      <span aria-hidden="true" className="text-amber-300 hidden sm:inline">
                        ·
                      </span>
                      <span className="hidden sm:inline font-mono text-xs tabular-nums text-[#059669] dark:text-emerald-400 font-bold">
                        {daysLeft}d left
                      </span>
                    </>
                  )}
                  <ChevronDown className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 shrink-0" />
                </button>

                {menuOpen && (
                  <div className="absolute right-0 mt-2 w-72 bg-white dark:bg-slate-900 border border-amber-200 dark:border-slate-700 rounded-xl shadow-xl p-4 z-50">
                    <div className="pb-3 border-b border-slate-100 dark:border-slate-800">
                      <p className="text-sm font-bold text-slate-950 dark:text-white truncate">
                        {profile?.displayName || user.displayName || 'Learner'}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                        {profile?.email || user.email || profile?.phone || user.phoneNumber || ''}
                      </p>
                    </div>

                    <div className="py-3 border-b border-slate-100 space-y-2 text-xs">
                      <div className="flex items-center justify-between gap-2 text-slate-600">
                        <span className="inline-flex items-center gap-1.5">
                          <Ticket className="w-3.5 h-3.5 text-amber-600" />
                          Pass Status
                        </span>
                        <span
                          className={`font-semibold ${
                            activePass ? 'text-[#059669]' : 'text-slate-900'
                          }`}
                        >
                          {activePass ? profile?.activePassName || 'Active Pass' : 'No Active Pass'}
                        </span>
                      </div>

                      {activePass && (
                        <div className="flex items-center justify-between gap-2 text-slate-600">
                          <span>Expires On</span>
                          <span className="font-mono tabular-nums text-slate-900">
                            {expiryShort} ({daysLeft}d left)
                          </span>
                        </div>
                      )}

                      <div className="flex items-center justify-between gap-2 text-slate-600">
                        <span className="inline-flex items-center gap-1.5">
                          <Wallet className="w-3.5 h-3.5 text-[#059669]" />
                          Referral Wallet
                        </span>
                        <span className="font-mono font-bold text-[#059669] tabular-nums">
                          ₹{walletBalanceInr}
                        </span>
                      </div>

                      {isAdmin && (() => {
                        const tierMeta = getGovernanceTierMeta(
                          adminAccess?.isRootOwner ? 0 : adminAccess?.level ?? 3,
                          Boolean(adminAccess?.isPrimaryFounder)
                        );
                        return (
                          <div className="flex items-center justify-between gap-2 text-slate-600">
                            <span className="inline-flex items-center gap-1.5">
                              <ShieldCheck className="w-3.5 h-3.5 text-amber-700" />
                              {tierMeta.shortBadge}
                            </span>
                            <span className="font-bold text-slate-950 truncate max-w-[140px]">
                              {adminAccess?.roleTitle || tierMeta.uniqueName}
                            </span>
                          </div>
                        );
                      })()}
                    </div>

                    <div className="pt-2 space-y-1">
                      <button
                        type="button"
                        onClick={() => {
                          setMenuOpen(false);
                          onNavigate({ view: 'profile' });
                        }}
                        className="w-full inline-flex items-center gap-1.5 px-2.5 py-2 text-xs font-bold text-[#0F172A] dark:text-slate-100 hover:bg-[#FEFCE8] dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
                      >
                        <UserIcon className="w-3.5 h-3.5 text-amber-600 dark:text-[#FACC15]" />
                        My Profile
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setMenuOpen(false);
                          onNavigate({ view: 'settings' });
                        }}
                        className="w-full inline-flex items-center gap-1.5 px-2.5 py-2 text-xs font-bold text-[#0F172A] dark:text-slate-100 hover:bg-[#FEFCE8] dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
                      >
                        <Settings className="w-3.5 h-3.5 text-amber-600 dark:text-[#FACC15]" />
                        Settings (Theme &amp; Paper Hall)
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setMenuOpen(false);
                          onNavigate({ view: 'passes' });
                        }}
                        className="w-full text-left px-2.5 py-2 text-xs font-bold text-[#0F172A] bg-[#FEF9C3] hover:bg-[#FEF08A] rounded-lg transition-colors cursor-pointer"
                      >
                        {activePass ? 'Extend or Manage Pass' : 'Buy Exam Pass'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setMenuOpen(false);
                          onNavigate({ view: 'refer' });
                        }}
                        className="w-full inline-flex items-center gap-1.5 px-2.5 py-2 text-xs font-semibold text-[#059669] hover:bg-emerald-50 rounded-lg transition-colors cursor-pointer"
                      >
                        <Gift className="w-3.5 h-3.5" />
                        Refer &amp; Earn (₹{walletBalanceInr})
                      </button>
                      {isAdmin && (
                        <button
                          type="button"
                          onClick={() => {
                            setMenuOpen(false);
                            onNavigate({ view: 'admin' });
                          }}
                          className="w-full text-left px-2.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                        >
                          Open Owner Command Center
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setMenuOpen(false);
                          onSignOut();
                        }}
                        className="w-full inline-flex items-center gap-2 px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                      >
                        <LogOut className="w-3.5 h-3.5" />
                        Sign out
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </header>
    </div>
  );
}
