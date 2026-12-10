// @vitest-environment jsdom
// Floor colour rule: success/warning marks use the AA "-strong" tokens, never the raw success/warning tokens.
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { ScanFlowShell } from "@/components/floor/ScanFlowShell";
import { assertFloorRules } from "./floor-rules";

describe("status-*-strong tokens", () => {
  const config = readFileSync(path.resolve(__dirname, "../../../tailwind.config.ts"), "utf8");
  it("tailwind.config.ts defines status-success-strong #047857", () => {
    expect(config).toMatch(/"status-success-strong"\s*:\s*"#047857"/i);
  });
  it("tailwind.config.ts defines status-warning-strong #92400E", () => {
    expect(config).toMatch(/"status-warning-strong"\s*:\s*"#92400E"/i);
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
