import { useEffect, useState } from 'react';
import {
  Edit3,
  Headphones,
  MessageSquare,
  Phone,
  Plus,
  RotateCcw,
  Save,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { DEFAULT_CHATBOT_FAQS, DEFAULT_SITE_SETTINGS } from '../../data/seedPlatform';
import {
  blockLettersKeyDown,
  sanitizeSupportPhoneInput,
  SUPPORT_PHONE_RULE_HINT,
} from '../../lib/inputValidation';
import { saveSiteSettings } from '../../lib/platformService';
import type { ChatbotFaqItem, SiteSettings } from '../../types/platform';

interface AdminChatbotTabProps {
  siteSettings: SiteSettings;
  onNotify: (message: string, tone?: 'success' | 'error') => void;
}

interface QueryDraft {
  id?: string;
  question: string;
  isActive: boolean;
}

export function AdminChatbotTab({ siteSettings, onNotify }: AdminChatbotTabProps) {
  const [chatbotEnabled, setChatbotEnabled] = useState(siteSettings.chatbotEnabled !== false);
  const [supportPhone, setSupportPhone] = useState(
    siteSettings.supportPhone ?? DEFAULT_SITE_SETTINGS.supportPhone ?? ''
  );
  const [supportEmail, setSupportEmail] = useState(
    siteSettings.supportEmail ?? DEFAULT_SITE_SETTINGS.supportEmail ?? ''
  );
  const [supportHours, setSupportHours] = useState(
    siteSettings.supportHours ?? DEFAULT_SITE_SETTINGS.supportHours ?? ''
  );
  const [queries, setQueries] = useState<ChatbotFaqItem[]>(
    siteSettings.chatbotFaqs && siteSettings.chatbotFaqs.length > 0
      ? siteSettings.chatbotFaqs
      : DEFAULT_CHATBOT_FAQS
  );

  const [queryDraft, setQueryDraft] = useState<QueryDraft | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setChatbotEnabled(siteSettings.chatbotEnabled !== false);
    setSupportPhone(siteSettings.supportPhone ?? DEFAULT_SITE_SETTINGS.supportPhone ?? '');
    setSupportEmail(siteSettings.supportEmail ?? DEFAULT_SITE_SETTINGS.supportEmail ?? '');
    setSupportHours(siteSettings.supportHours ?? DEFAULT_SITE_SETTINGS.supportHours ?? '');
    setQueries(
      siteSettings.chatbotFaqs && siteSettings.chatbotFaqs.length > 0
        ? siteSettings.chatbotFaqs
        : DEFAULT_CHATBOT_FAQS
    );
  }, [siteSettings]);

  const persistAll = async (nextQueries: ChatbotFaqItem[], successMsg: string) => {
    setSaving(true);
    try {
      const sanitizedQueries: ChatbotFaqItem[] = nextQueries.map((item) => ({
        id: item.id,
        question: item.question.trim(),
        keywords: [],
        answer: '',
        isActive: item.isActive,
      }));
      await saveSiteSettings({
        ...siteSettings,
        chatbotEnabled,
        chatbotWelcome: '',
        supportPhone,
        supportEmail,
        supportHours,
        chatbotFaqs: sanitizedQueries,
      });
      onNotify(successMsg);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to save chatbot settings.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveSupportSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    await persistAll(queries, 'AI Chatbot & Customer Care contact details updated live.');
  };

  const handleSaveQueryDraft = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!queryDraft) return;
    if (queryDraft.question.trim().length < 3) {
      onNotify('Please enter a suggested query (at least 3 characters).', 'error');
      return;
    }

    const nextItem: ChatbotFaqItem = {
      id: queryDraft.id || `query_${Date.now()}`,
      question: queryDraft.question.trim(),
      keywords: [],
      answer: '',
      isActive: queryDraft.isActive,
    };

    const nextQueries = queryDraft.id
      ? queries.map((item) => (item.id === queryDraft.id ? nextItem : item))
      : [...queries, nextItem];

    setQueries(nextQueries);
    setQueryDraft(null);
    await persistAll(
      nextQueries,
      queryDraft.id ? 'Suggested query updated live.' : 'New preloaded query added to AI chatbot.'
    );
  };

  const handleToggleQueryActive = async (item: ChatbotFaqItem) => {
    const nextQueries = queries.map((q) =>
      q.id === item.id ? { ...q, isActive: !q.isActive } : q
    );
    setQueries(nextQueries);
    await persistAll(nextQueries, `Query ${!item.isActive ? 'enabled' : 'hidden'} in chatbot.`);
  };

  const handleDeleteQuery = async (queryId: string) => {
    const nextQueries = queries.filter((item) => item.id !== queryId);
    setQueries(nextQueries);
    setConfirmDeleteId(null);
    await persistAll(nextQueries, 'Removed query from chatbot.');
  };

  const handleRestoreDefaults = async () => {
    setQueries(DEFAULT_CHATBOT_FAQS);
    await persistAll(DEFAULT_CHATBOT_FAQS, 'Restored default preloaded chatbot queries.');
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-slate-900">AI Chatbot &amp; Customer Care</h2>
        <p className="text-sm text-slate-600 mt-0.5">
          Manage one-tap preloaded queries for students and configure the Customer Service details
          that Rhea shares only when an issue remains unresolved.
        </p>
      </div>

      {/* Customer Service Contact & Bot Settings */}
      <form
        onSubmit={(e) => void handleSaveSupportSettings(e)}
        className="bg-white border border-slate-200 rounded-xl p-6 space-y-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-100">
          <div className="flex items-center gap-2.5">
            <Headphones className="w-5 h-5 text-[#1D4ED8]" />
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                AI Chatbot Widget &amp; Escalation Contact Details
              </h3>
              <p className="text-xs text-slate-500">
                Contact details stay hidden during normal AI conversations and are shared only when
                a student&apos;s issue still isn&apos;t solved.
              </p>
            </div>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={chatbotEnabled}
            onClick={() => setChatbotEnabled(!chatbotEnabled)}
            className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
              chatbotEnabled ? 'bg-[#059669]' : 'bg-slate-300'
            }`}
            title={chatbotEnabled ? 'Chatbot is live' : 'Chatbot is hidden'}
          >
            <span
              className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                chatbotEnabled ? 'translate-x-6' : 'translate-x-1'
              }`}
            />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Customer Service Phone Number{' '}
              <span className="font-normal text-[10px] text-slate-500">
                ({SUPPORT_PHONE_RULE_HINT})
              </span>
            </label>
            <div className="relative">
              <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="tel"
                inputMode="tel"
                required
                pattern="[0-9+\-\s()]{7,18}"
                title={SUPPORT_PHONE_RULE_HINT}
                value={supportPhone}
                onKeyDown={(e) => blockLettersKeyDown(e, true)}
                onChange={(e) => setSupportPhone(sanitizeSupportPhoneInput(e.target.value))}
                placeholder="+91 98765 43210"
                className="w-full pl-9 pr-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#1D4ED8]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Support Email
            </label>
            <input
              type="email"
              value={supportEmail}
              onChange={(e) => setSupportEmail(e.target.value)}
              placeholder="support@scorevault.in"
              className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#1D4ED8]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Customer Care Hours
            </label>
            <input
              type="text"
              value={supportHours}
              onChange={(e) => setSupportHours(e.target.value)}
              placeholder="Mon–Sat, 9:00 AM – 8:00 PM IST"
              className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#1D4ED8]"
            />
          </div>
        </div>

        <div className="flex justify-end pt-2 border-t border-slate-100">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-50 rounded-lg cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            {saving ? 'Saving...' : 'Save Support Settings'}
          </button>
        </div>
      </form>

      {/* Pre-Loaded Quick Queries (Queries Only — 100% Live AI Answers) */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <MessageSquare className="w-5 h-5 text-[#1D4ED8]" />
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Pre-Loaded Student Queries ({queries.length})
              </h3>
              <p className="text-xs text-slate-500">
                Students can tap these suggested questions in one click. Every reply is generated
                live by Rhea AI—no pre-loaded answers or scripted statements.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleRestoreDefaults()}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-lg cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Restore Defaults
            </button>
            <button
              type="button"
              onClick={() =>
                setQueryDraft({
                  question: '',
                  isActive: true,
                })
              }
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Quick Query
            </button>
          </div>
        </div>

        {/* Add / Edit Query Inline Form (Question Only — No Pre-Loaded Answer) */}
        {queryDraft && (
          <form
            onSubmit={(e) => void handleSaveQueryDraft(e)}
            className="p-5 bg-slate-50 border border-[#1D4ED8]/40 rounded-xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-bold text-slate-900">
                {queryDraft.id ? 'Edit Pre-Loaded Query' : 'Add Pre-Loaded Query'}
              </h4>
              <button
                type="button"
                onClick={() => setQueryDraft(null)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Suggested Student Question
              </label>
              <input
                type="text"
                required
                value={queryDraft.question}
                onChange={(e) => setQueryDraft({ ...queryDraft, question: e.target.value })}
                placeholder="e.g. How do I buy a 15-day or 30-day Unlimited Pass?"
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#1D4ED8]"
              />
              <p className="mt-1.5 text-[11px] text-slate-500 inline-flex items-center gap-1">
                <Sparkles className="w-3 h-3 text-[#1D4ED8]" />
                Answered dynamically in real time by Rhea AI using live exam &amp; plan data.
              </p>
            </div>

            <div className="flex items-center justify-between pt-2">
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={queryDraft.isActive}
                  onChange={(e) => setQueryDraft({ ...queryDraft, isActive: e.target.checked })}
                  className="accent-[#1D4ED8]"
                />
                Show in Customer Chatbot
              </label>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setQueryDraft(null)}
                  className="px-3 py-1.5 text-xs font-semibold text-slate-600 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-1.5 text-xs font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-50 rounded-lg cursor-pointer"
                >
                  {saving ? 'Saving...' : queryDraft.id ? 'Update Query' : 'Save Query'}
                </button>
              </div>
            </div>
          </form>
        )}

        {/* Query List */}
        <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
          {queries.length === 0 ? (
            <p className="p-8 text-center text-xs text-slate-500">
              No pre-loaded queries configured yet. Click &ldquo;Add Quick Query&rdquo; or
              &ldquo;Restore Defaults&rdquo; above.
            </p>
          ) : (
            queries.map((item) => (
              <div
                key={item.id}
                className={`p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                  item.isActive ? 'bg-white' : 'bg-slate-50/70 opacity-70'
                }`}
              >
                <div className="min-w-0 flex-1 flex items-center gap-2.5">
                  <Sparkles className="w-3.5 h-3.5 text-[#1D4ED8] shrink-0" />
                  <p className="text-sm font-semibold text-slate-900">{item.question}</p>
                  {!item.isActive && (
                    <span className="text-[11px] font-semibold text-slate-400 shrink-0">
                      Hidden
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => void handleToggleQueryActive(item)}
                    className={`px-2.5 py-1 text-[11px] font-semibold rounded-md border cursor-pointer ${
                      item.isActive
                        ? 'text-[#059669] bg-emerald-50 border-emerald-200'
                        : 'text-slate-500 bg-white border-slate-200'
                    }`}
                  >
                    {item.isActive ? 'Active' : 'Hidden'}
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      setQueryDraft({
                        id: item.id,
                        question: item.question,
                        isActive: item.isActive,
                      })
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    Edit
                  </button>

                  {confirmDeleteId === item.id ? (
                    <div className="flex items-center gap-1 bg-red-50 border border-red-200 rounded-md px-2 py-1 text-[11px]">
                      <button
                        type="button"
                        onClick={() => void handleDeleteQuery(item.id)}
                        className="font-semibold text-[#DC2626] cursor-pointer"
                      >
                        Delete
                      </button>
                      <span className="text-slate-300">|</span>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="text-slate-600 cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(item.id)}
                      className="p-1.5 text-slate-400 hover:text-[#DC2626] hover:bg-red-50 rounded-lg cursor-pointer"
                      title="Delete query"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
