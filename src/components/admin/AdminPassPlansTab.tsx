import { useState } from 'react';
import { Check, Edit3, Layers, Plus, Star, Trash2, X } from 'lucide-react';
import { deletePassPlan, upsertPassPlan } from '../../lib/platformService';
import {
  ALL_EXAM_CATEGORIES,
  EXAM_CATEGORY_LABELS,
  getPassPlanScopeLabel,
  type ExamCategory,
  type PassPlan,
} from '../../types/platform';
import { DoubleConfirmModal, type DoubleConfirmSpec } from './DoubleConfirmModal';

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
  allowedCategories: ExamCategory[]; // [] = All Exams
  sortOrder: number;
  isActive: boolean;
  isPopular: boolean;
  highlightsText: string;
}

const EMPTY_DRAFT: PlanDraft = {
  name: '',
  description: '',
  priceInr: 149,
  durationDays: 30,
  allowedCategories: ['banking'],
  sortOrder: 3,
  isActive: true,
  isPopular: false,
  highlightsText:
    'Unlocks all mock tests in the selected course category\nFull-length, sectional, and topic-wise mock tests\nIncludes Formulas, Short Tricks & detailed analytics',
};

export function AdminPassPlansTab({ plans, onNotify }: AdminPassPlansTabProps) {
  const [editing, setEditing] = useState<PlanDraft | null>(null);
  const [confirmSpec, setConfirmSpec] = useState<DoubleConfirmSpec | null>(null);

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
      allowedCategories: Array.isArray(plan.allowedCategories) ? [...plan.allowedCategories] : [],
      sortOrder: plan.sortOrder,
      isActive: plan.isActive,
      isPopular: plan.isPopular,
      highlightsText: plan.highlights.join('\n'),
    });
  };

  const handleSaveRequest = (e: React.FormEvent) => {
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

    const isUpdate = Boolean(editing.id);
    const existing = editing.id ? plans.find((p) => p.id === editing.id) : null;
    const nextPrice = Number(editing.priceInr) || 1;
    const nextDays = Number(editing.durationDays) || 1;

    const computedScopeLabel = getPassPlanScopeLabel({
      allowedCategories: editing.allowedCategories,
    });

    setConfirmSpec({
      tone: isUpdate ? 'warning' : 'primary',
      step1Title: isUpdate ? 'Confirm Pass Plan Changes' : 'Confirm New Pass Plan',
      step1Question: isUpdate
        ? `Are you sure you want to update "${existing?.name || editing.name}" pricing and course access scope?`
        : `Are you sure you want to publish the new pass tier "${editing.name.trim()}"?`,
      step1Details: [
        { label: 'Plan Name', value: editing.name.trim() },
        { label: 'Course Scope', value: computedScopeLabel },
        {
          label: 'Price (INR)',
          value: existing ? `₹${existing.priceInr} → ₹${nextPrice}` : `₹${nextPrice}`,
        },
        {
          label: 'Validity Duration',
          value: existing ? `${existing.durationDays} days → ${nextDays} days` : `${nextDays} days`,
        },
        { label: 'Live Checkout Status', value: editing.isActive ? 'Visible & Purchasable' : 'Hidden' },
      ],
      step1NextLabel: 'Continue to Final Pricing Check',
      step2Title: 'Final Safety Check — Live Checkout Pricing',
      step2Warning:
        'Plan prices, course access scope, and validity days sync immediately to the Home Page, Passes Page, and Razorpay checkout orders.',
      step2Impacts: [
        `Customers purchasing "${editing.name.trim()}" will be billed ₹${nextPrice} for ${nextDays} days (${computedScopeLabel}).`,
        editing.allowedCategories.length > 0
          ? `Students buying this pass can ONLY unlock ${computedScopeLabel} — other course categories remain strictly locked.`
          : 'Students buying this pass unlock all competitive exam categories on the platform.',
        'Existing active passes already bought by customers keep their original expiry dates.',
      ],
      step2AcknowledgeLabel: `I have verified the ₹${nextPrice} / ${nextDays}-day (${computedScopeLabel}) settings and want to publish them live.`,
      step2ConfirmLabel: isUpdate ? 'Confirm & Update Plan' : 'Confirm & Create Plan',
      onConfirm: async () => {
        try {
          await upsertPassPlan({
            id: editing.id,
            name: editing.name,
            description: editing.description,
            priceInr: nextPrice,
            durationDays: nextDays,
            allowedCategories: editing.allowedCategories,
            scopeLabel: computedScopeLabel,
            sortOrder: Number(editing.sortOrder) || 0,
            isActive: editing.isActive,
            isPopular: editing.isPopular,
            highlights: editing.highlightsText
              .split('\n')
              .map((line) => line.trim())
              .filter(Boolean),
          });
          onNotify(isUpdate ? 'Pass plan updated live.' : 'New pass tier created.');
          setEditing(null);
        } catch (err) {
          onNotify(err instanceof Error ? err.message : 'Failed to save pass plan.', 'error');
        }
      },
    });
  };

  const requestToggleActive = (plan: PassPlan) => {
    const nextActive = !plan.isActive;
    setConfirmSpec({
      tone: nextActive ? 'primary' : 'warning',
      step1Title: nextActive ? 'Activate Pass Plan' : 'Hide Pass Plan from Customers',
      step1Question: nextActive
        ? `Are you sure you want to make "${plan.name}" visible for customer checkout?`
        : `Are you sure you want to pause and hide "${plan.name}" from the website?`,
      step1Details: [
        { label: 'Plan Name', value: plan.name },
        { label: 'Price & Validity', value: `₹${plan.priceInr} / ${plan.durationDays} days` },
        { label: 'Status Change', value: `${plan.isActive ? 'Active' : 'Hidden'} → ${nextActive ? 'Active' : 'Hidden'}` },
      ],
      step1NextLabel: 'Continue to Final Check',
      step2Title: 'Final Safety Check — Storefront Visibility',
      step2Warning: nextActive
        ? 'Customers will immediately see and be able to purchase this plan.'
        : 'New customers will no longer see or be able to buy this plan until you re-enable it.',
      step2Impacts: [
        nextActive
          ? `Displays "${plan.name}" (₹${plan.priceInr}) on Home Page and Passes Page.`
          : `Removes "${plan.name}" from storefront pricing cards and checkout modal.`,
        'Existing customers who already purchased this plan retain full validity.',
      ],
      step2AcknowledgeLabel: `I confirm changing "${plan.name}" to ${nextActive ? 'Active' : 'Hidden'}.`,
      step2ConfirmLabel: nextActive ? 'Confirm & Activate Plan' : 'Confirm & Hide Plan',
      onConfirm: async () => {
        try {
          await upsertPassPlan({ ...plan, isActive: nextActive });
          onNotify(`${plan.name} is now ${nextActive ? 'active' : 'hidden'}.`);
        } catch (err) {
          onNotify(err instanceof Error ? err.message : 'Could not update plan.', 'error');
        }
      },
    });
  };

  const requestDelete = (plan: PassPlan) => {
    setConfirmSpec({
      tone: 'danger',
      step1Title: 'Delete Pass Plan Tier',
      step1Question: `Are you sure you want to cancel and permanently delete "${plan.name}"?`,
      step1Details: [
        { label: 'Plan Name', value: plan.name },
        { label: 'Plan ID', value: plan.id },
        { label: 'Price & Duration', value: `₹${plan.priceInr} / ${plan.durationDays} days` },
      ],
      step1NextLabel: 'Continue to Final Deletion Check',
      step2Title: 'Final Safety Warning — Permanent Plan Deletion',
      step2Warning:
        'Deleting a pass tier removes it permanently from Firestore. If you only want to change the price or pause sales, use "Edit Plan" or toggle it off instead.',
      step2Impacts: [
        `Permanently removes "${plan.name}" from pricing cards and checkout.`,
        'Existing users who already purchased this plan keep their validUntil date until expiry.',
        'This action cannot be undone automatically.',
      ],
      step2AcknowledgeLabel: `I confirm I want to permanently delete pass plan "${plan.name}".`,
      step2ConfirmLabel: 'Permanently Delete Plan',
      onConfirm: async () => {
        try {
          await deletePassPlan(plan.id);
          if (editing?.id === plan.id) setEditing(null);
          onNotify(`Deleted "${plan.name}".`);
        } catch (err) {
          onNotify(err instanceof Error ? err.message : 'Could not delete plan.', 'error');
        }
      },
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Pass Plans &amp; Pricing</h2>
          <p className="text-sm text-slate-600 mt-0.5">
            Edit plan prices, durations, or features anytime—all plan changes are protected by
            2-step confirmation.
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
          onSubmit={handleSaveRequest}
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
              placeholder="Ideal for structured Banking or multi-exam preparation..."
              className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#1D4ED8]"
            />
          </div>

          {/* Course Access Isolation Scope Selector */}
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-800">
                <Layers className="w-3.5 h-3.5 text-[#1D4ED8]" />
                Course Access Scope (Course Isolation)
              </span>
              <span className="text-xs font-semibold text-[#1D4ED8]">
                {getPassPlanScopeLabel({ allowedCategories: editing.allowedCategories })}
              </span>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setEditing({ ...editing, allowedCategories: [] })}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                  editing.allowedCategories.length === 0
                    ? 'bg-emerald-600 text-white border-emerald-600'
                    : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                }`}
              >
                All Competitive Exams
              </button>
              {ALL_EXAM_CATEGORIES.map((cat) => {
                const active = editing.allowedCategories.includes(cat);
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => {
                      const next = active
                        ? editing.allowedCategories.filter((c) => c !== cat)
                        : [...editing.allowedCategories, cat];
                      setEditing({ ...editing, allowedCategories: next });
                    }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#1D4ED8] text-white border-[#1D4ED8]'
                        : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                    }`}
                  >
                    {EXAM_CATEGORY_LABELS[cat]}
                  </button>
                );
              })}
            </div>
            <p className="text-[11px] text-slate-500">
              Select specific course categories (e.g., Banking Exams) to restrict this pass strictly
              to those exams. Leave all unselected for an All-Access pass.
            </p>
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
              Visible &amp; purchasable on live site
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
              className="px-5 py-2 text-xs font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg cursor-pointer"
            >
              Review &amp; Save Pass Plan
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
                  <p className="mt-1.5 inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#1D4ED8]">
                    <Layers className="w-3 h-3" />
                    {getPassPlanScopeLabel(plan)}
                  </p>
                </div>

                {/* Live Active Toggle Switch (with 2-step warning) */}
                <button
                  type="button"
                  role="switch"
                  aria-checked={plan.isActive}
                  onClick={() => requestToggleActive(plan)}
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
                  / {plan.durationDays} days (₹
                  {(plan.priceInr / Math.max(1, plan.durationDays)).toFixed(2)}/day)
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
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#1D4ED8] bg-blue-50 hover:bg-blue-100 rounded-lg cursor-pointer"
              >
                <Edit3 className="w-3.5 h-3.5" />
                Edit Plan
              </button>

              <button
                type="button"
                onClick={() => requestDelete(plan)}
                className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-[#DC2626] cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Delete
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* 2-Step Double Confirmation Safety Modal */}
      <DoubleConfirmModal spec={confirmSpec} onClose={() => setConfirmSpec(null)} />
    </div>
  );
}
