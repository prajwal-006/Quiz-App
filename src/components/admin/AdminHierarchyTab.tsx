import { useMemo, useState } from 'react';
import {
  Activity,
  Award,
  Check,
  ChevronRight,
  Crown,
  Edit3,
  Eye,
  GitBranch,
  Search,
  Shield,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  deleteAdminHierarchyMember,
  upsertAdminHierarchyMember,
} from '../../lib/platformService';
import {
  blockDigitsKeyDown,
  NAME_RULE_HINT,
  sanitizeNameInput,
} from '../../lib/inputValidation';
import {
  ADMIN_PERMISSION_META,
  ALL_ADMIN_PERMISSIONS,
  BOOTSTRAP_ADMIN_EMAIL,
  GOVERNANCE_TIERS,
  formatDateShort,
  getGovernanceTierMeta,
  type AdminAccessContext,
  type AdminAuditLog,
  type AdminHierarchyMember,
  type AdminPermission,
  type GovernanceLevel,
} from '../../types/platform';
import { DoubleConfirmModal, type DoubleConfirmSpec } from './DoubleConfirmModal';

interface AdminHierarchyTabProps {
  adminAccess: AdminAccessContext;
  members: AdminHierarchyMember[];
  auditLogs: AdminAuditLog[];
  onNotify: (msg: string, tone?: 'success' | 'error') => void;
}

interface MemberDraft {
  existingMember: AdminHierarchyMember | null;
  email: string;
  displayName: string;
  roleTitle: string;
  targetLevel: GovernanceLevel;
  permissions: AdminPermission[];
  isActive: boolean;
}

function getTierBadgeStyle(level: number, isFounder: boolean): string {
  if (level === 0 && isFounder) {
    return 'bg-[#161E35] text-amber-300 border border-amber-400/40';
  }
  if (level === 0) {
    return 'bg-amber-50 text-[#B45309] border border-amber-200';
  }
  if (level === 1) {
    return 'bg-indigo-50 text-[#4338CA] border border-indigo-200';
  }
  if (level === 2) {
    return 'bg-teal-50 text-[#0F766E] border border-teal-200';
  }
  return 'bg-slate-100 text-slate-700 border border-slate-200';
}

