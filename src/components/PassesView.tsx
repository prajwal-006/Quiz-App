import type { User } from 'firebase/auth';
import { Check, CheckCircle2, Receipt, ShieldCheck } from 'lucide-react';
import {
  getFreeQuizzesRemaining,
  getPassDaysRemaining,
  hasActivePass,
  PASS_PLANS,
  type PassPlanId,
  type PassPurchase,
  type UserProfile,
} from '../types/quiz';

interface PassesViewProps {
  user: User | null;
  profile: UserProfile | null;
  passes: PassPurchase[];
  onSignIn: () => void;
  onSelectPlan: (planId: PassPlanId) => void;
}

export function PassesView({
  user,
  profile,
  passes,
  onSignIn,
  onSelectPlan,
}: PassesViewProps) {
  const activePass = hasActivePass(profile);
  const daysLeft = getPassDaysRemaining(profile);
  const freeLeft = getFreeQuizzesRemaining(profile);

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-10 space-y-10">
      {/* Header */}
      <section className="max-w-2xl space-y-3">
        <p className="text-xs font-medium text-slate-500">Simple Prepaid Access · No Auto-Renewal</p>
        <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 [text-wrap:balance]">
          Unlock every quiz with a 15-day or 30-day pass.
        </h1>
        <p className="text-base text-slate-600 leading-relaxed">
          Start with 2 free quizzes when you sign in with Google. Whenever you are ready to unlock
          the complete catalog and all future admin-added question sets, pick the pass that matches
          your schedule.
        </p>
      </section>

      {/* Current Account Pass Banner */}
      {user && (
        <section className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="text-xs text-slate-500">Current Membership for {user.email}</p>
            {activePass && profile?.passExpiresAt ? (
              <div className="flex items-center gap-2 text-[#059669]">
                <CheckCircle2 className="w-5 h-5 shrink-0" />
                <p className="text-lg font-bold text-slate-900">
                  {profile.activePassType === 'pass_30d'
                    ? '30-Day Mastery Pass Active'
                    : '15-Day Sprint Pass Active'}
                </p>
              </div>
            ) : (
              <p className="text-lg font-bold text-slate-900">
                Free Tier · {freeLeft} of 2 free quizzes remaining
              </p>
            )}
          </div>

          {activePass && profile?.passExpiresAt && (
            <div className="sm:text-right">
              <p className="text-xs text-slate-500">Valid Through</p>
              <p className="font-mono text-sm font-semibold text-slate-900 tabular-nums mt-0.5">
                {profile.passExpiresAt.toDate().toLocaleDateString('en-IN', {
                  day: 'numeric',
                  month: 'short',
                  year: 'numeric',
                })}{' '}
                ({daysLeft} {daysLeft === 1 ? 'day' : 'days'} left)
              </p>
            </div>
          )}
        </section>
      )}

      {/* Two Plan Cards */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {(['pass_15d', 'pass_30d'] as PassPlanId[]).map((planKey) => {
          const plan = PASS_PLANS[planKey];
          const isFeatured = Boolean(plan.recommended);

          return (
            <div
              key={plan.id}
              className={`bg-white rounded-xl p-7 flex flex-col justify-between border ${
                isFeatured ? 'border-[#1D4ED8]' : 'border-slate-200'
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-3">
                  <h2 className="text-xl font-bold text-slate-900">{plan.name}</h2>
                  {isFeatured && (
                    <span className="text-xs font-semibold text-[#1D4ED8]">Most Popular</span>
                  )}
                </div>

                <div className="mt-4 flex items-baseline gap-2">
                  <span className="font-mono text-4xl font-bold text-slate-900 tabular-nums">
                    ₹{plan.priceInr}
                  </span>
                  <span className="text-sm text-slate-500">
                    / {plan.durationDays} days · {plan.dailyRateLabel}
                  </span>
                </div>

                <p className="mt-3 text-sm text-slate-600 leading-relaxed">{plan.summary}</p>

                <ul className="mt-6 pt-6 border-t border-slate-100 space-y-3">
                  {plan.highlights.map((item) => (
                    <li key={item} className="flex items-start gap-2.5 text-sm text-slate-700">
                      <Check className="w-4 h-4 text-[#059669] shrink-0 mt-0.5" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="mt-8">
                <button
                  type="button"
                  onClick={() => (user ? onSelectPlan(plan.id) : onSignIn())}
                  className={`w-full py-3 px-4 text-sm font-semibold rounded-lg transition-colors cursor-pointer ${
                    isFeatured
                      ? 'bg-[#1D4ED8] hover:bg-[#1E40AF] text-white'
                      : 'bg-slate-900 hover:bg-slate-800 text-white'
                  }`}
                >
                  {!user
                    ? 'Sign in with Google to Buy'
                    : activePass
                    ? `Extend by ${plan.durationDays} Days — ₹${plan.priceInr}`
                    : `Buy ${plan.durationDays}-Day Pass — ₹${plan.priceInr}`}
                </button>
              </div>
            </div>
          );
        })}
      </section>

      {/* Honest trust line */}
      <p className="text-xs text-slate-500 flex items-center gap-2">
        <ShieldCheck className="w-4 h-4 text-[#059669] shrink-0" />
        Passes stack automatically onto your remaining validity if you renew early. Receipts are
        permanently recorded in your account.
      </p>

      {/* Purchase Receipt History */}
      {user && (
        <section className="space-y-4 pt-2">
          <div className="flex items-center gap-2">
            <Receipt className="w-4 h-4 text-slate-500" />
            <h2 className="text-xl font-bold text-slate-900">Your Pass Receipts</h2>
          </div>

          {passes.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-6 text-sm text-slate-600">
              No pass purchases recorded yet. Your receipts will appear here once you activate a
              pass.
            </div>
          ) : (
            <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 text-xs text-slate-500 bg-slate-50/70">
                  <tr>
                    <th className="py-3 px-5 font-medium">Plan</th>
                    <th className="py-3 px-5 font-medium">Amount</th>
                    <th className="py-3 px-5 font-medium">Method</th>
                    <th className="py-3 px-5 font-medium">Purchased</th>
                    <th className="py-3 px-5 font-medium">Expires</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {passes.map((p) => (
                    <tr key={p.id} className="hover:bg-slate-50/50">
                      <td className="py-3.5 px-5 font-medium text-slate-900">{p.planName}</td>
                      <td className="py-3.5 px-5 font-mono tabular-nums text-slate-900">
                        ₹{p.amountInr}
                      </td>
                      <td className="py-3.5 px-5 uppercase text-xs font-mono text-slate-600">
                        {p.paymentMethod}
                      </td>
                      <td className="py-3.5 px-5 font-mono text-xs tabular-nums text-slate-600">
                        {p.purchasedAt?.toDate?.().toLocaleDateString('en-IN', {
                          day: 'numeric',
                          month: 'short',
                          year: 'numeric',
                        }) ?? 'Just now'}
                      </td>
                      <td className="py-3.5 px-5 font-mono text-xs tabular-nums text-slate-900">
                        {p.expiresAt?.toDate?.().toLocaleDateString('en-IN', {
                          day: 'numeric',
                          month: 'short',
                          year: 'numeric',
                        })}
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
