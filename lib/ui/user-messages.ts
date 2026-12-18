export type SettingsArea = "general settings" | "security settings";

export function settingsSaveFailure(area: SettingsArea): string {
  const label = area === "general settings" ? "General settings" : "Security settings";
  return `${label} were not saved. Try again. If the problem continues, contact an administrator.`;
}

export function settingsValidationFailure(area: SettingsArea): string {
  const label = area === "general settings" ? "General settings" : "Security settings";
  return `${label} could not be saved. Review your entries and try again.`;
}

export function settingsAccessDenied(action: "view" | "change", area: SettingsArea): string {
  return `You do not have access to ${action} ${area}. Ask an administrator for access.`;
}
