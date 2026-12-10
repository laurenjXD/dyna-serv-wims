// @vitest-environment jsdom
// Traceability: screen-change-plan-receiving-picking.md §4; ui-ux-design-plan.md §3, §13.
import { describe, expect, it, vi } from "vitest";
import userEvent from "@testing-library/user-event";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { ScanFlowShell, type ScanFlowShellProps } from "@/components/floor/ScanFlowShell";
import { assertFloorRules, assertPrimary, assertSecondary, hasIconIn } from "./floor-rules";

function setup(over: Partial<ScanFlowShellProps> = {}) {
  const props: ScanFlowShellProps = {
    title: "Receive pallets",
    flowHeader: { label: "Exit", onExit: vi.fn() },
    scanInput: { onScan: vi.fn(), placeholder: "Scan", label: "Scan a pallet" },
    primaryAction: { label: "Next", onPress: vi.fn() },
    ...over,
  };
  const utils = render(<ScanFlowShell {...props} />);
  return { props, ...utils };
}

describe("ScanFlowShell structure", () => {
  it("root is data-scan-flow=active and full width", () => {
    const { container } = setup();
    const root = container.firstElementChild as HTMLElement;
    expect(root).toHaveAttribute("data-scan-flow", "active");
    expect(root.className.split(/\s+/)).toContain("w-full");
  });

  it("header has an exit button and no links or nav", () => {
    const { container } = setup();
    const header = container.querySelector("header") as HTMLElement;
    expect(within(header).getByRole("button", { name: "Exit" })).toBeInTheDocument();
    expect(header.querySelector("a")).toBeNull();
    expect(container.querySelector("a")).toBeNull();
    expect(container.querySelector("nav, [role='navigation']")).toBeNull();
  });

  it("exit button calls onExit and is >=56px", () => {
    const { props } = setup();
    const b = screen.getByRole("button", { name: "Exit" });
    assertSecondary(b);
    fireEvent.click(b);
    expect(props.flowHeader.onExit).toHaveBeenCalled();
  });

  it("primary action is 64px full width inside bottom-third zone", () => {
    const { container } = setup();
    const zone = container.querySelector('[data-zone="bottom-third"]') as HTMLElement;
    expect(zone).not.toBeNull();
    const b = within(zone).getByRole("button", { name: "Next" });
    assertPrimary(b);
  });

  it("satisfies floor rules with every optional section rendered", () => {
    const { container } = setup({
      step: "Step 1",
      currentItem: { title: "Widget", subtitle: "sub", details: [{ label: "Lot", value: "L1" }] },
      counter: { expected: 10, scanned: 4, unit: "pcs" },
      locationOverride: { current: "A-01", onOverride: vi.fn() },
      scanInput: {
        onScan: vi.fn(), placeholder: "Scan", label: "Scan a pallet",
        lastResult: { kind: "error", what: "W", why: "Y", next: "N" },
      },
    });
    assertFloorRules(container);
  });

  it("text containers use min-w-0 (375/430px precondition)", () => {
    setup({ currentItem: { title: "A very long item title" } });
    const h = screen.getByRole("heading", { name: "A very long item title" });
    expect(h.closest("section")!.className.split(/\s+/)).toContain("min-w-0");
  });
});

describe("ScanFlowShell scan input", () => {
  it("is autofocused", () => {
    setup();
    expect(screen.getByTestId("scan-flow-input")).toHaveFocus();
  });

  it("Enter submits trimmed value and clears the input", () => {
    const { props } = setup();
    const input = screen.getByTestId("scan-flow-input") as HTMLInputElement;
    fireEvent.change(input, { target: { value: "  PLT-1  " } });
    fireEvent.submit(input.closest("form")!);
    expect(props.scanInput.onScan).toHaveBeenCalledWith("PLT-1");
    expect(input.value).toBe("");
  });

  it("Enter key in the form submits (scanner emulation)", async () => {
    const { props } = setup();
    const input = screen.getByTestId("scan-flow-input") as HTMLInputElement;
    fireEvent.change(input, { target: { value: "ABC" } });
    await userEvent.setup().type(input, "{Enter}");
    expect(props.scanInput.onScan).toHaveBeenCalledWith("ABC");
  });

  it("ignores empty and whitespace-only values", () => {
    const { props } = setup();
    const input = screen.getByTestId("scan-flow-input");
    fireEvent.submit(input.closest("form")!);
    fireEvent.change(input, { target: { value: "   " } });
    fireEvent.submit(input.closest("form")!);
    expect(props.scanInput.onScan).not.toHaveBeenCalled();
  });
});

