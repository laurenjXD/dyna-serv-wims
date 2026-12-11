/*
 * BoardUI slice 4 proving ground. This is the one feature-level table the
 * slice converts: the rest stay on `DataTable` / `TablePagination` until
 * slice 8. It was picked because it owns its own `<table>` markup and its own
 * paging state, so the swap is visible and contained.
 *
 * Only the presentation changed. The orders array, the page/page-size state
 * and the slice that turns them into a page of rows are untouched.
 */
"use client";

import { useState, useMemo } from "react";
import Link from "next/link";
import { ListChecks, FileText } from "@/components/ui/icons";
import {
  Table,
  TableBody,
  TableCell,
  TableColumn,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Pagination } from "@/components/ui/pagination";

type OrderStatus = "allocated" | "picked" | "dispatched";

export interface OrderRow {
  id: string;
  pickListNumber: string;
  date: string;
  itemsCount: number;
  status: OrderStatus;
}

const STATUS_CLASSES: Record<OrderStatus, string> = {
  allocated: "bg-status-pending/10 text-status-pending",
  picked: "bg-status-pending/10 text-status-pending",
  dispatched: "bg-status-available/10 text-status-available",
};

const STATUS_LABELS: Record<OrderStatus, string> = {
  allocated: "ALLOCATED",
  picked: "PICKED",
  dispatched: "DISPATCHED",
};

interface PortalOrdersTableProps {
  orders: OrderRow[];
}

export function PortalOrdersTable({ orders }: PortalOrdersTableProps) {
  const [pageIndex, setPageIndex] = useState(0);
  const [pageSize, setPageSize] = useState(10);

  const totalCount = orders.length;
  const pageCount = Math.ceil(totalCount / pageSize) || 1;
  const pagedOrders = useMemo(() => {
    return orders.slice(pageIndex * pageSize, (pageIndex + 1) * pageSize);
  }, [orders, pageIndex, pageSize]);

  if (orders.length === 0) {
    return (
      <div className="flex flex-col items-center gap-3 px-6 py-12 text-center">
        <ListChecks size={40} className="text-text-grey" aria-hidden="true" />
        <p className="font-body text-body-md text-text-grey">No orders found.</p>
        <p className="font-body text-body-sm text-text-grey">
          Orders appear here once pick lists have been committed for your account.
        </p>
      </div>
    );
  }

  const firstRow = pageIndex * pageSize + 1;
  const lastRow = Math.min((pageIndex + 1) * pageSize, totalCount);

  return (
    <>
      <Table aria-label="Orders">
        <TableHeader>
          <TableColumn isRowHeader>Pick List #</TableColumn>
          <TableColumn>Date</TableColumn>
          <TableColumn data-numeric>Items</TableColumn>
          <TableColumn>Status</TableColumn>
          {/* An action column carries no visible heading, but it still needs a
           * name. `textValue` is how a React Aria collection gets one when the
           * children are elements rather than plain text. */}
          <TableColumn textValue="Documents">
            <span className="sr-only">Documents</span>
          </TableColumn>
        </TableHeader>
        <TableBody items={pagedOrders}>
          {(order) => (
            <TableRow id={order.id}>
              {/* `textValue` on every cell whose children are elements: a
               * React Aria collection reads its text from plain-text children
               * and cannot derive a name otherwise. */}
              <TableCell textValue={order.pickListNumber}>
                <span className="font-mono text-mono-md text-on-surface">
                  {order.pickListNumber}
                </span>
              </TableCell>
              <TableCell>{order.date}</TableCell>
              <TableCell data-numeric textValue={String(order.itemsCount)}>
                <span className="font-mono text-mono-md text-on-surface">
                  {order.itemsCount}
                </span>
              </TableCell>
              <TableCell textValue={STATUS_LABELS[order.status]}>
                <span
                  className={`inline-flex items-center rounded-full px-2 py-0.5 font-label text-label uppercase tracking-wider ${STATUS_CLASSES[order.status]}`}
                >
                  {STATUS_LABELS[order.status]}
                </span>
              </TableCell>
              <TableCell textValue={order.status === "dispatched" ? "Documents" : "Not available yet"}>
                {order.status === "dispatched" ? (
                  <Link
                    href="/portal/documents"
                    className="inline-flex h-control-office items-center gap-2 rounded border border-outline-variant/30 px-4 font-label text-label text-on-surface hover:bg-surface-light-grey focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-primary motion-safe:transition-transform motion-safe:duration-100 motion-safe:active:scale-[0.97]"
                  >
                    <FileText size={16} aria-hidden="true" />
                    Documents
                  </Link>
                ) : (
                  // A bare dash is ambiguous here: it means "no documents yet,
                  // because this order has not been dispatched", not "unknown".
                  <span className="font-body text-body-md text-text-grey">
                    Not available yet
                  </span>
                )}
              </TableCell>
            </TableRow>
          )}
        </TableBody>
      </Table>
      <div className="border-t border-outline-variant/30 p-4">
        <Pagination
          page={pageIndex + 1}
          totalPages={pageCount}
          onChange={(nextPage) => setPageIndex(nextPage - 1)}
          rangeLabel={`Showing ${firstRow}–${lastRow} of ${totalCount} orders`}
          pageSize={pageSize}
          onPageSizeChange={(newPageSize) => {
            setPageSize(newPageSize);
            setPageIndex(0);
          }}
        />
      </div>
    </>
  );
}
