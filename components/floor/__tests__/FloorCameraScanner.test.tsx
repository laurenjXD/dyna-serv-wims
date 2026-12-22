// @vitest-environment jsdom
// Traceability: ui-ux-design-plan.md §3, §9-13; screen-change-plan-receiving-picking.md §7.
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { FloorCameraScanner } from "@/components/floor/FloorCameraScanner";
import { assertFloorRules, assertSecondary, hasIconIn } from "./floor-rules";

vi.mock("@/components/barcode/MobileQRScanner", () => ({
  MobileQRScanner: ({ onScan }: { onScan: (s: string) => void }) => (
    <div role="presentation" data-testid="fake-scan" onClick={() => onScan("ABC-123")}>
      fake scan
    </div>
  ),
}));

const open = (onScanSubmitted = () => {}) => {
  const view = render(<FloorCameraScanner onScanSubmitted={onScanSubmitted} />);
  fireEvent.click(screen.getByTestId("floor-camera-open"));
  return view;
};

describe("FloorCameraScanner floor rules", () => {
  it("closed state obeys floor rules and uses a 56px secondary button", () => {
    const { container } = render(<FloorCameraScanner onScanSubmitted={() => {}} />);
    assertFloorRules(container);
    assertSecondary(screen.getByTestId("floor-camera-open"));
  });

  it("open state obeys floor rules (no hover, >=16px text, focus ring, no translucency)", () => {
    const { container } = open();
    assertFloorRules(container);
    assertSecondary(screen.getByTestId("floor-camera-close"));
    expect(container.innerHTML).not.toMatch(/hover:|focus:ring|h-12\b|text-xs|opacity-|animate-ping/);
  });

  it("uses design tokens only: no raw slate-* or emerald-* colours", () => {
    const { container } = open();
    expect(container.innerHTML).not.toMatch(/\b(slate|emerald)-\d+/);
  });

  it("status is icon + text, with the strong success token, never colour alone", () => {
    open();
    const status = screen.getByTestId("floor-camera-status");
    expect(status).toHaveTextContent("Live camera scanner active");
    expect(hasIconIn(status)).toBe(true);
    expect(status.className).toContain("border-status-success-strong");
  });

  it("every button has press feedback with a reduced-motion fallback", () => {
    const { container } = open();
    for (const b of container.querySelectorAll("button")) {
      expect(b.className).toMatch(/active:/);
      expect(b.className).toContain("motion-reduce:");
      expect(b.className).toContain("focus-visible:ring-primary");
      expect(b.className).toContain("focus-visible:ring-offset-2");
    }
  });
});

describe("FloorCameraScanner behaviour (unchanged)", () => {
  it("open then close toggles the scanner", () => {
    open();
    expect(screen.getByTestId("fake-scan")).toBeInTheDocument();
    fireEvent.click(screen.getByTestId("floor-camera-close"));
    expect(screen.queryByTestId("fake-scan")).toBeNull();
    expect(screen.getByTestId("floor-camera-open")).toBeInTheDocument();
  });

  it("forwards the decoded text to onScanSubmitted", () => {
    const fn = vi.fn();
    open(fn);
    fireEvent.click(screen.getByTestId("fake-scan"));
    expect(fn).toHaveBeenCalledWith("ABC-123");
  });
});