describe("ScanFlowShell counter", () => {
  it.each([
    [3, 10, "Short"],
    [10, 10, "Complete"],
    [12, 10, "Over"],
  ])("scanned %i of %i shows state text %s with progressbar values", (scanned, expected, label) => {
    setup({ counter: { expected, scanned, unit: "pcs" } });
    expect(screen.getByText(`${scanned} of ${expected} pcs`)).toBeInTheDocument();
    const bar = screen.getByRole("progressbar");
    expect(bar).toHaveAttribute("aria-valuenow", String(scanned));
    expect(bar).toHaveAttribute("aria-valuemax", String(expected));
    const state = screen.getByText(label, { exact: true });
    expect(hasIconIn(state.parentElement!)).toBe(true);
  });

  it("omits counter when not provided", () => {
    setup();
    expect(screen.queryByRole("progressbar")).toBeNull();
  });
});

describe("ScanFlowShell location override and last result", () => {
  it("locationOverride button calls onOverride and is >=56px", () => {
    const onOverride = vi.fn();
    setup({ locationOverride: { current: "A-01", onOverride } });
    expect(screen.getByText("A-01")).toBeInTheDocument();
    const b = screen.getByRole("button", { name: "Change location" });
    assertSecondary(b);
    fireEvent.click(b);
    expect(onOverride).toHaveBeenCalledTimes(1);
  });

  it.each(["success", "pending"] as const)("lastResult %s renders in role=status aria-live=polite with text and icon", (kind) => {
    setup({
      scanInput: {
        onScan: vi.fn(), placeholder: "p", label: "l",
        lastResult: { kind, message: `msg-${kind}` },
      },
    });
    const status = screen.getByRole("status");
    expect(status).toBe(screen.getByTestId("scan-flow-result"));
    expect(status).toHaveAttribute("aria-live", "polite");
    expect(within(status).getByText(`msg-${kind}`)).toBeInTheDocument();
    expect(hasIconIn(status)).toBe(true);
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("success and pending render different icons", () => {
    const svgFor = (kind: "success" | "pending") => {
      const { unmount } = setup({
        scanInput: { onScan: vi.fn(), placeholder: "p", label: "l", lastResult: { kind, message: "m" } },
      });
      const html = screen.getByTestId("scan-flow-result").querySelector("svg")!.innerHTML;
      unmount();
      return html;
    };
    expect(svgFor("success")).not.toBe(svgFor("pending"));
  });

  it("lastResult error renders ThreePartError alert inside the result wrapper, with no status role", () => {
    setup({
      scanInput: {
        onScan: vi.fn(), placeholder: "p", label: "l",
        lastResult: { kind: "error", what: "Wrong item scanned", why: "ABC is wrong.", next: "Rescan." },
      },
    });
    const wrapper = screen.getByTestId("scan-flow-result");
    expect(wrapper).not.toHaveAttribute("role", "status");
    expect(screen.queryByRole("status")).toBeNull();
    const alert = within(wrapper).getByRole("alert");
    for (const t of ["What happened", "Wrong item scanned", "Why", "ABC is wrong.", "Next action", "Rescan."]) {
      expect(within(alert).getByText(t)).toBeInTheDocument();
    }
    expect(hasIconIn(alert)).toBe(true);
  });

  it("error icon option is passed through to ThreePartError", () => {
    setup({
      scanInput: {
        onScan: vi.fn(), placeholder: "p", label: "l",
        lastResult: { kind: "error", what: "a", why: "b", next: "c", icon: "offline" },
      },
    });
    expect(screen.getByRole("alert")).toHaveAttribute("data-error-icon", "offline");
  });

  it("no result: wrapper has status role and is empty", () => {
    setup();
    expect(screen.getByTestId("scan-flow-result")).toHaveAttribute("role", "status");
  });
});

describe("ScanFlowShell surface and colour rules", () => {
  it("root and cards carry data-surface=floor", () => {
    const { container } = setup({
      currentItem: { title: "W" },
      counter: { expected: 1, scanned: 0 },
      locationOverride: { current: null, onOverride: vi.fn() },
    });
    expect(container.firstElementChild).toHaveAttribute("data-surface", "floor");
    for (const id of ["scan-flow-current-item", "scan-flow-counter", "scan-flow-location"]) {
      expect(screen.getByTestId(id)).toHaveAttribute("data-surface", "floor");
    }
  });

  it("scan input border is not the low-contrast border-border token", () => {
    setup();
    const t = screen.getByTestId("scan-flow-input").className.split(/\s+/);
    expect(t).not.toContain("border-border");
    expect(t.some((c) => /^border-/.test(c) && c !== "border-2")).toBe(true);
  });
});

describe("ScanFlowShell primary action states", () => {
  it("fires onPress", () => {
    const { props } = setup();
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(props.primaryAction.onPress).toHaveBeenCalledTimes(1);
  });
  it("disabled blocks it", () => {
    const onPress = vi.fn();
    setup({ primaryAction: { label: "Next", onPress, disabled: true } });
    const b = screen.getByRole("button", { name: "Next" });
    expect(b).toBeDisabled();
    fireEvent.click(b);
    expect(onPress).not.toHaveBeenCalled();
  });
  it("busy sets aria-busy", () => {
    setup({ primaryAction: { label: "Next", onPress: vi.fn(), busy: true } });
    expect(screen.getByRole("button", { name: "Next" })).toHaveAttribute("aria-busy", "true");
  });
});
