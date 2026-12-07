import { useEffect, useState } from 'react';
import { Banknote, Check, Coins, Play, Save, ShieldCheck, Trophy } from 'lucide-react';
import { TRACK_MOVERS, resolveGamificationConfig } from '../../lib/gamification';
import { saveSiteSettings } from '../../lib/platformService';
import type { SiteSettings, TrackMoverStyle } from '../../types/platform';
import { GamifiedJourneyTrack, TrackMoverSvg } from '../GamifiedJourneyTrack';

interface AdminGamificationTabProps {
  siteSettings: SiteSettings;
  isOwner: boolean;
  onNotify: (msg: string, tone?: 'success' | 'error') => void;
}

export function AdminGamificationTab({
  siteSettings,
  isOwner,
  onNotify,
}: AdminGamificationTabProps) {
  const resolved = resolveGamificationConfig(siteSettings);

  const [enabled, setEnabled] = useState(resolved.enabled);
  const [trackTitle, setTrackTitle] = useState(resolved.trackTitle);
  const [moverStyle, setMoverStyle] = useState<TrackMoverStyle>(resolved.trackMoverStyle);
  const [pointsPerTestCompletion, setPointsPerTestCompletion] = useState(
    resolved.pointsPerTestCompletion
  );
  const [pointsPassBonus, setPointsPassBonus] = useState(resolved.pointsPassBonus);
  const [pointsPerCorrectAnswer, setPointsPerCorrectAnswer] = useState(
    resolved.pointsPerCorrectAnswer
  );
  const [minPassPercentage, setMinPassPercentage] = useState(resolved.minPassPercentage);
  const [advanceWithoutPassing, setAdvanceWithoutPassing] = useState(
    resolved.advanceWithoutPassing
  );
  const [pointsPerLevel, setPointsPerLevel] = useState(resolved.pointsPerLevel);
  const [totalTrackLevels, setTotalTrackLevels] = useState(resolved.totalTrackLevels);
  const [pointsToCashEnabled, setPointsToCashEnabled] = useState(resolved.pointsToCashEnabled);
  const [pointsPerCashUnit, setPointsPerCashUnit] = useState(resolved.pointsPerCashUnit);
  const [rupeesPerCashUnit, setRupeesPerCashUnit] = useState(resolved.rupeesPerCashUnit);
  const [minPointsToConvert, setMinPointsToConvert] = useState(resolved.minPointsToConvert);
  const [maxMonthlyCashoutInr, setMaxMonthlyCashoutInr] = useState(resolved.maxMonthlyCashoutInr);
  const [saving, setSaving] = useState(false);

  // Interactive test-drive state for the live preview
  const [previewFrom, setPreviewFrom] = useState(2);
  const [previewStage, setPreviewStage] = useState(3);

  useEffect(() => {
    const next = resolveGamificationConfig(siteSettings);
    setEnabled(next.enabled);
    setTrackTitle(next.trackTitle);
    setMoverStyle(next.trackMoverStyle);
    setPointsPerTestCompletion(next.pointsPerTestCompletion);
    setPointsPassBonus(next.pointsPassBonus);
    setPointsPerCorrectAnswer(next.pointsPerCorrectAnswer);
    setMinPassPercentage(next.minPassPercentage);
    setAdvanceWithoutPassing(next.advanceWithoutPassing);
    setPointsPerLevel(next.pointsPerLevel);
    setTotalTrackLevels(next.totalTrackLevels);
    setPointsToCashEnabled(next.pointsToCashEnabled);
    setPointsPerCashUnit(next.pointsPerCashUnit);
    setRupeesPerCashUnit(next.rupeesPerCashUnit);
    setMinPointsToConvert(next.minPointsToConvert);
    setMaxMonthlyCashoutInr(next.maxMonthlyCashoutInr);
  }, [siteSettings]);

  const handleTestDrive = () => {
    const nextStage = previewStage >= totalTrackLevels ? 2 : previewStage + 1;
    setPreviewFrom(Math.max(1, nextStage - 1));
    setPreviewStage(nextStage);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const safePtsUnit = Math.max(10, Math.min(10000, Math.floor(Number(pointsPerCashUnit) || 100)));
    const safeRsUnit = Math.max(1, Math.min(1000, Math.floor(Number(rupeesPerCashUnit) || 10)));
    const safeMinPts = Math.max(
      safePtsUnit,
      Math.min(50000, Math.floor(Number(minPointsToConvert) || safePtsUnit))
    );
    const safeCapInr = Math.max(10, Math.min(50000, Math.floor(Number(maxMonthlyCashoutInr) || 1000)));

    setSaving(true);
    try {
      await saveSiteSettings({
        ...siteSettings,
        gamificationEnabled: enabled,
        trackTitle: trackTitle.trim() || 'ScoreVault Rank Circuit',
        trackMoverStyle: moverStyle,
        pointsPerTestCompletion: Number(pointsPerTestCompletion) || 60,
        pointsPassBonus: Number(pointsPassBonus) || 0,
        pointsPerCorrectAnswer: Number(pointsPerCorrectAnswer) || 0,
        minPassPercentage: Number(minPassPercentage) || 50,
        advanceWithoutPassing,
        pointsPerLevel: Number(pointsPerLevel) || 150,
        totalTrackLevels: Number(totalTrackLevels) || 10,
        pointsToCashEnabled,
        pointsPerCashUnit: safePtsUnit,
        rupeesPerCashUnit: safeRsUnit,
        minPointsToConvert: safeMinPts,
        maxMonthlyCashoutInr: safeCapInr,
      });
      onNotify(
        `Saved! Track rules & Points-to-Cash (${safePtsUnit} pts = ₹${safeRsUnit}) are now live.`
      );
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Could not save gamification settings.',
        'error'
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900">
            Journey Track &amp; Gamification Engine
          </h2>
          <p className="text-sm text-slate-600 mt-0.5">
            Configure the animated level track, moving token artwork, point rewards, and whether
            completing a test advances learners even below minimum pass marks.
          </p>
        </div>

        <button
          type="button"
          onClick={handleTestDrive}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#4F46E5] bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 rounded-lg cursor-pointer self-start sm:self-auto"
        >
          <Play className="w-3.5 h-3.5" />
          Test Drive Mover (Lv.{previewStage} → Lv.{previewStage >= totalTrackLevels ? 2 : previewStage + 1})
        </button>
      </div>

      {/* Delegation info banner */}
      <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 flex items-start gap-2.5 text-xs text-slate-600">
        <ShieldCheck className="w-4 h-4 text-[#4F46E5] shrink-0 mt-0.5" />
        <p>
          <strong className="text-slate-800">
            {isOwner ? 'Owner Authority (Delegatable):' : 'Delegated Gamification Access:'}
          </strong>{' '}
          {isOwner
            ? 'As an Owner, you have full control over the Journey Track and can delegate "Journey Track & Gamification" to any Level 3, Level 2, or Level 1 Admin under Users & Access → Hierarchy.'
            : 'An Owner has delegated Journey Track & Gamification controls to your admin account. All changes are logged in the supervisory audit trail.'}
        </p>
      </div>

      {/* Live Interactive Track Preview */}
      <GamifiedJourneyTrack
        trackTitle={trackTitle.trim() || 'ScoreVault Rank Circuit'}
        moverStyle={moverStyle}
        totalLevels={totalTrackLevels}
        currentStage={Math.min(totalTrackLevels, previewStage)}
        animateFromStage={Math.min(totalTrackLevels, previewFrom)}
        passedStages={[1]}
        completedStages={Array.from(
          { length: Math.max(0, Math.min(totalTrackLevels, previewStage) - 1) },
          (_, i) => i + 1
        )}
        totalXp={previewStage * pointsPerLevel}
        streakDays={4}
        advanceWithoutPassing={advanceWithoutPassing}
        compact
      />

      {/* Settings Form */}
      <form
        onSubmit={(e) => void handleSave(e)}
        className="bg-white border border-slate-200 rounded-2xl p-6 space-y-6"
      >
        {/* Top Row: Enable Switch & Track Title */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5 items-center pb-5 border-b border-slate-100">
          <label className="flex items-start gap-3 p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 cursor-pointer">
            <input
              type="checkbox"
              checked={enabled}
              onChange={(e) => setEnabled(e.target.checked)}
              className="mt-0.5 accent-[#4F46E5] w-4 h-4"
            />
            <div>
              <p className="text-sm font-bold text-slate-900">Enable Gamified Journey Track</p>
              <p className="text-xs text-slate-600 mt-0.5">
                Show the animated winding level track on the learner home screen and post-test
                celebration dashboard.
              </p>
            </div>
          </label>

          <div>
            <label className="block text-xs font-bold text-slate-800 mb-1.5">
              Track Name (Shown to Learners)
            </label>
            <input
              type="text"
              required
              maxLength={60}
              value={trackTitle}
              onChange={(e) => setTrackTitle(e.target.value)}
              placeholder="ScoreVault Rank Circuit"
              className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-xl focus:outline-none focus:border-[#4F46E5]"
            />
          </div>
        </div>

        {/* Unique Moving Token Selector */}
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                <Trophy className="w-4 h-4 text-[#4F46E5]" />
                Select Animated Track Mover
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Choose the unique vehicle/icon that physically moves along the track from one level
                to the next after every test.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {TRACK_MOVERS.map((mover) => {
              const selected = moverStyle === mover.id;
              return (
                <button
                  key={mover.id}
                  type="button"
                  onClick={() => {
                    setMoverStyle(mover.id);
                    handleTestDrive();
                  }}
                  className={`text-left p-4 rounded-xl border transition-all cursor-pointer flex flex-col gap-2.5 ${
                    selected
                      ? 'border-[#4F46E5] bg-indigo-50/40 ring-1 ring-indigo-500/20'
                      : 'border-slate-200 bg-white hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <div className="w-12 h-12 rounded-xl bg-white border border-slate-200/80 flex items-center justify-center shadow-xs">
                      <TrackMoverSvg style={mover.id} size={42} />
                    </div>
                    {selected && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#4F46E5] bg-white px-2 py-0.5 rounded-md border border-indigo-200">
                        <Check className="w-3 h-3" /> Active
                      </span>
                    )}
                  </div>
                  <div>
                    <p className="text-xs font-bold text-slate-900">{mover.name}</p>
                    <p className="text-[11px] text-slate-500 leading-snug mt-0.5">
                      {mover.tagline}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Progression & Points Rules */}
        <div className="space-y-4 pt-2 border-t border-slate-100">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Level Progression &amp; Points Rules
              </h3>
              <p className="text-xs text-slate-500">
                Control exactly how points, pass bonuses, and track stages increase after each test.
              </p>
            </div>
          </div>

          <label className="flex items-start gap-3 p-4 rounded-xl border border-teal-200 bg-teal-50/50 cursor-pointer">
            <input
              type="checkbox"
              checked={advanceWithoutPassing}
              onChange={(e) => setAdvanceWithoutPassing(e.target.checked)}
              className="mt-0.5 accent-[#0D9488] w-4 h-4"
            />
            <div>
              <p className="text-xs font-bold text-slate-900">
                Advance Mover Even Without Passing Minimum Marks (Recommended)
              </p>
              <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                When enabled, completing any test moves the token forward to the next level and
                awards completion points so learners stay motivated. Passing the minimum percentage
                additionally unlocks a <strong>Gold Star</strong> on that level plus the Pass Bonus.
              </p>
            </div>
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Points per Completed Test (10–500)
              </label>
              <input
                type="number"
                min={10}
                max={500}
                value={pointsPerTestCompletion}
                onChange={(e) => setPointsPerTestCompletion(Number(e.target.value))}
                className="w-full px-3.5 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-[#4F46E5]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Extra Pass Bonus Points (0–500)
              </label>
              <input
                type="number"
                min={0}
                max={500}
                value={pointsPassBonus}
                onChange={(e) => setPointsPassBonus(Number(e.target.value))}
                className="w-full px-3.5 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-[#4F46E5]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Points per Correct Answer (0–50)
              </label>
              <input
                type="number"
                min={0}
                max={50}
                value={pointsPerCorrectAnswer}
                onChange={(e) => setPointsPerCorrectAnswer(Number(e.target.value))}
                className="w-full px-3.5 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-[#4F46E5]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Minimum Pass Percentage (10–95%)
              </label>
              <input
                type="number"
                min={10}
                max={95}
                value={minPassPercentage}
                onChange={(e) => setMinPassPercentage(Number(e.target.value))}
                className="w-full px-3.5 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-[#4F46E5]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Points Required per Level (50–2000)
              </label>
              <input
                type="number"
                min={50}
                max={2000}
                value={pointsPerLevel}
                onChange={(e) => setPointsPerLevel(Number(e.target.value))}
                className="w-full px-3.5 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-[#4F46E5]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Total Track Levels (5–20 Stages)
              </label>
              <input
                type="number"
                min={5}
                max={20}
                value={totalTrackLevels}
                onChange={(e) => setTotalTrackLevels(Number(e.target.value))}
                className="w-full px-3.5 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-[#0F172A]"
              />
            </div>
          </div>
        </div>

        {/* Points-to-Real-Money Wallet Engine (Default: 100 pts = ₹10) */}
        <div className="space-y-4 pt-5 border-t border-slate-200">
          <div className="rounded-2xl bg-[#0F172A] border-2 border-[#FACC15] p-5 text-white space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-3">
                <span className="w-10 h-10 rounded-xl bg-[#FACC15] text-[#0F172A] flex items-center justify-center shrink-0">
                  <Banknote className="w-5 h-5" />
                </span>
                <div>
                  <h3 className="text-sm sm:text-base font-extrabold text-white flex items-center gap-2">
                    Points-to-Real-Money Wallet Engine
                    <span className="font-mono text-[11px] font-extrabold px-2 py-0.5 rounded-md bg-[#FACC15] text-[#0F172A]">
                      {Math.max(10, pointsPerCashUnit || 100)} pts = ₹{Math.max(1, rupeesPerCashUnit || 10)}
                    </span>
                  </h3>
                  <p className="text-xs text-slate-300 mt-0.5 leading-relaxed">
                    Reward consistent aspirants by letting them convert earned points directly into
                    real Wallet Cash (₹) usable on any ScoreVault Pass checkout.
                  </p>
                </div>
              </div>

              <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white/10 border border-white/15 cursor-pointer shrink-0">
                <input
                  type="checkbox"
                  checked={pointsToCashEnabled}
                  onChange={(e) => setPointsToCashEnabled(e.target.checked)}
                  className="accent-[#FACC15] w-4 h-4"
                />
                <span className="text-xs font-bold text-white">
                  {pointsToCashEnabled ? 'Conversion Live' : 'Paused'}
                </span>
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="bg-slate-800/80 border border-slate-700 rounded-xl p-3">
                <label className="block text-[11px] font-bold text-[#FACC15] mb-1">
                  Points per Cash Unit
                </label>
                <input
                  type="number"
                  min={10}
                  max={10000}
                  step={10}
                  value={pointsPerCashUnit}
                  onChange={(e) => setPointsPerCashUnit(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm font-mono font-bold bg-[#0F172A] text-white border border-slate-600 rounded-lg focus:outline-none focus:border-[#FACC15]"
                />
                <p className="text-[10px] text-slate-400 mt-1">Default: 100 points</p>
              </div>

              <div className="bg-slate-800/80 border border-slate-700 rounded-xl p-3">
                <label className="block text-[11px] font-bold text-[#FACC15] mb-1">
                  Real Money Value (₹)
                </label>
                <input
                  type="number"
                  min={1}
                  max={1000}
                  value={rupeesPerCashUnit}
                  onChange={(e) => setRupeesPerCashUnit(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm font-mono font-bold bg-[#0F172A] text-white border border-slate-600 rounded-lg focus:outline-none focus:border-[#FACC15]"
                />
                <p className="text-[10px] text-slate-400 mt-1">Default: ₹10 per unit</p>
              </div>

              <div className="bg-slate-800/80 border border-slate-700 rounded-xl p-3">
                <label className="block text-[11px] font-bold text-[#FACC15] mb-1">
                  Minimum Points to Convert
                </label>
                <input
                  type="number"
                  min={10}
                  max={50000}
                  step={10}
                  value={minPointsToConvert}
                  onChange={(e) => setMinPointsToConvert(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm font-mono font-bold bg-[#0F172A] text-white border border-slate-600 rounded-lg focus:outline-none focus:border-[#FACC15]"
                />
                <p className="text-[10px] text-slate-400 mt-1">Threshold before 1st claim</p>
              </div>

              <div className="bg-slate-800/80 border border-slate-700 rounded-xl p-3">
                <label className="block text-[11px] font-bold text-[#FACC15] mb-1">
                  Max Cashout Cap / Student (₹)
                </label>
                <input
                  type="number"
                  min={10}
                  max={50000}
                  step={50}
                  value={maxMonthlyCashoutInr}
                  onChange={(e) => setMaxMonthlyCashoutInr(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm font-mono font-bold bg-[#0F172A] text-white border border-slate-600 rounded-lg focus:outline-none focus:border-[#FACC15]"
                />
                <p className="text-[10px] text-slate-400 mt-1">Enforced in Firestore Rules</p>
              </div>
            </div>

            {/* Live Payout Preview Bar */}
            {(() => {
              const pUnit = Math.max(10, Number(pointsPerCashUnit) || 100);
              const rUnit = Math.max(1, Number(rupeesPerCashUnit) || 10);
              const avgTestPts =
                (Number(pointsPerTestCompletion) || 100) +
                (Number(pointsPassBonus) || 60) +
                10 * (Number(pointsPerCorrectAnswer) || 5);
              const avgTestRs = ((avgTestPts / pUnit) * rUnit).toFixed(1);
              return (
                <div className="rounded-xl bg-white/6 border border-white/10 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
                  <div className="flex items-center gap-2 text-slate-200">
                    <Coins className="w-4 h-4 text-[#FACC15] shrink-0" />
                    <span>
                      Live Payout Preview:{' '}
                      <strong className="text-[#FACC15] font-mono">{pUnit} pts = ₹{rUnit}</strong>
                      {' · '}
                      <strong className="text-white font-mono">
                        {pUnit * 5} pts = ₹{rUnit * 5}
                      </strong>
                      {' · '}
                      <strong className="text-emerald-300 font-mono">
                        {pUnit * 10} pts = ₹{rUnit * 10}
                      </strong>
                    </span>
                  </div>
                  <span className="font-mono text-[11px] text-slate-300">
                    Avg passed mock (~{avgTestPts} pts) ≈{' '}
                    <strong className="text-[#FACC15]">₹{avgTestRs}</strong>
                  </span>
                </div>
              );
            })()}
          </div>
        </div>

        <div className="flex items-center justify-end pt-3 border-t border-slate-100">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-extrabold text-[#0F172A] bg-[#FACC15] hover:bg-[#EAB308] disabled:opacity-50 rounded-xl shadow-xs transition-colors cursor-pointer"
          >
            <Save className="w-4 h-4" />
            {saving ? 'Saving Track & Cash Rules...' : 'Save Gamification & Cash Rules'}
          </button>
        </div>
      </form>
    </div>
  );
}
