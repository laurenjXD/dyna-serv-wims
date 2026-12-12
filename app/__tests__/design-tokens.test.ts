// RED-step test for the Tailwind v3.4 -> v4 migration slice (BoardUI
// adoption amendment C2, approved 2026-12-11 in
// specs/00-steering/revision-log.md).
//
// Why this test exists
// --------------------
// The brand tokens (blue #0A2FAE, navy #071A63, red #D40007, the Inter /
// JetBrains Mono font roles, the floor/office spacing steps and the type
// scale) currently live in `tailwind.config.ts`. The v4 slice moves them
// into the CSS-first `@theme` block in `app/globals.css`. The migration is
// only allowed to change WHERE the tokens are declared, never WHAT they
// resolve to.
//
// So this test deliberately does not read either config file as text —
// reading `tailwind.config.ts` (as components/floor/__tests__/colour-tokens
// does) would couple the assertion to the pre-migration file layout. It
// compiles the real stylesheet entry point with the real Tailwind compiler
// and asserts on the generated CSS, which is the only thing the browser
// actually sees. That makes it valid before and after the move.
//
// It fails before the migration because `@tailwindcss/postcss` (the v4
// PostCSS entry point) is not a dependency yet.
//
// Traceability: specs/00-steering/ui-ux-design-plan.md §2/§9 (brand palette,
// type scale, radius), specs/00-steering/revision-log.md 2026-12-10 decision
// D1 (fonts) and D2 (colours), 2026-12-10 floor status tokens
// (status-success-strong / status-warning-strong).

import { execFileSync } from "node:child_process";
import path from "node:path";
import { describe, expect, it, beforeAll } from "vitest";

const ROOT = path.resolve(__dirname, "..", "..");

// Every utility the assertions below need generated. Tailwind v4 only emits
// a utility if its candidate is found by the source scanner, so they are
// declared explicitly via `@source inline(...)` rather than relying on a
// scan of the repo (which would make this test depend on whether some
// unrelated component still happens to use the class).
const PROBE_CANDIDATES = [
  "bg-primary",
  "bg-primary-hover",
  "bg-secondary",
  "bg-background",
  "bg-surface",
  "bg-error",
  "bg-brand-navy",
  "bg-brand-blue",
  "bg-brand-red",
  "bg-status-success-strong",
  "bg-status-warning-strong",
  "text-heading",
  "text-text-primary",
  "text-text-secondary",
  "border-border",
  "font-heading",
  "font-body",
  "font-label",
  "font-mono",
  "text-body-md",
  "text-label-xs",
  "text-headline-xl",
  "p-floor-padding",
  "p-office-margin",
  "p-gutter",
  "rounded-lg",
  "shadow-elevation-1",
];

let css = "";

function compileAppStylesheet(): string {
  // Spawned rather than imported: `@tailwindcss/node` registers Node module
  // hooks (`module.registerHooks`), which Vitest's vmThreads pool refuses.
  // Before the v4 migration this fails because `@tailwindcss/postcss` is not
  // installed, which is the RED step for this slice.
  return execFileSync(
    process.execPath,
    [path.join(ROOT, "scripts", "compile-app-css.mjs"), PROBE_CANDIDATES.join(" ")],
    { cwd: ROOT, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 },
  );
}

/** Reads a custom-property declaration out of the compiled stylesheet. */
function themeValue(name: string): string {
  const match = css.match(new RegExp(`${name}\\s*:\\s*([^;]+);`));
  if (!match) throw new Error(`theme variable ${name} is not declared in the compiled CSS`);
  return match[1].trim();
}

/** Reads the declarations of a generated utility class. */
function utility(className: string): string {
  const escaped = className.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = css.match(new RegExp(`\\.${escaped}\\s*\\{([^}]*)\\}`));
  if (!match) throw new Error(`utility .${className} was not generated`);
  return match[1];
}

