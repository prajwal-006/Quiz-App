import {
  Check,
  FileText,
  Monitor,
  Moon,
  RotateCcw,
  Shield,
  SlidersHorizontal,
  Sun,
  Type as TypeIcon,
  User as UserIcon,
} from 'lucide-react';
import {
  DEFAULT_USER_PREFERENCES,
  type FontScalePreference,
  type PaperSurfacePreference,
  type ThemePreference,
  type UserPreferences,
} from '../lib/userPreferences';
import type { AppRoute } from '../types/platform';

interface SettingsPageProps {
  prefs: UserPreferences;
  onUpdatePrefs: (next: UserPreferences) => void;
  onNavigate: (route: AppRoute) => void;
  onOpenPermissions: () => void;
  onNotify: (msg: string) => void;
}

export default function SettingsPage({
  prefs,
  onUpdatePrefs,
  onNavigate,
  onOpenPermissions,
  onNotify,
}: SettingsPageProps) {
  const patch = (partial: Partial<UserPreferences>, toast?: string) => {
    const next = { ...prefs, ...partial };
    onUpdatePrefs(next);
    if (toast) onNotify(toast);
  };

  const handleReset = () => {
    onUpdatePrefs({ ...DEFAULT_USER_PREFERENCES });
    onNotify('Display and Paper Hall preferences reset to defaults.');
  };

  const themeOptions: {
    id: ThemePreference;
    label: string;
    desc: string;
    icon: typeof Sun;
  }[] = [
    {
      id: 'light',
      label: 'Light Mode',
      desc: 'Warm paper canvas (#FFFDF7) with crisp charcoal ink.',
      icon: Sun,
    },
    {
      id: 'dark',
      label: 'Dark Mode',
      desc: 'Low-glare charcoal surface (#0F172A) for night revision.',
      icon: Moon,
    },
    {
      id: 'system',
      label: 'Match System',
      desc: 'Automatically follows your device appearance.',
      icon: Monitor,
    },
  ];

  const surfaceOptions: { id: PaperSurfacePreference; label: string; desc: string }[] = [
    {
      id: 'paper',
      label: 'UPSC Booklet Paper (#FAF8F5)',
      desc: 'Authentic warm off-white exam booklet sheet feel.',
    },
    {
      id: 'charcoal',
      label: 'Dark Charcoal Sheet (#0F172A)',
      desc: 'Reduced-glare dark exam hall surface for long sittings.',
    },
  ];

  const fontOptions: { id: FontScalePreference; label: string; sample: string }[] = [
    { id: 'sm', label: 'Compact (A-)', sample: 'text-xs' },
    { id: 'md', label: 'Standard (A)', sample: 'text-sm' },
    { id: 'lg', label: 'Large Print (A+)', sample: 'text-base' },
  ];

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <p className="text-xs font-bold uppercase tracking-wider text-amber-700 dark:text-[#FACC15]">
            Aspirant Workspace Preferences
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-[#0F172A] dark:text-white flex items-center gap-2.5">
            <SlidersHorizontal className="w-6 h-6 text-[#EAB308]" />
            Settings
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Configure your appearance theme, UPSC Paper Hall defaults, and reading ergonomics.
          </p>
        </div>

        <button
          type="button"
          onClick={handleReset}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:border-[#0F172A] dark:hover:border-[#FACC15] rounded-xl transition-colors cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          Reset Defaults
        </button>
      </div>

      {/* 1. Appearance Theme (Light / Dark / System) */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
        <div>
          <h2 className="text-base font-bold text-[#0F172A] dark:text-white">
            Appearance Theme
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Switch seamlessly between Light, Dark, and System-matched modes across ScoreVault.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {themeOptions.map((opt) => {
            const Icon = opt.icon;
            const active = prefs.theme === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => patch({ theme: opt.id }, `Switched to ${opt.label}.`)}
                className={`text-left p-4 rounded-xl border transition-all cursor-pointer space-y-2 ${
                  active
                    ? 'border-[#0F172A] dark:border-[#FACC15] bg-[#FEFCE8] dark:bg-amber-500/10 ring-1 ring-[#0F172A] dark:ring-[#FACC15]'
                    : 'border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/60 hover:border-slate-300 dark:hover:border-slate-700'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span
                    className={`w-8 h-8 rounded-lg flex items-center justify-center ${
                      active
                        ? 'bg-[#0F172A] text-[#FACC15] dark:bg-[#FACC15] dark:text-[#0F172A]'
                        : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                  </span>
                  {active && (
                    <span className="w-5 h-5 rounded-full bg-[#0F172A] dark:bg-[#FACC15] text-[#FACC15] dark:text-[#0F172A] flex items-center justify-center">
                      <Check className="w-3 h-3" />
                    </span>
                  )}
                </div>
                <div>
                  <p className="text-sm font-bold text-[#0F172A] dark:text-white">{opt.label}</p>
                  <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5 leading-relaxed">
                    {opt.desc}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* 2. UPSC Paper Hall Mode & OMR / QCAB Defaults */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5">
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-xl bg-[#0F172A] text-[#FACC15] flex items-center justify-center shrink-0">
            <FileText className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-base font-bold text-[#0F172A] dark:text-white">
              UPSC Paper Hall Defaults
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Customize how Prelims Question Booklets, Digital OMR strips, and Mains QCAB sheets behave.
            </p>
          </div>
        </div>

        {/* Paper Sheet Surface */}
        <div className="space-y-2">
          <p className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Default Paper Sheet Surface
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {surfaceOptions.map((opt) => {
              const active = prefs.paperSurface === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => patch({ paperSurface: opt.id })}
                  className={`text-left p-3.5 rounded-xl border transition-all cursor-pointer ${
                    active
                      ? 'border-[#0F172A] dark:border-[#FACC15] bg-[#FEFCE8] dark:bg-amber-500/10'
                      : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#0F172A] dark:text-white">
                      {opt.label}
                    </span>
                    {active && <Check className="w-4 h-4 text-[#0F172A] dark:text-[#FACC15]" />}
                  </div>
                  <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-1">{opt.desc}</p>
                </button>
              );
            })}
          </div>
        </div>

        {/* Toggle Rows */}
        <div className="divide-y divide-slate-100 dark:divide-slate-800 border-t border-slate-100 dark:border-slate-800">
          {[
            {
              key: 'defaultPaperHallMode' as const,
              title: 'Start tests in UPSC Paper Hall Mode by default',
              desc: 'Opens tests directly in authentic Booklet + Digital OMR view instead of standard CBT.',
              value: prefs.defaultPaperHallMode,
            },
            {
              key: 'showBookletSeal' as const,
              title: 'Show 15-second Booklet Seal & Instructions cover',
              desc: 'Displays UPSC Paper Code, max marks, and -0.66 / -0.83 negative marking briefing before Question 1.',
              value: prefs.showBookletSeal,
            },
            {
              key: 'omrDisciplineWarning' as const,
              title: 'Real-Exam OMR Bubble Discipline Warning',
              desc: 'Warns softly if you attempt to change an already darkened OMR bubble during Prelims Paper Mode.',
              value: prefs.omrDisciplineWarning,
            },
            {
              key: 'autoAdvance' as const,
              title: 'Auto-Advance after selecting an answer',
              desc: 'Automatically moves to the next question right after marking a choice.',
              value: prefs.autoAdvance,
            },
            {
              key: 'reducedMotion' as const,
              title: 'Calm / Reduced Interface Motion',
              desc: 'Minimizes screen transitions during intense exam practice.',
              value: prefs.reducedMotion,
            },
          ].map((row) => (
            <div key={row.key} className="py-3.5 flex items-center justify-between gap-4">
              <div className="space-y-0.5">
                <p className="text-sm font-semibold text-[#0F172A] dark:text-white">{row.title}</p>
                <p className="text-xs text-slate-500 dark:text-slate-400">{row.desc}</p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={row.value}
                onClick={() => patch({ [row.key]: !row.value })}
                className={`relative inline-flex h-6 w-11 shrink-0 rounded-full border-2 border-transparent transition-colors cursor-pointer ${
                  row.value
                    ? 'bg-[#FACC15]'
                    : 'bg-slate-200 dark:bg-slate-700'
                }`}
              >
                <span
                  className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-[#0F172A] dark:bg-white shadow-xs transition-transform ${
                    row.value ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* 3. Reading Typography Scale */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
        <div className="flex items-center gap-2.5">
          <TypeIcon className="w-4 h-4 text-[#EAB308]" />
          <div>
            <h2 className="text-base font-bold text-[#0F172A] dark:text-white">
              Question Font Size
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Applies to UPSC statement questions, passages, and Mains QCAB prompts.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-3">
          {fontOptions.map((opt) => {
            const active = prefs.fontScale === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => patch({ fontScale: opt.id })}
                className={`p-3.5 rounded-xl border text-center transition-all cursor-pointer ${
                  active
                    ? 'border-[#0F172A] dark:border-[#FACC15] bg-[#FEFCE8] dark:bg-amber-500/10 font-bold'
                    : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                }`}
              >
                <p className={`text-[#0F172A] dark:text-white ${opt.sample}`}>{opt.label}</p>
              </button>
            );
          })}
        </div>
      </section>

      {/* 4. Quick Links to Account & Device Permissions */}
      <section className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <button
          type="button"
          onClick={() => onNavigate({ view: 'profile' })}
          className="text-left rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-[#0F172A] dark:hover:border-[#FACC15] p-5 transition-colors cursor-pointer flex items-center gap-3.5"
        >
          <div className="w-10 h-10 rounded-xl bg-[#FEF9C3] dark:bg-amber-500/15 text-[#0F172A] dark:text-[#FACC15] flex items-center justify-center shrink-0">
            <UserIcon className="w-5 h-5" />
          </div>
          <div>
            <p className="text-sm font-bold text-[#0F172A] dark:text-white">Account &amp; Profile</p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Update display name, target exam, and state details.
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={onOpenPermissions}
          className="text-left rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-[#0F172A] dark:hover:border-[#FACC15] p-5 transition-colors cursor-pointer flex items-center gap-3.5"
        >
          <div className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-slate-800 text-[#0F172A] dark:text-slate-200 flex items-center justify-center shrink-0">
            <Shield className="w-5 h-5" />
          </div>
          <div>
            <p className="text-sm font-bold text-[#0F172A] dark:text-white">Device Permissions</p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Manage microphone, voice input, and notification access.
            </p>
          </div>
        </button>
      </section>
    </div>
  );
}
