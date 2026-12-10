// Floor radius override lives in app/globals.css (ui-ux-design-plan §9: floor cards 16px).
// Node environment: reads the stylesheet text; jsdom would not evaluate it anyway.
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const raw = readFileSync(path.resolve(__dirname, "../../../app/globals.css"), "utf8");
const css = raw.replace(/\/\*[\s\S]*?\*\//g, "");

function ruleFor(selector: string): string | undefined {
  const re = /([^{}]+)\{([^{}]*)\}/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(css))) {
    const sels = m[1].split(",").map((x) => x.trim());
    if (sels.includes(selector)) return m[2];
  }
  return undefined;
}

describe("app/globals.css floor radius override", () => {
  it('[data-surface="floor"] .rounded-2xl is 16px', () => {
    expect(ruleFor('[data-surface="floor"] .rounded-2xl')).toMatch(/border-radius:\s*16px\s*!important/);
  });
  it("also matches the surface element itself (compound selector) at 16px", () => {
    expect(ruleFor('[data-surface="floor"].rounded-2xl')).toMatch(/border-radius:\s*16px\s*!important/);
  });
  it("the override comes after the global 12px normalisation so cascade order cannot undo it", () => {
    expect(css.indexOf('[data-surface="floor"] .rounded-2xl')).toBeGreaterThan(css.indexOf(".rounded-2xl,"));
  });
  it("global normalisation for rounded-2xl is still 12px", () => {
    expect(ruleFor(".rounded-2xl")).toMatch(/border-radius:\s*12px\s*!important/);
  });
  it("office and party selectors are unchanged", () => {
    expect(ruleFor('[data-surface="office"] .shadow-sm')).toBeDefined();
    expect(ruleFor('[data-surface="party"] .shadow-elevation-2')).toMatch(/box-shadow:\s*none/);
    expect(ruleFor('[data-surface="office"] .border-2')).toBeDefined();
    expect(ruleFor('[data-surface="party"] [class*="bg-gradient"]')).toBeDefined();
    expect(ruleFor('[data-surface="office"] [class*="backdrop-blur"]')).toBeDefined();
    expect(css).not.toMatch(/\[data-surface="(office|party)"\][^{}]*\.rounded-2xl/);
  });
});
