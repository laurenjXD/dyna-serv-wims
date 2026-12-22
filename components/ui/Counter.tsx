// BoardUI registry item `counter`.
//
// Source:   https://www.boardui.com/r/counter.json
// Fetched:  2026-12-11
// Registry: shadcn registry-item schema (https://ui.shadcn.com/schema/registry-item.json);
//           BoardUI publishes no registry version field, so the fetch date is
//           the pin (decision C5, revision-log.md 2026-12-11).
// Licence:  free tier only until the component licence text is recorded (C4).
//
// Copied verbatim apart from two path adjustments, which the registry's own
// layout forces on us:
//  1. Served as `components/base/badges/counter.tsx`; this repo puts shared
//     primitives in `components/ui/` (structure.md "Repo structure").
//  2. `@/utils/cx` → `@/lib/ui/cx`, matching where this repo keeps that helper.
//
// Floor note (ui-ux-design-plan.md §3): the default pill is 12px type, below
// the 16px floor minimum. On a floor surface the caller must pass a larger
// text token through `className` — `cx` resolves the conflict in the caller's
// favour.

import type { HTMLAttributes, Ref } from "react";
import { cx, sortCx } from "@/lib/ui/cx";

/**
 * Figma source: Board UI → dashboard 1 sidebar counters (nodes 3731:2964,
 * 3731:2982).
 *
 * Small numeric counter pill (nav item counts, unread totals).
 *   - 12/16 semibold, tracking 0
 *   - px 4, py 1, radius/sm
 *   - primary → accent fill, white text (sits on the selected nav item)
 *   - neutral → neutral badge fill, secondary text
 */

export type CounterColor = "primary" | "neutral";

export interface CounterProps extends HTMLAttributes<HTMLSpanElement> {
  color?: CounterColor;
  ref?: Ref<HTMLSpanElement>;
}

const styles = sortCx({
  base: "inline-flex items-center justify-center rounded-sm px-1 py-px text-caption-1-semibold tracking-normal whitespace-nowrap",
  color: {
    primary: "bg-accent-400 text-white",
    neutral: "bg-badge-neutral-background text-text-secondary",
  },
});

export function Counter({ color = "neutral", className, ref, ...props }: CounterProps) {
  return (
    <span
      ref={ref}
      className={cx(styles.base, styles.color[color], className)}
      {...props}
    />
  );
}
