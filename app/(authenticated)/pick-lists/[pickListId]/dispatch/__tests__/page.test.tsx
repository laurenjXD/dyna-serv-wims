// Pallet-only dispatch contract tests.
//
// Traceability:
//   specs/08-outgoing-withdrawal-and-two-stage-commitment/design.md — physical
//     picks are quantity-attested; dispatch scans outbound Pallet IDs and
//     verifies frozen item/lot manifests. No carton QR is accepted.
//
// Surface: FLOOR — outbound pallet verification and final dispatch.

import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const __dirname = dirname(fileURLToPath(import.meta.url));
const pageSource = () => readFileSync(resolve(__dirname, "../page.tsx"), "utf8");
const workspaceSource = () => readFileSync(resolve(__dirname, "../_components/PalletOnlyDispatchWorkspace.tsx"), "utf8");

describe("Pallet-only DispatchPage", () => {
  it("AC R7.5/R7.8: exports a default component", async () => {
    const mod = await import("../page");
    expect(typeof mod.default).toBe("function");
  });

  it("exports a named page component", async () => {
    const mod = await import("../page");
    expect(mod.default.name.length).toBeGreaterThan(0);
  });

  it("routes allocated work to picking and admits only picked work to dispatch", () => {
    const source = pageSource();
    expect(source).toContain('if (list.status === "allocated") redirect(`/pick-lists/${pickListId}/pick-work`)');
    expect(source).toContain('if (list.status !== "picked") redirect(`/pick-lists/${pickListId}/pick`)');
    expect(source).toContain("dispatchPickList");
  });

  it("scans outbound Pallet IDs and offers camera/manual fallback", () => {
    const source = workspaceSource();
    expect(source).toContain('name="palletId"');
    expect(source).toContain('aria-describedby={`pallet-scan-help-${manifest.id}`}');
    expect(source).toContain('id={`pallet-scan-help-${manifest.id}`}');
    expect(source).toContain("Use a camera, handheld scanner, or type the Pallet ID");
    expect(source).toContain("MobileQRScanner");
    expect(source).not.toContain("OfflineDispatchScanForm");
    expect(source).not.toContain("selectPickUnit");
  });

  it("prints the 2 by 2 inch outbound label and gates dispatch on verified manifests", () => {
    const source = workspaceSource();
    expect(source).toContain("Print / reprint 2 × 2 in");
    expect(source).toContain("size-[50mm]");
    expect(source).toContain("!allVerified || expiryBlocked || allocations.length > 0");
    expect(source).toContain("Record pallet count");
  });

  it("records unexpected rows and supports a zero/good recount without a quantity override", () => {
    const page = pageSource();
    const workspace = workspaceSource();
    expect(page).toContain("extraObservations");
    expect(workspace).toContain("Recount cleared");
    expect(workspace).toContain("Good / removed");
    expect(workspace).toContain("Recount the pallet; if the mismatch remains");
    expect(workspace).not.toContain("Recount once");
    expect(workspace).toContain("dispatch stays blocked.");
    expect(workspace).toContain("Do not change the confirmed pick quantities here");
  });

  it("keeps pause and recovery controls accessible with floor-sized inputs", () => {
    const source = workspaceSource();
    expect(source).toContain("Pause and keep reservations");
    expect(source).toContain("Resume dispatch");
    expect(source).toContain("min-h-14");
    expect(source).toContain("aria-live=\"polite\"");
  });
});
