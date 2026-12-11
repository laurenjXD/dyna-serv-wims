/*
 * BoardUI slice 4 (table + pagination), 2026-12-11. Owner: jaime.t.quidit.jr.
 *
 * Not a registry file. BoardUI documents a table skeleton as the loading
 * pattern but ships no skeleton component of its own in the free registry
 * (https://www.boardui.com/r/table.json, fetched 2026-12-11, lists only
 * components/base/table/table.tsx). This is the Dyna-Serv equivalent: it
 * reuses the existing `Skeleton` primitive and the slice-4 row-height tokens
 * so the placeholder has the same geometry as the loaded table and nothing
 * jumps when the data arrives.
 *
 * Loading states are skeletons, never spinners (ui-ux-design-plan.md §3).
 */

"use client";

import React from "react";
import { Skeleton } from "./Skeleton";
import type { TableSize } from "./table";

export interface TableSkeletonProps {
  /** Number of placeholder columns. Match the real table's column count. */
  columns: number;
  /** Number of placeholder rows. Match the page size where it is known. */
  rows?: number;
  /** Density, matching the table it stands in for. */
  size?: TableSize;
  /** Draw a placeholder header row above the body. */
  showHeader?: boolean;
  /**
   * What is loading, for the single announcement. Keep it short and plain —
   * `error-message-writing-guide.md` on loading copy.
   */
  label?: string;
  className?: string;
}

/** Varied widths so the placeholder reads as content, not as a bar chart. */
const CELL_WIDTHS = ["w-3/4", "w-1/2", "w-2/3", "w-5/6", "w-2/5"];

export function TableSkeleton({
  columns,
  rows = 5,
  size = "md",
  showHeader = true,
  label = "Loading…",
  className = "",
}: TableSkeletonProps) {
  const rowHeight = size === "sm" ? "h-table-row-sm" : "h-table-row-md";
  const headHeight = size === "sm" ? "h-table-head-sm" : "h-table-head-md";

  return (
    <div
      role="status"
      aria-busy="true"
      aria-live="polite"
      className={`w-full ${className}`}
    >
      {showHeader && (
        <div
          data-skeleton-header
          className={`flex items-center gap-4 border-y border-border bg-background px-4 ${headHeight}`}
        >
          {Array.from({ length: columns }).map((_, column) => (
            <Skeleton key={column} className="h-4 flex-1" />
          ))}
        </div>
      )}
      {Array.from({ length: rows }).map((_, row) => (
        <div
          key={row}
          data-skeleton-row
          className={`flex items-center gap-4 border-b border-border px-4 ${rowHeight}`}
        >
          {Array.from({ length: columns }).map((_, column) => (
            <Skeleton
              key={column}
              className={`h-4 flex-1 ${CELL_WIDTHS[(row + column) % CELL_WIDTHS.length]}`}
            />
          ))}
        </div>
      ))}
      <span className="sr-only">{label}</span>
    </div>
  );
}
