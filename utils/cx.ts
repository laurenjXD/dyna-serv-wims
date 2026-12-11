/**
 * BoardUI registry item `cx` (registry:lib), copied for BoardUI adoption slice 7.
 *
 *   Source:   https://www.boardui.com/r/cx.json
 *   File:     utils/cx.ts
 *   Fetched:  2026-12-11 (plain curl; the BoardUI CLI was not run)
 *   Registry: https://www.boardui.com/r/registry.json carries no `version`
 *             field; each item declares `$schema`
 *             https://ui.shadcn.com/schema/registry-item.json. Free tier —
 *             the item has no `pro` flag. Licence text still unrecorded (C4).
 *   Owner:    jaime.t.quidit.jr
 *
 * Adapted from the registry copy in exactly one place, as decision C5 requires
 * us to record: the TEXT_STYLES list. BoardUI's list names its own typography
 * scale (`body-medium`, `title-1-semibold`, …). Ours is the `--text-*` scale in
 * app/globals.css's `@theme` block. The list has to match whatever `text-*`
 * utilities the theme actually defines, because tailwind-merge has no view of
 * the Tailwind theme and would otherwise read `text-body-md` as a text-colour
 * utility and silently drop it whenever a real colour (`text-text-primary`)
 * appears in the same className.
 */
import { extendTailwindMerge } from "tailwind-merge";

/**
 * Every `--text-*` token defined in app/globals.css's `@theme` block.
 *
 * If you add, rename or remove a `--text-*` token there, mirror the change
 * here or the utility will be dropped next to a colour class.
 */
const TEXT_STYLES = [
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
      "font-size": [{ text: TEXT_STYLES }],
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
