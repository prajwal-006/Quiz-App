import type { User } from 'firebase/auth';
import { Check, CheckCircle2, Layers, Receipt, ShieldCheck } from 'lucide-react';
import {
  EXAM_CATEGORY_LABELS,
  formatDateShort,
  getActivePassScopes,
  getDaysRemaining,
  getPassPlanScopeLabel,
  hasActivePass,
  type PassPlan,
  type PassPurchase,
  type UserProfile,
} from '../types/platform';

interface PassesPageProps {
  user: User | null;
  profile: UserProfile | null;
  plans: PassPlan[];
  passes: PassPurchase[];
  onSignIn: () => void;
  onSelectPlan: (plan: PassPlan) => void;
}

export function PassesPage({
  user,
  profile,
  plans,
  passes,
  onSignIn,
  onSelectPlan,
}: PassesPageProps) {
  const activePass = hasActivePass(profile);
  const daysLeft = getDaysRemaining(profile);
  const activeScopes = getActivePassScopes(profile, passes);
  const activePlans = plans.filter((p) => p.isActive);

  const enrolledScopeSummary = activeScopes.hasAllAccess
    ? 'All Competitive Exams'
    : activeScopes.categories.length > 0
    ? activeScopes.categories.map((c) => EXAM_CATEGORY_LABELS[c]).join(' + ')
    : 'Free Sample Access';

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10 space-y-10">
      <section className="max-w-2xl space-y-3">
        <p className="text-xs font-medium text-slate-500">
          Course-Scoped &amp; All-Access Prepaid Passes
        </p>
        <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 [text-wrap:balance]">
          Enroll in your target course or unlock all exams.
        </h1>
        <p className="text-base text-slate-600 leading-relaxed">
          All Free Sample tests stay open for everyone. Choose a dedicated course pass (such as
          Banking Exams Only) to unlock everything inside that track—including formulas, short
          tricks, and full mocks—or pick an All-Access Pass for every exam category.
        </p>
      </section>

      {user && (
        <section className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="text-xs text-slate-500">
              Account Enrollment Status · {profile?.email || profile?.phone || user.email || user.phoneNumber}
            </p>
            {activePass ? (
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-[#059669]">
                  <CheckCircle2 className="w-5 h-5 shrink-0" />
                  <p className="text-lg font-bold text-slate-900">
                    {profile?.activePassName || 'Active Pass'}
                  </p>
                </div>
                <p className="text-xs text-slate-600 inline-flex items-center gap-1.5">
                  <Layers className="w-3.5 h-3.5 text-[#1D4ED8]" />
                  Unlocked Course Access:{' '}
                  <strong className="text-slate-900">{enrolledScopeSummary}</strong>
                </p>
              </div>
            ) : (
              <p className="text-lg font-bold text-slate-900">No Active Pass (Free Sample Access)</p>
            )}
          </div>

          {activePass && (
            <div className="sm:text-right">
              <p className="text-xs text-slate-500">Valid Until</p>
              <p className="font-mono text-sm font-semibold text-slate-900 tabular-nums mt-0.5">
                {formatDateShort(profile?.validUntil)} ({daysLeft}{' '}
                {daysLeft === 1 ? 'day' : 'days'} remaining)
              </p>
            </div>
          )}
        </section>
      )}

      {/* Live Database Pass Plans */}
      {activePlans.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-8 text-sm text-slate-600">
          No active pass plans are currently published.
        </div>
      ) : (
        <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {activePlans.map((plan) => {
            const perDay = (plan.priceInr / Math.max(1, plan.durationDays)).toFixed(2);
            const scopeText = getPassPlanScopeLabel(plan);
            const isScoped =
              Array.isArray(plan.allowedCategories) && plan.allowedCategories.length > 0;
            return (
              <div
                key={plan.id}
                className={`bg-white rounded-xl p-7 flex flex-col justify-between border ${
                  plan.isPopular ? 'border-[#1D4ED8]' : 'border-slate-200'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-3">
                    <span
                      className={`inline-flex items-center gap-1.5 text-[11px] font-semibold ${
                        isScoped ? 'text-[#1D4ED8]' : 'text-[#059669]'
                      }`}
                    >
                      <Layers className="w-3.5 h-3.5" />
                      {scopeText}
                    </span>
                    {plan.isPopular && (
                      <span className="text-xs font-semibold text-[#1D4ED8]">Recommended</span>
                    )}
                  </div>

                  <h2 className="mt-2 text-xl font-bold text-slate-900">{plan.name}</h2>

                  <div className="mt-4 flex items-baseline gap-2">
                    <span className="font-mono text-4xl font-bold text-slate-900 tabular-nums">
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
                </div>

                <button
                  type="button"
                  onClick={() => (user ? onSelectPlan(plan) : onSignIn())}
                  className={`mt-8 w-full py-3 px-4 text-sm font-semibold rounded-lg transition-colors cursor-pointer ${
                    plan.isPopular
                      ? 'bg-[#1D4ED8] hover:bg-[#1E40AF] text-white'
                      : 'bg-slate-900 hover:bg-slate-800 text-white'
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
        Course isolation applies automatically: a Banking-only pass unlocks all Banking exams and
        keeps other categories separate unless you enroll in them or upgrade to All-Access.
      </p>

      {/* Receipt Table */}
      {user && (
        <section className="space-y-4">
          <div className="flex items-center gap-2">
            <Receipt className="w-4 h-4 text-slate-500" />
            <h2 className="text-xl font-bold text-slate-900">Your Enrollment &amp; Pass History</h2>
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
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {passes.map((p) => (
                    <tr key={p.id} className="hover:bg-slate-50/50">
                      <td className="py-3.5 px-5 font-medium text-slate-900">{p.planName}</td>
                      <td className="py-3.5 px-5 text-xs font-semibold text-[#1D4ED8]">
                        {getPassPlanScopeLabel({
                          allowedCategories: p.allowedCategories,
                          scopeLabel: p.scopeLabel,
                        })}
                      </td>
                      <td className="py-3.5 px-5 font-mono tabular-nums text-slate-900">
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
                      <td className="py-3.5 px-5 font-mono text-xs tabular-nums font-medium text-slate-900">
                        {formatDateShort(p.validUntil)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
