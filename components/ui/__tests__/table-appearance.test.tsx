// @vitest-environment jsdom
// BoardUI slice 4 — the shared table appearance and the pagination, against
// the floor rules in ui-ux-design-plan.md §3 and the token model in
// data-table-design-proposal-2026-12-03.md §3.
//
// There is no table *component* to test: §1 of that proposal says to evolve
// the existing TanStack-backed `components/tables/DataTable.tsx` rather than
// stand up a competing one, so the appearance is a stylesheet class
// (`bui-table`) applied to native markup. The row and type rules are
// therefore asserted against the stylesheet source — that is where the
// contract lives, and jsdom applies no stylesheet — while the component
// tests cover the pagination and the skeleton.
import React from "react";
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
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

describe("bui-table — the shared table appearance", () => {
  // data-table-design-proposal-2026-12-03.md §3's office model, to the pixel:
  // 48px rows, 44px header, 14px text. This is the only density.
  it("matches the proposal's office density — 48px rows, 44px header", () => {
    expect(tokenValue("--spacing-table-row")).toBe("48px");
    expect(tokenValue("--spacing-table-head")).toBe("44px");
    expect(tableCss).toMatch(/\.bui-table td,\s*\n\.bui-table tbody th \{[^}]*--spacing-table-row\b/s);
    expect(tableCss).toMatch(/\.bui-table thead th \{[^}]*--spacing-table-head\b/s);
  });

  it("cell and header text is 14px, the proposal's office size", () => {
    expect(tokenValue("--text-body-sm")).toBe("14px");
    expect(tableCss).toMatch(/\.bui-table td,\s*\n\.bui-table tbody th \{[^}]*--text-body-sm/s);
    expect(tableCss).toMatch(/\.bui-table thead th \{[^}]*--text-body-sm/s);
  });

  it("the header clears the 44px office minimum", () => {
    expect(parseInt(tokenValue("--spacing-table-head")!, 10)).toBeGreaterThanOrEqual(44);
  });

  // Product Owner decision, 2026-12-12: the floor gets stacked cards, not a
  // dense table, so there is no taller tier to select. §3's tallest row is
  // 56px "comfortable" and ui-ux-design-plan.md §11 wants stacked cards on
  // the floor. A 64px row was drafted and removed. This test is the guard
  // against it coming back as "just one more variant" — if a floor density
  // is ever wanted again, that is a design decision to record first, not a
  // token to add.
  it("has exactly one density — no taller floor tier anywhere", () => {
    // Comments stripped: the block explains *why* the tier is gone by name.
    expect(tableCss.replace(/\/\*[\s\S]*?\*\//g, "")).not.toMatch(
      /bui-table-md|bui-table-lg|bui-table-floor/,
    );
    const hits: string[] = [];
    const walk = (dir: string) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        if (["node_modules", ".next", ".git", ".claude"].includes(entry.name)) continue;
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(full);
        // Test files excluded: this file names the tier to assert its absence.
        else if (/\.tsx?$/.test(entry.name) && !entry.name.includes(".test.")) {
          if (/bui-table-(md|lg|floor)|--spacing-table-(row|head)-md/.test(fs.readFileSync(full, "utf8")))
            hits.push(full);
        }
      }
    };
    for (const dir of ["app", "components"]) walk(path.join(repoRoot, dir));
    expect(hits, "the floor reads a list as stacked cards, not as a taller row").toEqual([]);
    expect(globalsCss).not.toContain("--spacing-table-row-md");
    expect(globalsCss).not.toContain("--spacing-table-head-md");
  });

  it("headers are bold uppercase in the primary ink, per ui-ux-design-plan §11 and §13", () => {
    const header = /\.bui-table thead th \{(.*?)\n\}/s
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

  it("declares the slice-4 density tokens inside the @theme block", () => {
    for (const token of ["--spacing-table-row", "--spacing-table-head"]) {
      expect(themeBlock, `${token} is declared in @theme`).toContain(token);
    }
  });

  // Slice 3 already declares these two; slice 4 must not add a second pair
  // of names for the same values (data-table-design-proposal §2).
  it("reuses slice 3's control tokens rather than declaring its own", () => {
    expect(tokenValue("--spacing-office-control")).toBe("44px");
    expect(tokenValue("--spacing-floor-control")).toBe("56px");
    expect(themeBlock).not.toContain("--spacing-control-office");
    expect(themeBlock).not.toContain("--spacing-control-floor");
  });

  // §3's narrow-screen answer, and where the floor reads a list at all.
  it("declares the 72px stacked row, and DataTable's stacked card honours it", () => {
    expect(tokenValue("--spacing-stacked-row")).toBe("72px");
    const dataTable = fs.readFileSync(
      path.join(repoRoot, "components/tables/DataTable.tsx"),
      "utf8",
    );
    expect(dataTable).toMatch(/min-h-stacked-row/);
    // The stacked presentation must stay reachable: it is what replaces the
    // table under lg, so a table that only ever renders rows would strand
    // every narrow screen in horizontal scroll.
    expect(dataTable).toMatch(/lg:hidden/);
  });

  it("gives a row header the body treatment, not the column-header fill", () => {
    expect(tableCss).toMatch(/\.bui-table td,\s*\n\.bui-table tbody th \{/);
    expect(tableCss).toMatch(/\.bui-table thead th \{/);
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

  it("skeleton rows match the table's row height, so nothing jumps on load", () => {
    const { container } = render(<TableSkeleton columns={2} rows={1} />);
    expect(container.querySelector("[data-skeleton-row]")!.className).toMatch(/h-table-row\b/);
    expect(container.querySelector("[data-skeleton-header]")!.className).toMatch(/h-table-head\b/);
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
    expect(classes).toContain("size-office-control");
    expect(classes).toContain("text-body-md");
    expect(cell.className).not.toMatch(/size-8\b/);
  });

  it("floor page cells are at least 56px square", () => {
    setup({ surface: "floor" });
    expect(
      screen.getByRole("button", { name: "Go to page 3" }).className.split(/\s+/),
    ).toContain("size-floor-control");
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

  // The control is slice 3's Select, not a second one: the data-table
  // proposal §2 says not to duplicate inputs for tables. Its own tests own
  // the pixel heights; what matters here is that slice 4 hands it the
  // surface rather than sizing it by hand.
  it("keeps the rows-per-page control TablePagination had, at the office minimum", () => {
    render(
      <Pagination
        page={1}
        totalPages={4}
        onChange={vi.fn()}
        pageSize={10}
        onPageSizeChange={vi.fn()}
      />,
    );
    const trigger = screen.getByRole("button", { name: /Rows per page/ });
    expect(trigger.className).toContain("min-h-office-control");
  });

  it("hands the floor surface through to the rows-per-page control", () => {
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
    expect(
      screen.getByRole("button", { name: /Rows per page/ }).className,
    ).toContain("min-h-floor-control");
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
    expect(screen.getByRole("button", { name: /Rows per page/ })).toBeTruthy();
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
    "components/ui/pagination.tsx",
    "components/ui/TableSkeleton.tsx",
    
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
