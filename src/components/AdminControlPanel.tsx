import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  ChevronRight,
  Crown,
  FileQuestion,
  Gift,
  GitBranch,
  Layers,
  LayoutDashboard,
  Megaphone,
  MessageCircle,
  MessageSquare,
  Palette,
  Search,
  ShieldCheck,
  Sparkles,
  Tag,
  Ticket,
  Trophy,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import {
  getGovernanceTierMeta,
  type AdminAccessContext,
  AdminAuditLog,
  AdminHierarchyMember,
  AdminPermission,
  BroadcastBanner,
  CouponCode,
  Exam,
  MockTest,
  PassPlan,
  PassPurchase,
  ReferralRecord,
  SiteSettings,
  Subject,
  TestAttempt,
  TestComment,
  UserProfile,
} from '../types/platform';
import { AdminAiArchitectTab } from './admin/AdminAiArchitectTab';
import { AdminAppearanceTab } from './admin/AdminAppearanceTab';
import { AdminBannersTab } from './admin/AdminBannersTab';
import { AdminChatbotTab } from './admin/AdminChatbotTab';
import { AdminCommentsTab } from './admin/AdminCommentsTab';
import { AdminCouponsTab } from './admin/AdminCouponsTab';
import { AdminCurriculumTab } from './admin/AdminCurriculumTab';
import { AdminGamificationTab } from './admin/AdminGamificationTab';
import { AdminHierarchyTab } from './admin/AdminHierarchyTab';
import { AdminOverviewTab } from './admin/AdminOverviewTab';
import { AdminPassPlansTab } from './admin/AdminPassPlansTab';
import { AdminQuestionBankTab } from './admin/AdminQuestionBankTab';
import { AdminQuestionFactoryTab } from './admin/AdminQuestionFactoryTab';
import { AdminReferralsTab } from './admin/AdminReferralsTab';
import { AdminUsersTab } from './admin/AdminUsersTab';

type AdminTabId =
  | 'overview'
  | 'ai_architect'
  | 'curriculum'
  | 'questions'
  | 'ai_factory'
  | 'plans'
  | 'coupons'
  | 'referrals'
  | 'banners'
  | 'comments'
  | 'chatbot'
  | 'users'
  | 'hierarchy'
  | 'gamification'
  | 'appearance';

type AdminWorkspaceId =
  | 'overview'
  | 'catalog'
  | 'monetization'
  | 'engagement'
  | 'people'
  | 'settings';

interface ToastMessage {
  id: number;
  message: string;
  tone: 'success' | 'error';
}

interface AdminControlPanelProps {
  adminAccess: AdminAccessContext;
  siteSettings: SiteSettings;
  passPlans: PassPlan[];
  coupons: CouponCode[];
  referrals: ReferralRecord[];
  banners: BroadcastBanner[];
  comments: TestComment[];
  hierarchyMembers: AdminHierarchyMember[];
  auditLogs: AdminAuditLog[];
  exams: Exam[];
  subjects: Subject[];
  tests: MockTest[];
  users: UserProfile[];
  passes: PassPurchase[];
  attempts: TestAttempt[];
  seeding: boolean;
  onExitAdmin: () => void;
  onSeedDemoData: () => void;
  onResetToBankHierarchy: () => void;
}

interface SubTabDef {
  id: AdminTabId;
  label: string;
  shortLabel: string;
  icon: typeof LayoutDashboard;
  requiredPerms: AdminPermission[];
  keywords: string;
}

interface WorkspaceDef {
  id: AdminWorkspaceId;
  title: string;
  subtitle: string;
  icon: typeof LayoutDashboard;
  tabs: SubTabDef[];
}

