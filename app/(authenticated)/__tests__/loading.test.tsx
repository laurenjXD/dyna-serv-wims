// @vitest-environment jsdom

import { act, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import AuthenticatedLoading from "../loading";

describe("AuthenticatedLoading", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("renders an accessible workspace skeleton instead of a spinner", () => {
    const { container } = render(<AuthenticatedLoading />);
    const status = screen.getByRole("status");

    expect(status).toHaveAttribute("aria-busy", "true");
    expect(status).toHaveAttribute("aria-label", "Loading your workspace");
    expect(container.innerHTML).toContain("animate-pulse");
    expect(container.innerHTML).not.toContain("animate-spin");
  });

  it("offers recovery after a long wait", () => {
    vi.useFakeTimers();
    render(<AuthenticatedLoading />);

    act(() => {
      vi.advanceTimersByTime(10_000);
    });

    expect(screen.getByRole("alert")).toHaveTextContent("Workspace is taking longer to load");
    expect(screen.getByRole("button", { name: "Try again" })).toHaveClass("min-h-11");
  });
});
