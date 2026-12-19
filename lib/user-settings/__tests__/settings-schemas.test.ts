import { describe, expect, it } from "vitest";
import { generalSettingsSchema, securitySettingsSchema } from "../settings-schemas";

const validSecuritySettings = {
  network: { wifiEnforcementEnabled: true, allowedIpRanges: ["192.168.10.0/24"] },
  authRules: {
    passwordMinLength: 10,
    requireSpecialChars: true,
    passwordExpiryDays: 90,
    mfaPolicy: "role_gated" as const,
  },
  sessionConfig: { mobileIdleTimeoutMinutes: 15, desktopIdleTimeoutMinutes: 60 },
};

const validGeneralSettings = {
  facility: {
    companyName: "Company",
    facilityName: "Warehouse",
    physicalAddress: "Address",
    contactPhone: "123",
    contactEmail: "ops@example.com",
    tinNumber: "TIN",
    timezone: "Asia/Manila",
    dateFormat: "YYYY-MM-DD" as const,
    timeClockFormat: "24h" as const,
  },
  scanner: {
    continuousStream: true,
    torchDefault: false,
    tapToFocus: true,
    symbologies: { code128: true, qrCode: true, dataMatrix: true, gs1128: true },
    hapticFeedback: true,
    audioAlertTone: true,
  },
  alerts: {
    lowStockThresholdUnits: 10,
    lowStockThresholdCbm: 1,
    emailAlertsEnabled: true,
    qcQuarantineAlerts: true,
    dailyPdfReportSubscription: true,
    subscriptionEmail: "ops@example.com",
  },
  printTemplate: {
    companyName: "Company",
    subtitle: "WIMS",
    facilityAddress: "Address",
    contactInfo: "Contact",
    previewOrientation: "portrait" as const,
  },
};

describe("settings payload schemas", () => {
  it("rejects unsafe security timeout and password values", () => {
    expect(
      securitySettingsSchema.safeParse({
        ...validSecuritySettings,
        authRules: { ...validSecuritySettings.authRules, passwordMinLength: 4 },
      }).success,
    ).toBe(false);
    expect(
      securitySettingsSchema.safeParse({
        ...validSecuritySettings,
        sessionConfig: { mobileIdleTimeoutMinutes: 0, desktopIdleTimeoutMinutes: 60 },
      }).success,
    ).toBe(false);
  });

  it("keeps the password-length bound in step with the form input's max", () => {
    // The input offers 8-64; the schema previously allowed up to 128, so a
    // value the form could never produce was still accepted server-side.
    expect(
      securitySettingsSchema.safeParse({
        ...validSecuritySettings,
        authRules: { ...validSecuritySettings.authRules, passwordMinLength: 64 },
      }).success,
    ).toBe(true);
    expect(
      securitySettingsSchema.safeParse({
        ...validSecuritySettings,
        authRules: { ...validSecuritySettings.authRules, passwordMinLength: 65 },
      }).success,
    ).toBe(false);
  });

  it("accepts the approved security policy shape", () => {
    expect(securitySettingsSchema.safeParse(validSecuritySettings).success).toBe(true);
    expect(
      securitySettingsSchema.safeParse({
        ...validSecuritySettings,
        network: { ...validSecuritySettings.network, allowedIpRanges: ["not-an-ip"] },
      }).success,
    ).toBe(false);
  });

  it("accepts the approved general settings shape", () => {
    expect(generalSettingsSchema.safeParse(validGeneralSettings).success).toBe(true);
  });

  it("rejects an invalid contact email", () => {
    const result = generalSettingsSchema.safeParse({
      ...validGeneralSettings,
      facility: { ...validGeneralSettings.facility, contactEmail: "not-an-email" },
    });
    expect(result.success).toBe(false);
  });

  it("rejects a timezone this runtime does not know", () => {
    // Guards the facility.timezone wiring: an unknown zone must not reach the
    // store, or every formatted timestamp silently falls back.
    expect(
      generalSettingsSchema.safeParse({
        ...validGeneralSettings,
        facility: { ...validGeneralSettings.facility, timezone: "Middle/Earth" },
      }).success,
    ).toBe(false);
  });

  it("accepts any real IANA zone, not just a hardcoded shortlist", () => {
    for (const timezone of ["UTC", "Asia/Tokyo", "Europe/Berlin", "America/New_York"]) {
      expect(
        generalSettingsSchema.safeParse({
          ...validGeneralSettings,
          facility: { ...validGeneralSettings.facility, timezone },
        }).success,
      ).toBe(true);
    }
  });
});
