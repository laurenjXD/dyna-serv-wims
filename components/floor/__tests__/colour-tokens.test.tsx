// @vitest-environment jsdom
// Floor colour rule: success/warning marks use the AA "-strong" tokens, never the raw success/warning tokens.
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { ScanFlowShell } from "@/components/floor/ScanFlowShell";
import { assertFloorRules } from "./floor-rules";

describe("status-*-strong tokens", () => {
  // Tailwind v4 slice (BoardUI amendment C2, approved 2026-12-11): the design
  // tokens moved from `tailwind.config.ts` into the CSS-first `@theme` block
  // in `app/globals.css`. The values themselves are unchanged.
  const theme = readFileSync(path.resolve(__dirname, "../../../app/globals.css"), "utf8");
  it("the @theme block defines status-success-strong #047857", () => {
    expect(theme).toMatch(/--color-status-success-strong\s*:\s*#047857/i);
  });
  it("the @theme block defines status-warning-strong #92400E", () => {
    expect(theme).toMatch(/--color-status-warning-strong\s*:\s*#92400E/i);
  });
});

describe("floor-rules forbids raw success/warning classes", () => {
  it.each(["text-success", "text-warning", "border-success", "border-warning", "bg-success", "bg-warning"])(
    "%s is rejected",
    (cls) => {
      const div = document.createElement("div");
      div.className = `foo ${cls}`;
      expect(() => assertFloorRules(div)).toThrow();
    },
  );
  it("the -strong tokens are accepted", () => {
    const div = document.createElement("div");
    div.className = "text-status-success-strong border-status-warning-strong";
    expect(() => assertFloorRules(div)).not.toThrow();
  });
});

describe("floor components use the strong success token", () => {
  it("confirmed result renders the success mark with status-success-strong", () => {
    const { container } = render(
      <ScanFlowShell
        title="t"
        flowHeader={{ label: "Exit", onExit: () => {} }}
        scanInput={{
          onScan: () => {}, placeholder: "p", label: "l",
          lastResult: { kind: "confirmed", message: "ok", serverConfirmed: true },
        }}
        primaryAction={{ label: "Go", onPress: () => {} }}
      />,
    );
    const svg = screen.getByTestId("scan-flow-result").querySelector("svg")!;
    expect(svg.getAttribute("class")).toContain("text-status-success-strong");
    assertFloorRules(container);
  });
});
