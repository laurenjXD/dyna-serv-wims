// @vitest-environment jsdom
// Traceability: ui-ux-design-plan.md §3, §13; screen-change-plan-receiving-picking.md §4 (one-line irreversible effect above the button).
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import {
  CommitmentConfirmation,
  commitmentEffect,
  type CommitmentAction,
} from "@/components/floor/CommitmentConfirmation";
import { commitmentEffects } from "@/components/floor/scan-flow-copy";
import { assertFloorRules, assertPrimary, assertSecondary } from "./floor-rules";

const labels: [CommitmentAction, string][] = [
  ["confirm_placement", "Confirm placement"],
  ["dispatch", "Dispatch"],
  ["store", "Store"],
];

describe("CommitmentConfirmation", () => {
  it.each(labels)("action %s button label is exactly '%s'", (action, label) => {
    render(<CommitmentConfirmation action={action} effect="Effect." onConfirm={() => {}} />);
    expect(screen.getByRole("button", { name: label })).toBeInTheDocument();
    expect(screen.getByRole("button").textContent).toBe(label);
  });

  it("primary is 64px, full width, in the bottom-third zone", () => {
    const { container } = render(
      <CommitmentConfirmation action="store" effect="Effect." onConfirm={() => {}} />,
    );
    const zone = container.querySelector('[data-zone="bottom-third"]') as HTMLElement;
    expect(zone).not.toBeNull();
    assertPrimary(screen.getByRole("button", { name: "Store" }));
    expect(zone.contains(screen.getByRole("button", { name: "Store" }))).toBe(true);
  });

  it("effect is a single <p role=note> rendered before the button in DOM order", () => {
    const { container } = render(
      <CommitmentConfirmation action="dispatch" effect="Dispatching removes stock." onConfirm={() => {}} />,
    );
    const notes = container.querySelectorAll('[role="note"]');
    expect(notes).toHaveLength(1);
    const note = notes[0];
    expect(note.tagName).toBe("P");
    expect(note.textContent).toBe("Dispatching removes stock.");
    const btn = screen.getByRole("button", { name: "Dispatch" });
    expect(note.compareDocumentPosition(btn) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("onConfirm fires on click", () => {
    const fn = vi.fn();
    render(<CommitmentConfirmation action="store" effect="e" onConfirm={fn} />);
    fireEvent.click(screen.getByRole("button", { name: "Store" }));
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it("busy disables the button, sets aria-busy, and blocks onConfirm", () => {
    const fn = vi.fn();
    render(<CommitmentConfirmation action="store" effect="e" onConfirm={fn} busy />);
    const b = screen.getByRole("button", { name: "Store" });
    expect(b).toBeDisabled();
    expect(b).toHaveAttribute("aria-busy", "true");
    fireEvent.click(b);
    expect(fn).not.toHaveBeenCalled();
  });

  it("optional cancel is a >=56px secondary and fires onCancel", () => {
    const c = vi.fn();
    render(<CommitmentConfirmation action="store" effect="e" onConfirm={() => {}} onCancel={c} />);
    const b = screen.getByRole("button", { name: "Cancel" });
    assertSecondary(b);
    fireEvent.click(b);
    expect(c).toHaveBeenCalled();
  });

  it("obeys floor rules", () => {
    const { container } = render(
      <CommitmentConfirmation action="store" effect="e" onConfirm={() => {}} onCancel={() => {}} />,
    );
    assertFloorRules(container);
  });
});

describe("commitmentEffect() pluralisation", () => {
  it("singular unit and line", () => {
    expect(commitmentEffect("dispatch", { count: 1, lines: 1 })).toBe(
      "Dispatching removes 1 unit across 1 line from stock and can't be undone.",
    );
  });
  it("root carries data-surface=floor", () => {
    const { container } = render(<CommitmentConfirmation action="store" effect="e" onConfirm={() => {}} />);
    expect(container.firstElementChild).toHaveAttribute("data-surface", "floor");
  });
});

describe("commitmentEffect()", () => {
  it("returns the scan-flow-copy strings", () => {
    const p1 = { count: 10, unit: "pcs", item: "Widget", position: "A-01" };
    expect(commitmentEffect("confirm_placement", p1)).toBe(commitmentEffects.confirm_placement(p1));
    expect(commitmentEffect("dispatch", { count: 40, lines: 3 })).toBe(
      "Dispatching removes 40 units across 3 lines from stock and can't be undone.",
    );
    expect(commitmentEffect("store", { palletId: "P1", position: "A-01" })).toBe(
      "Storing puts pallet P1 in A-01 and makes its stock available.",
    );
  });
});
