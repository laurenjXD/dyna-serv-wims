// @vitest-environment jsdom
// Floor surface rules for shared ui primitives (ui-ux-design-plan.md §3, §13).
import React from "react";
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { Card, CardDescription, CardFooter } from "../Card";
import { Alert, type AlertVariant } from "../Alert";

const tokens = (el: Element) => (el.getAttribute("class") ?? "").split(/\s+/);

describe("Card surface=floor", () => {
  it("is solid bg-surface, border-2 border-text-secondary, text-text-primary, data-surface=floor", () => {
    const { container } = render(<Card surface="floor">x</Card>);
    const el = container.firstElementChild!;
    const t = tokens(el);
    for (const c of ["bg-surface", "border-2", "border-text-secondary", "text-text-primary"]) expect(t).toContain(c);
    expect(el).toHaveAttribute("data-surface", "floor");
  });
  it("has no /NN opacity classes, no hover:, and no text-white", () => {
    const { container } = render(<Card surface="floor" hoverable>x</Card>);
    const cls = container.firstElementChild!.getAttribute("class")!;
    expect(cls).not.toMatch(/\/\d+/);
    expect(cls).not.toMatch(/hover:/);
    expect(cls).not.toMatch(/text-white|bg-white/);
  });
  it("hoverable floor card: active:scale-[0.97], motion-reduce, focus-visible ring", () => {
    const { container } = render(<Card surface="floor" hoverable>x</Card>);
    const t = tokens(container.firstElementChild!);
    expect(t).toContain("active:scale-[0.97]");
    expect(t).toContain("motion-reduce:active:scale-100");
    expect(t).toContain("focus-visible:ring-2");
  });
  it("with onClick: role=button, tabIndex 0, click/Enter/Space activate", () => {
    const fn = vi.fn();
    render(<Card surface="floor" onClick={fn}>x</Card>);
    const el = screen.getByRole("button");
    expect(el).toHaveAttribute("tabindex", "0");
    fireEvent.click(el);
    fireEvent.keyDown(el, { key: "Enter" });
    fireEvent.keyDown(el, { key: " " });
    expect(fn).toHaveBeenCalledTimes(3);
  });
  it("other keys do not activate", () => {
    const fn = vi.fn();
    render(<Card surface="floor" onClick={fn}>x</Card>);
    fireEvent.keyDown(screen.getByRole("button"), { key: "a" });
    expect(fn).not.toHaveBeenCalled();
  });
  it("without onClick: no role or tabindex", () => {
    const { container } = render(<Card surface="floor">x</Card>);
    expect(container.firstElementChild).not.toHaveAttribute("role");
    expect(container.firstElementChild).not.toHaveAttribute("tabindex");
  });
  it("floor CardDescription is text-body-md text-text-primary; floor CardFooter has no /NN", () => {
    render(
      <Card surface="floor">
        <CardDescription>Desc</CardDescription>
        <CardFooter>Foot</CardFooter>
      </Card>,
    );
    const d = tokens(screen.getByText("Desc"));
    expect(d).toContain("text-body-md");
    expect(d).toContain("text-text-primary");
    expect(d).not.toContain("text-xs");
    expect(screen.getByText("Foot").getAttribute("class")).not.toMatch(/\/\d+/);
  });
  it("office card unchanged: border-border, no data-surface, no role, hover allowed", () => {
    const { container } = render(<Card hoverable>x</Card>);
    const el = container.firstElementChild!;
    const t = tokens(el);
    expect(t).toContain("bg-surface");
    expect(t).toContain("border-border");
    expect(t).not.toContain("border-2");
    expect(el).not.toHaveAttribute("data-surface");
    expect(el).not.toHaveAttribute("role");
    expect(el.getAttribute("class")).toMatch(/hover:/);
  });
  it("office CardDescription and CardFooter keep their original small text / divider", () => {
    render(
      <Card>
        <CardDescription>Desc</CardDescription>
        <CardFooter>Foot</CardFooter>
      </Card>,
    );
    expect(tokens(screen.getByText("Desc"))).toContain("text-xs");
    expect(tokens(screen.getByText("Foot"))).toContain("border-t");
  });
});