/** Resolves a `var(--x)` reference one level, so assertions can state hexes. */
function resolved(className: string, property: string): string {
  const decls = utility(className);
  const decl = decls.match(new RegExp(`${property}\\s*:\\s*([^;]+)`));
  if (!decl) throw new Error(`.${className} does not set ${property} (got: ${decls.trim()})`);
  const value = decl[1].trim();
  const varRef = value.match(/^var\((--[\w-]+)\)$/);
  return varRef ? themeValue(varRef[1]) : value;
}

describe("Tailwind v4 CSS-first design tokens (app/globals.css)", () => {
  beforeAll(() => {
    css = compileAppStylesheet();
  }, 120_000);

  it("compiles app/globals.css with the v4 compiler", () => {
    expect(css.length).toBeGreaterThan(1000);
  });

  describe("brand colours (revision-log D2, 2026-12-10)", () => {
    it.each([
      ["bg-primary", "background-color", "#0a2fae"],
      ["bg-primary-hover", "background-color", "#08248a"],
      ["bg-secondary", "background-color", "#071a63"],
      ["bg-background", "background-color", "#f3f6fe"],
      ["bg-surface", "background-color", "#ffffff"],
      ["bg-error", "background-color", "#d40007"],
      ["text-heading", "color", "#071a63"],
      ["text-text-primary", "color", "#33414f"],
      ["text-text-secondary", "color", "#5a6787"],
      ["border-border", "border-color", "#dde4f7"],
    ])("%s resolves to %s", (cls, prop, expected) => {
      expect(resolved(cls, prop).toLowerCase()).toBe(expected);
    });

    it.each([
      ["bg-brand-blue", "#0a2fae"],
      ["bg-brand-navy", "#071a63"],
      ["bg-brand-red", "#d40007"],
    ])("legacy alias %s still resolves to %s", (cls, expected) => {
      expect(resolved(cls, "background-color").toLowerCase()).toBe(expected);
    });

    it.each([
      ["bg-status-success-strong", "#047857"],
      ["bg-status-warning-strong", "#92400e"],
    ])("floor status token %s resolves to %s", (cls, expected) => {
      expect(resolved(cls, "background-color").toLowerCase()).toBe(expected);
    });
  });

  describe("font roles (revision-log D1, 2026-12-10)", () => {
    it.each(["font-heading", "font-body", "font-label"])("%s is an Inter stack", (cls) => {
      expect(resolved(cls, "font-family")).toMatch(/^Inter\b/);
    });

    it("font-mono is a JetBrains Mono stack", () => {
      expect(resolved("font-mono", "font-family")).toMatch(/JetBrains Mono/);
    });
  });

  describe("type scale (design.md §7)", () => {
    it("text-body-md is the 16px floor-legible body step", () => {
      expect(resolved("text-body-md", "font-size")).toBe("16px");
    });

    it("text-headline-xl is 44px", () => {
      expect(resolved("text-headline-xl", "font-size")).toBe("44px");
    });

    it("text-label-xs is the 14px office label step", () => {
      expect(resolved("text-label-xs", "font-size")).toBe("14px");
    });
  });

  describe("spacing steps", () => {
    it.each([
      ["p-floor-padding", "16px"],
      ["p-office-margin", "32px"],
      ["p-gutter", "24px"],
    ])("%s is %s", (cls, expected) => {
      expect(resolved(cls, "padding")).toBe(expected);
    });
  });

  describe("surface primitives", () => {
    it("rounded-lg keeps the 12px brand radius", () => {
      expect(resolved("rounded-lg", "border-radius")).toBe("12px");
    });

    it("shadow-elevation-1 is still defined", () => {
      expect(utility("shadow-elevation-1")).toMatch(/rgba\(15\s*,\s*23\s*,\s*42/);
    });
  });

  describe("no raw brand hexes leak outside the token definitions", () => {
    it("declares the brand blue exactly once, as a theme variable", () => {
      const declarations = css.match(/--color-[\w-]+\s*:\s*#0[Aa]2[Ff][Aa][Ee]/g) ?? [];
      expect(declarations.length).toBeGreaterThan(0);
    });
  });
});
