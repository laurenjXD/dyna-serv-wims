// RED-step test for BoardUI slice 3 (dropdown / select), governed by
// specs/00-steering/boardui-slice-plan.md row 3 and the approved
// boardui-adoption-amendment.md (C1-C5).
//
// Why this test exists
// --------------------
// The spike (specs/00-steering/boardui-spike-findings.md) found that BoardUI's
// dropdown rows are about 36px high and its type scale tops out at 14px, both
// below ui-ux-design-plan.md §3's floor rules (56px floor / 44px office touch
// targets, 16px minimum floor text). Slice 3 therefore adds sizing tokens to
// the `@theme` block in app/globals.css and the components consume them.
//
// This asserts on the CSS the browser actually sees, compiled by the real
// Tailwind v4 pipeline, rather than on the text of the stylesheet - the same
// approach app/__tests__/design-tokens.test.ts uses for the brand tokens.

import { execFileSync } from "node:child_process";
import path from "node:path";
import { describe, expect, it, beforeAll } from "vitest";

const ROOT = path.resolve(__dirname, "..", "..", "..", "..");

const PROBE_CANDIDATES = [
  "min-h-office-control",
  "min-h-floor-control",
  "bg-surface",
  "border-border",
  "bg-background",
  "bg-accent-indigo-50",
  "text-text-primary",
  "text-text-secondary",
  "shadow-elevation-1",
  "ring-primary",
  "text-body-md",
  "text-body-sm",
];

let css = "";

function compileAppStylesheet(): string {
  return execFileSync(
    process.execPath,
    [path.join(ROOT, "scripts", "compile-app-css.mjs"), PROBE_CANDIDATES.join(" ")],
    { cwd: ROOT, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 },
  );
}

function themeValue(name: string): string {
  const match = css.match(new RegExp(`${name}\\s*:\\s*([^;]+);`));
  if (!match) throw new Error(`theme variable ${name} is not declared in the compiled CSS`);
  return match[1].trim();
}

function utility(className: string): string {
  const escaped = className.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = css.match(new RegExp(`\\.${escaped}\\s*\\{([^}]*)\\}`));
  if (!match) throw new Error(`utility .${className} was not generated`);
  return match[1];
}

/** Resolves a `var(--x)` reference until it bottoms out in a literal value. */
function resolved(className: string, property: string): string {
  const decls = utility(className);
  const decl = decls.match(new RegExp(`(?:^|[;{\\s])${property}\\s*:\\s*([^;]+)`));
  if (!decl) throw new Error(`.${className} does not set ${property} (got: ${decls.trim()})`);
  let value = decl[1].trim();
  for (let hop = 0; hop < 5; hop += 1) {
    const varRef = value.match(/^var\((--[\w-]+)\)$/);
    if (!varRef) break;
    value = themeValue(varRef[1]);
  }
  return value;
}

describe("BoardUI slice 3 menu tokens (app/globals.css @theme)", () => {
  beforeAll(() => {
    css = compileAppStylesheet();
  }, 120_000);

  describe("touch-target sizing (ui-ux-design-plan.md §3)", () => {
    it("office control minimum is 44px", () => {
      expect(resolved("min-h-office-control", "min-height")).toBe("44px");
    });

    it("floor control minimum is 56px", () => {
      expect(resolved("min-h-floor-control", "min-height")).toBe("56px");
    });
  });

  // The slice adds no colour token of its own: the menus paint with the
  // tokens the rest of the app already uses, so a reader of the component
  // sees the same name they would see anywhere else. These assert the values
  // those names carry, since the components now depend on them.
  describe("the menu paints with existing brand tokens", () => {
    it.each([
      ["bg-surface", "background-color", "#ffffff"],
      ["border-border", "border-color", "#dde4f7"],
      ["bg-background", "background-color", "#f3f6fe"],
      ["bg-accent-indigo-50", "background-color", "#eef2ff"],
      ["text-text-primary", "color", "#33414f"],
      ["text-text-secondary", "color", "#5a6787"],
      ["ring-primary", "--tw-ring-color", "#0a2fae"],
    ])("%s resolves to %s", (className, property, expected) => {
      expect(resolved(className, property).toLowerCase()).toBe(expected);
    });

    it("adds no per-component menu colour alias", () => {
      expect(css).not.toMatch(/--color-menu-/);
      expect(css).not.toMatch(/--shadow-menu\b/);
    });
  });

  it("the floor text minimum (text-body-md) is 16px", () => {
    expect(resolved("text-body-md", "font-size")).toBe("16px");
  });

  it("the office label step (text-body-sm) stays 14px", () => {
    expect(resolved("text-body-sm", "font-size")).toBe("14px");
  });
});
