export const roles = ["STAFF", "SUPERVISOR", "ADMIN", "ORG"] as const;
export type MobileRole = (typeof roles)[number];

export function credentials(role: MobileRole) {
  return {
    email: process.env[`MOBILE_E2E_${role}_EMAIL`],
    password: process.env[`MOBILE_E2E_${role}_PASSWORD`],
  };
}

export const fixtureKeys = ["WRR_ID", "PICK_ID", "DISPATCH_ID", "EXECUTE_TRANSFER_ID", "INSPECT_TRANSFER_ID"] as const;

/** Require a deliberately provisioned local stack and disposable accounts. */
export function requireMobileEnvironment(): string {
  if (process.env.MOBILE_E2E_ISOLATED !== "1") {
    throw new Error("Set MOBILE_E2E_ISOLATED=1 only for a local app connected to an isolated test backend.");
  }
  const raw = process.env.MOBILE_E2E_BASE_URL;
  if (!raw) throw new Error("MOBILE_E2E_BASE_URL is required.");
  const url = new URL(raw);
  if (url.protocol !== "http:" || !["localhost", "127.0.0.1", "[::1]"].includes(url.hostname) || url.username || url.password || url.pathname !== "/" || url.search || url.hash) {
    throw new Error("MOBILE_E2E_BASE_URL must be a local HTTP origin without credentials, path or query.");
  }
  for (const role of roles) {
    const { email, password } = credentials(role);
    if (!email || !password) throw new Error(`Disposable ${role} credentials are required.`);
  }
  const emails = roles.map((role) => credentials(role).email!.trim().toLowerCase());
  if (new Set(emails).size !== roles.length) throw new Error("Use a separate disposable account for each role.");
  for (const key of fixtureKeys) {
    const value = process.env[`MOBILE_E2E_${key}`];
    if (!value || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)) {
      throw new Error(`MOBILE_E2E_${key} must be a seeded fixture UUID.`);
    }
  }
  return url.origin;
}
