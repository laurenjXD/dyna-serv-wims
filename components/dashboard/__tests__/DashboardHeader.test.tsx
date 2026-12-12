// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { DashboardHeader } from "../DashboardHeader";

describe("DashboardHeader responsive layout", () => {
  it("allows the title and toolbar to wrap at constrained widths", () => {
    const { container } = render(
      <DashboardHeader
        dateHorizon="30D MTD"
        onDateHorizonChange={vi.fn()}
        onRefresh={vi.fn()}
        onGenerateReport={vi.fn()}
        canCustomize
        onEdit={vi.fn()}
      />,
    );

    const header = container.querySelector("header");
    expect(header).toBeTruthy();
    expect(header).toHaveClass("min-w-0");
    expect(screen.getByRole("heading", { name: "Operations Dashboard" })).not.toHaveClass(
      "whitespace-nowrap",
    );
    expect(header?.innerHTML).toContain("flex-wrap");
    expect(header?.innerHTML).not.toContain("lg:flex-nowrap");
  });
});
