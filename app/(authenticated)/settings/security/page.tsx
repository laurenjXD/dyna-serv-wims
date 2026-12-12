import { getSecuritySettings, listActiveSessions, getSystemAuditEvents } from "./actions";
import { SecuritySettingsView } from "@/components/settings/SecuritySettingsView";
import { ShellStateView } from "@/components/global/ShellStateView";
import { createPageResolver } from "@/lib/auth/page-resolver";
import { requirePermission } from "@/lib/rbac/guard";

export default async function SettingsSecurityPage() {
  const [settingsRes, sessionsRes, eventsRes] = await Promise.all([
    getSecuritySettings(),
    listActiveSessions(),
    getSystemAuditEvents(),
  ]);

  if (!settingsRes.ok || !sessionsRes.ok || !eventsRes.ok) {
    return <ShellStateView state={{ kind: "forbidden" }} />;
  }

  const resolver = await createPageResolver();
  const securityPermission = await requirePermission(resolver, "settings.security_manage");

  // The page header now lives in SecuritySettingsView, alongside every other
  // tab's header, so the settings area has one consistent heading hierarchy
  // (specs/00-steering/settings-page-audit-2026-12-11.md finding X2).
  return (
    <SecuritySettingsView
      initialSettings={settingsRes.data}
      initialSessions={sessionsRes.data}
      initialEvents={eventsRes.data}
      initialEventTotal={eventsRes.total}
      canManageSecurity={securityPermission.kind === "authorized"}
    />
  );
}
