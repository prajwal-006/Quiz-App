import { useEffect, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import { ChevronDown, LogOut, ShieldCheck, Ticket } from 'lucide-react';
import {
  getFreeQuizzesRemaining,
  getPassDaysRemaining,
  hasActivePass,
  type AppView,
  type UserProfile,
} from '../types/quiz';

interface HeaderProps {
  currentView: AppView;
  onNavigate: (view: AppView) => void;
  user: User | null;
  profile: UserProfile | null;
  isAdmin: boolean;
  authLoading: boolean;
  onSignIn: () => void;
  onSignOut: () => void;
}

export function Header({
  currentView,
  onNavigate,
  user,
  profile,
  isAdmin,
  authLoading,
  onSignIn,
  onSignOut,
}: HeaderProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleOutsideClick(event: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  const activePass = hasActivePass(profile);
  const daysLeft = getPassDaysRemaining(profile);
  const freeLeft = getFreeQuizzesRemaining(profile);
  const firstName =
    (profile?.displayName || user?.displayName || user?.email?.split('@')[0] || 'Account')
      .split(' ')[0]
      .slice(0, 18);

  const navItems: { id: AppView; label: string }[] = [
    { id: 'catalog', label: 'Quizzes' },
    { id: 'passes', label: 'Passes' },
    { id: 'history', label: 'History' },
  ];

  if (isAdmin) {
    navItems.push({ id: 'admin', label: 'Admin' });
  }

  return (
    <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-sm border-b border-slate-200">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Single text element wordmark */}
        <button
          type="button"
          onClick={() => onNavigate('catalog')}
          className="font-display text-xl font-bold tracking-tight text-slate-900 hover:text-[#1D4ED8] transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#1D4ED8] rounded"
        >
          Prashna
        </button>

        {/* Zone 2: Clean single-line text navigation links */}
        <nav className="flex items-center gap-5 sm:gap-7 text-sm font-medium text-slate-600 overflow-x-auto">
          {navItems.map((item) => {
            const isActive =
              currentView === item.id || (currentView === 'player' && item.id === 'catalog');
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                className={`relative py-5 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4ED8] ${
                  isActive ? 'text-slate-900 font-semibold' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {item.label}
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 bottom-0 h-0.5 bg-[#1D4ED8]"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Single primary action */}
        <div className="flex items-center shrink-0" ref={menuRef}>
          {authLoading ? (
            <div className="h-9 w-28 rounded-lg bg-slate-100 animate-pulse" />
          ) : !user ? (
            <button
              type="button"
              onClick={onSignIn}
              className="px-4 py-2 text-sm font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4ED8]"
            >
              Sign in with Google
            </button>
          ) : (
            <div className="relative">
              <button
                type="button"
                onClick={() => setMenuOpen((prev) => !prev)}
                aria-expanded={menuOpen}
                className="inline-flex items-center gap-2 px-3 py-1.5 text-sm font-medium text-slate-800 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4ED8]"
              >
                {user.photoURL ? (
                  <img
                    src={user.photoURL}
                    alt={firstName}
                    referrerPolicy="no-referrer"
                    className="w-6 h-6 rounded-full object-cover"
                  />
                ) : (
                  <span className="w-6 h-6 rounded-full bg-[#1D4ED8] text-white text-xs font-semibold flex items-center justify-center">
                    {firstName.charAt(0).toUpperCase()}
                  </span>
                )}
                <span className="max-w-[96px] truncate">{firstName}</span>
                <ChevronDown className="w-3.5 h-3.5 text-slate-500" />
              </button>

              {menuOpen && (
                <div className="absolute right-0 mt-2 w-64 bg-white border border-slate-200 rounded-xl shadow-lg p-4 z-40">
                  <div className="pb-3 border-b border-slate-100">
                    <p className="text-sm font-semibold text-slate-900 truncate">
                      {profile?.displayName || user.displayName || 'Learner'}
                    </p>
                    <p className="text-xs text-slate-500 truncate mt-0.5">{user.email}</p>
                  </div>

                  <div className="py-3 border-b border-slate-100 space-y-2 text-xs">
                    <div className="flex items-center justify-between text-slate-600">
                      <span className="inline-flex items-center gap-1.5">
                        <Ticket className="w-3.5 h-3.5 text-slate-400" />
                        Access Plan
                      </span>
                      <span
                        className={`font-medium tabular-nums ${
                          activePass ? 'text-[#059669]' : 'text-slate-900'
                        }`}
                      >
                        {activePass ? `Active (${daysLeft}d left)` : `${freeLeft}/2 free left`}
                      </span>
                    </div>

                    {isAdmin && (
                      <div className="flex items-center justify-between text-slate-600">
                        <span className="inline-flex items-center gap-1.5">
                          <ShieldCheck className="w-3.5 h-3.5 text-[#1D4ED8]" />
                          Role
                        </span>
                        <span className="font-medium text-[#1D4ED8]">Admin</span>
                      </div>
                    )}
                  </div>

                  <div className="pt-2 space-y-1">
                    {!activePass && (
                      <button
                        type="button"
                        onClick={() => {
                          setMenuOpen(false);
                          onNavigate('passes');
                        }}
                        className="w-full text-left px-2.5 py-2 text-xs font-medium text-[#1D4ED8] hover:bg-blue-50 rounded-md transition-colors cursor-pointer"
                      >
                        Upgrade to All-Access Pass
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
  );
}
