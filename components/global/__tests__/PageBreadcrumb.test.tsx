// @vitest-environment jsdom
//
// Touch-target test for `components/global/PageBreadcrumb.tsx`.
//
// RED step: before the fix, the back link was `h-9` (36px). The enclosing
// `<ol>` carried `min-h-11` (44px) with `p-1`, so the *pill* measured 44px
// while the actual tappable link measured only 36px — under the office
// minimum, on every screen that renders a breadcrumb.
//
// Traceability:
// - specs/00-steering/ui-ux-design-plan.md:264 ("Office/desktop: 44×44px
//   minimum") and :316 ("44px minimum office touch targets; 56px default
//   floor targets; 64px floor primary actions").
// - specs/05-ui-shell-and-navigation/requirements.md §4 (the shell's
//   page-header contract: "title, optional context, optional
//   breadcrumb/back action, and optional feature-owned primary action").
//
// Sizing is asserted at 44px, not 56px, because the Product Owner's
// 2026-12-12 decision scopes breadcrumbs to office surfaces only. Whether
// the four routes declared `surface: "floor"` in `lib/shell/registry.ts`
// keep a trail at all is a separate open decision; this test deliberately
// does not pin that either way.
//
// Like the other shell tests here, this is a structural assertion on
// attributes rather than a real CSS engine test — jsdom does not apply
// Tailwind's generated stylesheet, so no computed height exists to read.
// The height is carried as `data-min-height-px` for the reason given in
// FloorPrimaryAction.test.tsx: so the assertion does not couple to an
// arbitrary Tailwind class-name spelling.

import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";

import { PageBreadcrumb } from "../PageBreadcrumb";

describe("PageBreadcrumb touch targets", () => {
  it("gives the back link at least the 44px office minimum", () => {
    render(<PageBreadcrumb backHref="/receiving" backLabel="Receiving Queue" />);

    const backLink = screen.getByRole("link", { name: "Receiving Queue" });

    expect(Number(backLink.getAttribute("data-min-height-px"))).toBeGreaterThanOrEqual(44);
  });

  it("keeps the back link at the office minimum when a current crumb is present", () => {
    render(
      <PageBreadcrumb
        backHref="/receiving"
        backLabel="Receiving Queue"
        currentLabel="WRR-2026-0001"
        monoCurrent
      />,
    );

    const backLink = screen.getByRole("link", { name: "Receiving Queue" });

    expect(Number(backLink.getAttribute("data-min-height-px"))).toBeGreaterThanOrEqual(44);
  });

  it("does not shrink the back link below the pill it sits in", () => {
    const { container } = render(
      <PageBreadcrumb backHref="/receiving" backLabel="Receiving Queue" currentLabel="Receive Items" />,
    );

    const backLink = screen.getByRole("link", { name: "Receiving Queue" });

    // The regression being pinned: a fixed `h-9` on the link while the
    // surrounding `<ol>` claimed `min-h-11`. The link must not carry a
    // height utility smaller than the minimum it advertises.
    expect(backLink.className).not.toMatch(/\bh-9\b/);
    expect(container.querySelector("ol")).not.toBeNull();
  });
});
