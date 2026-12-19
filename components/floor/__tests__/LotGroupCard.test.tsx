// @vitest-environment jsdom
// Traceability: ui-ux-design-plan.md §3, §13; screen-change-plan-receiving-picking.md §4 (blind count).
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { LotGroupCard } from "@/components/floor/LotGroupCard";
import { assertFloorRules, assertPrimary, assertSecondary } from "./floor-rules";

const base = {
  lotNumber: "LOT-0042",
  destination: "Rack B",
  pallets: { scanned: 2, total: 5 },
  primaryAction: { label: "Count lot", onPress: () => {} },
};

describe("LotGroupCard", () => {
  it("shows lot number as a font-mono heading, destination, and pallet count", () => {
    render(<LotGroupCard {...base} blindCount={{ state: "not_counted" }} />);
    const h = screen.getByRole("heading", { name: "LOT-0042" });
    expect(h.className.split(/\s+/)).toContain("font-mono");
    expect(screen.getByText("Rack B")).toBeInTheDocument();
    expect(screen.getByText(/2 of 5/)).toBeInTheDocument();
  });

  it("blind count not_counted shows 'Not counted yet' and never a quantity", () => {
    const { container } = render(<LotGroupCard {...base} blindCount={{ state: "not_counted" }} />);
    expect(screen.getByText("Not counted yet")).toBeInTheDocument();
    expect(container.textContent).not.toMatch(/expected/i);
  });

  it("counted shows the number and unit", () => {
    render(<LotGroupCard {...base} blindCount={{ state: "counted", count: 48, unit: "pcs" }} />);
    expect(screen.getByText(/48/)).toBeInTheDocument();
    expect(screen.queryByText("Not counted yet")).toBeNull();
  });

  it("primary (64px) and secondary (56px) fire callbacks", () => {
    const p = vi.fn(), s = vi.fn();
    render(
      <LotGroupCard
        {...base}
        blindCount={{ state: "not_counted" }}
        primaryAction={{ label: "Count lot", onPress: p }}
        secondaryAction={{ label: "Skip", onPress: s }}
      />,
    );
    const pb = screen.getByRole("button", { name: "Count lot" });
    const sb = screen.getByRole("button", { name: "Skip" });
    assertPrimary(pb);
    assertSecondary(sb);
    fireEvent.click(pb);
    fireEvent.click(sb);
    expect(p).toHaveBeenCalledTimes(1);
    expect(s).toHaveBeenCalledTimes(1);
  });

  it("no secondary button when not provided", () => {
    render(<LotGroupCard {...base} blindCount={{ state: "not_counted" }} />);
    expect(screen.getAllByRole("button")).toHaveLength(1);
  });

  it("article is labelled by the lot heading", () => {
    render(<LotGroupCard {...base} blindCount={{ state: "not_counted" }} />);
    expect(screen.getByRole("article", { name: "LOT-0042" })).toBeInTheDocument();
  });

  it("primary/secondary use per-lot testids, not the shared floor-primary-action, and keep 64/56px", () => {
    render(
      <LotGroupCard {...base} blindCount={{ state: "not_counted" }} secondaryAction={{ label: "Skip", onPress: () => {} }} />,
    );
    const p = screen.getByTestId("lot-group-primary-LOT-0042");
    const s = screen.getByTestId("lot-group-secondary-LOT-0042");
    assertPrimary(p);
    assertSecondary(s);
    expect(s).toHaveAttribute("data-min-height-px", "56");
    expect(screen.queryByTestId("floor-primary-action")).toBeNull();
  });

  it("two cards on one screen have different testids", () => {
    render(
      <>
        <LotGroupCard {...base} lotNumber="L1" blindCount={{ state: "not_counted" }} />
        <LotGroupCard {...base} lotNumber="L2" blindCount={{ state: "not_counted" }} />
      </>,
    );
    expect(screen.getByTestId("lot-group-primary-L1")).not.toBe(screen.getByTestId("lot-group-primary-L2"));
    expect(screen.getAllByTestId(/^lot-group-primary-/)).toHaveLength(2);
  });

  it("root carries data-surface=floor", () => {
    render(<LotGroupCard {...base} blindCount={{ state: "not_counted" }} />);
    expect(screen.getByTestId("lot-group-card")).toHaveAttribute("data-surface", "floor");
  });

  it("heading ids are unique for lots 'A/1' and 'A-1'", () => {
    render(
      <>
        <LotGroupCard {...base} lotNumber="A/1" blindCount={{ state: "not_counted" }} />
        <LotGroupCard {...base} lotNumber="A-1" blindCount={{ state: "not_counted" }} />
      </>,
    );
    const hs = screen.getAllByTestId("lot-group-number");
    expect(hs[0].id).not.toBe(hs[1].id);
    expect(screen.getByRole("article", { name: "A/1" })).toBeInTheDocument();
    expect(screen.getByRole("article", { name: "A-1" })).toBeInTheDocument();
  });

  it("status shows icon plus text; floor rules hold", () => {
    const { container } = render(
      <LotGroupCard {...base} blindCount={{ state: "counted", count: 3 }} secondaryAction={{ label: "Skip", onPress: () => {} }} status={{ label: "Held", tone: "held" }} />,
    );
    const label = screen.getByText("Held");
    expect(label.parentElement!.querySelector('svg[aria-hidden="true"]')).not.toBeNull();
    assertFloorRules(container);
  });
});
