// @vitest-environment jsdom
// BoardUI slice 4 — table + pagination against the floor rules in
// ui-ux-design-plan.md §3 and the slice plan's standing rules.
//
// Row and control heights live in scoped CSS (`.bui-table` in app/globals.css),
// because React Aria's collection components can't be wrapped without losing
// collection behaviour. jsdom applies no stylesheet, so the height and type
// rules are asserted against the stylesheet source — that *is* where the
// contract lives — while the component tests cover markup and class tokens.
import React from "react";
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import {
  Table,
  TableBody,
  TableCell,
  TableColumn,
  TableHeader,
  TableRow,
} from "../table";
import { TableSkeleton } from "../TableSkeleton";
import { Pagination } from "../pagination";

const repoRoot = path.resolve(__dirname, "..", "..", "..");
const globalsCss = fs.readFileSync(path.join(repoRoot, "app", "globals.css"), "utf8");

/** The slice-4 stylesheet block, isolated from the rest of globals.css. */
const tableCss = (() => {
  const start = globalsCss.indexOf("/* BoardUI slice 4 — table + pagination");
  const end = globalsCss.indexOf("/* END BoardUI slice 4");
  expect(start, "slice 4 table CSS block is present in app/globals.css").toBeGreaterThan(-1);
  expect(end).toBeGreaterThan(start);
  return globalsCss.slice(start, end);
})();

const themeStart = globalsCss.indexOf("@theme {");
const themeBlock = globalsCss.slice(themeStart, globalsCss.indexOf("\n}\n", themeStart));

const tokenValue = (name: string): string | undefined =>
  new RegExp(`${name}:\\s*([^;]+);`).exec(globalsCss)?.[1]?.trim();

function SampleTable({ size }: { size?: "sm" | "md" }) {
  return (
    <Table aria-label="Items" size={size}>
      <TableHeader>
        <TableColumn isRowHeader>Item</TableColumn>
        <TableColumn>Quantity</TableColumn>
      </TableHeader>
      <TableBody>
        <TableRow>
          <TableCell>Pallet jack</TableCell>
          <TableCell>12</TableCell>
        </TableRow>
      </TableBody>
    </Table>
  );
}

describe("Table — size and markup", () => {
  it("renders a real <table> with the .bui-table hook and md by default", () => {
    const { container } = render(<SampleTable />);
    const table = container.querySelector("table")!;
    expect(table).toBeTruthy();
    expect(table.className.split(/\s+/)).toContain("bui-table");
    expect(table.className).not.toMatch(/bui-table-sm/);
  });

  it("opts into the office-only sm size with the bui-table-sm flag", () => {
    const { container } = render(<SampleTable size="sm" />);
    expect(container.querySelector("table")!.className.split(/\s+/)).toContain("bui-table-sm");
  });

  it("keeps column headers and rows reachable by role", () => {
    render(<SampleTable />);
    expect(screen.getByRole("columnheader", { name: "Item" })).toBeTruthy();
    expect(screen.getByRole("row", { name: /Pallet jack/ })).toBeTruthy();
  });

  // Pinned deliberately. React Aria puts ARIA *grid* roles on the native
  // elements, which is an open decision (see the note at the top of
  // components/ui/table.tsx), not an accident. If a future version of
  // react-aria-components changes this, or the Product Owner decides against
  // grid semantics, this test should fail and force the conversation.
  it("announces itself as a grid, which is the open decision slice 4 raised", () => {
    const { container } = render(<SampleTable />);
    expect(container.querySelector("table")).toHaveAttribute("role", "grid");
  });
});