const ADMIN_WORKSPACES: WorkspaceDef[] = [
  {
    id: 'overview',
    title: 'Overview',
    subtitle: 'KPIs & quick setup',
    icon: LayoutDashboard,
    tabs: [
      {
        id: 'overview',
        label: 'Overview & KPIs',
        shortLabel: 'Overview',
        icon: LayoutDashboard,
        requiredPerms: ['view_overview'],
        keywords: 'dashboard metrics stats revenue kpis seed reset',
      },
    ],
  },
  {
    id: 'catalog',
    title: 'Catalog & Tests',
    subtitle: 'AI Architect, exams & bank',
    icon: Layers,
    tabs: [
      {
        id: 'ai_architect',
        label: 'AI Exam Architect & Review',
        shortLabel: 'AI Architect',
        icon: Sparkles,
        requiredPerms: ['manage_curriculum', 'manage_questions'],
        keywords: 'ai architect blueprint draft review quality gate clone regenerate gemini',
      },
      {
        id: 'curriculum',
        label: 'Exam Tree & Presets',
        shortLabel: 'Exam Tree',
        icon: Layers,
        requiredPerms: ['manage_curriculum'],
        keywords: 'exams subjects topics tests sbi clerk bank upsc ssc capf presets catalog',
      },
      {
        id: 'questions',
        label: 'Questions & Free Limits',
        shortLabel: 'Question Bank',
        icon: FileQuestion,
        requiredPerms: ['manage_questions'],
        keywords: 'question bank free limit locked questions mcq explanations',
      },
      {
        id: 'ai_factory',
        label: 'Bulk Question Factory',
        shortLabel: 'Bulk Factory',
        icon: Sparkles,
        requiredPerms: ['manage_questions'],
        keywords: 'auto generate bulk ai gemini factory trends',
      },
    ],
  },
  {
    id: 'monetization',
    title: 'Monetization',
    subtitle: 'Plans, coupons & referrals',
    icon: Ticket,
    tabs: [
      {
        id: 'plans',
        label: 'Pass Plans & Pricing',
        shortLabel: 'Pass Plans',
        icon: Ticket,
        requiredPerms: ['manage_plans'],
        keywords: 'pricing subscription pass checkout plans',
      },
      {
        id: 'coupons',
        label: 'Coupon Codes',
        shortLabel: 'Coupon Codes',
        icon: Tag,
        requiredPerms: ['manage_coupons'],
        keywords: 'promo discount voucher coupon',
      },
      {
        id: 'referrals',
        label: 'Refer & Earn',
        shortLabel: 'Refer & Earn',
        icon: Gift,
        requiredPerms: ['manage_referrals'],
        keywords: 'referral invite reward wallet bonus',
      },
    ],
  },
  {
    id: 'engagement',
    title: 'Engagement',
    subtitle: 'Banners, doubts & chat',
    icon: Megaphone,
    tabs: [
      {
        id: 'banners',
        label: 'Banners, Alerts & Ads',
        shortLabel: 'Banners & Ads',
        icon: Megaphone,
        requiredPerms: ['manage_banners'],
        keywords: 'announcement urgent ticker popup ad broadcast',
      },
      {
        id: 'comments',
        label: 'Comments & Doubts',
        shortLabel: 'Comments & Doubts',
        icon: MessageCircle,
        requiredPerms: ['manage_curriculum', 'manage_questions', 'manage_users'],
        keywords: 'student discussions replies moderation doubts',
      },
      {
        id: 'chatbot',
        label: 'Chatbot & Support',
        shortLabel: 'Chatbot & Support',
        icon: MessageSquare,
        requiredPerms: ['manage_chatbot'],
        keywords: 'support bot quick queries voice help',
      },
    ],
  },
  {
    id: 'people',
    title: 'Users & Access',
    subtitle: 'Learners, team & audit',
    icon: Users,
    tabs: [
      {
        id: 'users',
        label: 'Learners & Passes',
        shortLabel: 'Learners & Passes',
        icon: Users,
        requiredPerms: ['manage_users'],
        keywords: 'students accounts grant pass revoke phone email',
      },
      {
        id: 'hierarchy',
        label: 'Admin Hierarchy & Audit',
        shortLabel: 'Hierarchy & Audit',
        icon: GitBranch,
        requiredPerms: ['manage_team'],
        keywords: 'sub admin permissions tree roles audit logs team',
      },
    ],
  },
  {
    id: 'settings',
    title: 'Site Settings',
    subtitle: 'Gamification, branding & perms',
    icon: Palette,
    tabs: [
      {
        id: 'gamification',
        label: 'Journey Track & Gamification',
        shortLabel: 'Journey Track',
        icon: Trophy,
        requiredPerms: ['manage_gamification'],
        keywords: 'gamification track level points cruiser rocket mover stages',
      },
      {
        id: 'appearance',
        label: 'Site, Daily Dose & Permissions',
        shortLabel: 'Site & Permissions',
        icon: Palette,
        requiredPerms: ['manage_appearance'],
        keywords: 'hero tagline branding daily dose appearance permissions microphone',
      },
    ],
  },
];

