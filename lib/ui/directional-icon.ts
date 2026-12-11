/**
 * BoardUI registry item `directional-icon` (registry:lib), copied verbatim for
 * BoardUI adoption slice 7.
 *
 *   Source:   https://www.boardui.com/r/directional-icon.json
 *   File:     lib/ui/directional-icon.ts (registry serves it as
 *             `utils/directional-icon.ts`; moved to match structure.md's
 *             repo layout, which names /lib and not /utils)
 *   Fetched:  2026-12-11 (plain curl; the BoardUI CLI was not run)
 *   Registry: https://www.boardui.com/r/registry.json carries no `version`
 *             field; the item declares `$schema`
 *             https://ui.shadcn.com/schema/registry-item.json. Free tier —
 *             the item has no `pro` flag. Licence text still unrecorded (C4).
 *   Owner:    jaime.t.quidit.jr
 *
 * No adaptation: the item holds no colours, sizes or text styles, so none of
 * the floor-rule overrides in this slice apply to it.
 */
import {
  RiArrowLeftLine,
  RiArrowLeftSLine,
  RiArrowRightLine,
  RiArrowRightSLine,
  RiSidebarFoldLine,
  RiSidebarUnfoldLine,
} from "@remixicon/react";

/** Navigation glyphs mirror; logos, media controls and trend arrows do not. */
const directionalIcons: ReadonlySet<unknown> = new Set([
  RiArrowLeftLine,
  RiArrowLeftSLine,
  RiArrowRightLine,
  RiArrowRightSLine,
  RiSidebarFoldLine,
  RiSidebarUnfoldLine,
]);

export function directionalIconClass(icon: unknown): string | undefined {
  return directionalIcons.has(icon) ? "rtl:rotate-180" : undefined;
}