export function AdminHierarchyTab({
  adminAccess,
  members,
  auditLogs,
  onNotify,
}: AdminHierarchyTabProps) {
  const [subView, setSubView] = useState<'tree' | 'audit'>('tree');
  const [draft, setDraft] = useState<MemberDraft | null>(null);
  const [saving, setSaving] = useState(false);
  const [doubleConfirm, setDoubleConfirm] = useState<DoubleConfirmSpec | null>(null);

  // Audit filter state
  const [auditScope, setAuditScope] = useState<'all_below' | 'direct' | 'mine'>('all_below');
  const [auditActorFilter, setAuditActorFilter] = useState<string>('all');
  const [auditSearch, setAuditSearch] = useState('');

  const myEmail = adminAccess.email.toLowerCase();
  const myGovernanceLevel = (
    adminAccess.isRootOwner || adminAccess.level === 0
      ? 0
      : adminAccess.level === 1
      ? 1
      : adminAccess.level === 2
      ? 2
      : 3
  ) as GovernanceLevel;
  const myTierMeta = getGovernanceTierMeta(myGovernanceLevel, Boolean(adminAccess.isPrimaryFounder));
  const allowedTargetLevels = myTierMeta.canDelegateTo;

  const canDelegate =
    allowedTargetLevels.length > 0 &&
    (adminAccess.isRootOwner || adminAccess.permissions.includes('manage_team'));

  // Permissions the currently logged-in admin is allowed to grant to subordinates
  const delegatablePermissions = useMemo(() => {
    if (adminAccess.isRootOwner || myGovernanceLevel === 0) return ALL_ADMIN_PERMISSIONS;
    const mine = new Set(adminAccess.permissions);
    return ALL_ADMIN_PERMISSIONS.filter((p) => mine.has(p));
  }, [adminAccess, myGovernanceLevel]);

  // Build normalized hierarchy list ensuring Primary Founder appears cleanly at Level 0
  const normalizedMembers = useMemo(() => {
    const map = new Map<string, AdminHierarchyMember>();
    for (const m of members) {
      map.set(m.email.toLowerCase(), {
        ...m,
        email: m.email.toLowerCase(),
        parentEmail: (m.parentEmail || '').toLowerCase(),
        ancestorPath: (m.ancestorPath || []).map((e) => e.toLowerCase()),
      });
    }
    const rootEmail = BOOTSTRAP_ADMIN_EMAIL.toLowerCase();
    if ((adminAccess.isRootOwner || myGovernanceLevel === 0) && !map.has(rootEmail)) {
      map.set(rootEmail, {
        id: rootEmail,
        email: rootEmail,
        displayName:
          myEmail === rootEmail ? adminAccess.displayName || 'Vault Founder' : 'Vault Founder',
        roleTitle: 'Vault Founder (Primary Owner)',
        level: 0,
        parentEmail: '',
        ancestorPath: [],
        permissions: [...ALL_ADMIN_PERMISSIONS],
        isActive: true,
        createdBy: rootEmail,
      });
    }
    return Array.from(map.values()).sort(
      (a, b) =>
        a.level - b.level ||
        (a.email === rootEmail ? -1 : b.email === rootEmail ? 1 : a.email.localeCompare(b.email))
    );
  }, [members, adminAccess, myGovernanceLevel, myEmail]);

  const tierCounts = useMemo(() => {
    const counts: Record<GovernanceLevel, number> = { 0: 0, 1: 0, 2: 0, 3: 0 };
    for (const m of normalizedMembers) {
      if (!m.isActive) continue;
      const lvl = (m.level <= 0 ? 0 : m.level === 1 ? 1 : m.level === 2 ? 2 : 3) as GovernanceLevel;
      counts[lvl] += 1;
    }
    return counts;
  }, [normalizedMembers]);

  const membersByParent = useMemo(() => {
    const map = new Map<string, AdminHierarchyMember[]>();
    for (const m of normalizedMembers) {
      const parentKey = m.parentEmail || '__root__';
      const arr = map.get(parentKey) || [];
      arr.push(m);
      map.set(parentKey, arr);
    }
    return map;
  }, [normalizedMembers]);

  // Tree roots visible to current admin: Owners see Founder + all Co-Owners; Admins see self subtree
  const visibleRoots = useMemo(() => {
    if (adminAccess.isRootOwner || myGovernanceLevel === 0) {
      const roots = normalizedMembers.filter(
        (m) => m.level === 0 || !m.parentEmail || !normalizedMembers.some((p) => p.email === m.parentEmail)
      );
      return roots.length > 0 ? roots : normalizedMembers.slice(0, 1);
    }
    const selfNode = normalizedMembers.find((m) => m.email === myEmail);
    if (selfNode) return [selfNode];
    return [
      {
        id: myEmail,
        email: myEmail,
        displayName: adminAccess.displayName || myEmail,
        roleTitle: adminAccess.roleTitle || myTierMeta.uniqueName,
        level: myGovernanceLevel,
        parentEmail: adminAccess.parentEmail,
        ancestorPath: adminAccess.ancestorPath,
        permissions: adminAccess.permissions,
        isActive: true,
        createdBy: adminAccess.parentEmail || BOOTSTRAP_ADMIN_EMAIL.toLowerCase(),
      },
    ];
  }, [normalizedMembers, adminAccess, myEmail, myGovernanceLevel, myTierMeta.uniqueName]);

  const directReportsCount = useMemo(
    () => normalizedMembers.filter((m) => m.parentEmail === myEmail && m.email !== myEmail).length,
    [normalizedMembers, myEmail]
  );

  const totalBelowMeCount = useMemo(
    () =>
      normalizedMembers.filter(
        (m) => m.email !== myEmail && (adminAccess.isRootOwner || m.ancestorPath.includes(myEmail))
      ).length,
    [normalizedMembers, myEmail, adminAccess.isRootOwner]
  );

  const canManageNode = (member: AdminHierarchyMember): boolean => {
    if (!canDelegate) return false;
    if (member.email === myEmail) return false;
    if (member.email === BOOTSTRAP_ADMIN_EMAIL.toLowerCase()) return false;
    if (adminAccess.isRootOwner || myGovernanceLevel === 0) return true;
    return member.level > myGovernanceLevel && member.ancestorPath.includes(myEmail);
  };

  const openAppointForm = (presetLevel?: GovernanceLevel) => {
    const defaultLevel: GovernanceLevel =
      presetLevel !== undefined && allowedTargetLevels.includes(presetLevel)
        ? presetLevel
        : allowedTargetLevels[0] ?? 1;
    const tierInfo = getGovernanceTierMeta(defaultLevel, false);
    const starterPerms: AdminPermission[] =
      defaultLevel === 0
        ? [...ALL_ADMIN_PERMISSIONS]
        : delegatablePermissions.includes('manage_questions')
        ? ['view_overview', 'manage_questions']
        : delegatablePermissions.filter((p) => !(defaultLevel === 3 && p === 'manage_team')).slice(0, 2);

    setDraft({
      existingMember: null,
      email: '',
      displayName: '',
      roleTitle: tierInfo.uniqueName,
      targetLevel: defaultLevel,
      permissions: starterPerms,
      isActive: true,
    });
    setSubView('tree');
  };

  const openEditForm = (member: AdminHierarchyMember) => {
    const lvl = (
      member.level <= 0 ? 0 : member.level === 1 ? 1 : member.level === 2 ? 2 : 3
    ) as GovernanceLevel;
    setDraft({
      existingMember: member,
      email: member.email,
      displayName: member.displayName,
      roleTitle: member.roleTitle,
      targetLevel: lvl,
      permissions:
        lvl === 0
          ? [...ALL_ADMIN_PERMISSIONS]
          : member.permissions.filter(
              (p) => delegatablePermissions.includes(p) && !(lvl === 3 && p === 'manage_team')
            ),
      isActive: member.isActive,
    });
    setSubView('tree');
  };

  const handleDraftLevelChange = (nextLevel: GovernanceLevel) => {
    if (!draft) return;
    const prevTierDefault = getGovernanceTierMeta(draft.targetLevel, false).uniqueName;
    const nextTierInfo = getGovernanceTierMeta(nextLevel, false);
    const shouldUpdateTitle =
      !draft.roleTitle.trim() || draft.roleTitle.trim() === prevTierDefault;

    let nextPerms = draft.permissions;
    if (nextLevel === 0) {
      nextPerms = [...ALL_ADMIN_PERMISSIONS];
    } else if (nextLevel === 3) {
      nextPerms = draft.permissions.filter((p) => p !== 'manage_team');
    } else if (draft.targetLevel === 0) {
      // Stepping down from Co-Owner preset to Admin: keep a sensible starter subset
      nextPerms = delegatablePermissions.filter((p) => p !== 'manage_team');
    }

    setDraft({
      ...draft,
      targetLevel: nextLevel,
      roleTitle: shouldUpdateTitle ? nextTierInfo.uniqueName : draft.roleTitle,
      permissions: nextPerms,
    });
  };

  const toggleDraftPermission = (perm: AdminPermission) => {
    if (!draft || draft.targetLevel === 0) return;
    if (draft.targetLevel === 3 && perm === 'manage_team') return;
    const exists = draft.permissions.includes(perm);
    const next = exists
      ? draft.permissions.filter((p) => p !== perm)
      : [...draft.permissions, perm];
    setDraft({ ...draft, permissions: next });
  };

  const handleSaveMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft) return;
    setSaving(true);
    try {
      const finalPerms =
        draft.targetLevel === 0
          ? [...ALL_ADMIN_PERMISSIONS]
          : draft.targetLevel === 3
          ? draft.permissions.filter((p) => p !== 'manage_team')
          : draft.permissions;

      await upsertAdminHierarchyMember({
        actor: adminAccess,
        email: draft.email,
        displayName: draft.displayName,
        roleTitle: draft.roleTitle,
        targetLevel: draft.targetLevel,
        permissions: finalPerms,
        isActive: draft.isActive,
        existingMember: draft.existingMember,
      });

      const targetMeta = getGovernanceTierMeta(draft.targetLevel, false);
      onNotify(
        draft.existingMember
          ? `Updated ${targetMeta.shortBadge} access for ${draft.displayName || draft.email}.`
          : `Appointed ${draft.displayName || draft.email} as ${targetMeta.shortBadge} (${targetMeta.uniqueName}).`
      );
      setDraft(null);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not save hierarchy member.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const requestDeleteMember = (member: AdminHierarchyMember) => {
    const tierInfo = getGovernanceTierMeta(member.level, false);
    setDoubleConfirm({
      tone: 'danger',
      step1Title: `Remove ${member.displayName} (${tierInfo.shortBadge})`,
      step1Question: `Are you sure you want to remove "${member.displayName}" (${member.email}) from ${tierInfo.shortBadge} · ${tierInfo.uniqueName}? They will immediately become a standard Learner account.`,
      step1Details: [
        { label: 'Member', value: `${member.displayName} (${member.email})` },
        { label: 'Authority Tier', value: `${tierInfo.shortBadge} · ${member.roleTitle}` },
        { label: 'Assigned Rights', value: `${member.permissions.length} permission(s)` },
      ],
      step1NextLabel: 'Yes, Continue to Final Check',
      step2Title: 'Final Security Confirmation',
      step2Warning: `Removing ${member.email} revokes all ${member.permissions.length} admin permission(s) immediately.`,
      step2Impacts: [
        'Admin Console access is revoked immediately on next action or reload.',
        'Historical audit logs of their past changes remain preserved for upward supervision.',
        'You can re-appoint them to any permitted tier later if needed.',
      ],
      step2AcknowledgeLabel: `I confirm I want to revoke ${tierInfo.shortBadge} access for ${member.email}.`,
      step2ConfirmLabel: `Remove ${tierInfo.shortBadge}`,
      onConfirm: async () => {
        try {
          await deleteAdminHierarchyMember(member.email);
          onNotify(`Removed ${member.email} from the governance hierarchy.`);
        } catch (err) {
          onNotify(err instanceof Error ? err.message : 'Could not remove member.', 'error');
        }
      },
    });
  };

  // Audit Log Filtering
  const filteredAuditLogs = useMemo(() => {
    const q = auditSearch.trim().toLowerCase();
    return auditLogs.filter((log) => {
      const actorLower = (log.actorEmail || '').toLowerCase();
      const parentLower = (log.parentEmail || '').toLowerCase();
      if (auditScope === 'direct') {
        if (parentLower !== myEmail) return false;
      } else if (auditScope === 'mine') {
        if (actorLower !== myEmail) return false;
      } else {
        if (!adminAccess.isRootOwner && actorLower === myEmail) return false;
      }

      if (auditActorFilter !== 'all' && actorLower !== auditActorFilter) return false;
      if (!q) return true;
      return (
        log.actorName.toLowerCase().includes(q) ||
        log.actorEmail.toLowerCase().includes(q) ||
        log.action.toLowerCase().includes(q) ||
        log.targetLabel.toLowerCase().includes(q) ||
        log.details.toLowerCase().includes(q)
      );
    });
  }, [auditLogs, auditScope, auditActorFilter, auditSearch, myEmail, adminAccess.isRootOwner]);

  const auditActorOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const log of auditLogs) {
      const isFounder = log.actorEmail.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL.toLowerCase();
      const tier = getGovernanceTierMeta(log.actorLevel, isFounder);
      map.set(log.actorEmail.toLowerCase(), `${log.actorName} (${tier.shortBadge})`);
    }
    return Array.from(map.entries());
  }, [auditLogs]);

  // Recursive visual node renderer
  const renderHierarchyNode = (member: AdminHierarchyMember, depth: number) => {
    // Avoid nesting Co-Owners under Founder visually so all Owners sit cleanly at the top level
    const children = (membersByParent.get(member.email) || []).filter(
      (c) => c.email !== member.email && !(member.level === 0 && c.level === 0)
    );
    const isMe = member.email === myEmail;
    const isPrimaryFounder = member.email === BOOTSTRAP_ADMIN_EMAIL.toLowerCase();
    const tierInfo = getGovernanceTierMeta(member.level, isPrimaryFounder);
    const editable = canManageNode(member);

    return (
      <div key={member.email} className="space-y-2.5">
        <div
          style={{ marginLeft: `${Math.min(depth, 3) * 20}px` }}
          className={`bg-white border rounded-xl p-4 transition-colors ${
            isMe
              ? 'border-[#4F46E5] bg-indigo-50/20'
              : 'border-slate-200 hover:border-slate-300'
          }`}
        >
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
            <div className="space-y-1.5 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-semibold rounded-md ${getTierBadgeStyle(
                    member.level,
                    isPrimaryFounder
                  )}`}
                >
                  {member.level === 0 ? (
                    <Crown className="w-3 h-3" />
                  ) : member.level === 1 ? (
                    <Award className="w-3 h-3" />
                  ) : (
                    <ShieldCheck className="w-3 h-3" />
                  )}
                  {tierInfo.shortBadge}
                </span>
                <span className="text-sm font-bold text-slate-900">{member.displayName}</span>
                {isMe && (
                  <span className="text-[11px] font-semibold text-[#4F46E5]">(You)</span>
                )}
                <span className="text-xs text-slate-500">· {member.roleTitle}</span>
                {!member.isActive && (
                  <span className="text-[10px] font-bold uppercase text-[#DC2626] bg-red-50 px-1.5 py-0.5 rounded">
                    Paused
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 font-mono">
                <span>{member.email}</span>
                {member.parentEmail && (
                  <>
                    <span className="text-slate-300">·</span>
                    <span className="font-sans text-[11px] text-slate-500">
                      {member.level === 0 ? 'Appointed by' : 'Reports to'}{' '}
                      <strong className="text-slate-700">{member.parentEmail}</strong>
                    </span>
                  </>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                {member.level === 0 ? (
                  <span className="text-[11px] font-semibold text-[#B45309] bg-amber-50/70 border border-amber-200/80 px-2.5 py-0.5 rounded-md">
                    Unrestricted Owner Authority · Can appoint Co-Owners &amp; All Admin Tiers
                  </span>
                ) : (
                  member.permissions.map((perm) => (
                    <span
                      key={perm}
                      className="px-2 py-0.5 text-[11px] font-medium bg-slate-50 text-slate-700 border border-slate-200 rounded-md"
                    >
                      {ADMIN_PERMISSION_META[perm]?.label || perm}
                    </span>
                  ))
                )}
              </div>
            </div>

            {editable && (
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => openEditForm(member)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-[#4F46E5] bg-indigo-50 hover:bg-indigo-100 rounded-lg cursor-pointer"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  Edit Access
                </button>
                <button
                  type="button"
                  onClick={() => requestDeleteMember(member)}
                  className="p-1.5 text-slate-400 hover:text-[#DC2626] hover:bg-red-50 rounded-lg cursor-pointer"
                  title={`Remove ${tierInfo.shortBadge}`}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>
        </div>

        {children.length > 0 && (
          <div className="space-y-2.5 border-l border-slate-200 ml-3 pl-2">
            {children.map((child) => renderHierarchyNode(child, depth + 1))}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900">
            Command Hierarchy &amp; Governance
          </h2>
          <p className="text-sm text-slate-600 mt-0.5">
            Owners can appoint unlimited Co-Owners plus a structured 3-tier admin team (Level 3,
            Level 2, Level 1 Admins). All regular learners sit cleanly below Level 1 Admins.
          </p>
        </div>

        {canDelegate && (
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {myGovernanceLevel === 0 && (
              <button
                type="button"
                onClick={() => openAppointForm(0)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#92400E] bg-amber-50 hover:bg-amber-100 border border-amber-200 rounded-lg cursor-pointer whitespace-nowrap"
              >
                <Crown className="w-3.5 h-3.5 text-[#D97706]" />
                Add Co-Owner
              </button>
            )}
            <button
              type="button"
              onClick={() =>
                openAppointForm(
                  myGovernanceLevel === 0 ? 1 : allowedTargetLevels[0] ?? 3
                )
              }
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#4F46E5] hover:bg-[#4338CA] rounded-lg cursor-pointer whitespace-nowrap"
            >
              <UserPlus className="w-4 h-4" />
              Appoint Admin
            </button>
          </div>
        )}
      </div>

      {/* 4-Tier Governance Pyramid Ladder */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-3">
        {([0, 1, 2, 3] as GovernanceLevel[]).map((lvl) => {
          const meta = GOVERNANCE_TIERS[lvl];
          const isMine = myGovernanceLevel === lvl;
          const canAddThisTier = canDelegate && allowedTargetLevels.includes(lvl);
          return (
            <div
              key={lvl}
              className={`bg-white border rounded-xl p-4 flex flex-col justify-between gap-2 ${
                isMine ? 'border-[#4F46E5] ring-1 ring-indigo-500/15' : 'border-slate-200'
              }`}
            >
              <div className="space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-md ${getTierBadgeStyle(
                      lvl,
                      lvl === 0
                    )}`}
                  >
                    {lvl === 0 && <Crown className="w-3 h-3" />}
                    {meta.tierLabel}
                  </span>
                  <span className="font-mono text-sm font-bold text-slate-900 tabular-nums">
                    {tierCounts[lvl]}
                  </span>
                </div>
                <p className="text-xs font-bold text-slate-900 pt-0.5">{meta.uniqueName}</p>
                <p className="text-[11px] text-slate-500 leading-snug">
                  {lvl === 0
                    ? 'Unlimited Co-Owners · Full control'
                    : lvl === 1
                    ? 'Delegates to L2 & L1 Admins'
                    : lvl === 2
                    ? 'Delegates to L1 Admins'
                    : 'Frontline admin · No delegation'}
                </p>
              </div>
              {canAddThisTier && (
                <button
                  type="button"
                  onClick={() => openAppointForm(lvl)}
                  className="text-[11px] font-semibold text-[#4F46E5] hover:underline text-left cursor-pointer pt-1"
                >
                  + Appoint {lvl === 0 ? 'Co-Owner' : meta.tierLabel}
                </button>
              )}
            </div>
          );
        })}

        <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 flex flex-col justify-between gap-2">
          <div className="space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-md bg-white text-slate-600 border border-slate-200">
                <Users className="w-3 h-3" />
                Learners
              </span>
              <span className="text-[11px] font-semibold text-slate-500">Base Tier</span>
            </div>
            <p className="text-xs font-bold text-slate-800 pt-0.5">Standard Users</p>
            <p className="text-[11px] text-slate-500 leading-snug">
              Clean study experience only — admin tiers and labels stay invisible to learners.
            </p>
          </div>
        </div>
      </div>

      {/* Summary KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">Your Authority Tier</p>
          <p className="text-sm font-bold text-slate-900 mt-1 flex flex-wrap items-center gap-2">
            <span
              className={`text-[11px] font-semibold px-2 py-0.5 rounded-md ${getTierBadgeStyle(
                myGovernanceLevel,
                Boolean(adminAccess.isPrimaryFounder)
              )}`}
            >
              {myTierMeta.shortBadge}
            </span>
            <span>{adminAccess.roleTitle || myTierMeta.uniqueName}</span>
          </p>
          <p className="text-[11px] text-slate-500 mt-1">
            {myGovernanceLevel === 0
              ? 'Top Owner Authority — full visibility across all owners and admin tiers'
              : `Reports directly to ${adminAccess.parentEmail || BOOTSTRAP_ADMIN_EMAIL}`}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">Admins Supervised</p>
          <p className="font-mono text-2xl font-bold text-slate-900 tabular-nums mt-1">
            {totalBelowMeCount}{' '}
            <span className="font-sans text-xs font-normal text-slate-500">
              ({directReportsCount} direct report{directReportsCount === 1 ? '' : 's'})
            </span>
          </p>
          <p className="text-[11px] text-slate-500 mt-1">
            Gamification, content &amp; monetization rights can be delegated per person
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">Tracked Team Changes</p>
          <p className="font-mono text-2xl font-bold text-[#4F46E5] tabular-nums mt-1">
            {auditLogs.length}
          </p>
          <p className="text-[11px] text-slate-500 mt-1">
            Live immutable audit trail visible up the entire reporting chain
          </p>
        </div>
      </div>

      {/* Sub-View Switcher */}
      <div className="inline-flex bg-slate-100 p-1 rounded-lg border border-slate-200">
        <button
          type="button"
          onClick={() => setSubView('tree')}
          className={`inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold rounded-md cursor-pointer ${
            subView === 'tree' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
          }`}
        >
          <GitBranch className="w-3.5 h-3.5" />
          Hierarchy Tree ({normalizedMembers.length})
        </button>
        <button
          type="button"
          onClick={() => setSubView('audit')}
          className={`inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold rounded-md cursor-pointer ${
            subView === 'audit' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
          }`}
        >
          <Activity className="w-3.5 h-3.5" />
          Activity Monitor ({auditLogs.length})
        </button>
      </div>

      {/* Appoint / Edit Form */}
      {draft && (
        <form
          onSubmit={(e) => void handleSaveMember(e)}
          className="bg-white border border-[#4F46E5]/35 rounded-xl p-6 space-y-5"
        >
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                {draft.existingMember
                  ? `Edit Member: ${draft.existingMember.email}`
                  : `Appoint ${getGovernanceTierMeta(draft.targetLevel, false).shortBadge}`}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                They sign in with this Google or verified Email account and automatically receive
                the authority tier and modules selected below.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setDraft(null)}
              className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Authority Tier Picker */}
          <div className="space-y-2">
            <label className="block text-xs font-bold text-slate-900">
              Select Authority Tier
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              {allowedTargetLevels.map((lvl) => {
                const info = getGovernanceTierMeta(lvl, false);
                const selected = draft.targetLevel === lvl;
                return (
                  <button
                    key={lvl}
                    type="button"
                    onClick={() => handleDraftLevelChange(lvl)}
                    className={`text-left p-3 rounded-xl border transition-all cursor-pointer ${
                      selected
                        ? 'border-[#4F46E5] bg-indigo-50/50 ring-1 ring-indigo-500/20'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-xs font-bold text-slate-900">{info.shortBadge}</span>
                      {lvl === 0 && <Crown className="w-3.5 h-3.5 text-[#D97706]" />}
                    </div>
                    <p className="text-[11px] font-semibold text-[#4F46E5] mt-0.5">
                      {info.uniqueName}
                    </p>
                    <p className="text-[11px] text-slate-500 leading-snug mt-1">
                      {lvl === 0
                        ? 'Full owner control · Can add Co-Owners & Admins'
                        : lvl === 1
                        ? 'Senior admin · Can delegate to L2 & L1'
                        : lvl === 2
                        ? 'Operations admin · Can delegate to L1'
                        : 'Frontline admin · Directly above Learners'}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Account Email Address
              </label>
              <input
                type="email"
                required
                disabled={Boolean(draft.existingMember)}
                value={draft.email}
                onChange={(e) => setDraft({ ...draft, email: e.target.value })}
                placeholder="teammate@gmail.com"
                className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg disabled:bg-slate-50 focus:outline-none focus:border-[#4F46E5]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Full Name{' '}
                <span className="font-normal text-[10px] text-slate-500">({NAME_RULE_HINT})</span>
              </label>
              <input
                type="text"
                required
                pattern="[^\d]{2,80}"
                title={NAME_RULE_HINT}
                value={draft.displayName}
                onKeyDown={blockDigitsKeyDown}
                onChange={(e) =>
                  setDraft({ ...draft, displayName: sanitizeNameInput(e.target.value) })
                }
                placeholder="e.g., Arjun Mehta"
                className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#4F46E5]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Display Title
              </label>
              <input
                type="text"
                required
                value={draft.roleTitle}
                onChange={(e) => setDraft({ ...draft, roleTitle: e.target.value })}
                placeholder={getGovernanceTierMeta(draft.targetLevel, false).uniqueName}
                className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#4F46E5]"
              />
            </div>
          </div>

          {/* Permissions Matrix */}
          {draft.targetLevel === 0 ? (
            <div className="bg-amber-50/70 border border-amber-200 rounded-xl p-4 flex items-start gap-3">
              <Crown className="w-4 h-4 text-[#D97706] shrink-0 mt-0.5" />
              <div className="text-xs text-amber-950 space-y-1">
                <p className="font-bold">Unrestricted Co-Owner Authority</p>
                <p className="text-amber-900/90 leading-relaxed">
                  Co-Owners automatically receive all {ALL_ADMIN_PERMISSIONS.length} platform
                  permissions, including Journey Track &amp; Gamification, Monetization, AI Question
                  Factory, and the ability to appoint additional Co-Owners and Level 3 / Level 2 /
                  Level 1 Admins. The Primary Founder account can never be edited or removed.
                </p>
              </div>
            </div>
          ) : (
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-bold text-slate-900">
                  Delegate Permissions (Strict Subset of Your Rights)
                </p>
                <div className="flex items-center gap-2 text-[11px]">
                  <button
                    type="button"
                    onClick={() =>
                      setDraft({
                        ...draft,
                        permissions: delegatablePermissions.filter(
                          (p) => !(draft.targetLevel === 3 && p === 'manage_team')
                        ),
                      })
                    }
                    className="font-semibold text-[#4F46E5] hover:underline cursor-pointer"
                  >
                    Select All Allowed
                  </button>
                  <span className="text-slate-300">|</span>
                  <button
                    type="button"
                    onClick={() => setDraft({ ...draft, permissions: [] })}
                    className="text-slate-500 hover:text-slate-800 cursor-pointer"
                  >
                    Clear
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {delegatablePermissions.map((perm) => {
                  const meta = ADMIN_PERMISSION_META[perm];
                  const blockedAtLevel1 = draft.targetLevel === 3 && perm === 'manage_team';
                  const checked = !blockedAtLevel1 && draft.permissions.includes(perm);
                  return (
                    <label
                      key={perm}
                      className={`flex items-start gap-2.5 p-3 rounded-lg border transition-colors ${
                        blockedAtLevel1
                          ? 'border-slate-200 bg-slate-50 opacity-60 cursor-not-allowed'
                          : checked
                          ? 'border-[#4F46E5] bg-indigo-50/40 cursor-pointer'
                          : 'border-slate-200 bg-white hover:border-slate-300 cursor-pointer'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        disabled={blockedAtLevel1}
                        onChange={() => toggleDraftPermission(perm)}
                        className="mt-0.5 accent-[#4F46E5]"
                      />
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-slate-900">
                          {meta.label}
                          {blockedAtLevel1 && (
                            <span className="ml-1.5 text-[10px] font-normal text-slate-500">
                              (Not available for Level 1 Admin)
                            </span>
                          )}
                        </p>
                        <p className="text-[11px] text-slate-500 leading-snug mt-0.5">
                          {meta.description}
                        </p>
                      </div>
                    </label>
                  );
                })}
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100">
            <label className="inline-flex items-center gap-2 text-xs cursor-pointer">
              <input
                type="checkbox"
                checked={draft.isActive}
                onChange={(e) => setDraft({ ...draft, isActive: e.target.checked })}
                className="accent-[#0D9488]"
              />
              <span className="font-semibold text-slate-800">
                Account Active (Uncheck to temporarily pause admin access)
              </span>
            </label>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setDraft(null)}
                className="px-4 py-2 text-xs font-semibold text-slate-600 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving || (draft.targetLevel !== 0 && draft.permissions.length === 0)}
                className="inline-flex items-center gap-1.5 px-5 py-2 text-xs font-semibold text-white bg-[#4F46E5] hover:bg-[#4338CA] disabled:opacity-50 rounded-lg cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" />
                {saving
                  ? 'Saving...'
                  : draft.existingMember
                  ? 'Save Access Rights'
                  : `Grant ${getGovernanceTierMeta(draft.targetLevel, false).shortBadge} Access`}
              </button>
            </div>
          </div>
        </form>
      )}

      {/* VIEW 1: VISUAL HIERARCHY TREE */}
      {subView === 'tree' && (
        <div className="space-y-3">
          {visibleRoots.map((root) => renderHierarchyNode(root, 0))}

          {totalBelowMeCount === 0 && canDelegate && (
            <div className="bg-slate-50 border border-dashed border-slate-300 rounded-xl p-6 text-center space-y-2">
              <UserCheck className="w-6 h-6 text-[#4F46E5] mx-auto" />
              <p className="text-sm font-semibold text-slate-900">
                No other owners or admins appointed yet
              </p>
              <p className="text-xs text-slate-600 max-w-lg mx-auto">
                Use <strong>Add Co-Owner</strong> to share full ownership with trusted partners, or{' '}
                <strong>Appoint Admin</strong> to assign Level 3 (Chief Commander), Level 2
                (Operations Director), or Level 1 (Track Moderator) admins with exact permissions—
                including Journey Track &amp; Gamification controls.
              </p>
            </div>
          )}

          {myGovernanceLevel === 3 && (
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 text-xs text-slate-600">
              As a <strong>Level 1 Admin (Track Moderator)</strong>, you operate directly above
              Learners and cannot appoint additional admin tiers.
            </div>
          )}
        </div>
      )}

      {/* VIEW 2: SUBORDINATE ACTIVITY MONITOR */}
      {subView === 'audit' && (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  {
                    id: 'all_below',
                    label:
                      adminAccess.isRootOwner || myGovernanceLevel === 0
                        ? 'All Activity'
                        : 'All Below Me',
                  },
                  { id: 'direct', label: 'Direct Reports Only' },
                  { id: 'mine', label: 'My Own Actions' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setAuditScope(tab.id)}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-lg border cursor-pointer ${
                    auditScope === tab.id
                      ? 'bg-[#161E35] text-white border-[#161E35]'
                      : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-white'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={auditActorFilter}
                onChange={(e) => setAuditActorFilter(e.target.value)}
                className="px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
              >
                <option value="all">All Team Members</option>
                {auditActorOptions.map(([email, label]) => (
                  <option key={email} value={email}>
                    {label}
                  </option>
                ))}
              </select>

              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={auditSearch}
                  onChange={(e) => setAuditSearch(e.target.value)}
                  placeholder="Search changes..."
                  className="pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-[#4F46E5]"
                />
              </div>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            {filteredAuditLogs.length === 0 ? (
              <div className="p-10 text-center space-y-2">
                <Eye className="w-6 h-6 text-slate-400 mx-auto" />
                <p className="text-sm font-semibold text-slate-800">
                  No tracked changes match this filter
                </p>
                <p className="text-xs text-slate-500">
                  Every change to tests, gamification tracks, free preview limits, banners, coupons,
                  users, or admin roles appears here live.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {filteredAuditLogs.map((log) => {
                  const isFounder =
                    log.actorEmail.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL.toLowerCase();
                  const tier = getGovernanceTierMeta(log.actorLevel, isFounder);
                  return (
                    <div
                      key={log.id}
                      className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs hover:bg-slate-50/70"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`text-[10px] font-semibold px-1.5 py-0.5 rounded ${getTierBadgeStyle(
                              log.actorLevel,
                              isFounder
                            )}`}
                          >
                            {tier.shortBadge}
                          </span>
                          <span className="font-bold text-slate-900">{log.actorName}</span>
                          <span className="text-slate-400">({log.actorEmail})</span>
                          <ChevronRight className="w-3 h-3 text-slate-400" />
                          <span className="font-semibold text-[#4F46E5]">{log.action}</span>
                          <span className="font-semibold text-slate-800 truncate">
                            &ldquo;{log.targetLabel}&rdquo;
                          </span>
                        </div>
                        {log.details && (
                          <p className="text-[11px] text-slate-500 pl-1">{log.details}</p>
                        )}
                      </div>

                      <div className="flex items-center gap-2 shrink-0 text-[11px] text-slate-400 font-mono">
                        <span className="px-2 py-0.5 bg-slate-50 border border-slate-200 rounded font-sans text-slate-600">
                          {log.category === 'system'
                            ? 'System'
                            : ADMIN_PERMISSION_META[log.category]?.label || log.category}
                        </span>
                        <span>{formatDateShort(log.createdAt)}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Security Rule Note */}
      <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 flex items-start gap-3 text-xs text-slate-600">
        <Shield className="w-4 h-4 text-[#4F46E5] shrink-0 mt-0.5" />
        <p className="leading-relaxed">
          <strong className="text-slate-800">Enforced in Firestore Security Rules &amp; Server:</strong>{' '}
          Owners can appoint unlimited Co-Owners and manage all 3 admin tiers. Admins can never
          self-promote, edit superiors, or grant rights they do not hold. Level 1 Admins sit
          directly above Learners and cannot appoint further admins.
        </p>
      </div>

      {/* 2-Step Confirmation Modal */}
      <DoubleConfirmModal spec={doubleConfirm} onClose={() => setDoubleConfirm(null)} />
    </div>
  );
}
