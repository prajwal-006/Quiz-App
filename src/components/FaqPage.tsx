import { useMemo, useState } from 'react';
import {
  ChevronDown,
  Clock,
  HelpCircle,
  Mail,
  Phone,
  Search,
} from 'lucide-react';
import type { AppRoute, PassPlan, SiteSettings } from '../types/platform';

interface FaqPageProps {
  siteSettings: SiteSettings;
  plans: PassPlan[];
  onNavigate: (route: AppRoute) => void;
}

type FaqCategory = 'all' | 'exams' | 'passes' | 'rivals' | 'account';

interface FaqEntry {
  id: string;
  category: Exclude<FaqCategory, 'all'>;
  categoryLabel: string;
  question: string;
  answer: string;
}

export function FaqPage({ siteSettings, plans, onNavigate }: FaqPageProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [category, setCategory] = useState<FaqCategory>('all');
  const [openId, setOpenId] = useState<string | null>('faq-free-mocks');

  const activePlans = useMemo(() => plans.filter((p) => p.isActive), [plans]);
  const planSummary = useMemo(() => {
    if (activePlans.length === 0) {
      return 'Exam-scoped and All-Access Passes start from ₹149 with instant activation and zero auto-renewal.';
    }
    return activePlans
      .slice(0, 5)
      .map((p) => `${p.name} (₹${p.priceInr} for ${p.durationDays} days)`)
      .join(' · ');
  }, [activePlans]);

  const faqList: FaqEntry[] = useMemo(() => {
    const builtIn: FaqEntry[] = [
      {
        id: 'faq-free-mocks',
        category: 'exams',
        categoryLabel: 'Exams & Tests',
        question: 'Which mock tests can I attempt for free before buying a pass?',
        answer:
          'Every exam track includes Free Sample mock tests and the Daily Quiz so you can experience the real CBT interface, negative marking, and post-test analytics before enrolling in any pass.',
      },
      {
        id: 'faq-negative-marking',
        category: 'exams',
        categoryLabel: 'Exams & Tests',
        question: 'How does negative marking and CBT timing work?',
        answer:
          'Each exam follows its official marking pattern—for example +2 / -0.66 for UPSC Prelims, +1 / -0.25 for Bank Exams with locked 20-minute sectional timers, and +2 / -0.50 for SSC. You can also toggle untimed Practice Mode when revising concepts.',
      },
      {
        id: 'faq-calendar-notifications',
        category: 'exams',
        categoryLabel: 'Exams & Tests',
        question: 'Which tests appear in my Official Test Calendar and Notifications?',
        answer:
          'Your Official Test Calendar and Notification alerts automatically filter to show upcoming scheduled exams for the exam categories you have enrolled in, keeping your timeline focused without clutter from unrelated exams.',
      },
      {
        id: 'faq-pass-pricing',
        category: 'passes',
        categoryLabel: 'Passes & Coupons',
        question: 'What pass plans are available and do they auto-renew?',
        answer: `Current active passes: ${planSummary}. All passes are strictly one-time prepaid enrollments with zero auto-renewal.`,
      },
      {
        id: 'faq-early-renewal',
        category: 'passes',
        categoryLabel: 'Passes & Coupons',
        question: 'If I renew early, do my remaining pass days carry forward?',
        answer:
          'Yes. When you purchase a renewal or upgrade while your existing pass is still active, the new validity duration is stacked seamlessly on top of your current expiry date so you never lose remaining days.',
      },
      {
        id: 'faq-coupons-wallet',
        category: 'passes',
        categoryLabel: 'Passes & Coupons',
        question: 'How do exam-specific coupon codes and referral wallet balance work?',
        answer:
          'During Pass Checkout, eligible global and exam-specific coupon codes appear automatically for the pass you selected. You can apply a coupon code and also redeem your Refer & Earn wallet balance on the same order.',
      },
      {
        id: 'faq-rivals-username',
        category: 'rivals',
        categoryLabel: 'Rivals & Duels',
        question: 'How do unique @usernames and Public Competitive Profiles protect my privacy?',
        answer:
          'Your unique @username identifies you in Rivals search and 1v1 competitions without ever exposing your email address, phone number, or payment history. You can change your @username or toggle profile visibility and challenge requests anytime from My Profile.',
      },
      {
        id: 'faq-challenges-scoring',
        category: 'rivals',
        categoryLabel: 'Rivals & Duels',
        question: 'How are 1v1 Live Blitz, Subject Clash, and Async 24-Hour Challenges scored?',
        answer:
          'Both competitors receive the exact same question set and timer (Live Blitz: 10 Qs / 12m, Subject Clash: 25 Qs / 30m, Full Mock Duel: 100 Qs / 120m). Winner is decided by net marks after negative marking, tie-broken first by accuracy percentage and then fastest completion time. Completed duels update your Elo rating and tier (Bronze through Scholar).',
      },
      {
        id: 'faq-group-invite',
        category: 'rivals',
        categoryLabel: 'Rivals & Duels',
        question: 'Can I invite friends to a competition via a shareable link?',
        answer:
          'Yes. Every competition created from a Rival Profile generates a direct invite link and code so your opponent—or a study group when Group Join is enabled—can open and enter the exact same challenge window.',
      },
      {
        id: 'faq-account-sync',
        category: 'account',
        categoryLabel: 'Account & Privacy',
        question: 'Are my test attempts, revision notebook, and bookmarks synced across devices?',
        answer:
          'Yes. Signing in with your account syncs your test history, accuracy analytics, saved bookmarks, mistake notebook, and active passes securely across phone, tablet, and desktop.',
      },
      {
        id: 'faq-refunds-support',
        category: 'account',
        categoryLabel: 'Account & Privacy',
        question: 'Where can I view refund terms or contact support for a payment issue?',
        answer:
          'For duplicate charges or technical activation issues, reach out to our support desk using the email or phone number listed below with your payment receipt ID from the Passes page.',
      },
    ];

    // Include any custom admin-entered FAQ entries that have both question & answer filled
    const customFromSettings: FaqEntry[] = (siteSettings.chatbotFaqs ?? [])
      .filter((item) => item.isActive && item.question.trim() && item.answer.trim())
      .map((item) => ({
        id: `custom_${item.id}`,
        category: 'exams',
        categoryLabel: 'Platform Guide',
        question: item.question.trim(),
        answer: item.answer.trim(),
      }));

    return [...customFromSettings, ...builtIn];
  }, [planSummary, siteSettings.chatbotFaqs]);

  const filteredFaqs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return faqList.filter((item) => {
      if (category !== 'all' && item.category !== category) return false;
      if (!q) return true;
      return (
        item.question.toLowerCase().includes(q) ||
        item.answer.toLowerCase().includes(q) ||
        item.categoryLabel.toLowerCase().includes(q)
      );
    });
  }, [faqList, category, searchQuery]);

  const supportEmail = siteSettings.supportEmail || 'support@scorevault.in';
  const supportPhone = siteSettings.supportPhone || '+91 98765 43210';
  const supportHours = siteSettings.supportHours || 'Mon–Sat, 9:00 AM – 8:00 PM IST';

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-8">
      {/* Header */}
      <header className="space-y-3">
        <p className="text-xs font-semibold text-[#B45309] dark:text-[#FACC15]">
          Help Center · Frequently Asked Questions
        </p>
        <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white [text-wrap:balance]">
          Everything you need to know about {siteSettings.siteTitle || 'ScoreVault'}
        </h1>
        <p className="text-sm sm:text-base text-slate-600 dark:text-slate-400 max-w-2xl leading-relaxed">
          Clear answers on mock tests, exam passes, coupon codes, rival challenges, and account
          privacy.
        </p>
      </header>

      {/* Search & Category Filter Controls */}
      <section className="space-y-4">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search questions (e.g. negative marking, coupon, username, duel, pass renewal)..."
            className="w-full pl-10 pr-4 py-2.5 text-sm bg-white dark:bg-slate-900 text-slate-900 dark:text-white border border-slate-200 dark:border-slate-800 rounded-xl focus:outline-none focus:border-[#0F172A] dark:focus:border-[#FACC15]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl w-fit">
          {(
            [
              { id: 'all', label: 'All Topics' },
              { id: 'exams', label: 'Exams & Tests' },
              { id: 'passes', label: 'Passes & Coupons' },
              { id: 'rivals', label: 'Rivals & Duels' },
              { id: 'account', label: 'Account & Privacy' },
            ] as const
          ).map((tab) => {
            const active = category === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setCategory(tab.id)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </section>

      {/* FAQ Accordion List */}
      <section className="border border-slate-200 dark:border-slate-800 rounded-2xl bg-white dark:bg-slate-900 divide-y divide-slate-200 dark:divide-slate-800 overflow-hidden">
        {filteredFaqs.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <HelpCircle className="w-7 h-7 text-slate-300 dark:text-slate-600 mx-auto" />
            <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
              No matching questions found
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Try a broader keyword or switch to All Topics.
            </p>
          </div>
        ) : (
          filteredFaqs.map((item) => {
            const isOpen = openId === item.id;
            return (
              <div key={item.id}>
                <button
                  type="button"
                  onClick={() => setOpenId(isOpen ? null : item.id)}
                  aria-expanded={isOpen}
                  className="w-full px-5 sm:px-6 py-4 text-left flex items-start justify-between gap-4 hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors cursor-pointer"
                >
                  <div className="space-y-1 min-w-0">
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {item.categoryLabel}
                    </p>
                    <h2 className="text-sm sm:text-base font-semibold text-slate-900 dark:text-white leading-snug">
                      {item.question}
                    </h2>
                  </div>
                  <ChevronDown
                    className={`w-4 h-4 text-slate-400 shrink-0 mt-1 transition-transform duration-150 ${
                      isOpen ? 'rotate-180 text-slate-900 dark:text-[#FACC15]' : ''
                    }`}
                  />
                </button>
                {isOpen && (
                  <div className="px-5 sm:px-6 pb-5 text-sm text-slate-600 dark:text-slate-300 leading-relaxed max-w-3xl">
                    {item.answer}
                  </div>
                )}
              </div>
            );
          })
        )}
      </section>

      {/* Support Contact Footer Strip */}
      <section className="border-t border-slate-200 dark:border-slate-800 pt-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <h2 className="text-sm font-bold text-slate-900 dark:text-white">
            Still need assistance?
          </h2>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600 dark:text-slate-400">
            <a
              href={`mailto:${supportEmail}`}
              className="inline-flex items-center gap-1.5 hover:text-slate-900 dark:hover:text-white"
            >
              <Mail className="w-3.5 h-3.5" />
              {supportEmail}
            </a>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1.5">
              <Phone className="w-3.5 h-3.5" />
              {supportPhone}
            </span>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5" />
              {supportHours}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate({ view: 'passes' })}
            className="px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg cursor-pointer whitespace-nowrap"
          >
            View Passes
          </button>
          <button
            type="button"
            onClick={() => onNavigate({ view: 'rivals' })}
            className="px-3.5 py-2 text-xs font-semibold text-[#0F172A] bg-[#FACC15] hover:bg-[#EAB308] rounded-lg cursor-pointer whitespace-nowrap"
          >
            Find Rivals
          </button>
        </div>
      </section>
    </div>
  );
}
