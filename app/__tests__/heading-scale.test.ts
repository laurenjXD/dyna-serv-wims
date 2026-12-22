// RED-step test for BoardUI adoption slice 6 — headings and typography
// (specs/00-steering/boardui-slice-plan.md row 6; amendment Approved
// 2026-12-11, decisions C1–C5 in specs/00-steering/revision-log.md).
//
// Why this test exists
// --------------------
// Before this slice the app carried three parallel heading token families
// (`headline-*`, `title-*`, `heading-*`) whose values had drifted apart from
// `ui-ux-design-plan.md` §7, plus an `!important` normalisation in the
// components layer that flattened office/party h1 and h2 to the SAME 24px.
// A page title and a section title rendered identically, which is the drift
// `design-system-audit-report-2026-12-03.md` and
// `brand-alignment-audit-2026-12-03.md` recorded.
//
// Slice 6 adds ONE role-named ramp — display > page > section > group >
// subgroup > eyebrow — and points every heading rule and the shared heading
// primitive at it. The ramp takes BoardUI's proportions and rhythm (its
// display-3 / display-4 / title-1 / title-2 / title-3 / headline band) but
// OUR sizes from `ui-ux-design-plan.md` §7, because BoardUI ships a 14px body
// and ours is 16px minimum.
//
// The tokens are added additively; slices 2, 3, 4 and 7 are adding their own
// tokens to the same `@theme` block in sibling worktrees, so this test never
// asserts that a token is absent, only that the slice-6 ramp is present and
// internally coherent.
//
// Node environment: reads the stylesheet as text, the same approach as
// `app/__tests__/font-roles.test.ts`. jsdom would not evaluate `@theme`.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";

