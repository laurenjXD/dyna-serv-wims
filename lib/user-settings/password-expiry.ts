// Password-expiry evaluation for the Settings > Security
// `authRules.passwordExpiryDays` policy.
//
// Traceability: specs/21-user-profile-and-settings/design.md §5 ("Password
// change"), migration 0083, and
// specs/00-steering/settings-page-audit-2026-12-11.md finding S1 (the policy
// was persisted but unenforceable — nothing recorded when a password was set).
//
// Pure and dependency-free so the lockout rules are unit-testable without a
// database or a session.

export interface PasswordExpiryStatus {
  /** The credential is past the configured age and must be changed. */
  expired: boolean;
  /** Inside the warning window — still usable, but worth prompting. */
  expiringSoon: boolean;
  /** Whole days until expiry; null when the policy cannot apply. */
  daysRemaining: number | null;
}

const NOT_APPLICABLE: PasswordExpiryStatus = {
  expired: false,
  expiringSoon: false,
  daysRemaining: null,
};

/** Days before expiry at which the UI starts warning. */
export const PASSWORD_EXPIRY_WARNING_DAYS = 7;

const MS_PER_DAY = 24 * 60 * 60 * 1000;

/**
 * Evaluates one account against the policy.
 *
 * Two cases deliberately return "not expired":
 *   - `expiryDays <= 0` — the administrator chose "Never Expire".
 *   - `passwordChangedAt == null` — this system never recorded a password set
 *     for the account (every account predating migration 0083, and every
 *     invited account that has not accepted yet). Treating NULL as infinitely
 *     old would lock out the entire existing user base, the last administrator
 *     included, the moment the policy is switched on.
 */
export function evaluatePasswordExpiry(
  passwordChangedAt: Date | string | null | undefined,
  expiryDays: number,
  now: Date = new Date(),
): PasswordExpiryStatus {
  if (!Number.isFinite(expiryDays) || expiryDays <= 0) return NOT_APPLICABLE;
  if (passwordChangedAt === null || passwordChangedAt === undefined) return NOT_APPLICABLE;

  const changedAt = passwordChangedAt instanceof Date ? passwordChangedAt : new Date(passwordChangedAt);
  if (Number.isNaN(changedAt.getTime())) return NOT_APPLICABLE;

  const ageDays = (now.getTime() - changedAt.getTime()) / MS_PER_DAY;
  const daysRemaining = Math.ceil(expiryDays - ageDays);

  return {
    expired: daysRemaining <= 0,
    expiringSoon: daysRemaining > 0 && daysRemaining <= PASSWORD_EXPIRY_WARNING_DAYS,
    daysRemaining,
  };
}
