import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const source = readFileSync(
  "app/(authenticated)/receiving/[wrrId]/receive/page.tsx",
  "utf8",
);

describe("legacy WRR receive route", () => {
  it("redirects into the pallet-only receiving workflow", () => {
    expect(source).toContain("redirect(`/receiving/${wrrId}/receive/pallet/new${suffix}`)");
    expect(source).toContain("new URLSearchParams()");
  });

  it("does not implement carton identity or carton scan instructions", () => {
    expect(source).not.toContain("cartonId");
    expect(source).not.toContain("carton QR");
    expect(source).not.toContain("Scan carton");
  });
});