describe("Table CSS contract — floor rules", () => {
  it("md rows are 64px and md header cells 56px", () => {
    expect(tokenValue("--spacing-table-row-md")).toBe("64px");
    expect(tokenValue("--spacing-table-head-md")).toBe("56px");
    expect(tableCss).toMatch(/\.bui-table td\s*\{[^}]*--spacing-table-row-md/s);
    expect(tableCss).toMatch(/\.bui-table th\s*\{[^}]*--spacing-table-head-md/s);
  });

  it("the office-only sm size is 48px rows / 44px header, never below the office minimum", () => {
    expect(tokenValue("--spacing-table-row-sm")).toBe("48px");
    expect(tokenValue("--spacing-table-head-sm")).toBe("44px");
    expect(parseInt(tokenValue("--spacing-table-row-sm")!, 10)).toBeGreaterThanOrEqual(44);
  });

  it("md cell text is at least 16px (floor minimum)", () => {
    expect(tokenValue("--text-body-md")).toBe("16px");
    expect(tableCss).toMatch(/\.bui-table td\s*\{[^}]*--text-body-md/s);
    expect(tableCss).toMatch(/\.bui-table th\s*\{[^}]*--text-body-md/s);
  });

  it("headers are bold uppercase in the primary ink, per ui-ux-design-plan §11 and §13", () => {
    const header = /\.bui-table th\s*\{(.*?)\n\}/s
      .exec(tableCss)![1]
      .replace(/\/\*[\s\S]*?\*\//g, "");
    expect(header).toMatch(/font-weight:\s*700/);
    expect(header).toMatch(/text-transform:\s*uppercase/);
    expect(header).toMatch(/--color-text-primary/);
    // A header must be free to wrap at 375px and under zoom.
    expect(header).not.toMatch(/white-space:\s*nowrap/);
  });

  it("keeps the overflow cue under prefers-reduced-motion", () => {
    const reduced = /@media \(prefers-reduced-motion: reduce\) \{(.*?)\n\}/s.exec(tableCss)![1];
    expect(reduced).toMatch(/transition:\s*none/);
    expect(reduced).not.toMatch(/mask-image/);
  });

  it("carries no raw hex, no glass and no blur", () => {
    const rules = tableCss.replace(/\/\*[\s\S]*?\*\//g, "");
    expect(rules).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    expect(rules).not.toMatch(/backdrop-blur|blur-\[/);
  });

  it("declares the slice-4 tokens inside the @theme block", () => {
    for (const token of [
      "--spacing-table-row-md",
      "--spacing-table-head-md",
      "--spacing-control-floor",
      "--spacing-control-office",
    ]) {
      expect(themeBlock, `${token} is declared in @theme`).toContain(token);
    }
  });

  it("control minimums match ui-ux-design-plan §3 — 56px floor, 44px office", () => {
    expect(tokenValue("--spacing-control-floor")).toBe("56px");
    expect(tokenValue("--spacing-control-office")).toBe("44px");
  });
});

describe("TableSkeleton — loading is a skeleton, never a spinner", () => {
  it("renders skeleton rows shaped like the real table and marks the region busy", () => {
    const { container } = render(<TableSkeleton columns={3} rows={4} />);
    const region = screen.getByRole("status");
    expect(region).toHaveAttribute("aria-busy", "true");
    expect(container.querySelectorAll("[data-skeleton-row]")).toHaveLength(4);
    expect(container.querySelectorAll("[data-skeleton-row]")[0].children).toHaveLength(3);
  });

  it("pulses rather than spins", () => {
    const { container } = render(<TableSkeleton columns={2} rows={2} />);
    expect(container.innerHTML).toMatch(/animate-pulse/);
    expect(container.innerHTML).not.toMatch(/animate-spin/);
  });

  it("skeleton rows keep the md row height so the table does not jump on load", () => {
    const { container } = render(<TableSkeleton columns={2} rows={1} />);
    const row = container.querySelector("[data-skeleton-row]")!;
    expect(row.className).toMatch(/h-table-row-md/);
  });

  it("the sm size uses the sm row height", () => {
    const { container } = render(<TableSkeleton columns={2} rows={1} size="sm" />);
    expect(container.querySelector("[data-skeleton-row]")!.className).toMatch(/h-table-row-sm/);
  });

  it("announces one concise loading message, not a technical one", () => {
    render(<TableSkeleton columns={2} rows={2} />);
    expect(screen.getByText("Loading…")).toBeTruthy();
  });
});

describe("Pagination — cells resized up from BoardUI's 32px", () => {
  const setup = (props: Partial<React.ComponentProps<typeof Pagination>> = {}) =>
    render(<Pagination page={2} totalPages={5} onChange={vi.fn()} {...props} />);

  it("office page cells are at least 44px square and 16px text", () => {
    setup();
    const cell = screen.getByRole("button", { name: "Go to page 3" });
    const classes = cell.className.split(/\s+/);
    expect(classes).toContain("size-control-office");
    expect(classes).toContain("text-body-md");
    expect(cell.className).not.toMatch(/size-8\b/);
  });

  it("floor page cells are at least 56px square", () => {
    setup({ surface: "floor" });
    expect(
      screen.getByRole("button", { name: "Go to page 3" }).className.split(/\s+/),
    ).toContain("size-control-floor");
  });

  it("marks the current page with aria-current", () => {
    setup();
    expect(screen.getByRole("button", { name: "Go to page 2" })).toHaveAttribute(
      "aria-current",
      "page",
    );
  });

  it("gives floor cells press feedback instead of hover", () => {
    setup({ surface: "floor" });
    const cell = screen.getByRole("button", { name: "Go to page 3" });
    expect(cell.className).toMatch(/motion-safe:active:scale-\[0\.97\]/);
    expect(cell.className).not.toMatch(/hover:/);
  });

  it("announces the range when it changes", () => {
    render(
      <Pagination page={2} totalPages={5} onChange={vi.fn()} rangeLabel="Showing 26–50 of 118 items" />,
    );
    expect(screen.getByText("Showing 26–50 of 118 items")).toHaveAttribute(
      "aria-live",
      "polite",
    );
  });

  it("previous is disabled on the first page and next on the last", () => {
    const { unmount } = render(<Pagination page={1} totalPages={3} onChange={vi.fn()} />);
    expect(screen.getByRole("button", { name: "Previous page" })).toBeDisabled();
    unmount();
    render(<Pagination page={3} totalPages={3} onChange={vi.fn()} />);
    expect(screen.getByRole("button", { name: "Next page" })).toBeDisabled();
  });

  it("reports the page change to the caller — paging logic stays with the caller", () => {
    const onChange = vi.fn();
    setup({ onChange });
    fireEvent.click(screen.getByRole("button", { name: "Go to page 4" }));
    expect(onChange).toHaveBeenCalledWith(4);
  });

  // The control is the shared `Select`, not a second one: the data-table
  // proposal §2 says not to duplicate inputs for tables. Its tallest tier,
  // `lg`, is 48px — clear of the 44px office minimum.
  it("keeps the rows-per-page control TablePagination had, at the office minimum", () => {
    const onPageSizeChange = vi.fn();
    render(
      <Pagination
        page={1}
        totalPages={4}
        onChange={vi.fn()}
        pageSize={10}
        onPageSizeChange={onPageSizeChange}
      />,
    );
    const select = screen.getByLabelText("Rows per page");
    expect(select.tagName).toBe("SELECT");
    expect(select.className.split(/\s+/)).toContain("h-12");
    expect(select.className.split(/\s+/)).toContain("text-body-md");
    fireEvent.change(select, { target: { value: "20" } });
    expect(onPageSizeChange).toHaveBeenCalledWith(20);
  });

  // `Select` has no floor tier yet (slice 3's to add); until it does, the
  // floor height is raised here rather than by forking the primitive.
  it("raises the rows-per-page control to the floor minimum on a floor surface", () => {
    render(
      <Pagination
        page={1}
        totalPages={4}
        onChange={vi.fn()}
        surface="floor"
        pageSize={10}
        onPageSizeChange={vi.fn()}
      />,
    );
    expect(screen.getByLabelText("Rows per page").className.split(/\s+/)).toContain(
      "h-control-floor",
    );
  });

  it("still offers rows-per-page when there is only one page of results", () => {
    render(
      <Pagination
        page={1}
        totalPages={1}
        onChange={vi.fn()}
        pageSize={50}
        onPageSizeChange={vi.fn()}
      />,
    );
    expect(screen.getByLabelText("Rows per page")).toBeTruthy();
  });

  it("renders nothing for a single page", () => {
    const { container } = render(<Pagination page={1} totalPages={1} onChange={vi.fn()} />);
    expect(container.firstChild).toBeNull();
  });

  it("names the region and the range for assistive technology", () => {
    render(
      <Pagination page={2} totalPages={5} onChange={vi.fn()} rangeLabel="Showing 26–50 of 118 items" />,
    );
    expect(screen.getByRole("navigation", { name: "Pagination" })).toBeTruthy();
    expect(screen.getByText("Showing 26–50 of 118 items")).toBeTruthy();
  });
});

describe("Source hygiene — slice 4 files", () => {
  const files = [
    "components/ui/table.tsx",
    "components/ui/pagination.tsx",
    "components/ui/TableSkeleton.tsx",
    "utils/cx.ts",
  ];

  it.each(files)("%s carries the registry provenance header", (file) => {
    const source = fs.readFileSync(path.join(repoRoot, file), "utf8");
    expect(source).toMatch(/BoardUI/);
    expect(source).toMatch(/2026-12-11/);
  });

  it.each(files)("%s has no raw hex, no glass and no spinner", (file) => {
    const source = fs.readFileSync(path.join(repoRoot, file), "utf8");
    const withoutComments = source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
    expect(withoutComments).not.toMatch(/#[0-9a-fA-F]{3}\b|#[0-9a-fA-F]{6}\b/);
    expect(withoutComments).not.toMatch(/backdrop-blur|blur-\[/);
    expect(withoutComments).not.toMatch(/animate-spin|LoadingSpinner/);
  });
});
