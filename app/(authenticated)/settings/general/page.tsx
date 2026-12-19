// `/settings/general` — Facility, BYOD Scanner Configuration, and Floor Alerts.
// Gated by RouteGuard(capability: "users.read") in layout.tsx.

import { GeneralSettingsForm } from "@/components/settings/GeneralSettingsForm";
import { ShellStateView } from "@/components/global/ShellStateView";
import { getGeneralSettings } from "./actions";
import { createPageResolver } from "@/lib/auth/page-resolver";
import { requirePermission } from "@/lib/rbac/guard";

export default async function SettingsGeneralPage() {
  const result = await getGeneralSettings();

  if (!result.ok) {
    return <ShellStateView state={{ kind: "forbidden" }} />;
  }

  const resolver = await createPageResolver();
  const permission = await requirePermission(resolver, "settings.manage");
  return <GeneralSettingsForm initialSettings={result.data} canEdit={permission.kind === "authorized"} />;
}
