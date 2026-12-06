import { useMemo, useState } from 'react';
import {
  Activity,
  Check,
  ChevronRight,
  Crown,
  Edit3,
  Eye,
  GitBranch,
  Search,
  Shield,
  Trash2,
  UserCheck,
  UserPlus,
  X,
} from 'lucide-react';
import {
  deleteAdminHierarchyMember,
  upsertAdminHierarchyMember,
} from '../../lib/platformService';
import {
  ADMIN_PERMISSION_META,
  ALL_ADMIN_PERMISSIONS,
  BOOTSTRAP_ADMIN_EMAIL,
  formatDateShort,
  type AdminAccessContext,
  type AdminAuditLog,
  type AdminHierarchyMember,
  type AdminPermission,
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
  permissions: AdminPermission[];
  isActive: boolean;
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
  const canDelegate =
    adminAccess.isRootOwner || adminAccess.permissions.includes('manage_team');

  // Permissions the currently logged-in admin is allowed to grant to subordinates
  const delegatablePermissions = useMemo(() => {
    if (adminAccess.isRootOwner) return ALL_ADMIN_PERMISSIONS;
    const mine = new Set(adminAccess.permissions);
    return ALL_ADMIN_PERMISSIONS.filter((p) => mine.has(p));
  }, [adminAccess]);

  // Build normalized hierarchy list ensuring Root Owner appears cleanly at Level 0 when viewing as Root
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
    if (adminAccess.isRootOwner && !map.has(BOOTSTRAP_ADMIN_EMAIL.toLowerCase())) {
      const rootEmail = BOOTSTRAP_ADMIN_EMAIL.toLowerCase();
      map.set(rootEmail, {
        id: rootEmail,
        email: rootEmail,
        displayName: adminAccess.displayName || 'Root Owner',
        roleTitle: 'Super Admin (Owner)',
        level: 0,
        parentEmail: '',
        ancestorPath: [],
        permissions: [...ALL_ADMIN_PERMISSIONS],
        isActive: true,
        createdBy: rootEmail,
      });
    }
    return Array.from(map.values()).sort(
      (a, b) => a.level - b.level || a.email.localeCompare(b.email)
    );
  }, [members, adminAccess]);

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

  // Identify tree roots visible to this user (L0 for Root Owner; self for a Sub-Admin)
  const visibleRoots = useMemo(() => {
    if (adminAccess.isRootOwner) {
      const roots = normalizedMembers.filter((m) => m.level === 0 || !m.parentEmail);
      return roots.length > 0 ? roots : normalizedMembers.slice(0, 1);
    }
    const selfNode = normalizedMembers.find((m) => m.email === myEmail);
    if (selfNode) return [selfNode];
    return [
      {
        id: myEmail,
        email: myEmail,
        displayName: adminAccess.displayName || myEmail,
        roleTitle: adminAccess.roleTitle || `Level ${adminAccess.level} Sub-Admin`,
        level: adminAccess.level,
        parentEmail: adminAccess.parentEmail,
        ancestorPath: adminAccess.ancestorPath,
        permissions: adminAccess.permissions,
        isActive: true,
        createdBy: adminAccess.parentEmail || BOOTSTRAP_ADMIN_EMAIL.toLowerCase(),
      },
    ];
  }, [normalizedMembers, adminAccess, myEmail]);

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
    if (adminAccess.isRootOwner) return true;
    return member.ancestorPath.includes(myEmail);
  };

  const openNewSubAdminForm = () => {
    const starterPerms: AdminPermission[] = delegatablePermissions.includes('manage_questions')
      ? ['manage_questions']
      : delegatablePermissions.slice(0, 1);
    setDraft({
      existingMember: null,
      email: '',
      displayName: '',
      roleTitle: `Level ${Math.min(10, adminAccess.level + 1)} Sub-Admin`,
      permissions: starterPerms,
      isActive: true,
    });
    setSubView('tree');
  };

  const openEditSubAdminForm = (member: AdminHierarchyMember) => {
    setDraft({
      existingMember: member,
      email: member.email,
      displayName: member.displayName,
      roleTitle: member.roleTitle,
      permissions: member.permissions.filter((p) => delegatablePermissions.includes(p)),
      isActive: member.isActive,
    });
    setSubView('tree');
  };

  const toggleDraftPermission = (perm: AdminPermission) => {
    if (!draft) return;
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
      await upsertAdminHierarchyMember({
        actor: adminAccess,
        email: draft.email,
        displayName: draft.displayName,
        roleTitle: draft.roleTitle,
        permissions: draft.permissions,
        isActive: draft.isActive,
        existingMember: draft.existingMember,
      });
      onNotify(
        draft.existingMember
          ? `Updated access rights for ${draft.displayName || draft.email}.`
          : `Appointed ${draft.displayName || draft.email} at Level ${Math.min(
              10,
              adminAccess.level + 1
            )}.`
      );
      setDraft(null);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not save hierarchy member.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const requestDeleteMember = (member: AdminHierarchyMember) => {
    setDoubleConfirm({
      tone: 'danger',
      step1Title: `Remove ${member.displayName} from Hierarchy`,
      step1Question: `Are you sure you want to remove "${member.displayName}" (${member.email}) from Level ${member.level}? They will immediately lose access to the Admin Control Panel.`,
      step1Details: [
        { label: 'Member', value: `${member.displayName} (${member.email})` },
        { label: 'Role & Level', value: `Level ${member.level} · ${member.roleTitle}` },
        { label: 'Delegated Rights', value: `${member.permissions.length} permission(s)` },
      ],
      step1NextLabel: 'Yes, Continue to Final Check',
      step2Title: 'Final Security Confirmation',
      step2Warning: `Removing ${member.email} revokes all ${member.permissions.length} delegated permission(s) immediately.`,
      step2Impacts: [
        'Admin Control Panel access is revoked immediately on next action or reload.',
        'Historical audit logs of their past changes remain preserved for upward supervision.',
        'You can re-appoint them later with new permissions if needed.',
      ],
      step2AcknowledgeLabel: `I confirm I want to revoke admin access for ${member.email}.`,
      step2ConfirmLabel: 'Permanently Remove Sub-Admin',
      onConfirm: async () => {
        try {
          await deleteAdminHierarchyMember(member.email);
          onNotify(`Removed ${member.email} from the admin hierarchy.`);
        } catch (err) {
          onNotify(err instanceof Error ? err.message : 'Could not remove sub-admin.', 'error');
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
        // all_below: everyone beneath me (for Root Owner: everyone; for sub-admin: subordinates)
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
      map.set(log.actorEmail.toLowerCase(), `${log.actorName} (L${log.actorLevel})`);
    }
    return Array.from(map.entries());
  }, [auditLogs]);

  // Recursive visual node renderer
  const renderHierarchyNode = (member: AdminHierarchyMember, depth: number) => {
    const children = (membersByParent.get(member.email) || []).filter(
      (c) => c.email !== member.email
    );
    const isMe = member.email === myEmail;
    const isOwner = member.level === 0 || member.email === BOOTSTRAP_ADMIN_EMAIL.toLowerCase();
    const editable = canManageNode(member);

    return (
      <div key={member.email} className="space-y-2.5">
        <div
          style={{ marginLeft: `${Math.min(depth, 5) * 20}px` }}
          className={`bg-white border rounded-xl p-4 transition-colors ${
            isMe ? 'border-[#1D4ED8] bg-blue-50/20' : 'border-slate-200 hover:border-slate-300'
          }`}
        >
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
            <div className="space-y-1.5 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-mono font-bold rounded ${
                    isOwner
                      ? 'bg-[#0F172A] text-white'
                      : member.level === 1
                      ? 'bg-blue-100 text-[#1D4ED8]'
                      : 'bg-slate-100 text-slate-700'
                  }`}
                >
                  {isOwner && <Crown className="w-3 h-3 text-amber-400" />}
                  LEVEL {member.level}
                </span>
                <span className="text-sm font-bold text-slate-900">{member.displayName}</span>
                {isMe && (
                  <span className="text-[11px] font-semibold text-[#1D4ED8]">(You)</span>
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
                      Reports to <strong className="text-slate-700">{member.parentEmail}</strong>
                    </span>
                  </>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                {member.permissions.map((perm) => (
                  <span
                    key={perm}
                    className="px-2 py-0.5 text-[11px] font-medium bg-slate-50 text-slate-700 border border-slate-200 rounded-md"
                  >
                    {ADMIN_PERMISSION_META[perm]?.label || perm}
                  </span>
                ))}
              </div>
            </div>

            {editable && (
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => openEditSubAdminForm(member)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-[#1D4ED8] bg-blue-50 hover:bg-blue-100 rounded-lg cursor-pointer"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  Edit Access
                </button>
                <button
                  type="button"
                  onClick={() => requestDeleteMember(member)}
                  className="p-1.5 text-slate-400 hover:text-[#DC2626] hover:bg-red-50 rounded-lg cursor-pointer"
                  title="Remove sub-admin"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>
        </div>

        {children.length > 0 && (
          <div className="space-y-2.5 border-l-2 border-slate-200 ml-3 pl-2">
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
            Admin Hierarchy &amp; Upward Supervision
          </h2>
          <p className="text-sm text-slate-600 mt-0.5">
            Delegate specific permissions down multiple levels (Owner → Sub-Admin → Sub-Sub-Admin).
            Every superior automatically sees live changes made by subordinates below them.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {canDelegate && (
            <button
              type="button"
              onClick={openNewSubAdminForm}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg cursor-pointer whitespace-nowrap"
            >
              <UserPlus className="w-4 h-4" />
              Appoint Level {Math.min(10, adminAccess.level + 1)} Sub-Admin
            </button>
          )}
        </div>
      </div>

      {/* Summary KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">Your Hierarchy Position</p>
          <p className="text-base font-bold text-slate-900 mt-1 flex items-center gap-2">
            <span className="font-mono text-xs px-2 py-0.5 bg-blue-50 text-[#1D4ED8] rounded">
              Level {adminAccess.level}
            </span>
            {adminAccess.roleTitle}
          </p>
          <p className="text-[11px] text-slate-500 mt-1">
            {adminAccess.isRootOwner
              ? 'Top Root Authority — full visibility across all levels'
              : `Reports directly to ${adminAccess.parentEmail || BOOTSTRAP_ADMIN_EMAIL}`}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">Team Below You</p>
          <p className="font-mono text-2xl font-bold text-slate-900 tabular-nums mt-1">
            {totalBelowMeCount}{' '}
            <span className="font-sans text-xs font-normal text-slate-500">
              ({directReportsCount} direct report{directReportsCount === 1 ? '' : 's'})
            </span>
          </p>
          <p className="text-[11px] text-slate-500 mt-1">
            Sub-admins can only delegate a subset of their own rights
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">Tracked Subordinate Changes</p>
          <p className="font-mono text-2xl font-bold text-[#1D4ED8] tabular-nums mt-1">
            {auditLogs.length}
          </p>
          <p className="text-[11px] text-slate-500 mt-1">
            Immutable live audit stream visible up the entire reporting chain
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
          Subordinate Activity Monitor ({auditLogs.length})
        </button>
      </div>

      {/* Appoint / Edit Sub-Admin Form */}
      {draft && (
        <form
          onSubmit={(e) => void handleSaveMember(e)}
          className="bg-white border border-[#1D4ED8]/40 rounded-xl p-6 space-y-5"
        >
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                {draft.existingMember
                  ? `Edit Sub-Admin: ${draft.existingMember.email}`
                  : `Appoint New Sub-Admin (Level ${Math.min(10, adminAccess.level + 1)})`}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                They will sign in with this Google account and automatically see only the sections
                checked below. Every change they make appears in your Activity Monitor.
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

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Google Email Address
              </label>
              <input
                type="email"
                required
                disabled={Boolean(draft.existingMember)}
                value={draft.email}
                onChange={(e) => setDraft({ ...draft, email: e.target.value })}
                placeholder="teammate@gmail.com"
                className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg disabled:bg-slate-50 focus:outline-none focus:border-[#1D4ED8]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Full Name</label>
              <input
                type="text"
                required
                value={draft.displayName}
                onChange={(e) => setDraft({ ...draft, displayName: e.target.value })}
                placeholder="e.g., Arjun Mehta"
                className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#1D4ED8]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Role Title</label>
              <input
                type="text"
                required
                value={draft.roleTitle}
                onChange={(e) => setDraft({ ...draft, roleTitle: e.target.value })}
                placeholder="e.g., Head of Content, Question Reviewer"
                className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#1D4ED8]"
              />
            </div>
          </div>

          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <p className="text-xs font-bold text-slate-900">
                Delegate Permissions (Strict Subset of Your Own Rights)
              </p>
              <div className="flex items-center gap-2 text-[11px]">
                <button
                  type="button"
                  onClick={() => setDraft({ ...draft, permissions: [...delegatablePermissions] })}
                  className="font-semibold text-[#1D4ED8] hover:underline cursor-pointer"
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
                const checked = draft.permissions.includes(perm);
                return (
                  <label
                    key={perm}
                    className={`flex items-start gap-2.5 p-3 rounded-lg border cursor-pointer transition-colors ${
                      checked
                        ? 'border-[#1D4ED8] bg-blue-50/40'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleDraftPermission(perm)}
                      className="mt-0.5 accent-[#1D4ED8]"
                    />
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-900">{meta.label}</p>
                      <p className="text-[11px] text-slate-500 leading-snug mt-0.5">
                        {meta.description}
                      </p>
                    </div>
                  </label>
                );
              })}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100">
            <label className="inline-flex items-center gap-2 text-xs cursor-pointer">
              <input
                type="checkbox"
                checked={draft.isActive}
                onChange={(e) => setDraft({ ...draft, isActive: e.target.checked })}
                className="accent-[#059669]"
              />
              <span className="font-semibold text-slate-800">
                Account Active (Uncheck to temporarily suspend admin access)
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
                disabled={saving || draft.permissions.length === 0}
                className="inline-flex items-center gap-1.5 px-5 py-2 text-xs font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-50 rounded-lg cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" />
                {saving
                  ? 'Saving...'
                  : draft.existingMember
                  ? 'Save Access Rights'
                  : 'Grant Delegated Access'}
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
              <UserCheck className="w-6 h-6 text-[#1D4ED8] mx-auto" />
              <p className="text-sm font-semibold text-slate-900">
                No sub-admins appointed beneath you yet
              </p>
              <p className="text-xs text-slate-600 max-w-md mx-auto">
                Click &ldquo;Appoint Level {Math.min(10, adminAccess.level + 1)} Sub-Admin&rdquo;
                above to add a team member with specific rights. If you grant them{' '}
                <strong>Admin Hierarchy &amp; Audit</strong>, they can further appoint Level{' '}
                {Math.min(10, adminAccess.level + 2)} members under themselves while both of you see
                every change!
              </p>
            </div>
          )}
        </div>
      )}

      {/* VIEW 2: SUBORDINATE ACTIVITY MONITOR (UPWARD SUPERVISION AUDIT TRAIL) */}
      {subView === 'audit' && (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'all_below', label: adminAccess.isRootOwner ? 'All Activity' : 'All Below Me' },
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
                      ? 'bg-[#0F172A] text-white border-[#0F172A]'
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
                  className="pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-[#1D4ED8]"
                />
              </div>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            {filteredAuditLogs.length === 0 ? (
              <div className="p-10 text-center space-y-2">
                <Eye className="w-6 h-6 text-slate-400 mx-auto" />
                <p className="text-sm font-semibold text-slate-800">No tracked changes match this filter</p>
                <p className="text-xs text-slate-500">
                  Every time a subordinate updates tests, free preview question limits, banners,
                  coupons, users, or sub-admin rights, it is recorded here live.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {filteredAuditLogs.map((log) => (
                  <div
                    key={log.id}
                    className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs hover:bg-slate-50/70"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-100 text-slate-700">
                          L{log.actorLevel}
                        </span>
                        <span className="font-bold text-slate-900">{log.actorName}</span>
                        <span className="text-slate-400">({log.actorEmail})</span>
                        <ChevronRight className="w-3 h-3 text-slate-400" />
                        <span className="font-semibold text-[#1D4ED8]">{log.action}</span>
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
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Security Rule Note */}
      <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 flex items-start gap-3 text-xs text-slate-600">
        <Shield className="w-4 h-4 text-[#1D4ED8] shrink-0 mt-0.5" />
        <p className="leading-relaxed">
          <strong className="text-slate-800">Enforced in Firestore Security Rules &amp; Backend:</strong>{' '}
          Sub-admins can never escalate their own permissions, edit peers or superiors, or hide
          changes from their reporting chain. Only permitted sections appear in their Admin Panel.
        </p>
      </div>

      {/* 2-Step Confirmation Modal */}
      <DoubleConfirmModal spec={doubleConfirm} onClose={() => setDoubleConfirm(null)} />
    </div>
  );
}
