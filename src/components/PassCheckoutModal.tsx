import { useEffect, useState } from 'react';
import { Check, CreditCard, Landmark, Loader2, ShieldCheck, Smartphone, X } from 'lucide-react';
import {
  PASS_PLANS,
  type PassPlanId,
  type PaymentMethod,
  type UserProfile,
} from '../types/quiz';

interface PassCheckoutModalProps {
  isOpen: boolean;
  initialPlanId: PassPlanId;
  profile: UserProfile | null;
  lockedQuizTitle?: string | null;
  onClose: () => void;
  onConfirmPurchase: (planId: PassPlanId, method: PaymentMethod) => Promise<void>;
}

export function PassCheckoutModal({
  isOpen,
  initialPlanId,
  profile,
  lockedQuizTitle,
  onClose,
  onConfirmPurchase,
}: PassCheckoutModalProps) {
  const [selectedPlan, setSelectedPlan] = useState<PassPlanId>(initialPlanId);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('upi');
  const [upiHandle, setUpiHandle] = useState('learner@upi');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setSelectedPlan(initialPlanId);
      setError(null);
    }
  }, [isOpen, initialPlanId]);

  if (!isOpen) return null;

  const plan = PASS_PLANS[selectedPlan];
  const nowMs = Date.now();
  const currentExpiryMs = profile?.passExpiresAt ? profile.passExpiresAt.toMillis() : 0;
  const baseMs = currentExpiryMs > nowMs ? currentExpiryMs : nowMs;
  const newExpiryDate = new Date(baseMs + plan.durationDays * 24 * 60 * 60 * 1000);

  const handlePay = async () => {
    setError(null);
    setSubmitting(true);
    try {
      await onConfirmPurchase(selectedPlan, paymentMethod);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to activate pass. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/50 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="checkout-modal-title"
    >
      <div className="w-full max-w-xl bg-white border border-slate-200 rounded-xl shadow-xl overflow-hidden">
        {/* Modal Header */}
        <div className="px-6 py-5 border-b border-slate-200 flex items-start justify-between gap-4">
          <div>
            <h2 id="checkout-modal-title" className="text-xl font-bold text-slate-900">
              Unlock All Quizzes
            </h2>
            <p className="text-sm text-slate-600 mt-1">
              {lockedQuizTitle
                ? `You have used both free quiz trials. Activate a pass to start "${lockedQuizTitle}" and all other quizzes.`
                : 'Choose a 15-day or 30-day pass for unlimited access across the entire library.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close checkout"
            className="p-2 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-6 max-h-[75vh] overflow-y-auto">
          {/* Plan selector */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {(['pass_15d', 'pass_30d'] as PassPlanId[]).map((planKey) => {
              const p = PASS_PLANS[planKey];
              const isSelected = selectedPlan === planKey;
              return (
                <button
                  key={planKey}
                  type="button"
                  onClick={() => setSelectedPlan(planKey)}
                  className={`text-left p-4 rounded-xl border transition-all cursor-pointer ${
                    isSelected
                      ? 'border-[#1D4ED8] bg-blue-50/40 ring-1 ring-[#1D4ED8]'
                      : 'border-slate-200 hover:border-slate-300 bg-white'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-slate-900">{p.name}</span>
                    {isSelected && <Check className="w-4 h-4 text-[#1D4ED8] shrink-0" />}
                  </div>
                  <div className="mt-2 flex items-baseline gap-1.5">
                    <span className="font-mono text-2xl font-semibold text-slate-900 tabular-nums">
                      ₹{p.priceInr}
                    </span>
                    <span className="text-xs text-slate-500">for {p.durationDays} days</span>
                  </div>
                  <p className="text-xs text-slate-600 mt-2 leading-relaxed">{p.summary}</p>
                </button>
              );
            })}
          </div>

          {/* Payment method */}
          <div>
            <p className="text-xs font-semibold text-slate-700 mb-2.5">Payment Method</p>
            <div className="grid grid-cols-3 gap-2.5">
              {(
                [
                  { id: 'upi', label: 'UPI', icon: Smartphone },
                  { id: 'card', label: 'Card', icon: CreditCard },
                  { id: 'netbanking', label: 'NetBanking', icon: Landmark },
                ] as const
              ).map(({ id, label, icon: Icon }) => {
                const active = paymentMethod === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setPaymentMethod(id)}
                    className={`flex items-center justify-center gap-2 px-3 py-2.5 text-sm font-medium rounded-lg border transition-colors cursor-pointer whitespace-nowrap ${
                      active
                        ? 'border-[#1D4ED8] bg-blue-50/50 text-[#1D4ED8]'
                        : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    {label}
                  </button>
                );
              })}
            </div>

            {paymentMethod === 'upi' && (
              <div className="mt-3">
                <label htmlFor="upi-id" className="block text-xs font-medium text-slate-600 mb-1">
                  UPI ID (Demo Checkout)
                </label>
                <input
                  id="upi-id"
                  type="text"
                  value={upiHandle}
                  onChange={(e) => setUpiHandle(e.target.value)}
                  placeholder="yourname@upi"
                  className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#1D4ED8]"
                />
              </div>
            )}
          </div>

          {/* Order Summary */}
          <div className="border-t border-b border-slate-200 py-4 space-y-2 text-sm">
            <div className="flex items-center justify-between text-slate-600">
              <span>{plan.name}</span>
              <span className="font-mono font-medium text-slate-900 tabular-nums">
                ₹{plan.priceInr}.00
              </span>
            </div>
            <div className="flex items-center justify-between text-slate-600">
              <span>Valid until</span>
              <span className="font-mono text-slate-900 tabular-nums">
                {newExpiryDate.toLocaleDateString('en-IN', {
                  day: 'numeric',
                  month: 'short',
                  year: 'numeric',
                })}
              </span>
            </div>
            <div className="flex items-center justify-between text-xs text-slate-500 pt-1">
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-[#059669]" />
                Demo instant activation — saved directly to your Firestore account
              </span>
            </div>
          </div>

          {error && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-[#DC2626]">
              {error}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="px-4 py-2 text-sm font-medium text-slate-700 hover:text-slate-900 rounded-lg transition-colors cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handlePay}
            disabled={submitting}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-60 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            {submitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Activating Pass...
              </>
            ) : (
              <>Pay ₹{plan.priceInr} & Unlock</>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
