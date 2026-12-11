import { useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import { Check, CheckCircle2, Layers, Printer, Receipt, ShieldCheck, Tag, X } from 'lucide-react';
import {
  EXAM_CATEGORY_LABELS,
  formatDateShort,
  getActivePassScopes,
  getDaysRemaining,
  getPassPlanScopeLabel,
  hasActivePass,
  isCouponApplicableToPlan,
  PRIMARY_EXAM_CATEGORIES,
  type CouponCode,
  type ExamCategory,
  type PassPlan,
  type PassPurchase,
  type UserProfile,
} from '../types/platform';

interface PassesPageProps {
  user: User | null;
  profile: UserProfile | null;
  plans: PassPlan[];
  passes: PassPurchase[];
  coupons?: CouponCode[];
  onSignIn: () => void;
  onSelectPlan: (plan: PassPlan) => void;
}

type PassFilterKey = 'all' | 'all_access' | ExamCategory;

export function PassesPage({
  user,
  profile,
  plans,
  passes,
  coupons = [],
  onSignIn,
  onSelectPlan,
}: PassesPageProps) {
  const [selectedCategory, setSelectedCategory] = useState<PassFilterKey>('all');
  const [receiptModalPass, setReceiptModalPass] = useState<PassPurchase | null>(null);

  const activePass = hasActivePass(profile);
  const daysLeft = getDaysRemaining(profile);
  const activeScopes = getActivePassScopes(profile, passes);
  const activePlans = useMemo(() => plans.filter((p) => p.isActive), [plans]);

  const filteredPlans = useMemo(() => {
    if (selectedCategory === 'all') return activePlans;
    if (selectedCategory === 'all_access') {
      return activePlans.filter(
        (p) => !Array.isArray(p.allowedCategories) || p.allowedCategories.length === 0
      );
    }
    return activePlans.filter(
      (p) =>
        !Array.isArray(p.allowedCategories) ||
        p.allowedCategories.length === 0 ||
        p.allowedCategories.includes(selectedCategory)
    );
  }, [activePlans, selectedCategory]);

  const enrolledScopeSummary = activeScopes.hasAllAccess
    ? 'All Competitive Exams'
    : activeScopes.categories.length > 0
    ? activeScopes.categories.map((c) => EXAM_CATEGORY_LABELS[c]).join(' + ')
    : 'Free Sample Access';

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10 space-y-10">
      <section className="max-w-2xl space-y-3">
        <p className="text-xs font-bold uppercase tracking-wider text-[#B45309]">
          Exam-Scoped &amp; All-Access Prepaid Passes
        </p>
        <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-[#0F172A] [text-wrap:balance]">
          Unlock your target exam track or go All-Access.
        </h1>
        <p className="text-base text-slate-600 leading-relaxed">
          All Free Sample tests stay open forever. Pick a focused single-exam pass (Bank, SSC,
          UPSC CSE, CAPF AC, State PSCs, Railways) or unlock every Indian competitive exam under
          one ScoreVault All-Access Pass.
        </p>
      </section>

      {user && (
        <section className="bg-white border border-amber-200 rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xs">
          <div className="space-y-1">
            <p className="text-xs text-slate-500">
              Account Enrollment Status ·{' '}
              {profile?.email || profile?.phone || user.email || user.phoneNumber}
            </p>
            {activePass ? (
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-[#059669]">
                  <CheckCircle2 className="w-5 h-5 shrink-0" />
                  <p className="text-lg font-bold text-[#0F172A]">
                    {profile?.activePassName || 'Active Pass'}
                  </p>
                </div>
                <p className="text-xs text-slate-600 inline-flex items-center gap-1.5">
                  <Layers className="w-3.5 h-3.5 text-[#B45309]" />
                  Unlocked Course Access:{' '}
                  <strong className="text-[#0F172A]">{enrolledScopeSummary}</strong>
                </p>
              </div>
            ) : (
              <p className="text-lg font-bold text-[#0F172A]">
                No Active Pass (Free Sample Access)
              </p>
            )}
          </div>

          {activePass && (
            <div className="sm:text-right">
              <p className="text-xs text-slate-500">Valid Until</p>
              <p className="font-mono text-sm font-semibold text-[#0F172A] tabular-nums mt-0.5">
                {formatDateShort(profile?.validUntil)} ({daysLeft}{' '}
                {daysLeft === 1 ? 'day' : 'days'} remaining)
              </p>
            </div>
          )}
        </section>
      )}

      {/* Exam Category Filter Bar */}
      <div className="flex flex-wrap items-center gap-2">
        {(
          [
            { id: 'all', label: 'All Passes' },
            ...PRIMARY_EXAM_CATEGORIES.map((cat) => ({
              id: cat,
              label: EXAM_CATEGORY_LABELS[cat],
            })),
            { id: 'all_access', label: 'All-Access Pro' },
          ] as Array<{ id: PassFilterKey; label: string }>
        ).map((tab) => {
          const active = selectedCategory === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSelectedCategory(tab.id)}
              className={`px-3.5 py-2 text-xs font-semibold rounded-xl border transition-colors whitespace-nowrap cursor-pointer ${
                active
                  ? 'bg-[#FACC15] border-[#0F172A] text-[#0F172A]'
                  : 'bg-white border-slate-200 text-slate-600 hover:border-amber-300 hover:text-[#0F172A]'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Live Database Pass Plans */}
      {filteredPlans.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-8 text-sm text-slate-600">
          No active pass plans match this filter yet.
        </div>
      ) : (
        <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredPlans.map((plan) => {
            const perDay = (plan.priceInr / Math.max(1, plan.durationDays)).toFixed(2);
            const scopeText = getPassPlanScopeLabel(plan);
            const isScoped =
              Array.isArray(plan.allowedCategories) && plan.allowedCategories.length > 0;
            const matchingCoupons = coupons.filter(
              (c) =>
                c.isActive &&
                (!c.expiresAt || c.expiresAt.toMillis() > Date.now()) &&
                (c.usageLimit === 0 || c.usedCount < c.usageLimit) &&
                plan.priceInr >= c.minOrderInr &&
                isCouponApplicableToPlan(c, plan)
            );
            // Prefer exam/plan-specific coupon over global coupon when highlighting on card
            const highlightedCoupon =
              matchingCoupons.find(
                (c) =>
                  (Array.isArray(c.applicablePlanIds) && c.applicablePlanIds.length > 0) ||
                  (Array.isArray(c.allowedCategories) && c.allowedCategories.length > 0)
              ) ?? matchingCoupons[0];
            return (
              <div
                key={plan.id}
                className={`bg-white rounded-2xl p-7 flex flex-col justify-between border transition-shadow ${
                  plan.isPopular
                    ? 'border-[#EAB308] ring-1 ring-[#FACC15] shadow-md'
                    : 'border-slate-200 hover:border-amber-300'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-3">
                    <span
                      className={`inline-flex items-center gap-1.5 text-[11px] font-bold ${
                        isScoped ? 'text-[#B45309]' : 'text-[#059669]'
                      }`}
                    >
                      <Layers className="w-3.5 h-3.5" />
                      {scopeText}
                    </span>
                    {plan.isPopular && (
                      <span className="text-[11px] font-bold uppercase tracking-wider text-[#0F172A] bg-[#FEF9C3] border border-amber-300 px-2 py-0.5 rounded-md">
                        Recommended
                      </span>
                    )}
                  </div>

                  <h2 className="mt-2.5 text-xl font-bold text-[#0F172A]">{plan.name}</h2>

                  <div className="mt-4 flex items-baseline gap-2">
                    <span className="font-mono text-4xl font-bold text-[#0F172A] tabular-nums">
                      ₹{plan.priceInr}
                    </span>
                    <span className="text-xs font-mono text-slate-500 tabular-nums">
                      / {plan.durationDays} days · ₹{perDay}/day
                    </span>
                  </div>

                  <p className="mt-3 text-sm text-slate-600 leading-relaxed">{plan.description}</p>

                  <ul className="mt-6 pt-5 border-t border-slate-100 space-y-2.5">
                    {plan.highlights.map((h) => (
                      <li key={h} className="flex items-start gap-2.5 text-sm text-slate-700">
                        <Check className="w-4 h-4 text-[#059669] shrink-0 mt-0.5" />
                        <span>{h}</span>
                      </li>
                    ))}
                  </ul>
                  {highlightedCoupon && (
                    <div className="mt-5 px-3 py-2 rounded-lg bg-amber-50/90 border border-dashed border-amber-400 flex items-center justify-between gap-2 text-xs">
                      <span className="inline-flex items-center gap-1.5 text-amber-900 font-semibold min-w-0 truncate">
                        <Tag className="w-3.5 h-3.5 text-[#B45309] shrink-0" />
                        Use{' '}
                        <span className="font-mono font-bold text-[#0F172A]">
                          {highlightedCoupon.code}
                        </span>
                      </span>
                      <span className="font-mono font-bold text-[#059669] shrink-0">
                        {highlightedCoupon.discountType === 'percent'
                          ? `${highlightedCoupon.discountValue}% OFF`
                          : `₹${highlightedCoupon.discountValue} OFF`}
                      </span>
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => (user ? onSelectPlan(plan) : onSignIn())}
                  className={`mt-8 w-full py-3 px-4 text-sm font-bold rounded-xl transition-colors cursor-pointer ${
                    plan.isPopular
                      ? 'bg-[#FACC15] hover:bg-[#EAB308] text-[#0F172A] shadow-xs'
                      : 'bg-[#0F172A] hover:bg-slate-800 text-white'
                  }`}
                >
                  {!user
                    ? 'Register / Login to Enroll'
                    : activePass
                    ? `Enroll / Extend +${plan.durationDays} Days — ₹${plan.priceInr}`
                    : `Enroll Now — ₹${plan.priceInr}`}
                </button>
              </div>
            );
          })}
        </section>
      )}

      <p className="text-xs text-slate-500 flex items-center gap-2">
        <ShieldCheck className="w-4 h-4 text-[#059669] shrink-0" />
        Server-verified course access: each exam pass unlocks all mock tests, analytics,
        and formula sheets for its category without auto-renewal.
      </p>

      {/* Receipt Table */}
      {user && (
        <section className="space-y-4">
          <div className="flex items-center gap-2">
            <Receipt className="w-4 h-4 text-[#B45309]" />
            <h2 className="text-xl font-bold text-[#0F172A]">
              Your Enrollment &amp; Pass History
            </h2>
          </div>

          {passes.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-6 text-sm text-slate-600">
              No passes purchased yet.
            </div>
          ) : (
            <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 text-xs text-slate-500 bg-slate-50/70">
                  <tr>
                    <th className="py-3 px-5 font-medium">Plan</th>
                    <th className="py-3 px-5 font-medium">Course Access</th>
                    <th className="py-3 px-5 font-medium">Amount</th>
                    <th className="py-3 px-5 font-medium">Duration</th>
                    <th className="py-3 px-5 font-medium">Source</th>
                    <th className="py-3 px-5 font-medium">Purchased</th>
                    <th className="py-3 px-5 font-medium">Valid Until</th>
                    <th className="py-3 px-5 font-medium text-right">Receipt</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {passes.map((p) => (
                    <tr key={p.id} className="hover:bg-amber-50/30">
                      <td className="py-3.5 px-5 font-medium text-[#0F172A]">{p.planName}</td>
                      <td className="py-3.5 px-5 text-xs font-semibold text-[#B45309]">
                        {getPassPlanScopeLabel({
                          allowedCategories: p.allowedCategories,
                          scopeLabel: p.scopeLabel,
                        })}
                      </td>
                      <td className="py-3.5 px-5 font-mono tabular-nums text-[#0F172A]">
                        ₹{p.amountInr}
                      </td>
                      <td className="py-3.5 px-5 font-mono tabular-nums text-xs text-slate-600">
                        {p.durationDays} days
                      </td>
                      <td className="py-3.5 px-5 font-mono text-xs text-slate-600">
                        {p.paymentProvider === 'razorpay'
                          ? 'Razorpay'
                          : p.paymentProvider === 'admin_grant'
                          ? 'Complimentary Pass'
                          : p.paymentProvider === 'free_coupon'
                          ? 'Promo Coupon'
                          : 'Test Checkout'}
                      </td>
                      <td className="py-3.5 px-5 font-mono text-xs tabular-nums text-slate-600">
                        {formatDateShort(p.purchasedAt)}
                      </td>
                      <td className="py-3.5 px-5 font-mono text-xs tabular-nums font-medium text-[#0F172A]">
                        {formatDateShort(p.validUntil)}
                      </td>
                      <td className="py-3.5 px-5 text-right">
                        <button
                          type="button"
                          onClick={() => setReceiptModalPass(p)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-[#0F172A] bg-[#FEF9C3] hover:bg-[#FACC15] border border-amber-300 rounded-lg cursor-pointer whitespace-nowrap"
                        >
                          <Receipt className="w-3.5 h-3.5" />
                          View
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* Printable Payment Receipt Modal */}
      {receiptModalPass && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/50 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          onClick={() => setReceiptModalPass(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-w-lg w-full bg-white border border-slate-200 rounded-2xl shadow-xl overflow-hidden"
          >
            <div className="px-6 py-4 bg-[#0F172A] text-white flex items-center justify-between gap-3">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#FACC15]">
                  ScoreVault Official Receipt
                </p>
                <h3 className="text-base font-bold mt-0.5">{receiptModalPass.planName}</h3>
              </div>
              <button
                type="button"
                onClick={() => setReceiptModalPass(null)}
                className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 cursor-pointer print:hidden"
                aria-label="Close receipt"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-3 pb-4 border-b border-slate-100">
                <div>
                  <p className="text-slate-500">Candidate</p>
                  <p className="font-semibold text-[#0F172A] mt-0.5">
                    {profile?.displayName || user?.displayName || 'ScoreVault Learner'}
                  </p>
                  <p className="text-slate-500">
                    {profile?.email || profile?.phone || user?.email || ''}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-slate-500">Receipt Reference</p>
                  <p className="font-mono font-semibold text-[#0F172A] mt-0.5 break-all">
                    {receiptModalPass.razorpayPaymentId ||
                      receiptModalPass.razorpayOrderId ||
                      receiptModalPass.id}
                  </p>
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-slate-600">Unlocked Scope</span>
                  <span className="font-semibold text-[#0F172A]">
                    {getPassPlanScopeLabel({
                      allowedCategories: receiptModalPass.allowedCategories,
                      scopeLabel: receiptModalPass.scopeLabel,
                    })}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-600">Validity Period</span>
                  <span className="font-mono tabular-nums text-[#0F172A]">
                    {formatDateShort(receiptModalPass.purchasedAt)} →{' '}
                    {formatDateShort(receiptModalPass.validUntil)} ({receiptModalPass.durationDays}{' '}
                    days)
                  </span>
                </div>
                {receiptModalPass.originalAmountInr !== undefined &&
                  receiptModalPass.originalAmountInr > receiptModalPass.amountInr && (
                    <div className="flex items-center justify-between">
                      <span className="text-slate-600">Original Price</span>
                      <span className="font-mono tabular-nums text-slate-500">
                        ₹{receiptModalPass.originalAmountInr}.00
                      </span>
                    </div>
                  )}
                {(receiptModalPass.couponDiscountInr ?? 0) > 0 && (
                  <div className="flex items-center justify-between text-[#059669]">
                    <span>
                      Coupon Discount
                      {receiptModalPass.couponCode ? ` (${receiptModalPass.couponCode})` : ''}
                    </span>
                    <span className="font-mono tabular-nums">
                      -₹{receiptModalPass.couponDiscountInr}.00
                    </span>
                  </div>
                )}
                {(receiptModalPass.walletUsedInr ?? 0) > 0 && (
                  <div className="flex items-center justify-between text-[#059669]">
                    <span>Referral Wallet Applied</span>
                    <span className="font-mono tabular-nums">
                      -₹{receiptModalPass.walletUsedInr}.00
                    </span>
                  </div>
                )}
                <div className="pt-3 border-t border-slate-200 flex items-center justify-between text-sm font-bold text-[#0F172A]">
                  <span>Total Paid</span>
                  <span className="font-mono tabular-nums">₹{receiptModalPass.amountInr}.00</span>
                </div>
              </div>
            </div>

            <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2.5 print:hidden">
              <button
                type="button"
                onClick={() => setReceiptModalPass(null)}
                className="px-3.5 py-2 text-xs font-semibold text-slate-600 hover:text-[#0F172A] cursor-pointer"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-[#0F172A] bg-[#FACC15] hover:bg-[#EAB308] rounded-lg cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                Print / Save PDF
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
