import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Flame, Megaphone, Mic, Save } from 'lucide-react';
import { saveSiteSettings } from '../../lib/platformService';
import type { MockTest, SiteSettings, UpscTreeNode } from '../../types/platform';

interface AdminAppearanceTabProps {
  siteSettings: SiteSettings;
  tests: MockTest[];
  upscNodes?: UpscTreeNode[];
  onNotify: (message: string, tone?: 'success' | 'error') => void;
}

const DEFAULT_DAILY_QUIZ_TITLE = "Take Today's Daily Quiz";
const DEFAULT_DAILY_QUIZ_SUBTITLE =
  '5 quick exam-grade questions to keep your daily preparation sharp.';

export function AdminAppearanceTab({
  siteSettings,
  tests,
  upscNodes = [],
  onNotify,
}: AdminAppearanceTabProps) {
  const [form, setForm] = useState({
    siteTitle: siteSettings.siteTitle,
    domain: siteSettings.domain || 'scorevault.in',
    heroHeadline: siteSettings.heroHeadline,
    heroSubtitle: siteSettings.heroSubtitle,
    announcementText: siteSettings.announcementText,
    showAnnouncement: siteSettings.showAnnouncement,
    freeTrialLimit: siteSettings.freeTrialLimit,
    maintenanceMode: siteSettings.maintenanceMode,
    dailyQuizEnabled: siteSettings.dailyQuizEnabled !== false,
    dailyQuizTestId: siteSettings.dailyQuizTestId || '',
    dailyQuizTitle: siteSettings.dailyQuizTitle || DEFAULT_DAILY_QUIZ_TITLE,
    dailyQuizSubtitle: siteSettings.dailyQuizSubtitle || DEFAULT_DAILY_QUIZ_SUBTITLE,
    voiceInputEnabled: siteSettings.voiceInputEnabled !== false,
    requireMicPrePrompt: siteSettings.requireMicPrePrompt !== false,
  });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setForm({
      siteTitle: siteSettings.siteTitle,
      domain: siteSettings.domain || 'scorevault.in',
      heroHeadline: siteSettings.heroHeadline,
      heroSubtitle: siteSettings.heroSubtitle,
      announcementText: siteSettings.announcementText,
      showAnnouncement: siteSettings.showAnnouncement,
      freeTrialLimit: siteSettings.freeTrialLimit,
      maintenanceMode: siteSettings.maintenanceMode,
      dailyQuizEnabled: siteSettings.dailyQuizEnabled !== false,
      dailyQuizTestId: siteSettings.dailyQuizTestId || '',
      dailyQuizTitle: siteSettings.dailyQuizTitle || DEFAULT_DAILY_QUIZ_TITLE,
      dailyQuizSubtitle: siteSettings.dailyQuizSubtitle || DEFAULT_DAILY_QUIZ_SUBTITLE,
      voiceInputEnabled: siteSettings.voiceInputEnabled !== false,
      requireMicPrePrompt: siteSettings.requireMicPrePrompt !== false,
    });
  }, [siteSettings]);

  const examTreeTestOptions = useMemo(() => {
    const byId = new Map(upscNodes.map((n) => [n.id, n]));
    const buildPath = (node: UpscTreeNode): string => {
      const parts: string[] = [];
      let cursor = byId.get(node.parentId);
      let guard = 0;
      while (cursor && cursor.nodeType !== 'board' && guard < 4) {
        parts.unshift(cursor.shortCode || cursor.title);
        cursor = byId.get(cursor.parentId);
        guard += 1;
      }
      return parts.join(' → ');
    };

    return upscNodes
      .filter((n) => n.nodeType === 'test')
      .sort(
        (a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0) || a.title.localeCompare(b.title)
      )
      .map((node) => {
        const prefix = buildPath(node);
        const qCount = node.questions?.length ?? 0;
        const duration = node.durationMinutes ?? 15;
        return {
          id: node.id,
          label: `${prefix ? `${prefix} → ` : ''}${node.title} (${qCount} Qs · ${duration}m)`,
        };
      });
  }, [upscNodes]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (form.siteTitle.trim().length < 2) {
      onNotify('Website name must be at least 2 characters.', 'error');
      return;
    }
    setSaving(true);
    try {
      await saveSiteSettings({
        ...siteSettings,
        ...form,
        dailyQuizTitle: form.dailyQuizTitle.trim() || DEFAULT_DAILY_QUIZ_TITLE,
        dailyQuizSubtitle: form.dailyQuizSubtitle.trim().slice(0, 180),
      });
      onNotify('First Page Daily Quiz and website controls saved live.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not save website settings.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h2 className="text-xl font-bold text-slate-900 dark:text-white">
          Site Controls &amp; First Page Daily Quiz
        </h2>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-0.5">
          Control the Daily Quiz shown below Explore Exams on your first page, plus basic website
          details and switches.
        </p>
      </div>

      {/* Live Announcement Bar Preview */}
      {form.showAnnouncement && form.announcementText.trim() && (
        <div className="rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800">
          <div className="bg-slate-100 dark:bg-slate-900 px-3 py-1.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
            Live Top Notice Bar Preview
          </div>
          <div className="bg-[#0F172A] text-slate-100 px-4 py-2.5 text-xs flex items-center gap-2">
            <Megaphone className="w-3.5 h-3.5 text-[#FACC15] shrink-0" />
            <span>{form.announcementText}</span>
          </div>
        </div>
      )}

      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-6"
      >
        {/* 1. First Page Daily Quiz Controls */}
        <div className="rounded-xl border border-[#EAB308]/35 bg-[#FEFCE8]/60 dark:bg-slate-950/70 dark:border-[#FACC15]/25 p-5 space-y-4">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-start gap-2.5">
              <Flame className="w-4 h-4 text-[#CA8A04] dark:text-[#FACC15] shrink-0 mt-0.5" />
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Daily Quiz on First Page
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                  Appears neatly below Explore Exams. Turn it on or off, change its wording, or pick
                  any test from your Exam Tree.
                </p>
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={form.dailyQuizEnabled}
              aria-label="Show Daily Quiz on First Page"
              onClick={() => setForm({ ...form, dailyQuizEnabled: !form.dailyQuizEnabled })}
              className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                form.dailyQuizEnabled ? 'bg-[#0F172A] dark:bg-[#FACC15]' : 'bg-slate-300 dark:bg-slate-700'
              }`}
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full transition-transform ${
                  form.dailyQuizEnabled
                    ? 'translate-x-6 bg-[#FACC15] dark:bg-[#0F172A]'
                    : 'translate-x-1 bg-white'
                }`}
              />
            </button>
          </div>

          <div
            className={`space-y-4 transition-opacity ${
              form.dailyQuizEnabled ? 'opacity-100' : 'opacity-50 pointer-events-none'
            }`}
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Daily Quiz Heading
                </label>
                <input
                  type="text"
                  maxLength={120}
                  value={form.dailyQuizTitle}
                  onChange={(e) => setForm({ ...form, dailyQuizTitle: e.target.value })}
                  placeholder={DEFAULT_DAILY_QUIZ_TITLE}
                  className="w-full px-3.5 py-2 text-sm bg-white dark:bg-slate-900 text-slate-900 dark:text-white border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:border-[#EAB308]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Which Test Opens When Students Click It
                </label>
                <select
                  value={form.dailyQuizTestId}
                  onChange={(e) => setForm({ ...form, dailyQuizTestId: e.target.value })}
                  className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-900 text-slate-900 dark:text-white border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:border-[#EAB308]"
                >
                  <option value="">Auto-pick 5-Question Daily Quiz</option>
                  {examTreeTestOptions.length > 0 && (
                    <optgroup label="Tests from Your Exam Tree">
                      {examTreeTestOptions.map((opt) => (
                        <option key={opt.id} value={opt.id}>
                          {opt.label}
                        </option>
                      ))}
                    </optgroup>
                  )}
                  {tests.length > 0 && (
                    <optgroup label="Other Saved Tests">
                      {tests.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.title} ({t.questionCount} Qs{t.isDailyDose ? ' · Daily Dose' : ''})
                        </option>
                      ))}
                    </optgroup>
                  )}
                </select>
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Short 1-Line Note Under the Heading
                </label>
                <span className="text-[11px] font-mono tabular-nums text-slate-400">
                  {form.dailyQuizSubtitle.length}/180
                </span>
              </div>
              <input
                type="text"
                maxLength={180}
                value={form.dailyQuizSubtitle}
                onChange={(e) => setForm({ ...form, dailyQuizSubtitle: e.target.value })}
                placeholder={DEFAULT_DAILY_QUIZ_SUBTITLE}
                className="w-full px-3.5 py-2 text-sm bg-white dark:bg-slate-900 text-slate-900 dark:text-white border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:border-[#EAB308]"
              />
            </div>
          </div>
        </div>

        {/* 2. Basic Website Info */}
        <div className="space-y-4">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Website Name &amp; Basic Details
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Shown in the website header, domain footer, and default access limits.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Website Name
              </label>
              <input
                type="text"
                required
                value={form.siteTitle}
                onChange={(e) => setForm({ ...form, siteTitle: e.target.value })}
                className="w-full px-3.5 py-2 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-white border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:border-[#EAB308]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Website Domain
              </label>
              <input
                type="text"
                value={form.domain}
                onChange={(e) => setForm({ ...form, domain: e.target.value })}
                placeholder="scorevault.in"
                className="w-full px-3.5 py-2 text-sm font-mono bg-white dark:bg-slate-950 text-slate-900 dark:text-white border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:border-[#EAB308]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Free Tests Before Pass
              </label>
              <input
                type="number"
                min={0}
                max={50}
                value={form.freeTrialLimit}
                onChange={(e) => setForm({ ...form, freeTrialLimit: Number(e.target.value) })}
                className="w-full px-3.5 py-2 text-sm font-mono tabular-nums bg-white dark:bg-slate-950 text-slate-900 dark:text-white border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:border-[#EAB308]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Main Motto / Tagline
            </label>
            <input
              type="text"
              required
              value={form.heroHeadline}
              onChange={(e) => setForm({ ...form, heroHeadline: e.target.value })}
              className="w-full px-3.5 py-2 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-white border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:border-[#EAB308]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Short Supporting Description
            </label>
            <textarea
              rows={2}
              required
              value={form.heroSubtitle}
              onChange={(e) => setForm({ ...form, heroSubtitle: e.target.value })}
              className="w-full px-3.5 py-2 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-white border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:border-[#EAB308]"
            />
          </div>
        </div>

        {/* 3. Top Notice Bar */}
        <div className="pt-5 border-t border-slate-100 dark:border-slate-800 space-y-4">
          <div className="flex items-center justify-between gap-4">
            <div>
              <p className="text-sm font-semibold text-slate-900 dark:text-white">
                Show Top Notice Bar
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Displays a thin announcement strip above the header that students can dismiss.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={form.showAnnouncement}
              aria-label="Show Top Notice Bar"
              onClick={() => setForm({ ...form, showAnnouncement: !form.showAnnouncement })}
              className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                form.showAnnouncement ? 'bg-[#0F172A] dark:bg-[#FACC15]' : 'bg-slate-300 dark:bg-slate-700'
              }`}
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full transition-transform ${
                  form.showAnnouncement
                    ? 'translate-x-6 bg-[#FACC15] dark:bg-[#0F172A]'
                    : 'translate-x-1 bg-white'
                }`}
              />
            </button>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Notice Bar Message
            </label>
            <input
              type="text"
              value={form.announcementText}
              onChange={(e) => setForm({ ...form, announcementText: e.target.value })}
              placeholder="e.g., New UPSC Prelims Full-Length Mock Test is now live!"
              className="w-full px-3.5 py-2 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-white border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:border-[#EAB308]"
            />
          </div>
        </div>

        {/* 4. Student Permission Switches */}
        <div className="pt-5 border-t border-slate-100 dark:border-slate-800 space-y-4">
          <div className="flex items-center gap-2">
            <Mic className="w-4 h-4 text-[#CA8A04] dark:text-[#FACC15]" />
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Microphone &amp; Voice Rules
            </h3>
          </div>

          <div className="flex items-center justify-between gap-4">
            <div>
              <p className="text-sm font-semibold text-slate-900 dark:text-white">
                Allow Voice Typing in Support Chat
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Lets students speak their doubt instead of typing. Permission is never asked on
                website entry.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={form.voiceInputEnabled}
              aria-label="Allow Voice Typing in Support Chat"
              onClick={() => setForm({ ...form, voiceInputEnabled: !form.voiceInputEnabled })}
              className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                form.voiceInputEnabled ? 'bg-[#0F172A] dark:bg-[#FACC15]' : 'bg-slate-300 dark:bg-slate-700'
              }`}
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full transition-transform ${
                  form.voiceInputEnabled
                    ? 'translate-x-6 bg-[#FACC15] dark:bg-[#0F172A]'
                    : 'translate-x-1 bg-white'
                }`}
              />
            </button>
          </div>

          <div className="flex items-center justify-between gap-4">
            <div>
              <p className="text-sm font-semibold text-slate-900 dark:text-white">
                Explain Before Asking for Microphone Access
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Shows a short note only when a student taps the mic button, and remembers their
                choice.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={form.requireMicPrePrompt}
              aria-label="Explain Before Asking for Microphone Access"
              onClick={() => setForm({ ...form, requireMicPrePrompt: !form.requireMicPrePrompt })}
              className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                form.requireMicPrePrompt ? 'bg-[#0F172A] dark:bg-[#FACC15]' : 'bg-slate-300 dark:bg-slate-700'
              }`}
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full transition-transform ${
                  form.requireMicPrePrompt
                    ? 'translate-x-6 bg-[#FACC15] dark:bg-[#0F172A]'
                    : 'translate-x-1 bg-white'
                }`}
              />
            </button>
          </div>
        </div>

        {/* 5. Maintenance Mode */}
        <div className="pt-5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-4">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 text-[#D97706] shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-semibold text-slate-900 dark:text-white">
                Pause Student Access Temporarily
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Turns on a short maintenance notice for students while you update tests. Admins are
                unaffected.
              </p>
            </div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={form.maintenanceMode}
            aria-label="Pause Student Access Temporarily"
            onClick={() => setForm({ ...form, maintenanceMode: !form.maintenanceMode })}
            className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
              form.maintenanceMode ? 'bg-[#D97706]' : 'bg-slate-300 dark:bg-slate-700'
            }`}
          >
            <span
              className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                form.maintenanceMode ? 'translate-x-6' : 'translate-x-1'
              }`}
            />
          </button>
        </div>

        <div className="pt-5 border-t border-slate-100 dark:border-slate-800 flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-bold text-[#0F172A] bg-[#FACC15] hover:bg-[#EAB308] disabled:opacity-60 rounded-xl shadow-sm transition-colors cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            {saving ? 'Saving...' : 'Save & Publish Live'}
          </button>
        </div>
      </form>
    </div>
  );
}