describe("Alert surface=floor", () => {
  const floor = (extra: Partial<React.ComponentProps<typeof Alert>> = {}) =>
    render(<Alert surface="floor" variant="warning" title="T" description="D" {...extra} />);

  it("solid surface, rounded-2xl, data-surface=floor, no /NN, no hover:, no sub-16px text", () => {
    const { container } = floor({ actionLabel: "Fix", onAction: vi.fn(), onDismiss: vi.fn() });
    const alert = screen.getByRole("status");
    expect(tokens(alert)).toContain("bg-surface");
    expect(tokens(alert)).toContain("rounded-2xl");
    expect(alert).toHaveAttribute("data-surface", "floor");
    for (const el of [container, ...container.querySelectorAll("*")]) {
      const cls = el.getAttribute("class") ?? "";
      expect(cls).not.toMatch(/\/\d+/);
      expect(cls).not.toMatch(/hover:/);
      for (const tk of cls.split(/\s+/)) {
        expect(tk).not.toMatch(/^(text-xs|text-sm|text-body-sm|text-body-xs|text-label)$/);
      }
    }
    expect(screen.getByText("T").className).toContain("text-body-md");
    expect(screen.getByText("D").className).toContain("text-body-md");
  });

  it.each(["warning", "success", "info"] as AlertVariant[])("floor %s uses role=status", (variant) => {
    floor({ variant });
    expect(screen.getByRole("status")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("floor error uses role=alert and an XCircle icon", () => {
    floor({ variant: "error" });
    const a = screen.getByRole("alert");
    expect(a.querySelector("svg")!.getAttribute("class")).toMatch(/lucide-circle-x|lucide-x-circle/);
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("action is min-h-14 with focus ring and text-body-md", () => {
    floor({ actionLabel: "Fix", onAction: vi.fn() });
    const b = screen.getByRole("button", { name: /fix/i });
    expect(tokens(b)).toContain("min-h-14");
    expect(tokens(b)).toContain("text-body-md");
    expect(b.className).toContain("focus-visible:ring-2");
  });

  it("link action is min-h-14 with focus ring", () => {
    floor({ actionLabel: "Go", actionHref: "/x" });
    const a = screen.getByRole("link", { name: /go/i });
    expect(tokens(a)).toContain("min-h-14");
    expect(a.className).toContain("focus-visible:ring-2");
  });

  it("dismiss is >=56px with focus ring", () => {
    floor({ onDismiss: vi.fn() });
    const b = screen.getByLabelText(/dismiss alert/i);
    expect(tokens(b)).toContain("min-h-14");
    expect(b.className).toContain("focus-visible:ring-2");
  });

  it("all svgs (status, arrows, dismiss x) are aria-hidden", () => {
    for (const variant of ["success", "warning", "error", "info"] as const) {
      const { container, unmount } = floor({ variant, actionLabel: "Go", onAction: vi.fn(), onDismiss: vi.fn() });
      const svgs = container.querySelectorAll("svg");
      expect(svgs.length).toBeGreaterThanOrEqual(3);
      for (const svg of svgs) expect(svg).toHaveAttribute("aria-hidden", "true");
      unmount();
    }
  });

  it("never uses raw text-success/text-warning on the floor", () => {
    for (const variant of ["success", "warning", "error", "info"] as const) {
      const { container, unmount } = floor({ variant });
      expect(container.innerHTML).not.toMatch(/text-success|text-warning/);
      unmount();
    }
  });
});

describe("Alert office variant", () => {
  it.each(["error", "warning", "success", "info"] as AlertVariant[])("%s keeps role=alert and no data-surface", (variant) => {
    render(<Alert variant={variant} title="T" description="D" />);
    const a = screen.getByRole("alert");
    expect(a).not.toHaveAttribute("data-surface");
    expect(tokens(a)).toContain("rounded-xl");
    expect(tokens(a)).not.toContain("rounded-2xl");
  });

  it("keeps tinted office classes and hover affordances", () => {
    const { container } = render(
      <Alert variant="error" title="T" description="D" actionLabel="Fix" onAction={() => {}} onDismiss={() => {}} />,
    );
    const alert = screen.getByRole("alert");
    expect(alert.className).toMatch(/bg-red-50/);
    expect(alert.className).toMatch(/border-red-200/);
    expect(tokens(alert)).not.toContain("border-2");
    expect(container.innerHTML).toMatch(/hover:/);
    // BoardUI slice 6: the office alert title was `text-sm` (14px), a heading
    // below the type scale's smallest heading step. It now takes the 18px
    // subgroup step; the floor title keeps its 16px contract above.
    expect(screen.getByText("T").className).toContain("text-subgroup-title");
  });
});
