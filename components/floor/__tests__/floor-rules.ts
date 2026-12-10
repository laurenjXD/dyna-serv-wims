// Shared floor-rule assertions (ui-ux-design-plan.md §3, §13). Structural only:
// jsdom does not load Tailwind, so we assert class tokens, not computed CSS.
import { expect } from "vitest";

function classTokens(el: Element): string[] {
  return (el.getAttribute("class") ?? "").split(/\s+/).filter(Boolean);
}

export function assertFloorRules(container: HTMLElement) {
  const all = [container, ...Array.from(container.querySelectorAll("*"))];
  for (const el of all) {
    const cls = el.getAttribute("class") ?? "";
    expect(cls, `hover: in <${el.tagName}> "${cls}"`).not.toMatch(/hover:/);
    expect(cls, `backdrop- in <${el.tagName}>`).not.toMatch(/backdrop-/);
    expect(cls, `translucent bg in <${el.tagName}> "${cls}"`).not.toMatch(/\bbg-\S+\/\d+/);
    expect(cls, `status colour class on <${el.tagName}> "${cls}"`).not.toMatch(
      /(^|\s)(\S+:)*(text-success|text-warning|border-success|border-warning|bg-success|bg-warning)(\s|$)/,
    );
    for (const token of classTokens(el)) {
      const base = token.split(":").pop() as string;
      expect(
        base,
        `small text class "${token}" on <${el.tagName}> (floor text >= 16px)`,
      ).not.toMatch(/^text-(xs|sm|body-sm|body-xs|label)$/);
      // Icon glyphs (svg) are intentionally fixed-size; only layout elements are checked.
      if (el.tagName.toLowerCase() !== "svg")
      expect(base, `fixed width "${token}" breaks 375px viewport`).not.toMatch(
        /^w-(\[\d+px\]|\d+)$/,
      );
    }
  }
  for (const el of container.querySelectorAll("button, input")) {
    expect(
      classTokens(el),
      `<${el.tagName}> lacks visible focus ring`,
    ).toContain("focus-visible:ring-2");
  }
  for (const svg of container.querySelectorAll("svg")) {
    expect(svg.getAttribute("aria-hidden")).toBe("true");
  }
}

export function assertPrimary(btn: HTMLElement) {
  expect(btn).toHaveAttribute("data-min-height-px", "64");
  expect(classTokens(btn)).toContain("min-h-16");
  expect(classTokens(btn)).toContain("w-full");
}

export function assertSecondary(btn: HTMLElement) {
  expect(classTokens(btn)).toContain("min-h-14");
}

export function hasIconIn(el: Element) {
  return el.querySelector('svg[aria-hidden="true"]') !== null;
}