export function AdminControlPanel({
  adminAccess,
  siteSettings,
  passPlans,
  coupons,
  referrals,
  banners,
  comments,
  hierarchyMembers,
  auditLogs,
  exams,
  subjects,
  tests,
  users,
  passes,
  attempts,
  seeding,
  onExitAdmin,
  onSeedDemoData,
  onResetToBankHierarchy,
}: AdminControlPanelProps) {
  const permSet = useMemo(() => new Set(adminAccess.permissions), [adminAccess.permissions]);
  const [navSearch, setNavSearch] = useState('');

  // Strictly filter workspaces & sub-tabs to what this admin / sub-admin is authorized to access
  const allowedWorkspaces = useMemo(() => {
    return ADMIN_WORKSPACES.map((ws) => ({
      ...ws,
      tabs: ws.tabs.filter(
        (tab) => adminAccess.isRootOwner || tab.requiredPerms.some((p) => permSet.has(p))
      ),
    })).filter((ws) => ws.tabs.length > 0);
  }, [adminAccess.isRootOwner, permSet]);

  const flatAllowedTabs = useMemo(
    () => allowedWorkspaces.flatMap((ws) => ws.tabs.map((tab) => ({ ...tab, workspaceId: ws.id, workspaceTitle: ws.title }))),
    [allowedWorkspaces]
  );

  const [activeTab, setActiveTab] = useState<AdminTabId>(
    () => flatAllowedTabs[0]?.id || 'overview'
  );
  const [lastTabByWorkspace, setLastTabByWorkspace] = useState<Partial<Record<AdminWorkspaceId, AdminTabId>>>({});
  const [focusedTestId, setFocusedTestId] = useState<string | undefined>(undefined);
  const [architectCommandSeed, setArchitectCommandSeed] = useState<string>('');
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  // Ensure activeTab is always within this admin's allowed set
  useEffect(() => {
    if (flatAllowedTabs.length === 0) return;
    if (!flatAllowedTabs.some((t) => t.id === activeTab)) {
      setActiveTab(flatAllowedTabs[0].id);
    }
  }, [flatAllowedTabs, activeTab]);

  const activeWorkspace = useMemo(() => {
    return (
      allowedWorkspaces.find((ws) => ws.tabs.some((t) => t.id === activeTab)) ||
      allowedWorkspaces[0]
    );
  }, [allowedWorkspaces, activeTab]);

  const activeSubTab = useMemo(() => {
    return activeWorkspace?.tabs.find((t) => t.id === activeTab) || activeWorkspace?.tabs[0];
  }, [activeWorkspace, activeTab]);

  const selectTab = useCallback(
    (tabId: AdminTabId) => {
      const targetWs = allowedWorkspaces.find((ws) => ws.tabs.some((t) => t.id === tabId));
      if (!targetWs) return;
      setActiveTab(tabId);
      setLastTabByWorkspace((prev) => ({ ...prev, [targetWs.id]: tabId }));
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [allowedWorkspaces]
  );

  const selectWorkspace = useCallback(
    (wsId: AdminWorkspaceId) => {
      const ws = allowedWorkspaces.find((item) => item.id === wsId);
      if (!ws || ws.tabs.length === 0) return;
      const remembered = lastTabByWorkspace[wsId];
      const nextTab =
        remembered && ws.tabs.some((t) => t.id === remembered) ? remembered : ws.tabs[0].id;
      setActiveTab(nextTab);
      setLastTabByWorkspace((prev) => ({ ...prev, [wsId]: nextTab }));
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [allowedWorkspaces, lastTabByWorkspace]
  );

  const searchMatches = useMemo(() => {
    const q = navSearch.trim().toLowerCase();
    if (!q) return [];
    return flatAllowedTabs.filter(
      (t) =>
        t.label.toLowerCase().includes(q) ||
        t.workspaceTitle.toLowerCase().includes(q) ||
        t.keywords.toLowerCase().includes(q)
    );
  }, [flatAllowedTabs, navSearch]);

  const unrepliedCommentsCount = useMemo(
    () => comments.filter((c) => !c.facultyReply?.trim()).length,
    [comments]
  );

  const publishedTestsCount = useMemo(
    () => tests.filter((t) => t.isPublished).length,
    [tests]
  );

  // Clean tabular badge counts per sub-tab and per workspace
  const tabCountMap: Partial<Record<AdminTabId, number>> = useMemo(
    () => ({
      curriculum: tests.length,
      comments: unrepliedCommentsCount || comments.length,
      banners: banners.filter((b) => b.isActive).length,
      plans: passPlans.filter((p) => p.isActive).length,
      coupons: coupons.filter((c) => c.isActive).length,
      referrals: referrals.length,
      users: users.length,
      hierarchy: hierarchyMembers.length,
    }),
    [
      tests.length,
      unrepliedCommentsCount,
      comments.length,
      banners,
      passPlans,
      coupons,
      referrals.length,
      users.length,
      hierarchyMembers.length,
    ]
  );

  const workspaceCountMap: Partial<Record<AdminWorkspaceId, { value: number; alert?: boolean }>> =
    useMemo(
      () => ({
        catalog: { value: tests.length },
        monetization: { value: passPlans.filter((p) => p.isActive).length + coupons.filter((c) => c.isActive).length },
        engagement: unrepliedCommentsCount > 0
          ? { value: unrepliedCommentsCount, alert: true }
          : { value: banners.filter((b) => b.isActive).length },
        people: { value: users.length },
      }),
      [tests.length, passPlans, coupons, unrepliedCommentsCount, banners, users.length]
    );

  const notify = useCallback((message: string, tone: 'success' | 'error' = 'success') => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setToasts((prev) => [...prev, { id, message, tone }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3600);
  }, []);

  const handleOpenQuestionBankForTest = (testId: string) => {
    if (!adminAccess.isRootOwner && !permSet.has('manage_questions')) {
      notify('You do not have Question Bank permission assigned.', 'error');
      return;
    }
    setFocusedTestId(testId);
    selectTab('questions');
  };

  return (
    <div className="w-full min-h-[calc(100vh-4rem)] flex flex-col lg:flex-row items-stretch bg-[#FFFDF7]">
      {/* FIXED / VIEWPORT-LOCKED DESKTOP ADMIN RAIL — 6 TIDY WORKSPACES */}
      <aside
        className="hidden lg:flex lg:flex-col w-68 shrink-0 bg-[#0F172A] text-slate-200 border-r border-slate-800 sticky top-16 h-[calc(100vh-4rem)] z-20"
        aria-label="Fixed admin console navigation"
      >
        {/* Role & Authority Identity Block (Visible ONLY to Owners & Admin Tiers) */}
        {(() => {
          const tierMeta = getGovernanceTierMeta(
            adminAccess.isRootOwner ? 0 : adminAccess.level,
            Boolean(adminAccess.isPrimaryFounder)
          );
          return (
            <div className="px-5 py-4 border-b border-white/10 space-y-3 shrink-0">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-2 text-xs font-bold text-white tracking-tight">
                  {adminAccess.isRootOwner || adminAccess.level === 0 ? (
                    <Crown className="w-4 h-4 text-amber-400 shrink-0" />
                  ) : (
                    <ShieldCheck className="w-4 h-4 text-indigo-300 shrink-0" />
                  )}
                  {tierMeta.shortBadge}
                </span>
                <span className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-white/10 text-indigo-200 truncate max-w-[110px]">
                  {tierMeta.tierLabel}
                </span>
              </div>

              <div className="space-y-0.5">
                <p className="text-xs font-semibold text-slate-100 truncate">
                  {adminAccess.roleTitle || tierMeta.uniqueName}
                </p>
                <p className="text-[11px] font-mono text-slate-400 truncate">{adminAccess.email}</p>
                {!adminAccess.isRootOwner && adminAccess.parentEmail && (
                  <p className="text-[11px] text-slate-400 truncate">
                    Reports to: {adminAccess.parentEmail}
                  </p>
                )}
              </div>

          {/* Instant Tool Finder */}
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={navSearch}
              onChange={(e) => setNavSearch(e.target.value)}
              placeholder="Jump to tool..."
              className="w-full pl-8 pr-8 py-1.5 text-xs bg-white/8 text-white placeholder:text-slate-400 border border-white/10 rounded-lg focus:outline-none focus:border-indigo-400"
            />
            {navSearch && (
              <button
                type="button"
                onClick={() => setNavSearch('')}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
          );
        })()}

        {/* Clean 6-Workspace Navigation (or Instant Search Results) */}
        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1.5">
          {navSearch.trim() ? (
            searchMatches.length === 0 ? (
              <p className="px-3 py-5 text-xs text-slate-400 text-center">
                No tools match &ldquo;{navSearch}&rdquo;
              </p>
            ) : (
              <div className="space-y-1">
                <p className="px-2.5 pb-1 text-[11px] font-semibold text-slate-400">
                  Matching tools ({searchMatches.length})
                </p>
                {searchMatches.map((item) => {
                  const Icon = item.icon;
                  const active = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        selectTab(item.id);
                        setNavSearch('');
                      }}
                      className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-left transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#4F46E5] text-white'
                          : 'text-slate-200 hover:bg-white/8 hover:text-white'
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0 text-indigo-300" />
                      <div className="min-w-0">
                        <p className="text-xs font-semibold truncate">{item.label}</p>
                        <p className="text-[10px] text-slate-400 truncate">{item.workspaceTitle}</p>
                      </div>
                    </button>
                  );
                })}
              </div>
            )
          ) : (
            allowedWorkspaces.map((ws) => {
              const Icon = ws.icon;
              const isSelected = activeWorkspace?.id === ws.id;
              const badge = workspaceCountMap[ws.id];
              return (
                <button
                  key={ws.id}
                  type="button"
                  onClick={() => selectWorkspace(ws.id)}
                  className={`w-full flex items-center justify-between gap-2.5 px-3.5 py-3 rounded-xl text-left transition-all cursor-pointer ${
                    isSelected
                      ? 'bg-[#FACC15] text-[#0F172A] shadow-sm font-bold'
                      : 'text-slate-300 hover:bg-white/8 hover:text-white'
                  }`}
                >
                  <span className="flex items-center gap-3 min-w-0">
                    <span
                      className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                        isSelected ? 'bg-[#0F172A]/12 text-[#0F172A]' : 'bg-white/6 text-slate-300'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                    </span>
                    <span className="min-w-0">
                      <span className="block text-[13px] font-bold leading-tight truncate">
                        {ws.title}
                      </span>
                      <span
                        className={`block text-[11px] truncate mt-0.5 ${
                          isSelected ? 'text-[#0F172A]/75' : 'text-slate-400'
                        }`}
                      >
                        {ws.subtitle}
                      </span>
                    </span>
                  </span>

                  {badge && badge.value > 0 && (
                    <span
                      className={`font-mono text-[11px] font-bold tabular-nums px-2 py-0.5 rounded-md shrink-0 ${
                        isSelected
                          ? 'bg-white/20 text-white'
                          : badge.alert
                          ? 'bg-amber-400/20 text-amber-300'
                          : 'bg-white/8 text-slate-300'
                      }`}
                    >
                      {badge.value}
                    </span>
                  )}
                </button>
              );
            })
          )}
        </nav>

        {/* Bottom Sticky Return to Learner Website Button */}
        <div className="p-3 border-t border-white/10 shrink-0">
          <button
            type="button"
            onClick={onExitAdmin}
            className="w-full inline-flex items-center justify-center gap-2 px-3 py-2.5 text-xs font-semibold text-slate-200 hover:text-white bg-white/8 hover:bg-white/14 rounded-xl transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Return to Learner Website
          </button>
        </div>
      </aside>

      {/* STICKY MOBILE / TABLET ADMIN BAR */}
      <div className="lg:hidden sticky top-16 z-20 w-full bg-[#161E35] text-white border-b border-slate-800">
        <div className="px-4 py-2.5 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold text-indigo-300 truncate">
              {
                getGovernanceTierMeta(
                  adminAccess.isRootOwner ? 0 : adminAccess.level,
                  Boolean(adminAccess.isPrimaryFounder)
                ).shortBadge
              }{' '}
              · {adminAccess.roleTitle || 'Administrator'}
            </p>
            <p className="text-xs font-semibold text-white truncate">
              {activeWorkspace?.title}
              {activeSubTab && activeWorkspace && activeWorkspace.tabs.length > 1
                ? ` / ${activeSubTab.shortLabel}`
                : ''}
            </p>
          </div>
          <select
            value={activeWorkspace?.id || 'overview'}
            onChange={(e) => selectWorkspace(e.target.value as AdminWorkspaceId)}
            aria-label="Switch admin workspace"
            className="px-3 py-1.5 text-xs font-semibold bg-white/10 text-white border border-white/15 rounded-lg shrink-0"
          >
            {allowedWorkspaces.map((ws) => (
              <option key={ws.id} value={ws.id} className="bg-[#161E35] text-white">
                {ws.title}
              </option>
            ))}
          </select>
        </div>

        {/* Mobile Segmented Sub-Tab Strip when current workspace has multiple tools */}
        {activeWorkspace && activeWorkspace.tabs.length > 1 && (
          <div className="px-4 pb-2.5 flex items-center gap-1.5 overflow-x-auto">
            {activeWorkspace.tabs.map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => selectTab(tab.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#4F46E5] text-white'
                      : 'bg-white/8 text-slate-300 hover:bg-white/14'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {tab.shortLabel}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* MAIN ADMIN CONTENT CANVAS WITH STICKY WORKSPACE HEADER & SEGMENTED SUB-TABS */}
      <main className="flex-1 min-w-0 flex flex-col">
        <div className="hidden lg:block bg-white/95 backdrop-blur-sm border-b border-slate-200/80 sticky top-16 z-10">
          {/* Top Breadcrumb & Live Glance Row */}
          <div className="flex items-center justify-between gap-6 px-8 py-3">
            <div className="flex items-center gap-2 text-xs min-w-0">
              <span className="font-semibold text-slate-400">Admin Console</span>
              <ChevronRight className="w-3.5 h-3.5 text-slate-300 shrink-0" />
              <span className="font-semibold text-slate-700">{activeWorkspace?.title}</span>
              {activeSubTab && activeWorkspace && activeWorkspace.tabs.length > 1 && (
                <>
                  <ChevronRight className="w-3.5 h-3.5 text-slate-300 shrink-0" />
                  <span className="font-bold text-[#4F46E5] truncate">{activeSubTab.label}</span>
                </>
              )}
            </div>

            <div className="flex items-center gap-4 text-xs text-slate-500 font-mono tabular-nums shrink-0">
              <span>
                Tests: <strong className="text-slate-900">{publishedTestsCount}</strong>
              </span>
              <span aria-hidden="true" className="text-slate-300">
                ·
              </span>
              <span>
                Learners: <strong className="text-slate-900">{users.length}</strong>
              </span>
              {unrepliedCommentsCount > 0 &&
                (adminAccess.isRootOwner ||
                  permSet.has('manage_curriculum') ||
                  permSet.has('manage_questions') ||
                  permSet.has('manage_users')) && (
                  <>
                    <span aria-hidden="true" className="text-slate-300">
                      ·
                    </span>
                    <button
                      type="button"
                      onClick={() => selectTab('comments')}
                      className="text-[#D97706] hover:underline font-sans font-semibold cursor-pointer"
                    >
                      {unrepliedCommentsCount} Unreplied Doubt{unrepliedCommentsCount === 1 ? '' : 's'}
                    </button>
                  </>
                )}
            </div>
          </div>

          {/* Sticky Segmented Sub-Tab Bar (only for multi-tool workspaces) */}
          {activeWorkspace && activeWorkspace.tabs.length > 1 && (
            <div className="px-8 pb-3 flex items-center gap-2">
              <div
                className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-100/90 border border-slate-200/70"
                role="tablist"
                aria-label={`${activeWorkspace.title} tools`}
              >
                {activeWorkspace.tabs.map((tab) => {
                  const Icon = tab.icon;
                  const active = activeTab === tab.id;
                  const count = tabCountMap[tab.id];
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => selectTab(tab.id)}
                      className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                        active
                          ? 'bg-[#0F172A] text-[#FACC15] shadow-xs'
                          : 'text-slate-600 hover:text-[#0F172A]'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5 shrink-0" />
                      <span>{tab.shortLabel}</span>
                      {typeof count === 'number' && count > 0 && (
                        <span
                          className={`font-mono text-[11px] tabular-nums px-1.5 py-0.2 rounded ${
                            active
                              ? 'bg-white/15 text-[#FACC15]'
                              : tab.id === 'comments' && unrepliedCommentsCount > 0
                              ? 'bg-amber-50 text-[#D97706] font-bold'
                              : 'bg-slate-200/70 text-slate-600'
                          }`}
                        >
                          {count}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Active Module Viewport */}
        <div className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-7">
          <AnimatePresence mode="wait">
            <motion.div
              key={activeTab}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
            >
              {activeTab === 'overview' && (
                <AdminOverviewTab
                  users={users}
                  passes={passes}
                  exams={exams}
                  subjects={subjects}
                  tests={tests}
                  attempts={attempts}
                  siteSettings={siteSettings}
                  seeding={seeding}
                  onSeedDemoData={onSeedDemoData}
                  onResetToBankHierarchy={onResetToBankHierarchy}
                />
              )}

              {activeTab === 'ai_architect' && (
                <AdminAiArchitectTab
                  exams={exams}
                  tests={tests}
                  initialCommand={architectCommandSeed}
                  onClearInitialCommand={() => setArchitectCommandSeed('')}
                  onOpenQuestionBankForTest={handleOpenQuestionBankForTest}
                  onNotify={notify}
                />
              )}

              {activeTab === 'curriculum' && (
                <AdminCurriculumTab
                  exams={exams}
                  subjects={subjects}
                  tests={tests}
                  onOpenQuestionBankForTest={handleOpenQuestionBankForTest}
                  onCloneAndRegenerateWithAi={(test) => {
                    const parentExam = exams.find((e) => e.id === test.examId);
                    setArchitectCommandSeed(
                      `Create a fresh variant of "${test.title}" for ${parentExam?.name || 'Competitive Exam'} with ${Math.max(10, Math.min(50, test.questionCount || 20))} brand-new questions, ${test.durationMinutes} minutes, +${test.positiveMarks}/-${test.negativeMarks} marking, ${test.allowSectionSwitching === false ? 'strict sectional locks' : 'free section switching'}, and exam-hall shortcuts.`
                    );
                    selectTab('ai_architect');
                  }}
                  onNotify={notify}
                />
              )}

              {activeTab === 'ai_factory' && (
                <AdminQuestionFactoryTab
                  exams={exams}
                  subjects={subjects}
                  tests={tests}
                  onOpenQuestionBankForTest={handleOpenQuestionBankForTest}
                  onNotify={notify}
                />
              )}

              {activeTab === 'questions' && (
                <AdminQuestionBankTab
                  exams={exams}
                  subjects={subjects}
                  tests={tests}
                  initialTestId={focusedTestId}
                  onNotify={notify}
                />
              )}

              {activeTab === 'comments' && (
                <AdminCommentsTab comments={comments} onNotify={notify} />
              )}

              {activeTab === 'banners' && (
                <AdminBannersTab banners={banners} coupons={coupons} onNotify={notify} />
              )}

              {activeTab === 'plans' && (
                <AdminPassPlansTab plans={passPlans} onNotify={notify} />
              )}

              {activeTab === 'coupons' && (
                <AdminCouponsTab coupons={coupons} onNotify={notify} />
              )}

              {activeTab === 'referrals' && (
                <AdminReferralsTab
                  siteSettings={siteSettings}
                  referrals={referrals}
                  onNotify={notify}
                />
              )}

              {activeTab === 'users' && (
                <AdminUsersTab
                  users={users}
                  plans={passPlans}
                  passes={passes}
                  attempts={attempts}
                  onNotify={notify}
                />
              )}

              {activeTab === 'hierarchy' && (
                <AdminHierarchyTab
                  adminAccess={adminAccess}
                  members={hierarchyMembers}
                  auditLogs={auditLogs}
                  onNotify={notify}
                />
              )}

              {activeTab === 'chatbot' && (
                <AdminChatbotTab siteSettings={siteSettings} onNotify={notify} />
              )}

              {activeTab === 'gamification' && (
                <AdminGamificationTab
                  siteSettings={siteSettings}
                  isOwner={adminAccess.isRootOwner || adminAccess.level === 0}
                  onNotify={notify}
                />
              )}

              {activeTab === 'appearance' && (
                <AdminAppearanceTab siteSettings={siteSettings} tests={tests} onNotify={notify} />
              )}
            </motion.div>
          </AnimatePresence>
        </div>
      </main>

      {/* Instant Inline Toast Stack */}
      <div className="fixed bottom-20 right-5 z-50 flex flex-col gap-2 max-w-sm pointer-events-none">
        <AnimatePresence>
          {toasts.map((t) => (
            <motion.div
              key={t.id}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 8 }}
              className={`pointer-events-auto flex items-center gap-2.5 px-4 py-3 rounded-xl border shadow-lg text-xs font-semibold ${
                t.tone === 'error'
                  ? 'bg-red-50 border-red-200 text-[#DC2626]'
                  : 'bg-[#161E35] border-slate-700/80 text-white'
              }`}
            >
              {t.tone === 'error' ? (
                <XCircle className="w-4 h-4 shrink-0" />
              ) : (
                <CheckCircle2 className="w-4 h-4 text-[#14B8A6] shrink-0" />
              )}
              <span>{t.message}</span>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </div>
  );
}
