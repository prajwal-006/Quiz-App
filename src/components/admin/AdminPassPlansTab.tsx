import { useState } from 'react';
import { Check, Edit3, Plus, Star, Trash2, X } from 'lucide-react';
import { deletePassPlan, upsertPassPlan } from '../../lib/platformService';
import type { PassPlan } from '../../types/platform';

interface AdminPassPlansTabProps {
  plans: PassPlan[];
  onNotify: (message: string, tone?: 'success' | 'error') => void;
}

interface PlanDraft {
  id?: string;
  name: string;
  description: string;
  priceInr: number;
  durationDays: number;
  sortOrder: number;
  isActive: boolean;
  isPopular: boolean;
  highlightsText: string;
}

const EMPTY_DRAFT: PlanDraft = {
  name: '',
  description: '',
  priceInr: 100,
  durationDays: 15,
  sortOrder: 3,
  isActive: true,
  isPopular: false,
  highlightsText: 'Unlimited access to all exams and subjects\nFull-length, sectional, and topic-wise mock tests\nDetailed solutions & topic accuracy analytics',
};

export function AdminPassPlansTab({ plans, onNotify }: AdminPassPlansTabProps) {
  const [editing, setEditing] = useState<PlanDraft | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const openCreate = () => {
    setEditing({ ...EMPTY_DRAFT, sortOrder: plans.length + 1 });
  };

  const openEdit = (plan: PassPlan) => {
    setEditing({
      id: plan.id,
      name: plan.name,
      description: plan.description,
      priceInr: plan.priceInr,
      durationDays: plan.durationDays,
      sortOrder: plan.sortOrder,
      isActive: plan.isActive,
      isPopular: plan.isPopular,
      highlightsText: plan.highlights.join('\n'),
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    if (editing.name.trim().length < 2) {
      onNotify('Plan name must be at least 2 characters.', 'error');
      return;
    }
    if (editing.description.trim().length < 5) {
      onNotify('Plan description must be at least 5 characters.', 'error');
      return;
    }
    setSaving(true);
    try {
      await upsertPassPlan({
        id: editing.id,
        name: editing.name,
        description: editing.description,
        priceInr: Number(editing.priceInr) || 1,
        durationDays: Number(editing.durationDays) || 1,
        sortOrder: Number(editing.sortOrder) || 0,
        isActive: editing.isActive,
        isPopular: editing.isPopular,
        highlights: editing.highlightsText
          .split('\n')
          .map((line) => line.trim())
          .filter(Boolean),
      });
      onNotify(editing.id ? 'Pass plan updated live.' : 'New pass tier created.');
      setEditing(null);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to save pass plan.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (plan: PassPlan) => {
    try {
      await upsertPassPlan({ ...plan, isActive: !plan.isActive });
      onNotify(`${plan.name} is now ${!plan.isActive ? 'active' : 'hidden'}.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not update plan.', 'error');
    }
  };

  const handleDelete = async (plan: PassPlan) => {
    try {
      await deletePassPlan(plan.id);
      setConfirmDeleteId(null);
      onNotify(`Deleted "${plan.name}".`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not delete plan.', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Pass Plans & Pricing</h2>
          <p className="text-sm text-slate-600 mt-0.5">
            Changes sync immediately to the Home Page pricing cards, Passes page, and Razorpay checkout amounts.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          Add Pass Tier
        </button>
      </div>

      {/* Inline Editor Card */}
      {editing && (
        <form
          onSubmit={(e) => void handleSave(e)}
          className="bg-white border border-[#1D4ED8]/40 rounded-xl p-6 space-y-5"
        >
          <div className="flex items-center justify-between gap-4 pb-3 border-b border-slate-100">
            <h3 className="text-base font-bold text-slate-900">
              {editing.id ? 'Edit Pass Plan' : 'Create New Pass Plan'}
            </h3>
            <button
              type="button"
              onClick={() => setEditing(null)}
              className="p-1.5 text-slate-400 hover:text-slate-700 rounded-md cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Plan Title
              </label>
              <input
                type="text"
                required
                value={editing.name}
                onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                placeholder="e.g., 90-Day Pro Pass"
                className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#1D4ED8]"
              />
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Price (₹ INR)
                </label>
                <input
                  type="number"
                  min={1}
                  max={100000}
                  required
                  value={editing.priceInr}
                  onChange={(e) => setEditing({ ...editing, priceInr: Number(e.target.value) })}
                  className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#1D4ED8]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Duration (Days)
                </label>
                <input
                  type="number"
                  min={1}
                  max={3650}
                  required
                  value={editing.durationDays}
                  onChange={(e) => setEditing({ ...editing, durationDays: Number(e.target.value) })}
                  className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#1D4ED8]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Sort Order
                </label>
                <input
                  type="number"
                  min={0}
                  max={1000}
                  value={editing.sortOrder}
                  onChange={(e) => setEditing({ ...editing, sortOrder: Number(e.target.value) })}
                  className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#1D4ED8]"
                />
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Short Description
            </label>
            <input
              type="text"
              required
              value={editing.description}
              onChange={(e) => setEditing({ ...editing, description: e.target.value })}
              placeholder="Ideal for structured multi-exam preparation..."
              className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#1D4ED8]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Feature Highlights (one per line)
            </label>
            <textarea
              rows={4}
              value={editing.highlightsText}
              onChange={(e) => setEditing({ ...editing, highlightsText: e.target.value })}
              className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#1D4ED8]"
            />
          </div>

          <div className="flex flex-wrap items-center gap-6 pt-1">
            <label className="inline-flex items-center gap-2.5 text-sm text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={editing.isActive}
                onChange={(e) => setEditing({ ...editing, isActive: e.target.checked })}
                className="w-4 h-4 accent-[#1D4ED8]"
              />
              Visible & purchasable on live site
            </label>
            <label className="inline-flex items-center gap-2.5 text-sm text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={editing.isPopular}
                onChange={(e) => setEditing({ ...editing, isPopular: e.target.checked })}
                className="w-4 h-4 accent-[#1D4ED8]"
              />
              Highlight as Most Popular
            </label>
          </div>

          <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setEditing(null)}
              className="px-4 py-2 text-xs font-semibold text-slate-700 hover:text-slate-900 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 text-xs font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-60 rounded-lg cursor-pointer"
            >
              {saving ? 'Saving...' : 'Save Pass Plan'}
            </button>
          </div>
        </form>
      )}

      {/* Live Plans List */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {plans.map((plan) => (
          <div
            key={plan.id}
            className={`bg-white border rounded-xl p-6 flex flex-col justify-between gap-4 ${
              plan.isActive ? 'border-slate-200' : 'border-slate-200 opacity-70'
            }`}
          >
            <div>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-base font-bold text-slate-900">{plan.name}</h3>
                    {plan.isPopular && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#1D4ED8]">
                        <Star className="w-3 h-3 fill-current" />
                        Popular
                      </span>
                    )}
                  </div>
                  <p className="text-xs font-mono text-slate-500 mt-1 tabular-nums">
                    ID: {plan.id} · Order #{plan.sortOrder}
                  </p>
                </div>

                {/* Live Active Toggle Switch */}
                <button
                  type="button"
                  role="switch"
                  aria-checked={plan.isActive}
                  onClick={() => void handleToggleActive(plan)}
                  className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                    plan.isActive ? 'bg-[#059669]' : 'bg-slate-300'
                  }`}
                  title={plan.isActive ? 'Active on site' : 'Hidden from site'}
                >
                  <span
                    className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                      plan.isActive ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>

              <div className="mt-4 flex items-baseline gap-2">
                <span className="font-mono text-3xl font-bold text-slate-900 tabular-nums">
                  ₹{plan.priceInr}
                </span>
                <span className="text-xs font-mono text-slate-500 tabular-nums">
                  / {plan.durationDays} days (₹{(plan.priceInr / Math.max(1, plan.durationDays)).toFixed(2)}/day)
                </span>
              </div>

              <p className="mt-2.5 text-sm text-slate-600">{plan.description}</p>

              <ul className="mt-4 pt-4 border-t border-slate-100 space-y-1.5">
                {plan.highlights.map((h) => (
                  <li key={h} className="flex items-start gap-2 text-xs text-slate-700">
                    <Check className="w-3.5 h-3.5 text-[#059669] shrink-0 mt-0.5" />
                    <span>{h}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="pt-4 border-t border-slate-100 flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => openEdit(plan)}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1D4ED8] hover:text-[#1E40AF] cursor-pointer"
              >
                <Edit3 className="w-3.5 h-3.5" />
                Edit Plan
              </button>

              {confirmDeleteId === plan.id ? (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleDelete(plan)}
                    className="px-2.5 py-1 text-xs font-semibold text-white bg-[#DC2626] rounded-md cursor-pointer"
                  >
                    Confirm Delete
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(null)}
                    className="text-xs text-slate-500 hover:text-slate-800 cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDeleteId(plan.id)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-[#DC2626] cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Delete
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
