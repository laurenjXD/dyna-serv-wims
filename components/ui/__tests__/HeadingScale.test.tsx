// @vitest-environment jsdom
//
// RED-step test for BoardUI adoption slice 6 — headings and typography.
//
// `components/settings/SettingsLayoutPrimitives.tsx` already had a working
// page > section > group heading scale, built for the Settings area alone
// (see specs/00-steering/settings-page-audit-2026-12-11.md, finding X2).
// Slice 6 generalises it into `components/ui/PageHeadings.tsx` so the rest of
// the app gets the same three levels instead of a third competing scale, and
// re-points the Settings wrappers at it.
//
// These assertions pin the mapping from role to token. The sizes themselves
// are asserted in `app/__tests__/heading-scale.test.ts`, against the one
// `@theme` declaration — so the two can never drift apart silently, the way
// Typography.tsx's own comments had ("40px / 48px" over a token that had been
// retuned to 44px).
import React from "react";
import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { Heading, Label } from "../Typography";
import { GroupHeading, PageHeading, SectionHeading } from "../PageHeadings";

const RAMP_UTILITIES = [
  "text-display-title",
  "text-page-title",
  "text-section-title",
  "text-group-title",
  "text-subgroup-title",
  "text-eyebrow",
];

describe("slice 6 — shared heading primitives", () => {
  it("renders PageHeading as an h1 on the page-title step", () => {
    render(<PageHeading>Master Inventory</PageHeading>);
    const h1 = screen.getByRole("heading", { level: 1 });
    expect(h1).toHaveClass("text-page-title");
    expect(h1).toHaveClass("font-heading");
  });

  it("renders SectionHeading as an h2 on the section-title step", () => {
    render(<SectionHeading>Open receipts</SectionHeading>);
    const h2 = screen.getByRole("heading", { level: 2 });
    expect(h2).toHaveClass("text-section-title");
    expect(h2).toHaveClass("font-heading");
  });

  it("renders GroupHeading as an h3 on the group-title step", () => {
    render(<GroupHeading>Allocation</GroupHeading>);
    const h3 = screen.getByRole("heading", { level: 3 });
    expect(h3).toHaveClass("text-group-title");
  });

  it("keeps the heading level overridable without changing the visual step", () => {
    // A section can sit under another section in the outline without being
    // demoted visually, and vice versa. Level and step are separate choices.
    render(
      <SectionHeading as="h3" data-testid="demoted">
        Nested section
      </SectionHeading>
    );
    const heading = screen.getByTestId("demoted");
    expect(heading.tagName).toBe("H3");
    expect(heading).toHaveClass("text-section-title");
  });

  it("gives every supported eyebrow the 16px step, never text-xs", () => {
    render(<GroupHeading step="eyebrow">Shift overview</GroupHeading>);
    const heading = screen.getByRole("heading", { level: 3 });
    expect(heading).toHaveClass("text-eyebrow");
    expect(heading.className).not.toMatch(/\btext-(xs|sm)\b/);
  });
});

describe("slice 6 — Heading maps every size onto the ramp", () => {
  const sizes = ["xl", "lg", "md", "sm", "xs"] as const;

  it.each(sizes)("renders size %s with a ramp token and nothing off-scale", (size) => {
    const { container } = render(
      <Heading as="h2" size={size}>
        Heading {size}
      </Heading>
    );
    const el = container.querySelector("h2")!;
    const classes = el.className.split(/\s+/);
    expect(
      classes.some((c) => RAMP_UTILITIES.includes(c)),
      `size="${size}" resolved to "${el.className}", which names no slice-6 ramp token`
    ).toBe(true);
    // No Tailwind default type utility and no arbitrary value: those are how
    // the primitive's real size stopped matching its own comments.
    expect(el.className).not.toMatch(/\btext-(xs|sm|base|lg|xl|[2-9]xl)\b/);
    expect(el.className).not.toMatch(/text-\[/);
  });

  it("maps distinct sizes to distinct steps", () => {
    const rendered = sizes.map((size) => {
      const { container } = render(
        <Heading as="h2" size={size}>
          x
        </Heading>
      );
      return container
        .querySelector("h2")!
        .className.split(/\s+/)
        .find((c) => RAMP_UTILITIES.includes(c))!;
    });
    expect(new Set(rendered).size, `sizes collapsed onto: ${rendered.join(", ")}`).toBe(
      sizes.length
    );
  });

  it("orders the sizes largest to smallest", () => {
    const rendered = sizes.map((size) => {
      const { container } = render(
        <Heading as="h2" size={size}>
          x
        </Heading>
      );
      return container
        .querySelector("h2")!
        .className.split(/\s+/)
        .find((c) => RAMP_UTILITIES.includes(c))!;
    });
    const positions = rendered.map((u) => RAMP_UTILITIES.indexOf(u));
    expect(positions).toEqual([...positions].sort((a, b) => a - b));
  });
});

describe("slice 6 — Label stays on the scale", () => {
  it("uses no arbitrary font size at either size", () => {
    for (const size of ["sm", "md"] as const) {
      const { container } = render(<Label size={size}>Item barcode</Label>);
      const label = container.querySelector("label")!;
      expect(label.className, `Label size="${size}"`).not.toMatch(/text-\[/);
    }
  });
});
