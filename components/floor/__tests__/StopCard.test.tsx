// @vitest-environment jsdom
// Traceability: ui-ux-design-plan.md §3, §13; screen-state-icon-matrix.md; screen-change-plan-receiving-picking.md §4.
import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { StopCard, type StopCardState } from "@/components/floor/StopCard";
import { assertFloorRules, hasIconIn } from "./floor-rules";

const base = {
  position: 2, totalStops: 5, locationLabel: "A-01-02", palletId: "P-77",
  itemName: "Widget", lotNumber: "LOT-9", count: 12, unit: "pcs",
  proofLevel: "count" as const, state: "pending" as StopCardState,
};

describe("StopCard content", () => {
  it("shows stop position, location, pallet, item, lot, and take quantity", () => {
    render(<StopCard {...base} />);
    expect(screen.getByText("Stop 2 of 5")).toBeInTheDocument();
    expect(screen.getByText("A-01-02")).toBeInTheDocument();
    expect(screen.getByText("P-77")).toBeInTheDocument();
    expect(screen.getByText("Widget")).toBeInTheDocument();
    expect(screen.getByText("LOT-9")).toBeInTheDocument();
    expect(screen.getByText("Take 12 pcs")).toBeInTheDocument();
  });

  it.each([
    ["count", "Count proof"],
    ["carton", "Carton proof"],
  ] as const)("proof level %s shows '%s' with an icon", (proofLevel, text) => {
    render(<StopCard {...base} proofLevel={proofLevel} />);
    const el = screen.getByText(text);
    expect(hasIconIn(el.parentElement!)).toBe(true);
  });
});

describe("StopCard states", () => {
  const cases: [StopCardState, string][] = [
    ["pending", "Not started"],
    ["current", "Current stop"],
    ["confirmed", "Confirmed"],
    ["short", "Short"],
    ["waiting_approval", "Waiting for approval"],
    ["blocked", "Blocked"],
  ];

  it.each(cases)("state %s renders text '%s' plus an icon, and obeys floor rules", (state, text) => {
    const { container } = render(<StopCard {...base} state={state} />);
    const label = screen.getByText(text);
    expect(hasIconIn(label.parentElement!)).toBe(true);
    assertFloorRules(container);
  });

  it("stop 'Not started' label is distinct from the approval 'Pending' label", () => {
    render(<StopCard {...base} state="pending" />);
    expect(screen.queryByText("Pending")).toBeNull();
  });

  it("card root carries data-surface=floor", () => {
    const { container } = render(<StopCard {...base} />);
    expect(container.firstElementChild).toHaveAttribute("data-surface", "floor");
  });

  it("every state label is distinct", () => {
    const seen = new Set<string>();
    for (const [state, text] of cases) {
      const { unmount } = render(<StopCard {...base} state={state} />);
      expect(screen.getByText(text)).toBeInTheDocument();
      seen.add(text);
      unmount();
    }
    expect(seen.size).toBe(6);
  });

  it.each(cases)("aria-current / current border only for current (state %s)", (state) => {
    const { container } = render(<StopCard {...base} state={state} />);
    const card = container.firstElementChild as HTMLElement;
    const classes = card.className.split(/\s+/);
    if (state === "current") {
      expect(card).toHaveAttribute("aria-current", "step");
      expect(classes).toContain("border-2");
      expect(classes).toContain("border-primary");
    } else {
      expect(card).not.toHaveAttribute("aria-current");
      expect(classes).not.toContain("border-primary");
    }
  });
});