const ROOT = path.resolve(__dirname, "..", "..");
const GLOBALS = path.resolve(__dirname, "../globals.css");
const raw = readFileSync(GLOBALS, "utf8");
/** Comment-free copy, so prose in a comment never satisfies an assertion. */
const css = raw.replace(/\/\*[\s\S]*?\*\//g, "");

/**
 * The slice-6 heading ramp, largest first.
 *
 * `boardui` names the BoardUI registry style this step was mapped from
 * (`styles/typography.css`, fetched 2026-12-11); `px` / `lineHeight` are ours.
 */
const RAMP = [
  { token: "display-title", px: 40, lineHeight: 48, weight: 700, boardui: "display-3 (40/54)" },
  { token: "page-title", px: 32, lineHeight: 40, weight: 700, boardui: "display-4 (32/44)" },
  { token: "section-title", px: 24, lineHeight: 32, weight: 700, boardui: "title-1 (24/34)" },
  { token: "group-title", px: 20, lineHeight: 28, weight: 600, boardui: "title-2 (20/26)" },
  { token: "subgroup-title", px: 18, lineHeight: 26, weight: 600, boardui: "title-3 (18/26)" },
  { token: "eyebrow", px: 16, lineHeight: 22, weight: 700, boardui: "headline (16/22)" },
] as const;

/** The `@theme` block only — the one place a raw value may be written. */
function themeBlock(): string {
  const start = css.indexOf("@theme");
  expect(start, "app/globals.css declares an @theme block").toBeGreaterThanOrEqual(0);
  const open = css.indexOf("{", start);
  let depth = 0;
  for (let i = open; i < css.length; i += 1) {
    if (css[i] === "{") depth += 1;
    else if (css[i] === "}") {
      depth -= 1;
      if (depth === 0) return css.slice(open + 1, i);
    }
  }
  throw new Error("unterminated @theme block");
}

function declaration(block: string, name: string): string | undefined {
  const m = block.match(new RegExp(`${name.replace(/[-]/g, "\\-")}:\\s*([^;]+);`));
  return m ? m[1].trim() : undefined;
}

describe("slice 6 — heading ramp tokens", () => {
  const theme = themeBlock();

  it.each(RAMP)(
    "declares --text-$token at $px px (BoardUI $boardui, resized to ours)",
    ({ token, px }) => {
      expect(declaration(theme, `--text-${token}`)).toBe(`${px}px`);
    }
  );

  it.each(RAMP)("gives --text-$token a line-height of $lineHeight px", ({ token, lineHeight }) => {
    expect(declaration(theme, `--text-${token}--line-height`)).toBe(`${lineHeight}px`);
  });

  it.each(RAMP)("bakes weight $weight into --text-$token", ({ token, weight }) => {
    expect(declaration(theme, `--text-${token}--font-weight`)).toBe(String(weight));
  });

  it("never drops a heading step below the 16px floor minimum", () => {
    // ui-ux-design-plan.md §7: "Floor screens never use text below 16px."
    // BoardUI's own ramp continues below this (body 14, body-2 13, caption-1
    // 12, caption-2 11). Those steps are deliberately not adopted.
    for (const step of RAMP) {
      expect(step.px, `--text-${step.token} is a heading role`).toBeGreaterThanOrEqual(16);
    }
  });

  it("is strictly descending, so two roles can never render identically", () => {
    // This is the regression the audits recorded: office h1 and h2 were both
    // 24px, so "page title" and "section title" were visually the same thing.
    const sizes = RAMP.map((s) => s.px);
    const lineHeights = RAMP.map((s) => s.lineHeight);
    for (let i = 1; i < sizes.length; i += 1) {
      expect(sizes[i], `${RAMP[i].token} < ${RAMP[i - 1].token}`).toBeLessThan(sizes[i - 1]);
      expect(lineHeights[i]).toBeLessThanOrEqual(lineHeights[i - 1]);
    }
  });

  it("keeps every ramp line-height above its own size", () => {
    for (const step of RAMP) {
      expect(step.lineHeight, `--text-${step.token}`).toBeGreaterThan(step.px);
    }
  });
});

describe("slice 6 — the ramp as the Tailwind compiler emits it", () => {
  // The assertions above read source text. These read what the browser gets,
  // so a token that is declared but never reaches a utility still fails.
  let compiled = "";

  beforeAll(() => {
    compiled = execFileSync(
      process.execPath,
      [
        path.join(ROOT, "scripts", "compile-app-css.mjs"),
        RAMP.map((s) => `text-${s.token}`).join(" "),
      ],
      { cwd: ROOT, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 }
    );
  }, 120_000);

  function utility(className: string): string {
    const m = compiled.match(new RegExp(`\\.${className}\\s*\\{([^}]*)\\}`));
    if (!m) throw new Error(`utility .${className} was not generated`);
    return m[1];
  }

  function themeValue(name: string): string {
    const m = compiled.match(new RegExp(`${name}\\s*:\\s*([^;]+);`));
    if (!m) throw new Error(`theme variable ${name} is not declared`);
    return m[1].trim();
  }

  function resolved(className: string, property: string): string {
    const decls = utility(className);
    const decl = decls.match(new RegExp(`(?:^|;)\\s*${property}\\s*:\\s*([^;]+)`));
    if (!decl) throw new Error(`.${className} does not set ${property} (got: ${decls.trim()})`);
    const value = decl[1].trim();
    const ref = value.match(/var\((--[\w-]+)\)/);
    return ref ? themeValue(ref[1]) : value;
  }

  it.each(RAMP)("emits text-$token at $px px", ({ token, px }) => {
    expect(resolved(`text-${token}`, "font-size")).toBe(`${px}px`);
  });

  it.each(RAMP)("emits text-$token with weight $weight", ({ token, weight }) => {
    expect(resolved(`text-${token}`, "font-weight")).toBe(String(weight));
  });

  it("emits no ramp utility below the 16px floor", () => {
    for (const step of RAMP) {
      const px = Number(resolved(`text-${step.token}`, "font-size").replace("px", ""));
      expect(px, `text-${step.token}`).toBeGreaterThanOrEqual(16);
    }
  });
});

/** Every `selector { ... }` rule in the comment-free stylesheet. */
function rules(): Array<{ selector: string; body: string }> {
  const out: Array<{ selector: string; body: string }> = [];
  const re = /([^{}]+)\{([^{}]*)\}/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(css))) {
    out.push({ selector: m[1].trim().replace(/\s+/g, " "), body: m[2] });
  }
  return out;
}

