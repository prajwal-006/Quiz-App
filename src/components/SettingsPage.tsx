import {
  Bell,
  ChevronRight,
  Monitor,
  Moon,
  RotateCcw,
  Sun,
} from 'lucide-react';
import {
  DEFAULT_USER_PREFERENCES,
  type FontScalePreference,
  type ThemePreference,
  type UserPreferences,
} from '../lib/userPreferences';
import type { AppRoute } from '../types/platform';

interface SettingsPageProps {
  prefs: UserPreferences;
  onUpdatePrefs: (next: UserPreferences) => void;
  onNavigate?: (route: AppRoute) => void;
  onOpenPermissions: () => void;
  onNotify: (msg: string) => void;
}

export default function SettingsPage({
  prefs,
  onUpdatePrefs,
  onOpenPermissions,
  onNotify,
}: SettingsPageProps) {
  const patch = (partial: Partial<UserPreferences>, toast?: string) => {
    onUpdatePrefs({ ...prefs, ...partial });
    if (toast) onNotify(toast);
  };

  const handleReset = () => {
    onUpdatePrefs({ ...DEFAULT_USER_PREFERENCES });
    onNotify('Settings reset to defaults.');
  };

  const themeOptions: { id: ThemePreference; label: string; icon: typeof Sun }[] = [
    { id: 'light', label: 'Light', icon: Sun },
    { id: 'dark', label: 'Dark', icon: Moon },
    { id: 'system', label: 'System', icon: Monitor },
  ];

  const fontOptions: { id: FontScalePreference; label: string }[] = [
    { id: 'sm', label: 'Small' },
    { id: 'md', label: 'Medium' },
    { id: 'lg', label: 'Large' },
  ];

  return (
    <div className="max-w-2xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-6">
      {/* Clean Symmetrical Header */}
      <div className="flex items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-[#0F172A] dark:text-white">
            Settings
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Manage theme, reading size, and basic exam preferences.
          </p>
        </div>

        <button
          type="button"
          onClick={handleReset}
          className="h-9 inline-flex items-center gap-1.5 px-3.5 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-[#0F172A] dark:hover:border-[#FACC15] rounded-xl transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          Reset
        </button>
      </div>

      {/* Single Clean Symmetrical Preferences Card */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800">
        {/* 1. Theme */}
        <div className="p-5 sm:p-6 space-y-3">
          <div>
            <h2 className="text-sm font-bold text-[#0F172A] dark:text-white">Appearance</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Choose how ScoreVault looks on your device.
            </p>
          </div>
          <div className="grid grid-cols-3 gap-2.5">
            {themeOptions.map((opt) => {
              const Icon = opt.icon;
              const active = prefs.theme === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => patch({ theme: opt.id }, `Switched to ${opt.label} mode.`)}
                  className={`h-11 inline-flex items-center justify-center gap-2 rounded-xl border text-xs sm:text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-[#0F172A] text-[#FACC15] border-[#0F172A] dark:bg-[#FACC15] dark:text-[#0F172A] dark:border-[#FACC15]'
                      : 'bg-slate-50/70 dark:bg-slate-950/60 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{opt.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* 2. Question Text Size */}
        <div className="p-5 sm:p-6 space-y-3">
          <div>
            <h2 className="text-sm font-bold text-[#0F172A] dark:text-white">Question Text Size</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Adjust reading comfort during mock tests.
            </p>
          </div>
          <div className="grid grid-cols-3 gap-2.5">
            {fontOptions.map((opt) => {
              const active = prefs.fontScale === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => patch({ fontScale: opt.id })}
                  className={`h-11 inline-flex items-center justify-center rounded-xl border text-xs sm:text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-[#0F172A] text-[#FACC15] border-[#0F172A] dark:bg-[#FACC15] dark:text-[#0F172A] dark:border-[#FACC15]'
                      : 'bg-slate-50/70 dark:bg-slate-950/60 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* 3. Essential Exam Toggles */}
        <div className="p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between gap-4">
            <div className="space-y-0.5">
              <p className="text-sm font-semibold text-[#0F172A] dark:text-white">
                Paper Hall Mode by Default
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Open tests in booklet &amp; OMR view instead of standard CBT.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={prefs.defaultPaperHallMode}
              onClick={() => patch({ defaultPaperHallMode: !prefs.defaultPaperHallMode })}
              className={`relative inline-flex h-6 w-11 shrink-0 rounded-full border-2 border-transparent transition-colors cursor-pointer ${
                prefs.defaultPaperHallMode ? 'bg-[#FACC15]' : 'bg-slate-200 dark:bg-slate-700'
              }`}
            >
              <span
                className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-[#0F172A] dark:bg-white shadow-xs transition-transform ${
                  prefs.defaultPaperHallMode ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-4">
            <div className="space-y-0.5">
              <p className="text-sm font-semibold text-[#0F172A] dark:text-white">
                Auto-Advance Questions
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Move to the next question right after selecting an answer.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={prefs.autoAdvance}
              onClick={() => patch({ autoAdvance: !prefs.autoAdvance })}
              className={`relative inline-flex h-6 w-11 shrink-0 rounded-full border-2 border-transparent transition-colors cursor-pointer ${
                prefs.autoAdvance ? 'bg-[#FACC15]' : 'bg-slate-200 dark:bg-slate-700'
              }`}
            >
              <span
                className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-[#0F172A] dark:bg-white shadow-xs transition-transform ${
                  prefs.autoAdvance ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>
        </div>

        {/* 4. Notifications */}
        <button
          type="button"
          onClick={onOpenPermissions}
          className="w-full p-5 sm:p-6 text-left hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors cursor-pointer flex items-center justify-between gap-4 rounded-b-2xl"
        >
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-slate-800 text-[#0F172A] dark:text-[#FACC15] flex items-center justify-center shrink-0">
              <Bell className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-[#0F172A] dark:text-white">
                Notification Alerts
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                Manage browser notification permissions.
              </p>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
        </button>
      </div>
    </div>
  );
}
