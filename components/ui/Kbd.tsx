// BoardUI registry item `kbd`.
//
// Source:   https://www.boardui.com/r/kbd.json
// Fetched:  2026-12-11
// Registry: shadcn registry-item schema (https://ui.shadcn.com/schema/registry-item.json);
//           BoardUI publishes no registry version field, so the fetch date is
//           the pin (decision C5, revision-log.md 2026-12-11).
// Licence:  free tier only until the component licence text is recorded (C4).
//
// Copied verbatim apart from two path adjustments and one font fix:
//  1. Served as `components/base/kbd/kbd.tsx`; this repo puts shared
//     primitives in `components/ui/` (structure.md "Repo structure").
//  2. `@/utils/cx` → `@/lib/ui/cx`.
//  3. `font-sans` → `font-label`. This theme defines only the four role
//     fonts (`--font-heading/body/label/mono`, decision D1), so `font-sans`
//     would resolve to Tailwind's stock system stack rather than Inter.
//
// Floor note (ui-ux-design-plan.md §3): a keyboard hint is office chrome. It
// must never be the only way to reach a destination, and it is not rendered on
// floor surfaces.

import type { HTMLAttributes, Ref } from "react";
import { cx } from "@/lib/ui/cx";

/**
 * Figma source: Board UI → dashboard 1 quick-search shortcut (node 3731:2955).
 *
 * Keyboard shortcut hint: 12/16 semibold on a fully-rounded neutral pill.
 *   - semantic neutral background and foreground for theme-safe contrast
 *   - px 4, py 2, radius full
 */

export interface KbdProps extends HTMLAttributes<HTMLElement> {
  ref?: Ref<HTMLElement>;
}

export function Kbd({ className, ref, ...props }: KbdProps) {
  return (
    <kbd
      ref={ref}
      className={cx(
        "inline-flex items-center justify-center rounded-full bg-kbd-background px-1 py-0.5 font-label text-caption-1-semibold tracking-normal whitespace-nowrap text-kbd-foreground",
        className,
      )}
      {...props}
    />
  );
}
