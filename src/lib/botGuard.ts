// Silent client-side anti-bot & anti-fake-account utilities (zero user friction)

export const DISPOSABLE_EMAIL_DOMAINS = new Set<string>([
  'mailinator.com',
  'mailinator.net',
  'mailinator.org',
  'tempmail.com',
  'temp-mail.org',
  'temp-mail.io',
  'tempmailo.com',
  '10minutemail.com',
  '10minutemail.net',
  'guerrillamail.com',
  'guerrillamail.net',
  'guerrillamail.org',
  'guerrillamailblock.com',
  'sharklasers.com',
  'grr.la',
  'pokemail.net',
  'spam4.me',
  'yopmail.com',
  'yopmail.fr',
  'yopmail.net',
  'trashmail.com',
  'trashmail.net',
  'trashmail.org',
  'getnada.com',
  'nada.email',
  'dispostable.com',
  'fakeinbox.com',
  'maildrop.cc',
  'throwawaymail.com',
  'mintemail.com',
  'mohmal.com',
  'emailondeck.com',
  'tempail.com',
  'burnermail.io',
  'mailnesia.com',
  'tmpmail.org',
  'tmpmail.net',
  'crazymailing.com',
  'mytemp.email',
  'inboxkitten.com',
  'moakt.com',
  'getairmail.com',
  'discard.email',
  'discardmail.com',
  'spambog.com',
  'mailcatch.com',
  'fakemailgenerator.com',
  'mailtemp.net',
  'wegwerfmail.de',
]);

export function extractEmailDomain(email: string): string {
  const normalized = email.trim().toLowerCase();
  const atIndex = normalized.lastIndexOf('@');
  if (atIndex < 0) return '';
  return normalized.slice(atIndex + 1).trim();
}

export function isDisposableEmail(email: string): boolean {
  const domain = extractEmailDomain(email);
  if (!domain) return false;
  if (DISPOSABLE_EMAIL_DOMAINS.has(domain)) return true;
  // Also catch subdomains of disposable providers (e.g. sub.mailinator.com)
  for (const blocked of DISPOSABLE_EMAIL_DOMAINS) {
    if (domain.endsWith(`.${blocked}`)) {
      return true;
    }
  }
  return false;
}

export interface HumanFormCheckResult {
  ok: boolean;
  reason?: string;
}

/**
 * Validates hidden honeypot field and realistic human form-fill duration.
 * Legitimate students take >1.5s to interact with a form; automated scripts submit instantaneously
 * or populate hidden off-screen inputs.
 */
export function validateHumanFormSubmission(params: {
  honeypotValue: string;
  formOpenedAtMs: number;
  minFillMs?: number;
}): HumanFormCheckResult {
  if (params.honeypotValue.trim().length > 0) {
    return {
      ok: false,
      reason: 'Automated submission detected. Please refresh and try again.',
    };
  }
  const minMs = params.minFillMs ?? 1500;
  const elapsed = Date.now() - params.formOpenedAtMs;
  if (elapsed < minMs) {
    return {
      ok: false,
      reason: 'Please take a moment to review your details before submitting.',
    };
  }
  return { ok: true };
}
