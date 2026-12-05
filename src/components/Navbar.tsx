import { useEffect, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import { ChevronDown, LogOut, Megaphone, ShieldCheck, Ticket, X } from 'lucide-react';
import { motion } from 'motion/react';
import {
  formatDateShort,
  getDaysRemaining,
  hasActivePass,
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
  authLoading: boolean;
  onSignIn: () => void;
  onSignOut: () => void;
}

export function Navbar({
  siteSettings,
  route,
  onNavigate,
  user,
  profile,
  isAdmin,
  authLoading,
  onSignIn,
  onSignOut,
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
    'Account'
  )
    .split(' ')[0]
    .slice(0, 16);

  const navItems: { id: AppRoute['view']; label: string; target: AppRoute }[] = [
    { id: 'home', label: 'Exams', target: { view: 'home' } },
    { id: 'passes', label: 'Passes', target: { view: 'passes' } },
    { id: 'history', label: 'History', target: { view: 'history' } },
  ];

  if (isAdmin) {
    navItems.push({ id: 'admin', label: 'Admin', target: { view: 'admin' } });
  }

  const showAnnouncement =
    siteSettings.showAnnouncement &&
    siteSettings.announcementText.trim().length > 0 &&
    !bannerDismissed &&
    route.view !== 'runner';

  return (
    <div className="sticky top-0 z-30">
      {/* Slim Database-Driven Top Announcement Bar */}
      {showAnnouncement && (
        <div className="bg-[#0F172A] text-slate-100 text-xs">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 py-2 flex items-center justify-between gap-4">
            <p className="inline-flex items-center gap-2 truncate">
              <Megaphone className="w-3.5 h-3.5 text-blue-400 shrink-0" />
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
      <header className="bg-white/95 backdrop-blur-sm border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single-line Wordmark */}
          <button
            type="button"
            onClick={() => onNavigate({ view: 'home' })}
            className="font-display text-xl font-bold tracking-tight text-slate-900 hover:text-[#1D4ED8] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {siteSettings.siteTitle || 'Prashna'}
          </button>

          {/* Zone 2: Clean Single-Line Navigation Links */}
          <nav className="flex items-center gap-5 sm:gap-7 text-sm font-medium text-slate-600 overflow-x-auto">
            {navItems.map((item) => {
              const isActive =
                route.view === item.id ||
                (item.id === 'home' && (route.view === 'exam' || route.view === 'analysis'));
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onNavigate(item.target)}
                  className={`relative py-5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    isActive ? 'text-slate-900 font-semibold' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {item.label}
                  {isActive && (
                    <motion.span
                      layoutId="nav-underline"
                      transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                      className="absolute inset-x-0 bottom-0 h-0.5 bg-[#1D4ED8]"
                    />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Single Account / Auth Action displaying Active Pass Status & Expiry */}
          <div className="flex items-center shrink-0" ref={menuRef}>
            {authLoading ? (
              <div className="h-9 w-32 rounded-lg bg-slate-100 animate-pulse" />
            ) : !user ? (
              <button
                type="button"
                onClick={onSignIn}
                className="px-4 py-2 text-sm font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Sign in with Google
              </button>
            ) : (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setMenuOpen((prev) => !prev)}
                  aria-expanded={menuOpen}
                  className="inline-flex items-center gap-2.5 px-3 py-1.5 text-xs sm:text-sm font-medium text-slate-800 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {user.photoURL ? (
                    <img
                      src={user.photoURL}
                      alt={firstName}
                      referrerPolicy="no-referrer"
                      className="w-6 h-6 rounded-full object-cover shrink-0"
                    />
                  ) : (
                    <span className="w-6 h-6 rounded-full bg-[#1D4ED8] text-white text-xs font-semibold flex items-center justify-center shrink-0">
                      {firstName.charAt(0).toUpperCase()}
                    </span>
                  )}
                  <span className="max-w-[90px] truncate">{firstName}</span>
                  <span aria-hidden="true" className="text-slate-300 hidden sm:inline">
                    ·
                  </span>
                  <span
                    className={`hidden sm:inline font-mono text-xs tabular-nums ${
                      activePass ? 'text-[#059669] font-semibold' : 'text-slate-500'
                    }`}
                  >
                    {activePass ? `Pass till ${expiryShort}` : 'Free Tier'}
                  </span>
                  <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                </button>

                {menuOpen && (
                  <div className="absolute right-0 mt-2 w-72 bg-white border border-slate-200 rounded-xl shadow-lg p-4 z-50">
                    <div className="pb-3 border-b border-slate-100">
                      <p className="text-sm font-semibold text-slate-900 truncate">
                        {profile?.displayName || user.displayName || 'Learner'}
                      </p>
                      <p className="text-xs text-slate-500 truncate mt-0.5">{user.email}</p>
                    </div>

                    <div className="py-3 border-b border-slate-100 space-y-2 text-xs">
                      <div className="flex items-center justify-between gap-2 text-slate-600">
                        <span className="inline-flex items-center gap-1.5">
                          <Ticket className="w-3.5 h-3.5 text-slate-400" />
                          Pass Status
                        </span>
                        <span
                          className={`font-semibold ${
                            activePass ? 'text-[#059669]' : 'text-slate-800'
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

                      {isAdmin && (
                        <div className="flex items-center justify-between gap-2 text-slate-600">
                          <span className="inline-flex items-center gap-1.5">
                            <ShieldCheck className="w-3.5 h-3.5 text-[#1D4ED8]" />
                            Access Level
                          </span>
                          <span className="font-semibold text-[#1D4ED8]">Administrator</span>
                        </div>
                      )}
                    </div>

                    <div className="pt-2 space-y-1">
                      <button
                        type="button"
                        onClick={() => {
                          setMenuOpen(false);
                          onNavigate({ view: 'passes' });
                        }}
                        className="w-full text-left px-2.5 py-2 text-xs font-semibold text-[#1D4ED8] hover:bg-blue-50 rounded-md transition-colors cursor-pointer"
                      >
                        {activePass ? 'Extend or Manage Pass' : 'Buy Unlimited Pass'}
                      </button>
                      {isAdmin && (
                        <button
                          type="button"
                          onClick={() => {
                            setMenuOpen(false);
                            onNavigate({ view: 'admin' });
                          }}
                          className="w-full text-left px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 rounded-md transition-colors cursor-pointer"
                        >
                          Open Admin Control Panel
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setMenuOpen(false);
                          onSignOut();
                        }}
                        className="w-full inline-flex items-center gap-2 px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 rounded-md transition-colors cursor-pointer"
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
