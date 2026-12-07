export type DevicePermissionKey =
  | 'microphone'
  | 'notifications'
  | 'fullscreen'
  | 'clipboard';

export type PermissionRuntimeState =
  | 'granted'
  | 'prompt'
  | 'denied'
  | 'on_demand'
  | 'unsupported';

export interface PermissionPolicyDescriptor {
  key: DevicePermissionKey;
  title: string;
  purpose: string;
  whenRequested: string;
  privacyNote: string;
}

export const PERMISSION_POLICIES: PermissionPolicyDescriptor[] = [
  {
    key: 'microphone',
    title: 'Microphone (Voice-to-Text)',
    purpose: 'Speak your course or app questions instead of typing in the Support Chat.',
    whenRequested: 'Only when you tap the Microphone button inside Support Chat — never on page load.',
    privacyNote: 'Audio capture stops immediately when you finish speaking or close the chat.',
  },
  {
    key: 'notifications',
    title: 'Study Reminders (Notifications)',
    purpose: 'Optional reminders to protect your daily streak and finish scheduled mocks.',
    whenRequested: 'Only if you manually enable reminders here — never requested automatically.',
    privacyNote: 'Zero promotional spam. You can turn off browser notifications at any time.',
  },
  {
    key: 'fullscreen',
    title: 'Distraction-Free Exam Fullscreen',
    purpose: 'Simulates real IBPS/SBI/UPSC CBT test centers during timed mock exams.',
    whenRequested: 'Only when you click Fullscreen inside an active mock test.',
    privacyNote: 'Press Esc at any moment to exit fullscreen immediately.',
  },
  {
    key: 'clipboard',
    title: 'One-Tap Copy (Clipboard)',
    purpose: 'Copy your referral link, coupon codes, support phone number, or chat answers.',
    whenRequested: 'Only at the exact moment you press a Copy button.',
    privacyNote: 'ScoreVault never reads your clipboard in the background.',
  },
];

const MIC_PREPROMPT_KEY = 'scorevault_mic_preprompt_ack_v1';

export function hasAcknowledgedMicPrePrompt(): boolean {
  try {
    return window.localStorage.getItem(MIC_PREPROMPT_KEY) === '1';
  } catch {
    return false;
  }
}

export function markMicPrePromptAcknowledged(): void {
  try {
    window.localStorage.setItem(MIC_PREPROMPT_KEY, '1');
  } catch {
    // Ignore storage errors in private browsing
  }
}

export async function queryMicrophoneState(): Promise<PermissionRuntimeState> {
  if (typeof window === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
    return 'unsupported';
  }
  try {
    if (navigator.permissions?.query) {
      const status = await navigator.permissions.query({
        name: 'microphone' as PermissionName,
      });
      if (status.state === 'granted' || status.state === 'denied' || status.state === 'prompt') {
        return status.state;
      }
    }
  } catch {
    // Safari / Firefox fallback
  }
  return 'prompt';
}

export function queryNotificationState(): PermissionRuntimeState {
  if (typeof window === 'undefined' || typeof Notification === 'undefined') {
    return 'unsupported';
  }
  if (Notification.permission === 'granted') return 'granted';
  if (Notification.permission === 'denied') return 'denied';
  return 'prompt';
}

export async function queryAllPermissionStates(): Promise<
  Record<DevicePermissionKey, PermissionRuntimeState>
> {
  const mic = await queryMicrophoneState();
  const notif = queryNotificationState();
  const fullscreenSupported =
    typeof document !== 'undefined' && Boolean(document.documentElement?.requestFullscreen);
  const clipboardSupported =
    typeof navigator !== 'undefined' && Boolean(navigator.clipboard?.writeText);

  return {
    microphone: mic,
    notifications: notif,
    fullscreen: fullscreenSupported ? 'on_demand' : 'unsupported',
    clipboard: clipboardSupported ? 'on_demand' : 'unsupported',
  };
}

export async function requestMicrophonePermission(): Promise<PermissionRuntimeState> {
  if (typeof window === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
    return 'unsupported';
  }
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    // Release stream immediately after permission verification
    stream.getTracks().forEach((t) => t.stop());
    markMicPrePromptAcknowledged();
    return 'granted';
  } catch (err) {
    const name = err instanceof Error ? err.name : '';
    if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
      return 'denied';
    }
    return 'prompt';
  }
}

export async function requestNotificationPermission(): Promise<PermissionRuntimeState> {
  if (typeof window === 'undefined' || typeof Notification === 'undefined') {
    return 'unsupported';
  }
  try {
    const res = await Notification.requestPermission();
    if (res === 'granted') return 'granted';
    if (res === 'denied') return 'denied';
    return 'prompt';
  } catch {
    return 'prompt';
  }
}
