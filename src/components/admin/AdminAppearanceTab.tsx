import { useEffect, useState } from 'react';
import { AlertTriangle, Flame, Megaphone, Mic, Save } from 'lucide-react';
import { saveSiteSettings } from '../../lib/platformService';
import type { MockTest, SiteSettings } from '../../types/platform';

interface AdminAppearanceTabProps {
  siteSettings: SiteSettings;
  tests: MockTest[];
  onNotify: (message: string, tone?: 'success' | 'error') => void;
}

export function AdminAppearanceTab({ siteSettings, tests, onNotify }: AdminAppearanceTabProps) {
  const [form, setForm] = useState({
    siteTitle: siteSettings.siteTitle,
    domain: siteSettings.domain || 'scorevault.in',
    heroHeadline: siteSettings.heroHeadline,
    heroSubtitle: siteSettings.heroSubtitle,
    announcementText: siteSettings.announcementText,
    showAnnouncement: siteSettings.showAnnouncement,
    freeTrialLimit: siteSettings.freeTrialLimit,
    maintenanceMode: siteSettings.maintenanceMode,
    dailyQuizTestId: siteSettings.dailyQuizTestId || '',
    dailyQuizTitle: siteSettings.dailyQuizTitle || 'Daily Current Affairs & 10-Min Free Dose',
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
      dailyQuizTestId: siteSettings.dailyQuizTestId || '',
      dailyQuizTitle: siteSettings.dailyQuizTitle || 'Daily Current Affairs & 10-Min Free Dose',
      voiceInputEnabled: siteSettings.voiceInputEnabled !== false,
      requireMicPrePrompt: siteSettings.requireMicPrePrompt !== false,
    });
  }, [siteSettings]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (form.siteTitle.trim().length < 2) {
      onNotify('Site title must be at least 2 characters.', 'error');
      return;
    }
    setSaving(true);
    try {
      await saveSiteSettings({
        ...siteSettings,
        ...form,
      });
      onNotify('Site settings & Daily Dose configuration published live.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to save site settings.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h2 className="text-xl font-bold text-slate-900">Site Branding, Daily Dose & Announcements</h2>
        <p className="text-sm text-slate-600 mt-0.5">
          Control branding, domain, hero messaging, Daily Free Dose quiz, top announcement banner, and maintenance mode in real time.
        </p>
      </div>

      {/* Live Announcement Banner Preview */}
      {form.showAnnouncement && form.announcementText.trim() && (
        <div className="rounded-xl overflow-hidden border border-slate-200">
          <div className="bg-slate-100 px-3 py-1.5 text-[11px] font-medium text-slate-500">
            Live Announcement Banner Preview
          </div>
          <div className="bg-[#0F172A] text-slate-100 px-4 py-2.5 text-xs flex items-center gap-2">
            <Megaphone className="w-3.5 h-3.5 text-blue-400 shrink-0" />
            <span>{form.announcementText}</span>
          </div>
        </div>
      )}

      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="bg-white border border-slate-200 rounded-xl p-6 space-y-5"
      >
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Site Title / Brand Name
            </label>
            <input
              type="text"
              required
              value={form.siteTitle}
              onChange={(e) => setForm({ ...form, siteTitle: e.target.value })}
              className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#1D4ED8]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Domain Name
            </label>
            <input
              type="text"
              value={form.domain}
              onChange={(e) => setForm({ ...form, domain: e.target.value })}
              placeholder="scorevault.in"
              className="w-full px-3.5 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#1D4ED8]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Free-Trial Limit
            </label>
            <input
              type="number"
              min={0}
              max={50}
              value={form.freeTrialLimit}
              onChange={(e) => setForm({ ...form, freeTrialLimit: Number(e.target.value) })}
              className="w-full px-3.5 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#1D4ED8]"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1.5">
            Hero Headline
          </label>
          <input
            type="text"
            required
            value={form.heroHeadline}
            onChange={(e) => setForm({ ...form, heroHeadline: e.target.value })}
            className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#1D4ED8]"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1.5">
            Hero Subtitle
          </label>
          <textarea
            rows={3}
            required
            value={form.heroSubtitle}
            onChange={(e) => setForm({ ...form, heroSubtitle: e.target.value })}
            className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#1D4ED8]"
          />
        </div>

        {/* Daily Current Affairs & 10-Min Free Dose Widget CMS */}
        <div className="pt-4 border-t border-slate-100 space-y-4">
          <div className="flex items-center gap-2">
            <Flame className="w-4 h-4 text-[#D97706]" />
            <h3 className="text-sm font-bold text-slate-900">
              Daily Current Affairs & 10-Min Free Dose Widget
            </h3>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Widget Heading
              </label>
              <input
                type="text"
                value={form.dailyQuizTitle}
                onChange={(e) => setForm({ ...form, dailyQuizTitle: e.target.value })}
                placeholder="Daily Current Affairs & 10-Min Free Dose"
                className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#1D4ED8]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Featured Daily Free Quiz
              </label>
              <select
                value={form.dailyQuizTestId}
                onChange={(e) => setForm({ ...form, dailyQuizTestId: e.target.value })}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#1D4ED8]"
              >
                <option value="">Auto-pick first Daily Dose / Free Sample</option>
                {tests.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.title} ({t.questionCount} Qs{t.isDailyDose ? ' · Daily Dose' : ''})
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        <div className="pt-4 border-t border-slate-100 space-y-4">
          <div className="flex items-center justify-between gap-4">
            <div>
              <p className="text-sm font-semibold text-slate-900">Top Announcement Banner</p>
              <p className="text-xs text-slate-500">
                Display a dismissible announcement bar above the site header.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={form.showAnnouncement}
              onClick={() => setForm({ ...form, showAnnouncement: !form.showAnnouncement })}
              className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                form.showAnnouncement ? 'bg-[#1D4ED8]' : 'bg-slate-300'
              }`}
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                  form.showAnnouncement ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Announcement Text
            </label>
            <input
              type="text"
              value={form.announcementText}
              onChange={(e) => setForm({ ...form, announcementText: e.target.value })}
              placeholder="e.g., ScoreVault 2025 UPSC Prelims & Banking PO Mocks live now!"
              className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#1D4ED8]"
            />
          </div>
        </div>

        {/* Device Permission Timing Policy */}
        <div className="pt-4 border-t border-slate-100 space-y-4">
          <div className="flex items-center gap-2">
            <Mic className="w-4 h-4 text-[#4F46E5]" />
            <h3 className="text-sm font-bold text-slate-900">
              Device Permissions &amp; Voice Policy
            </h3>
          </div>

          <div className="flex items-center justify-between gap-4">
            <div>
              <p className="text-sm font-semibold text-slate-900">
                Enable Microphone Voice Input in Support Chat
              </p>
              <p className="text-xs text-slate-500">
                Allow learners to dictate questions using the mic button inside Rhea Support Chat.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={form.voiceInputEnabled}
              onClick={() => setForm({ ...form, voiceInputEnabled: !form.voiceInputEnabled })}
              className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                form.voiceInputEnabled ? 'bg-[#4F46E5]' : 'bg-slate-300'
              }`}
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                  form.voiceInputEnabled ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>

          <div className="flex items-center justify-between gap-4">
            <div>
              <p className="text-sm font-semibold text-slate-900">
                Show Contextual Pre-Prompt Before Browser Mic Popup
              </p>
              <p className="text-xs text-slate-500">
                Explains why microphone access is needed right when a learner taps the mic—never on
                page load.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={form.requireMicPrePrompt}
              onClick={() => setForm({ ...form, requireMicPrePrompt: !form.requireMicPrePrompt })}
              className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                form.requireMicPrePrompt ? 'bg-[#0D9488]' : 'bg-slate-300'
              }`}
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                  form.requireMicPrePrompt ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>
        </div>

        <div className="pt-4 border-t border-slate-100 flex items-center justify-between gap-4">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 text-[#D97706] shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-semibold text-slate-900">Maintenance Mode</p>
              <p className="text-xs text-slate-500">
                Pause learner access temporarily while updating tests. Administrators remain unaffected.
              </p>
            </div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={form.maintenanceMode}
            onClick={() => setForm({ ...form, maintenanceMode: !form.maintenanceMode })}
            className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
              form.maintenanceMode ? 'bg-[#D97706]' : 'bg-slate-300'
            }`}
          >
            <span
              className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                form.maintenanceMode ? 'translate-x-6' : 'translate-x-1'
              }`}
            />
          </button>
        </div>

        <div className="pt-4 border-t border-slate-100 flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-60 rounded-lg cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            {saving ? 'Saving Settings...' : 'Publish Changes'}
          </button>
        </div>
      </form>
    </div>
  );
}

