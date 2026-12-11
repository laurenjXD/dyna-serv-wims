// BoardUI registry item `cx`.
//
// Source:   https://www.boardui.com/r/cx.json
// Fetched:  2026-12-11
// Registry: shadcn registry-item schema (https://ui.shadcn.com/schema/registry-item.json);
//           BoardUI publishes no registry version field, so the fetch date is
//           the pin (decision C5, revision-log.md 2026-12-11).
// Licence:  free tier only until the component licence text is recorded (C4).
//
// Deviations from the registry copy, deliberate and reviewed:
//  1. Path. The registry serves this as `utils/cx.ts`; this repo keeps shared
//     helpers under `lib/` (structure.md "Repo structure"), so it lives at
//     `lib/ui/cx.ts` and is imported as `@/lib/ui/cx`.
//  2. Text-style list. tailwind-merge has no view of our theme, so every
//     `text-*` utility defined in `app/globals.css`'s `@theme` block must be
//     listed as a font-size class or tailwind-merge treats it as a text colour
//     and drops it whenever it shares a className with a real colour. The
//     registry listed BoardUI's own typography names; this copy lists the
//     Dyna-Serv tokens instead, plus the two BoardUI type tokens the copied
//     leaf components (Counter, Kbd) still use.
//
// If a text token is added or renamed in `app/globals.css`, mirror it here.

import { extendTailwindMerge } from "tailwind-merge";

/** Dyna-Serv text tokens from `app/globals.css` `@theme`. */
const DYNA_SERV_TEXT_STYLES = [
  "headline-xl",
  "headline-lg",
  "headline-md",
  "headline-sm",
  "title-xl",
  "title-lg",
  "title-md",
  "title-sm",
  "heading-lg",
  "heading-md",
  "data-display",
  "body-lg",
  "body-md",
  "body-sm",
  "body-xs",
  "label",
  "mono-sm",
  "mono-md",
  "mono-lg",
  "mono-xl",
] as const;

/** BoardUI type tokens kept for the copied leaf components. */
const BOARD_UI_TEXT_STYLES = ["caption-1-semibold"] as const;

const TEXT_STYLE_SUFFIXES = [...DYNA_SERV_TEXT_STYLES, ...BOARD_UI_TEXT_STYLES];

const twMerge = extendTailwindMerge({
  extend: {
    classGroups: {
      "font-size": [{ text: TEXT_STYLE_SUFFIXES }],
    },
  },
});

/**
 * Merge Tailwind classes safely. Last-write-wins on conflicting utilities.
 */
export const cx = twMerge;

/**
 * Identity helper that gives the Tailwind IntelliSense extension a hook for
 * sorting classes inside style objects (the extension doesn't sort inside
 * plain object literals otherwise).
 */
export function sortCx<
  T extends Record<
    string,
    string | number | Record<string, string | number | Record<string, string | number>>
  >,
>(classes: T): T {
  return classes;
}
