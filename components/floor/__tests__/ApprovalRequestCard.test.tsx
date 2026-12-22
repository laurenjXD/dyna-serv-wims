// @vitest-environment jsdom
// Traceability: ui-ux-design-plan.md §3, §13; screen-state-icon-matrix.md; self-approval block (error-message-writing-guide.md).
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import {
  ApprovalRequestCard,
  type ApprovalRequestCardProps,
} from "@/components/floor/ApprovalRequestCard";
import { assertFloorRules, assertSecondary, hasIconIn } from "./floor-rules";

function setup(over: Partial<ApprovalRequestCardProps> = {}) {
  const props: ApprovalRequestCardProps = {
    kind: "alternate_pallet",
    requestedBy: "Ana",
    requestedAt: "2026-08-06T10:00:00Z",
    formattedRequestedAt: "6 Aug, 10:00",
    summary: "Use pallet P2 instead of P1",
    status: "pending",
    canDecide: true,
    isOwnRequest: false,
    onApprove: vi.fn(),
    onReject: vi.fn(),
    ...over,
  };
  return { props, ...render(<ApprovalRequestCard {...props} />) };
}

describe("ApprovalRequestCard decisions", () => {
  it("pending + canDecide + not own shows Approve and Reject that fire callbacks (>=56px)", () => {
    const { props, container } = setup();
    const a = screen.getByRole("button", { name: "Approve" });
    const r = screen.getByRole("button", { name: "Reject" });
    assertSecondary(a);
    assertSecondary(r);
    expect(a.className.split(/\s+/)).not.toContain("min-h-16");
    fireEvent.click(a);
    fireEvent.click(r);
    expect(props.onApprove).toHaveBeenCalledTimes(1);
    expect(props.onReject).toHaveBeenCalledTimes(1);
    assertFloorRules(container);
  });

  it.each([true, false])("own request (canDecide=%s) hides both buttons and shows self-approval text", (canDecide) => {
    setup({ isOwnRequest: true, canDecide });
    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.getByText("You can't approve your own request.")).toBeInTheDocument();
  });

  it("pending + !canDecide shows waiting text with icon and no buttons", () => {
    setup({ canDecide: false });
    expect(screen.queryByRole("button")).toBeNull();
    const t = screen.getByText("Waiting for a supervisor to decide.");
    expect(hasIconIn(t.parentElement!)).toBe(true);
  });

  it.each([
    ["approved", "Approved"],
    ["rejected", "Rejected"],
    ["expired", "Expired"],
  ] as const)("%s shows status text+icon and no buttons", (status, text) => {
    const { container } = setup({ status });
    expect(screen.queryByRole("button")).toBeNull();
    expect(hasIconIn(screen.getByText(text).parentElement!)).toBe(true);
    assertFloorRules(container);
  });

  it("pending shows 'Pending' text with icon", () => {
    setup();
    expect(hasIconIn(screen.getByText("Pending").parentElement!)).toBe(true);
  });
});

describe("ApprovalRequestCard amended states", () => {
  it("own request also shows next action", () => {
    setup({ isOwnRequest: true });
    expect(screen.getByTestId("approval-next")).toHaveTextContent("Ask another supervisor.");
  });

  it.each([
    ["approved", "Continue the pick."],
    ["rejected", "Pick another stop or ask a supervisor."],
    ["expired", "Request approval again."],
  ] as const)("%s shows next action '%s'", (status, text) => {
    setup({ status });
    expect(screen.getByTestId("approval-next")).toHaveTextContent(text);
  });

  it("busy disables both buttons with aria-busy and blocks callbacks", () => {
    const { props } = setup({ busy: true });
    for (const name of ["Approve", "Reject"]) {
      const b = screen.getByRole("button", { name });
      expect(b).toBeDisabled();
      fireEvent.click(b);
    }
    expect(props.onApprove).not.toHaveBeenCalled();
    expect(props.onReject).not.toHaveBeenCalled();
    expect(
      screen.getAllByRole("button").every((b) => b.hasAttribute("aria-busy") || b.closest("[aria-busy='true']")),
    ).toBe(true);
  });

  it("error renders a ThreePartError alert above the action buttons", () => {
    setup({ error: { what: "Request is no longer current", why: "Changed.", next: "Refresh." } });
    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent("Request is no longer current");
    const approve = screen.getByRole("button", { name: "Approve" });
    expect(alert.compareDocumentPosition(approve) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("no alert without error", () => {
    setup();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("pending icon is not a clock (shield with tick)", () => {
    setup();
    const svg = screen.getByTestId("approval-status").querySelector("svg")!;
    expect(svg.getAttribute("class")).not.toMatch(/lucide-clock/);
    expect(svg.getAttribute("class")).toMatch(/shield/);
  });

  it("errorIcon passes through to the nested ThreePartError (two values differ)", () => {
    const err = { what: "a", why: "b", next: "c" };
    const html = (errorIcon: "wrong" | "offline") => {
      const { unmount } = setup({ error: err, errorIcon });
      const alert = screen.getByRole("alert");
      const h = alert.querySelector("svg")!.innerHTML;
      expect(alert).toHaveAttribute("data-error-icon", errorIcon);
      unmount();
      return h;
    };
    expect(html("wrong")).not.toBe(html("offline"));
  });

  it("dt detail labels use text-text-primary", () => {
    setup({ details: [{ label: "Line", value: "L3" }] });
    expect(screen.getByText("Line").className.split(/\s+/)).toContain("text-text-primary");
  });

  it("card root carries data-surface=floor", () => {
    setup();
    expect(screen.getByTestId("approval-request-card")).toHaveAttribute("data-surface", "floor");
  });
});

describe("ApprovalRequestCard kinds", () => {
  it("each kind renders a distinct visible label", () => {
    const { unmount } = setup({ kind: "alternate_pallet" });
    const a = screen.getByRole("heading").textContent;
    unmount();
    setup({ kind: "discrepancy_disposition" });
    const d = screen.getByRole("heading").textContent;
    expect(a).toBeTruthy();
    expect(d).toBeTruthy();
    expect(a).not.toBe(d);
    expect(a).toMatch(/alternate pallet/i);
    expect(d).toMatch(/discrepancy/i);
  });

  it("shows summary, requester, and details", () => {
    setup({ details: [{ label: "Line", value: "L3" }] });
    expect(screen.getByText("Use pallet P2 instead of P1")).toBeInTheDocument();
    expect(screen.getByText(/Ana/)).toBeInTheDocument();
    expect(screen.getByText("6 Aug, 10:00")).toBeInTheDocument();
    expect(screen.getByText("L3")).toBeInTheDocument();
  });
});