/** Rules whose selector targets a heading element on an app surface. */
function headingRules(): Array<{ selector: string; body: string }> {
  return rules().filter(
    (r) =>
      /\bh[1-6]\b/.test(r.selector) &&
      !r.selector.includes("@") &&
      // Document/PDF surfaces are a separate 11pt contract, asserted apart.
      !r.selector.includes("pdf-template-preview")
  );
}

describe("slice 6 — heading rules consume the ramp", () => {
  it("writes no literal font-size on any heading rule", () => {
    // A literal px here is how the scale drifted away from the tokens before:
    // the rule and the token could disagree and nothing would notice.
    for (const rule of headingRules()) {
      for (const d of rule.body.matchAll(/font-size:\s*([^;]+);/g)) {
        expect(d[1].trim(), `font-size on "${rule.selector}" must name a token`).toMatch(
          /^var\(--text-[a-z0-9-]+\)/
        );
      }
    }
  });

  it("writes no literal line-height on any heading rule", () => {
    for (const rule of headingRules()) {
      for (const d of rule.body.matchAll(/line-height:\s*([^;]+);/g)) {
        expect(d[1].trim(), `line-height on "${rule.selector}" must name a token`).toMatch(
          /^var\(--text-[a-z0-9-]+--line-height\)/
        );
      }
    }
  });

  it("normalises office and party h1 to the page title, not the section title", () => {
    const h1 = headingRules().find(
      (r) => /data-surface="office"/.test(r.selector) && /\bh1\b/.test(r.selector)
    );
    expect(h1, "office/party h1 normalisation rule exists").toBeDefined();
    expect(h1!.body).toContain("var(--text-page-title)");
    expect(h1!.body).not.toContain("var(--text-section-title)");
  });

  it("gives office and party h2 and h3 their own distinct steps", () => {
    const find = (tag: string) =>
      headingRules().find(
        (r) => /data-surface="office"/.test(r.selector) && new RegExp(`\\b${tag}\\b`).test(r.selector)
      );
    expect(find("h2")?.body).toContain("var(--text-section-title)");
    expect(find("h3")?.body).toContain("var(--text-group-title)");
    expect(find("h4")?.body).toContain("var(--text-subgroup-title)");
  });

  it("keeps Inter on every office and party heading (decision D1)", () => {
    // The project has already shipped one file-wide font substitution bug on
    // exactly these rules; see app/__tests__/font-roles.test.ts.
    const theme = themeBlock();
    expect(declaration(theme, "--font-heading")).toMatch(/^Inter\b/);
    for (const rule of headingRules().filter((r) => /data-surface="(office|party)"/.test(r.selector))) {
      for (const d of rule.body.matchAll(/font-family:\s*([^;]+);/g)) {
        expect(d[1].trim(), `font-family on "${rule.selector}"`).toMatch(
          /^var\(--font-heading\)/
        );
      }
    }
  });

  it("applies the same ramp to bare h1-h4 in the base layer", () => {
    // Floor screens are not wrapped in a `data-surface="office"` main, so the
    // base layer is the scale a warehouseman actually sees. Before slice 6 it
    // used `text-headline-xl` (44px) while the office override used 24px, so
    // the same tag rendered at two different sizes depending on the surface.
    const expected: Record<string, string> = {
      h1: "text-page-title",
      h2: "text-section-title",
      h3: "text-group-title",
      h4: "text-subgroup-title",
    };
    for (const [tag, token] of Object.entries(expected)) {
      const rule = rules().find((r) => r.selector === tag);
      expect(rule, `base layer declares a bare ${tag} rule`).toBeDefined();
      expect(rule!.body, `${tag} applies ${token}`).toContain(token);
    }
  });

  it("never lets a bare heading rule apply a sub-16px utility", () => {
    for (const tag of ["h1", "h2", "h3", "h4", "h5", "h6"]) {
      const rule = rules().find((r) => r.selector === tag);
      if (!rule) continue;
      expect(rule.body, `${tag} stays at or above 16px`).not.toMatch(
        /@apply[^;]*\btext-(xs|sm)\b/
      );
    }
  });

  it("writes no raw hex colour in any heading rule", () => {
    for (const rule of headingRules()) {
      expect(rule.body, `raw hex on "${rule.selector}"`).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    }
  });
});
