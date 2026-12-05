import { useEffect, useState } from 'react';
import { AlertTriangle, Megaphone, Save } from 'lucide-react';
import { saveSiteSettings } from '../../lib/platformService';
import type { SiteSettings } from '../../types/platform';

interface AdminAppearanceTabProps {
  siteSettings: SiteSettings;
  onNotify: (message: string, tone?: 'success' | 'error') => void;
}

export function AdminAppearanceTab({ siteSettings, onNotify }: AdminAppearanceTabProps) {
  const [form, setForm] = useState({
    siteTitle: siteSettings.siteTitle,
    heroHeadline: siteSettings.heroHeadline,
    heroSubtitle: siteSettings.heroSubtitle,
    announcementText: siteSettings.announcementText,
    showAnnouncement: siteSettings.showAnnouncement,
    freeTrialLimit: siteSettings.freeTrialLimit,
    maintenanceMode: siteSettings.maintenanceMode,
  });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setForm({
      siteTitle: siteSettings.siteTitle,
      heroHeadline: siteSettings.heroHeadline,
      heroSubtitle: siteSettings.heroSubtitle,
      announcementText: siteSettings.announcementText,
      showAnnouncement: siteSettings.showAnnouncement,
      freeTrialLimit: siteSettings.freeTrialLimit,
      maintenanceMode: siteSettings.maintenanceMode,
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
      await saveSiteSettings(form);
      onNotify('Site settings published live.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to save site settings.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h2 className="text-xl font-bold text-slate-900">Site Appearance & Announcements</h2>
        <p className="text-sm text-slate-600 mt-0.5">
          Control branding, hero messaging, top announcement banner, and maintenance mode in real time.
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
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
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
              Free-Trial Sample Limit (Reference Counter)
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

        <div className="pt-3 border-t border-slate-100 space-y-4">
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
              placeholder="e.g., New UPSC Prelims GS-I & Banking PO Full-Length Mocks live now!"
              className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#1D4ED8]"
            />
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
