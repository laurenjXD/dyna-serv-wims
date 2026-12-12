import { describe, expect, it } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

const root = resolve(__dirname, "../../../app/(authenticated)");
const floorRoutes = [
  "receiving/[wrrId]",
  "receiving/[wrrId]/receive",
  "pick-lists/[pickListId]/pick",
  "pick-lists/[pickListId]/dispatch",
];

describe("floor route state boundaries", () => {
  it.each(floorRoutes)("defines loading, error, and not-found states for %s", (route) => {
    for (const file of ["loading.tsx", "error.tsx", "not-found.tsx"]) {
      expect(existsSync(resolve(root, route, file))).toBe(true);
    }
  });

  it("keeps floor error copy recoverable and avoids a spinner-only loading state", () => {
    const errorSource = readFileSync(resolve(root, "../../components/floor/FloorRouteError.tsx"), "utf8");
    const loadingSource = readFileSync(resolve(root, "../../components/floor/FloorRouteLoading.tsx"), "utf8");
    expect(errorSource).toContain("Try again");
    expect(errorSource).toContain("Go to dashboard");
    expect(loadingSource).toContain("Skeleton");
    expect(loadingSource).not.toContain("animate-spin");
  });
});
