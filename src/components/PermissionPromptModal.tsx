import { Lock, Mic, ShieldCheck, X } from 'lucide-react';
import type { PermissionRuntimeState } from '../lib/permissionsManager';

interface PermissionPromptModalProps {
  open: boolean;
  micState: PermissionRuntimeState;
  busy?: boolean;
  onAllow: () => void;
  onClose: () => void;
  onOpenCenter?: () => void;
}

export function PermissionPromptModal({
  open,
  micState,
  busy = false,
  onAllow,
  onClose,
  onOpenCenter,
}: PermissionPromptModalProps) {
  if (!open) return null;

  const isBlocked = micState === 'denied';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Microphone permission explanation"
    >
      <div className="w-full max-w-md bg-white border border-slate-200 rounded-2xl shadow-2xl overflow-hidden">
        <div className="px-5 py-4 bg-[#161E35] text-white flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#4F46E5] flex items-center justify-center shrink-0">
              {isBlocked ? <Lock className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
            </div>
            <div>
              <h3 className="text-sm font-bold">
                {isBlocked ? 'Microphone Blocked in Browser' : 'Allow Microphone for Voice Input?'}
              </h3>
              <p className="text-[11px] text-slate-300">
                Requested only when you tap the mic button
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close permission prompt"
            className="p-1 text-slate-400 hover:text-white rounded-lg cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 text-xs text-slate-600">
          {isBlocked ? (
            <div className="space-y-3">
              <p className="leading-relaxed text-slate-700">
                Your browser currently blocks microphone access for this site. To speak your
                questions in Support Chat, re-enable it in 2 quick steps:
              </p>
              <ol className="list-decimal pl-5 space-y-1.5 text-slate-700 leading-relaxed">
                <li>
                  Click the <strong>tune / padlock icon</strong> on the left side of your browser
                  address bar.
                </li>
                <li>
                  Switch <strong>Microphone</strong> to <strong>Allow</strong>, then tap Retry
                  below.
                </li>
              </ol>
            </div>
          ) : (
            <div className="space-y-3">
              <p className="leading-relaxed text-slate-700">
                ScoreVault uses your microphone <strong>only while you are speaking</strong> inside
                Rhea Support Chat so your question converts directly to text.
              </p>
              <ul className="space-y-2 bg-slate-50 border border-slate-200/80 rounded-xl p-3.5 text-[11.5px] text-slate-700">
                <li className="flex items-start gap-2">
                  <ShieldCheck className="w-4 h-4 text-[#0D9488] shrink-0 mt-0.5" />
                  <span>Never listens in the background or on page load.</span>
                </li>
                <li className="flex items-start gap-2">
                  <ShieldCheck className="w-4 h-4 text-[#0D9488] shrink-0 mt-0.5" />
                  <span>
                    Stops recording immediately when you tap Done or press Send.
                  </span>
                </li>
              </ul>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
            {onOpenCenter ? (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenCenter();
                }}
                className="text-[11px] font-semibold text-slate-500 hover:text-[#4F46E5] cursor-pointer"
              >
                Manage All Permissions
              </button>
            ) : (
              <span />
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-3.5 py-2 text-xs font-semibold text-slate-600 hover:text-slate-900 rounded-lg cursor-pointer"
              >
                Not Now
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={onAllow}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#4F46E5] hover:bg-[#4338CA] disabled:opacity-60 rounded-lg cursor-pointer"
              >
                <Mic className="w-3.5 h-3.5" />
                {isBlocked ? 'Check Again' : busy ? 'Requesting...' : 'Continue & Allow Mic'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
