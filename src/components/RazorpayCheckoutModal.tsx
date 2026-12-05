import { useEffect, useState } from 'react';
import { Check, Loader2, ShieldCheck, X } from 'lucide-react';
import {
  activatePassInFirestore,
  createPaymentOrder,
  fetchPaymentConfig,
  loadRazorpayCheckoutScript,
  verifyPaymentOrder,
} from '../lib/platformService';
import type { PassPlan, PassPurchase, UserProfile } from '../types/platform';

interface RazorpayCheckoutModalProps {
  isOpen: boolean;
  plans: PassPlan[];
  initialPlanId?: string;
  profile: UserProfile | null;
  lockedTestTitle?: string | null;
  onClose: () => void;
  onSuccess: (receipt: PassPurchase) => void;
}

interface RazorpayHandlerResponse {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}

interface RazorpayWindow {
  Razorpay?: new (options: Record<string, unknown>) => { open: () => void };
}

export function RazorpayCheckoutModal({
  isOpen,
  plans,
  initialPlanId,
  profile,
  lockedTestTitle,
  onClose,
  onSuccess,
}: RazorpayCheckoutModalProps) {
  const activePlans = plans.filter((p) => p.isActive);
  const [selectedPlanId, setSelectedPlanId] = useState<string>(
    initialPlanId || activePlans[0]?.id || ''
  );
  const [razorpayConfigured, setRazorpayConfigured] = useState(false);
  const [loadingConfig, setLoadingConfig] = useState(true);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    if (initialPlanId && activePlans.some((p) => p.id === initialPlanId)) {
      setSelectedPlanId(initialPlanId);
    } else if (activePlans.length > 0 && !activePlans.some((p) => p.id === selectedPlanId)) {
      setSelectedPlanId(activePlans[0].id);
    }

    setLoadingConfig(true);
    void fetchPaymentConfig()
      .then((cfg) => setRazorpayConfigured(cfg.razorpayConfigured))
      .finally(() => setLoadingConfig(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, initialPlanId]);

  if (!isOpen) return null;

  const selectedPlan = activePlans.find((p) => p.id === selectedPlanId) ?? activePlans[0];
  if (!selectedPlan) return null;

  const nowMs = Date.now();
  const currentExpiryMs = profile?.validUntil ? profile.validUntil.toMillis() : 0;
  const baseMs = currentExpiryMs > nowMs ? currentExpiryMs : nowMs;
  const projectedExpiry = new Date(baseMs + selectedPlan.durationDays * 24 * 60 * 60 * 1000);

  const handleCheckout = async () => {
    if (!profile) {
      setError('Please sign in with Google before purchasing a pass.');
      return;
    }

    setError(null);
    setProcessing(true);
    try {
      const order = await createPaymentOrder(selectedPlan);

      if (order.mode === 'razorpay' && order.keyId) {
        const scriptLoaded = await loadRazorpayCheckoutScript();
        const RzpCtor = (window as unknown as RazorpayWindow).Razorpay;
        if (!scriptLoaded || !RzpCtor) {
          throw new Error('Could not load Razorpay Checkout script. Please check your connection.');
        }

        const paymentResult = await new Promise<RazorpayHandlerResponse>((resolve, reject) => {
          const rzp = new RzpCtor({
            key: order.keyId,
            amount: order.amount,
            currency: order.currency,
            name: 'Prashna Mock Tests',
            description: `${selectedPlan.name} (${selectedPlan.durationDays} days)`,
            order_id: order.orderId,
            prefill: {
              name: profile.displayName,
              email: profile.email,
            },
            theme: { color: '#1D4ED8' },
            handler: (resp: RazorpayHandlerResponse) => resolve(resp),
            modal: {
              ondismiss: () => reject(new Error('Payment cancelled.')),
            },
          });
          rzp.open();
        });

        const verified = await verifyPaymentOrder({
          mode: 'razorpay',
          orderId: paymentResult.razorpay_order_id,
          paymentId: paymentResult.razorpay_payment_id,
          signature: paymentResult.razorpay_signature,
        });

        const receipt = await activatePassInFirestore({
          profile,
          plan: selectedPlan,
          provider: 'razorpay',
          orderId: verified.orderId,
          paymentId: verified.paymentId,
        });
        onSuccess(receipt);
        onClose();
      } else {
        // Demo instant activation fallback when Razorpay secrets are not configured
        const verified = await verifyPaymentOrder({
          mode: 'demo',
          orderId: order.orderId,
        });

        const receipt = await activatePassInFirestore({
          profile,
          plan: selectedPlan,
          provider: 'demo',
          orderId: verified.orderId,
          paymentId: verified.paymentId,
        });
        onSuccess(receipt);
        onClose();
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Checkout failed.';
      if (msg !== 'Payment cancelled.') {
        setError(msg);
      }
    } finally {
      setProcessing(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/50 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="rzp-modal-title"
    >
      <div className="w-full max-w-xl bg-white border border-slate-200 rounded-xl shadow-xl overflow-hidden">
        <div className="px-6 py-5 border-b border-slate-200 flex items-start justify-between gap-4">
          <div>
            <h2 id="rzp-modal-title" className="text-xl font-bold text-slate-900">
              Activate Unlimited Pass
            </h2>
            <p className="text-sm text-slate-600 mt-1">
              {lockedTestTitle
                ? `"${lockedTestTitle}" requires an active pass. Select a plan below to unlock all exams immediately.`
                : 'Select any pass tier below—prices and durations sync live from the database.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close checkout modal"
            className="p-2 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5 max-h-[72vh] overflow-y-auto">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            {activePlans.map((plan) => {
              const selected = plan.id === selectedPlan.id;
              return (
                <button
                  key={plan.id}
                  type="button"
                  onClick={() => setSelectedPlanId(plan.id)}
                  className={`text-left p-4 rounded-xl border transition-all cursor-pointer ${
                    selected
                      ? 'border-[#1D4ED8] bg-blue-50/40 ring-1 ring-[#1D4ED8]'
                      : 'border-slate-200 hover:border-slate-300 bg-white'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-bold text-slate-900">{plan.name}</span>
                    {selected && <Check className="w-4 h-4 text-[#1D4ED8] shrink-0" />}
                  </div>
                  <div className="mt-2 flex items-baseline gap-1.5">
                    <span className="font-mono text-2xl font-bold text-slate-900 tabular-nums">
                      ₹{plan.priceInr}
                    </span>
                    <span className="text-xs text-slate-500">for {plan.durationDays} days</span>
                  </div>
                  <p className="text-xs text-slate-600 mt-2 leading-relaxed">{plan.description}</p>
                </button>
              );
            })}
          </div>

          <div className="border-t border-b border-slate-200 py-4 space-y-2 text-sm">
            <div className="flex items-center justify-between text-slate-600">
              <span>Selected Plan</span>
              <span className="font-semibold text-slate-900">{selectedPlan.name}</span>
            </div>
            <div className="flex items-center justify-between text-slate-600">
              <span>Total Payable</span>
              <span className="font-mono font-bold text-slate-900 tabular-nums">
                ₹{selectedPlan.priceInr}.00
              </span>
            </div>
            <div className="flex items-center justify-between text-slate-600">
              <span>Valid Through</span>
              <span className="font-mono text-slate-900 tabular-nums">
                {projectedExpiry.toLocaleDateString('en-IN', {
                  day: 'numeric',
                  month: 'short',
                  year: 'numeric',
                })}
              </span>
            </div>
          </div>

          <div className="text-xs text-slate-500 flex items-start gap-2">
            <ShieldCheck className="w-4 h-4 text-[#059669] shrink-0 mt-0.5" />
            <span>
              {loadingConfig
                ? 'Checking payment gateway configuration...'
                : razorpayConfigured
                ? 'Secured by Razorpay Checkout with server-side HMAC signature verification.'
                : 'Demo Checkout Mode active (add RAZORPAY_KEY_ID & RAZORPAY_KEY_SECRET in Secrets to switch seamlessly to live Razorpay).'}
            </span>
          </div>

          {error && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-[#DC2626]">
              {error}
            </div>
          )}
        </div>

        <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            disabled={processing}
            className="px-4 py-2 text-sm font-medium text-slate-700 hover:text-slate-900 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={processing || loadingConfig}
            onClick={() => void handleCheckout()}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
          >
            {processing ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Processing...
              </>
            ) : razorpayConfigured ? (
              <>Pay ₹{selectedPlan.priceInr} with Razorpay</>
            ) : (
              <>Activate Pass (Demo ₹{selectedPlan.priceInr})</>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
