import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Gift,
  Search,
  ShieldOff,
  XCircle,
} from 'lucide-react';
import { adminGrantOrExtendPass, adminRevokeUserPass } from '../../lib/platformService';
import {
  formatDateShort,
  getDaysRemaining,
  hasActivePass,
  type PassPlan,
  type PassPurchase,
  type TestAttempt,
  type UserProfile,
} from '../../types/platform';

interface AdminUsersTabProps {
  users: UserProfile[];
  plans: PassPlan[];
  passes: PassPurchase[];
  attempts: TestAttempt[];
  onNotify: (message: string, tone?: 'success' | 'error') => void;
}

export function AdminUsersTab({
  users,
  plans,
  passes,
  attempts,
  onNotify,
}: AdminUsersTabProps) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'none'>('all');
  const [expandedUid, setExpandedUid] = useState<string | null>(null);
  const [grantUser, setGrantUser] = useState<UserProfile | null>(null);
  const [selectedPlanId, setSelectedPlanId] = useState<string>('custom');
  const [customDays, setCustomDays] = useState<number>(15);
  const [busyUid, setBusyUid] = useState<string | null>(null);

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter((u) => {
      const active = hasActivePass(u);
      if (statusFilter === 'active' && !active) return false;
      if (statusFilter === 'none' && active) return false;
      if (!q) return true;
      return (
        u.displayName.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.uid.toLowerCase().includes(q)
      );
    });
  }, [users, search, statusFilter]);

  const handleGrantSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!grantUser) return;
    setBusyUid(grantUser.uid);
    try {
      const chosenPlan = plans.find((p) => p.id === selectedPlanId);
      const daysToAdd = chosenPlan ? chosenPlan.durationDays : Math.max(1, Number(customDays) || 15);
      const planName = chosenPlan ? chosenPlan.name : `Admin Grant (${daysToAdd}-Day Pass)`;
      const planId = chosenPlan ? chosenPlan.id : `admin_custom_${daysToAdd}d`;

      await adminGrantOrExtendPass({
        targetUser: grantUser,
        planId,
        planName,
        daysToAdd,
      });
      onNotify(`Granted +${daysToAdd} days to ${grantUser.email}.`);
      setGrantUser(null);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not grant pass.', 'error');
    } finally {
      setBusyUid(null);
    }
  };

  const handleRevoke = async (target: UserProfile) => {
    setBusyUid(target.uid);
    try {
      await adminRevokeUserPass(target);
      onNotify(`Revoked active pass for ${target.email}.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not revoke pass.', 'error');
    } finally {
      setBusyUid(null);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-slate-900">Users & Passes</h2>
        <p className="text-sm text-slate-600 mt-0.5">
          Inspect learner accounts, review test histories, and grant, extend, or revoke passes in one click.
        </p>
      </div>

      {/* Filter Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name or email..."
            className="w-full pl-10 pr-4 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#1D4ED8]"
          />
        </div>

        <div className="flex items-center gap-1.5">
          {(
            [
              { id: 'all', label: `All (${users.length})` },
              {
                id: 'active',
                label: `Active Pass (${users.filter((u) => hasActivePass(u)).length})`,
              },
              {
                id: 'none',
                label: `Free Tier (${users.filter((u) => !hasActivePass(u)).length})`,
              },
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setStatusFilter(f.id)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
                statusFilter === f.id
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {/* Grant/Extend Pass Inline Modal */}
      {grantUser && (
        <form
          onSubmit={(e) => void handleGrantSubmit(e)}
          className="bg-white border border-[#1D4ED8]/40 rounded-xl p-5 space-y-4"
        >
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Grant or Extend Pass — {grantUser.displayName}
              </h3>
              <p className="text-xs text-slate-500">
                {grantUser.email} · Current expiry:{' '}
                {hasActivePass(grantUser) ? formatDateShort(grantUser.validUntil) : 'None'}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Choose Pass Tier or Custom Days
              </label>
              <select
                value={selectedPlanId}
                onChange={(e) => setSelectedPlanId(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#1D4ED8]"
              >
                {plans.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} (+{p.durationDays} days · ₹{p.priceInr})
                  </option>
                ))}
                <option value="custom">Custom Duration (Days)</option>
              </select>
            </div>

            {selectedPlanId === 'custom' && (
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Days to Add
                </label>
                <input
                  type="number"
                  min={1}
                  max={3650}
                  value={customDays}
                  onChange={(e) => setCustomDays(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#1D4ED8]"
                />
              </div>
            )}
          </div>

          <div className="flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={() => setGrantUser(null)}
              className="px-3.5 py-2 text-xs font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busyUid === grantUser.uid}
              className="px-4 py-2 text-xs font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-60 rounded-lg cursor-pointer"
            >
              {busyUid === grantUser.uid ? 'Updating...' : 'Apply Pass Immediately'}
            </button>
          </div>
        </form>
      )}

      {/* Users Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {filteredUsers.length === 0 ? (
          <p className="p-8 text-sm text-slate-500 text-center">No matching users found.</p>
        ) : (
          <div className="divide-y divide-slate-100">
            {filteredUsers.map((u) => {
              const active = hasActivePass(u);
              const daysLeft = getDaysRemaining(u);
              const userAttempts = attempts.filter((a) => a.userId === u.uid);
              const userPasses = passes.filter((p) => p.userId === u.uid);
              const isExpanded = expandedUid === u.uid;

              return (
                <div key={u.uid} className="p-4 sm:p-5">
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                    <div className="flex items-center gap-3 min-w-0">
                      {u.photoUrl ? (
                        <img
                          src={u.photoUrl}
                          alt={u.displayName}
                          referrerPolicy="no-referrer"
                          className="w-9 h-9 rounded-full object-cover shrink-0 border border-slate-200"
                        />
                      ) : (
                        <span className="w-9 h-9 rounded-full bg-slate-900 text-white text-xs font-bold flex items-center justify-center shrink-0">
                          {u.displayName.charAt(0).toUpperCase()}
                        </span>
                      )}
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900 truncate">
                          {u.displayName}
                        </p>
                        <p className="text-xs text-slate-500 truncate">
                          {u.email} ·{' '}
                          <span className="font-mono tabular-nums">
                            {userAttempts.length} attempts
                          </span>
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-3">
                      <div className="text-xs">
                        {active ? (
                          <span className="inline-flex items-center gap-1.5 font-semibold text-[#059669]">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            {u.activePassName || 'Active Pass'} · till {formatDateShort(u.validUntil)}{' '}
                            ({daysLeft}d)
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 text-slate-500">
                            <XCircle className="w-3.5 h-3.5 text-slate-400" />
                            Free Tier
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setGrantUser(u);
                            setSelectedPlanId(plans[0]?.id ?? 'custom');
                          }}
                          className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-[#1D4ED8] bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors cursor-pointer"
                        >
                          <Gift className="w-3.5 h-3.5" />
                          {active ? 'Extend' : 'Grant Pass'}
                        </button>

                        {active && (
                          <button
                            type="button"
                            disabled={busyUid === u.uid}
                            onClick={() => void handleRevoke(u)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-[#DC2626] bg-red-50 hover:bg-red-100 rounded-lg transition-colors cursor-pointer disabled:opacity-60"
                          >
                            <ShieldOff className="w-3.5 h-3.5" />
                            Revoke
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => setExpandedUid(isExpanded ? null : u.uid)}
                          className="p-1.5 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-lg cursor-pointer"
                          aria-label="Toggle user details"
                        >
                          {isExpanded ? (
                            <ChevronUp className="w-4 h-4" />
                          ) : (
                            <ChevronDown className="w-4 h-4" />
                          )}
                        </button>
                      </div>
                    </div>
                  </div>

                  {isExpanded && (
                    <div className="mt-4 pt-4 border-t border-slate-100 grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                      <div className="bg-slate-50 rounded-lg p-3.5 space-y-2">
                        <p className="font-semibold text-slate-800">
                          Recent Test Attempts ({userAttempts.length})
                        </p>
                        {userAttempts.length === 0 ? (
                          <p className="text-slate-500">No attempts yet.</p>
                        ) : (
                          <ul className="space-y-1.5">
                            {userAttempts.slice(0, 6).map((a) => (
                              <li
                                key={a.id}
                                className="flex items-center justify-between gap-2 text-slate-700"
                              >
                                <span className="truncate">{a.testTitle}</span>
                                <span className="font-mono tabular-nums shrink-0 text-slate-900">
                                  {a.score}/{a.maxScore} ({a.accuracyPct}%)
                                </span>
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>

                      <div className="bg-slate-50 rounded-lg p-3.5 space-y-2">
                        <p className="font-semibold text-slate-800">
                          Pass Receipts ({userPasses.length})
                        </p>
                        {userPasses.length === 0 ? (
                          <p className="text-slate-500">No pass transactions yet.</p>
                        ) : (
                          <ul className="space-y-1.5">
                            {userPasses.slice(0, 6).map((p) => (
                              <li
                                key={p.id}
                                className="flex items-center justify-between gap-2 text-slate-700"
                              >
                                <span className="truncate">
                                  {p.planName} ({p.paymentProvider})
                                </span>
                                <span className="font-mono tabular-nums shrink-0 text-slate-900">
                                  ₹{p.amountInr} · till {formatDateShort(p.validUntil)}
                                </span>
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
