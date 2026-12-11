import { redirect } from "next/navigation";

// `/settings` has no content of its own — it opens on the first tab.
//
// This used to be a client-side redirect component, which cost a round trip
// and showed a blank flash before navigating
// (specs/00-steering/settings-page-audit-2026-12-11.md finding X6). The route
// is already inside the authenticated group and gated by ../settings/layout's
// RouteGuard, so a server redirect is both cheaper and quieter.
export default function SettingsIndexPage() {
  redirect("/settings/general");
}
