// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { DocumentsFilterBar } from "../DocumentsFilterBar";

vi.mock("next/navigation", () => ({
  usePathname: () => "/documents",
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
  useSearchParams: () => new URLSearchParams("tab=wrr"),
}));

describe("DocumentsFilterBar", () => {
  it("keeps search and date filters visible together in the shared filter card", () => {
    render(
      <DocumentsFilterBar
        organizations={[]}
        activeTab="wrr"
        showOrganizationFilter={false}
        showSearch
      />,
    );

    expect(screen.getByRole("combobox", { name: "Search documents, references, lots, or organizations" })).toBeInTheDocument();
    expect(screen.getByText("From")).toBeInTheDocument();
    expect(screen.getByText("To")).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Open document filters" })).not.toBeInTheDocument();
  });
});
