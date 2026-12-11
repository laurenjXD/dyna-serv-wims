/*
 * Copied from the BoardUI free registry.
 *   Source: https://www.boardui.com/r/cx.json  (file: utils/cx.ts)
 *   Fetched: 2026-12-11 with plain `curl`; no BoardUI CLI was run.
 *   Registry item version: the registry JSON carries no version field, so the
 *     fetch date above is the provenance marker. Free tier; the component
 *     licence text is still unrecorded (open item C4 in the slice plan).
 * Owner: jaime.t.quidit.jr.
 *
 * Created by BoardUI slice 4 (table + pagination) because the `table` registry
 * item imports `@/utils/cx` and nothing on `v1` provided it yet. Slice 7
 * (buttons / inputs) owns this helper from here on.
 *
 * Deviation from the registry copy, marked inline below: the registry's
 * TEXT_FAMILIES list names BoardUI's own typography scale. Dyna-Serv's scale
 * lives in `app/globals.css`'s `@theme` block under different names, and
 * tailwind-merge has no view of our theme either — so our `text-*` size
 * utilities are appended to the same list. Without that, `cx("text-body-md",
 * "text-text-primary")` silently drops the size.
 */

import { extendTailwindMerge } from "tailwind-merge";

/**
 * Text-style classes from styles/typography.css.
 *
 * IMPORTANT: every text-* utility we define via @theme (e.g. `text-body-medium`,
 * `text-title-1-semibold`) must be listed here. Otherwise tailwind-merge — which
 * has no view of our Tailwind theme — treats them as text-color utilities and
 * silently drops them when they appear in the same className as a real color
 * (`text-foreground-full`, `text-text-primary`, etc).
 *
 * If you add or rename a text style in typography.css, mirror the change here.
 */
const TEXT_FAMILIES = [
  "large-title",
  "display-1",
  "display-2",
  "display-3",
  "display-4",
  "title-1",
  "title-2",
  "title-3",
  "headline",
  "body",
  "body-2",
  "caption-1",
  "caption-2",
] as const;

const TEXT_WEIGHTS = ["regular", "medium", "semibold", "bold"] as const;

const TEXT_STYLE_SUFFIXES = TEXT_FAMILIES.flatMap((family) =>
  TEXT_WEIGHTS.map((weight) => `${family}-${weight}`),
);

/**
 * Dyna-Serv addition (BoardUI slice 4). The font-size names declared in
 * `app/globals.css`'s `@theme` block. Keep in step with that block.
 */
const DYNASERV_TEXT_SIZES = [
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

const twMerge = extendTailwindMerge({
  extend: {
    classGroups: {
      "font-size": [{ text: [...TEXT_STYLE_SUFFIXES, ...DYNASERV_TEXT_SIZES] }],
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
