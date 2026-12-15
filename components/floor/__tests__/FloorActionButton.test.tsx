// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { FloorActionButton } from "@/components/floor/FloorActionButton";
import { assertFloorRules, assertPrimary, assertSecondary } from "./floor-rules";

describe("FloorActionButton (ui-ux-design-plan.md §3 touch targets, §9 press feedback)", () => {
  it("primary is 64px, full width, and a real button", () => {
    render(<FloorActionButton label="Go" onPress={() => {}} />);
    const b = screen.getByRole("button", { name: "Go" });
    assertPrimary(b);
  });

  it("secondary and destructive are 56px", () => {
    render(
      <>
        <FloorActionButton variant="secondary" label="Two" onPress={() => {}} />
        <FloorActionButton variant="destructive" label="Three" onPress={() => {}} />
      </>,
    );
    assertSecondary(screen.getByRole("button", { name: "Two" }));
    assertSecondary(screen.getByRole("button", { name: "Three" }));
    expect(screen.getByRole("button", { name: "Two" })).toHaveAttribute("data-min-height-px", "56");
  });

  it("uses active: press feedback and obeys all floor rules", () => {
    const { container } = render(<FloorActionButton label="Go" onPress={() => {}} />);
    expect(screen.getByRole("button").className).toMatch(/active:/);
    assertFloorRules(container);
  });

  it("fires onPress on click", () => {
    const fn = vi.fn();
    render(<FloorActionButton label="Go" onPress={fn} />);
    fireEvent.click(screen.getByRole("button"));
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it("disabled does not fire and is disabled", () => {
    const fn = vi.fn();
    render(<FloorActionButton label="Go" onPress={fn} disabled />);
    const b = screen.getByRole("button");
    expect(b).toBeDisabled();
    fireEvent.click(b);
    expect(fn).not.toHaveBeenCalled();
  });

  it("busy sets aria-busy, disables, and does not fire", () => {
    const fn = vi.fn();
    render(<FloorActionButton label="Go" onPress={fn} busy />);
    const b = screen.getByRole("button");
    expect(b).toHaveAttribute("aria-busy", "true");
    expect(b).toBeDisabled();
    fireEvent.click(b);
    expect(fn).not.toHaveBeenCalled();
  });

  it("not busy has no aria-busy=true", () => {
    render(<FloorActionButton label="Go" onPress={() => {}} />);
    expect(screen.getByRole("button")).not.toHaveAttribute("aria-busy", "true");
  });

  it("busy shows an aria-hidden skeleton and busyLabel", () => {
    render(<FloorActionButton label="Save" busyLabel="Saving" onPress={() => {}} busy />);
    const b = screen.getByRole("button", { name: "Saving" });
    expect(b.querySelector('span[aria-hidden="true"]')).not.toBeNull();
    expect(b).toBeDisabled();
    expect(b).toHaveAttribute("aria-busy", "true");
    expect(screen.queryByText("Save")).toBeNull();
  });

  it("busy without busyLabel falls back to label and still shows a skeleton", () => {
    render(<FloorActionButton label="Save" onPress={() => {}} busy />);
    const b = screen.getByRole("button", { name: "Save" });
    expect(b.querySelector('span[aria-hidden="true"]')).not.toBeNull();
  });

  it("not busy shows no spinner", () => {
    render(<FloorActionButton label="Save" busyLabel="Saving" onPress={() => {}} />);
    expect(screen.getByRole("button").querySelector("svg")).toBeNull();
    expect(screen.queryByText("Saving")).toBeNull();
  });

  it("disabled style is solid: no opacity-* class and no /NN colours", () => {
    const { container } = render(<FloorActionButton label="Go" onPress={() => {}} disabled />);
    const cls = screen.getByRole("button").getAttribute("class")!;
    expect(cls).not.toMatch(/opacity-/);
    expect(cls).not.toMatch(/\/\d+/);
    assertFloorRules(container);
  });

  it.each(["primary", "secondary", "destructive"] as const)("%s is rounded-full and font-bold", (variant) => {
    render(<FloorActionButton variant={variant} label="Go" onPress={() => {}} />);
    const t = screen.getByRole("button").className.split(/\s+/);
    expect(t).toContain("rounded-full");
    expect(t).toContain("font-bold");
  });
});
