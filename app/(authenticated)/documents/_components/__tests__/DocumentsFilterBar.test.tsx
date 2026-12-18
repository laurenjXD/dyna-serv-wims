// @vitest-environment jsdom
import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { DocumentsFilterBar } from "../DocumentsFilterBar";

const navigation = vi.hoisted(() => ({ replace: vi.fn(), push: vi.fn() }));

vi.mock("next/navigation", () => ({
  usePathname: () => "/documents",
  useRouter: () => navigation,
  useSearchParams: () => new URLSearchParams("tab=wrr"),
}));

describe("DocumentsFilterBar responsive filters", () => {
  beforeEach(() => {
    navigation.replace.mockClear();
    navigation.push.mockClear();
  });

  it("opens the mobile filter sheet from its compact icon control", () => {
    render(<DocumentsFilterBar organizations={[]} activeTab="wrr" showOrganizationFilter={false} />);

    fireEvent.click(screen.getAllByRole("button", { name: "Open document filters" })[1]);
    const dialog = screen.getByRole("dialog", { name: "Filter documents" });
    expect(within(dialog).getByLabelText("Filter from date")).toBeInTheDocument();
    expect(within(dialog).getByLabelText("Filter to date")).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "Done" })).toBeInTheDocument();
  });

  it("opens the desktop filters in a compact anchored popover", () => {
    render(<DocumentsFilterBar organizations={[]} activeTab="wrr" showOrganizationFilter={false} />);

    fireEvent.click(screen.getAllByRole("button", { name: "Open document filters" })[0]);
    const dialog = screen.getByRole("dialog", { name: "Filter documents" });
    expect(within(dialog).getByLabelText("Filter from date")).toBeInTheDocument();
    expect(within(dialog).getByLabelText("Filter to date")).toBeInTheDocument();
    expect(within(dialog).queryByRole("button", { name: "Done" })).not.toBeInTheDocument();
  });
});
