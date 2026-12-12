// RED-step test for BoardUI slice 3 (dropdown / select).
//
// Standing rules for every BoardUI slice (boardui-slice-plan.md, decision C5):
//   - no raw hex outside app/globals.css's @theme block;
//   - no glass: no `backdrop-blur`, and none of BoardUI's own `blur-[...]`
//     entering/exiting motion (ui-ux-design-plan.md §3);
//   - no `#000` left in a copied SVG;
//   - every copied file carries a header naming its source URL, the fetch
//     date and the registry version it came from.

import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const SLICE_DIR = path.resolve(__dirname, "..");

const SOURCE_FILES = readdirSync(SLICE_DIR)
  .filter((name) => name.endsWith(".ts") || name.endsWith(".tsx"))
  .map((name) => [name, readFileSync(path.join(SLICE_DIR, name), "utf8")] as const);

/** The files copied out of the BoardUI registry, which C5 requires to carry
 *  provenance. Listed rather than inferred, so a copy that silently arrives
 *  without a header still fails the "copies at least ..." check below. */
const COPIED_FILES = SOURCE_FILES.filter(([name]) =>
  ["Dropdown.tsx", "Select.tsx", "menu-styles.ts", "use-dismiss-on-outside-press.ts"].includes(
    name,
  ),
);

describe("BoardUI slice 3 copied sources", () => {
  it("copies at least the dropdown, the select and their shared leaves", () => {
    expect(COPIED_FILES.map(([name]) => name).sort()).toEqual([
      "Dropdown.tsx",
      "Select.tsx",
      "menu-styles.ts",
      "use-dismiss-on-outside-press.ts",
    ]);
  });

  it.each(SOURCE_FILES)("%s carries no raw hex colour", (_name, source) => {
    // Matches #abc / #aabbcc / #aabbccdd anywhere in the file.
    expect(source.match(/#[0-9a-fA-F]{3,8}\b/g) ?? []).toEqual([]);
  });

  it.each(SOURCE_FILES)("%s uses no glass or blur effect", (_name, source) => {
    expect(source).not.toMatch(/backdrop-blur/);
    expect(source).not.toMatch(/blur-\[/);
    expect(source).not.toMatch(/\bblur-(?:xs|sm|md|lg|xl|2xl|3xl|none)\b/);
  });

  it.each(COPIED_FILES)("%s names its BoardUI source, fetch date and registry version", (_name, source) => {
    const header = source.slice(0, 2500);
    expect(header).toMatch(/https:\/\/www\.boardui\.com\/r\//);
    expect(header).toMatch(/Fetched:\s*2026-12-11/);
    expect(header).toMatch(/Registry version:/);
  });

  it.each(SOURCE_FILES)("%s spins no loading spinner (skeletons only)", (_name, source) => {
    expect(source).not.toMatch(/animate-spin/);
  });
});
