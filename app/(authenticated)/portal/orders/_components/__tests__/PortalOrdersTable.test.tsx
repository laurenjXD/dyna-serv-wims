// @vitest-environment jsdom
// The BoardUI slice 4 proving ground: PortalOrdersTable moved from the native
// <table> + TablePagination pair to the BoardUI table and pagination. Only the
// presentation changed, so these tests are about what the user can still do.
import React from "react";
import { describe, expect, it } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { PortalOrdersTable, type OrderRow } from "../PortalOrdersTable";

const statuses = ["allocated", "picked", "dispatched"] as const;

const orders: OrderRow[] = Array.from({ length: 12 }, (_, i) => ({
  id: `order-${i + 1}`,
  pickListNumber: `PL-${String(i + 1).padStart(4, "0")}`,
  date: "12 Dec 2026",
  itemsCount: i + 1,
  status: statuses[i % 3],
}));

describe("PortalOrdersTable", () => {
  it("renders a page of orders with their column headers", () => {
    render(<PortalOrdersTable orders={orders} />);
    expect(screen.getByRole("columnheader", { name: "Pick List #" })).toBeTruthy();
    expect(screen.getByText("PL-0001")).toBeTruthy();
    // Default page size is 10, so the eleventh order is on the next page.
    expect(screen.queryByText("PL-0011")).toBeNull();
  });

  it("pages forward and back without touching the data", () => {
    render(<PortalOrdersTable orders={orders} />);
    fireEvent.click(screen.getByRole("button", { name: "Next page" }));
    expect(screen.getByText("PL-0011")).toBeTruthy();
    expect(screen.queryByText("PL-0001")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Previous page" }));
    expect(screen.getByText("PL-0001")).toBeTruthy();
  });

  it("changing rows per page returns to the first page", () => {
    render(<PortalOrdersTable orders={orders} />);
    fireEvent.click(screen.getByRole("button", { name: "Go to page 2" }));
    expect(screen.getByText("PL-0011")).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Rows per page"), { target: { value: "5" } });
    expect(screen.getByText("PL-0001")).toBeTruthy();
    expect(screen.queryByText("PL-0006")).toBeNull();
  });

  it("states the visible range", () => {
    render(<PortalOrdersTable orders={orders} />);
    expect(screen.getByText("Showing 1–10 of 12 orders")).toBeTruthy();
  });

  it("offers the documents link only once an order is dispatched", () => {
    render(<PortalOrdersTable orders={orders.slice(0, 3)} />);
    const dispatched = screen.getByRole("row", { name: /PL-0003/ });
    expect(within(dispatched).getByRole("link", { name: /Documents/ })).toBeTruthy();
    const allocated = screen.getByRole("row", { name: /PL-0001/ });
    expect(within(allocated).queryByRole("link")).toBeNull();
    // Not a bare dash: the cell says why there is nothing to open.
    expect(within(allocated).getByText("Not available yet")).toBeTruthy();
  });

  it("right-aligns the numeric column and its header together", () => {
    const { container } = render(<PortalOrdersTable orders={orders} />);
    expect(container.querySelector("th[data-numeric]")).toBeTruthy();
    expect(container.querySelector("td[data-numeric]")).toBeTruthy();
  });

  it("explains an empty list rather than showing an empty table", () => {
    render(<PortalOrdersTable orders={[]} />);
    expect(screen.getByText("No orders found.")).toBeTruthy();
    expect(screen.queryByRole("grid")).toBeNull();
    expect(screen.queryByRole("table")).toBeNull();
  });
});
