// @vitest-environment jsdom
// Traceability: error-message-writing-guide.md (What happened / Why / Next action); ui-ux-design-plan.md §3, §13.
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { ThreePartError } from "@/components/floor/ThreePartError";
import { assertFloorRules, assertSecondary, hasIconIn } from "./floor-rules";

describe("ThreePartError", () => {
  it("is role=alert with labelled What happened / Why / Next action, each followed by its text", () => {
    render(<ThreePartError what="W text" why="Y text" next="N text" />);
    const alert = screen.getByRole("alert");
    for (const [label, text] of [
      ["What happened", "W text"],
      ["Why", "Y text"],
      ["Next action", "N text"],
    ]) {
      const l = screen.getByText(label);
      const t = screen.getByText(text);
      expect(l.compareDocumentPosition(t) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      expect(alert).toContainElement(t);
    }
  });

  it("shows an icon (never colour only) and obeys floor rules", () => {
    const { container } = render(<ThreePartError what="a" why="b" next="c" />);
    expect(hasIconIn(screen.getByRole("alert"))).toBe(true);
    assertFloorRules(container);
  });

  it("no recovery button by default", () => {
    render(<ThreePartError what="a" why="b" next="c" />);
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("recovery button fires callback and is >=56px", () => {
    const fn = vi.fn();
    const { container } = render(
      <ThreePartError what="a" why="b" next="c" action={{ label: "Retry", onPress: fn }} />,
    );
    const b = screen.getByRole("button", { name: "Retry" });
    assertSecondary(b);
    fireEvent.click(b);
    expect(fn).toHaveBeenCalledTimes(1);
    assertFloorRules(container);
  });

  it("icon prop renders a different svg per value; default is warning", () => {
    const html: Record<string, string> = {};
    for (const icon of ["warning", "wrong", "blocked", "offline"] as const) {
      const { unmount } = render(<ThreePartError what="a" why="b" next="c" icon={icon} />);
      html[icon] = screen.getByRole("alert").querySelector("svg")!.innerHTML;
      unmount();
    }
    expect(new Set(Object.values(html)).size).toBe(4);
    const { unmount } = render(<ThreePartError what="a" why="b" next="c" />);
    expect(screen.getByRole("alert").querySelector("svg")!.innerHTML).toBe(html.warning);
    unmount();
  });

  it("carries data-surface=floor", () => {
    render(<ThreePartError what="a" why="b" next="c" />);
    expect(screen.getByRole("alert")).toHaveAttribute("data-surface", "floor");
  });

  it("type contract: what, why and next are all required", () => {
    // @ts-expect-error next is required
    const props: React.ComponentProps<typeof ThreePartError> = { what: "a", why: "b" };
    expect(props).toBeDefined();
  });
});
