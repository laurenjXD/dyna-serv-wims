// The app's one page > section > group heading scale.
//
// BoardUI adoption slice 6 (specs/00-steering/boardui-slice-plan.md row 6).
//
// This generalises the scale `components/settings/SettingsLayoutPrimitives.tsx`
// built for the Settings area alone (settings-page-audit-2026-12-11.md,
// finding X2 — "a real page > section > group heading scale; only Security
// had an h1"). That scale was right; it was just scoped to one area. Rather
// than leave the rest of the app on a second hierarchy — or invent a third —
// the three levels live here and the Settings wrappers delegate to them.
//
// Two separate choices, deliberately kept apart:
//
//   `as`    the heading LEVEL in the document outline (h1...h6). Screen
//           readers navigate by this. A section nested under another section
//           may need `as="h3"` without changing how it looks.
//   `step`  the VISUAL step on the slice-6 ramp, declared in app/globals.css
//           `@theme`. Defaults to the level's natural step.
//
// Every step sits at or above 16px, including `eyebrow` — see
// ui-ux-design-plan.md §7, "Floor screens never use text below 16px".

import React from "react";

export type HeadingLevel = "h1" | "h2" | "h3" | "h4" | "h5" | "h6";

/**
 * The slice-6 ramp, largest first. The sizes themselves are not repeated
 * here: they live in exactly one place, the `@theme` block in
 * app/globals.css. Writing them in a comment here is how
 * `components/ui/Typography.tsx` ended up claiming "40px / 48px" over a
 * token that had been retuned to 44px.
 */
export type HeadingStep =
  | "display-title"
  | "page-title"
  | "section-title"
  | "group-title"
  | "subgroup-title"
  | "eyebrow";

const stepUtility: Record<HeadingStep, string> = {
  "display-title": "text-display-title",
  "page-title": "text-page-title",
  "section-title": "text-section-title",
  "group-title": "text-group-title",
  "subgroup-title": "text-subgroup-title",
  // Eyebrows are the one step with a case treatment: a short uppercase label
  // over a group. The tracking comes from the token.
  eyebrow: "text-eyebrow uppercase",
};

export interface RoleHeadingProps extends React.HTMLAttributes<HTMLHeadingElement> {
  as?: HeadingLevel;
  step?: HeadingStep;
  children: React.ReactNode;
}

function RoleHeading({
  defaultLevel,
  defaultStep,
  as,
  step,
  className = "",
  children,
  ...props
}: RoleHeadingProps & { defaultLevel: HeadingLevel; defaultStep: HeadingStep }) {
  const Component = as ?? defaultLevel;
  // Weight, line height and letter spacing all ride on the step token, so
  // nothing here needs a `font-*` or `leading-*` utility beside it.
  return (
    <Component
      className={`font-heading ${stepUtility[step ?? defaultStep]} text-heading ${className}`.trim()}
      {...props}
    >
      {children}
    </Component>
  );
}

/** The one title of a screen. One per route. */
export function PageHeading(props: RoleHeadingProps) {
  return <RoleHeading defaultLevel="h1" defaultStep="page-title" {...props} />;
}

/** A major grouping within a screen — usually one card or panel. */
export function SectionHeading(props: RoleHeadingProps) {
  return <RoleHeading defaultLevel="h2" defaultStep="section-title" {...props} />;
}

/** A labelled group of fields or rows inside a section. */
export function GroupHeading(props: RoleHeadingProps) {
  return <RoleHeading defaultLevel="h3" defaultStep="group-title" {...props} />;
}
