// RED-step test for BoardUI adoption slice 6 — headings and typography.
//
// `ui-ux-design-plan.md` §7 ends with: "Floor screens never use text below
// 16px. body-sm and 14px labels are office-only." The two sub-16px rows of
// that type scale (`body-sm` 14px, `label` 14px) are body and label roles —
// the scale has NO heading row below 16px, on any surface. So a `<hN>` that
// carries `text-xs`, `text-sm` or an arbitrary `text-[11px]` is off-scale
// wherever it renders, and on a floor screen it is a floor-rule violation.
//
// This scan found 48 such headings in 27 files before slice 6, including
// three on `FloorLanding` — a screen a warehouseman reads on a handheld.
//
// Scope, stated plainly: this guards HEADING elements. Floor screens still
// carry sub-16px BODY text — roughly 34 occurrences on `FloorLanding.tsx`
// and 6 on `QuickJumpScanner.tsx`, including the SLA label and the priority
// badges. Those are a real §7 floor-rule violation, but raising 12px body
// copy to 16px on a 375px handheld is a layout change (cards reflow), not a
// typography class swap, so it is deliberately not done here and is recorded
// as the follow-up to this slice. Do not read a pass here as "nothing on the
// floor renders below 16px".
//
// Node environment: reads source text; nothing is rendered.
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = path.resolve(__dirname, "..", "..");
const SCANNED = ["app", "components"];

/**
 * Generated-document surfaces, not application UI.
 *
 * `app/globals.css` forces 11pt on `@media print` and on
 * `[data-pdf-template-preview]`, because an official browser-generated PDF is
 * a fixed document contract — an A4 sheet, not a screen a floor user reads.
 * The on-screen previews of those same sheets are built to match them
 * pixel-for-pixel, so they are held to the document contract rather than the
 * screen ramp. Everything here renders a document body, never app chrome.
 */
const DOCUMENT_SURFACES = [
  "components/print/MasterDocumentHeader.tsx",
  "components/reports/PdfPreviewModal.tsx",
  "components/reports/CustomReportBuilderModal.tsx",
  "app/(authenticated)/billing-pricing/soa/[id]/SoaDetailClient.tsx",
  "app/(authenticated)/pick-lists/[pickListId]/print/page.tsx",
  "app/(authenticated)/pick-lists/[pickListId]/receipt/page.tsx",
  "app/(authenticated)/receiving/[wrrId]/print/page.tsx",
  "app/(authenticated)/receiving/[wrrId]/receipt/page.tsx",
  "app/(authenticated)/receiving/[wrrId]/pre-alert/page.tsx",
];

/**
 * Exact relative paths, never prefixes: a new `.../print/page.tsx` added
 * later must be exempted deliberately rather than inheriting an exemption
 * from a substring match.
 */
function isExempt(rel: string): boolean {
  return DOCUMENT_SURFACES.includes(rel);
}

/**
 * Font-size utilities that resolve below 16px: Tailwind's `text-xs` (12px)
 * and `text-sm` (14px), and any arbitrary value under 1rem. Responsive and
 * state prefixes count — `sm:text-sm` still renders at 14px somewhere.
 */
const SUB_16_UTILITY =
  /\b(?:[a-z-]+:)*text-(?:xs|sm)\b|\btext-\[(\d+(?:\.\d+)?)px\]|\btext-\[(\d+(?:\.\d+)?)rem\]/g;

function isSub16(match: RegExpMatchArray): boolean {
  if (match[1] !== undefined) return Number(match[1]) < 16;
  if (match[2] !== undefined) return Number(match[2]) < 1;
  return true; // text-xs / text-sm
}

function sourceFiles(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    if (entry === "node_modules" || entry === ".next" || entry === ".claude") continue;
    const full = path.join(dir, entry);
    if (statSync(full).isDirectory()) sourceFiles(full, out);
    else if (full.endsWith(".tsx")) out.push(full);
  }
  return out;
}

function posix(file: string): string {
  return path.relative(ROOT, file).replace(/\\/g, "/");
}

type Offender = { where: string; tag: string; utility: string };

function scan(): Offender[] {
  const offenders: Offender[] = [];
  for (const dir of SCANNED) {
    for (const file of sourceFiles(path.join(ROOT, dir))) {
      const rel = posix(file);
      if (isExempt(rel)) continue;
      const src = readFileSync(file, "utf8");
      // Opening heading tags, attributes possibly spanning several lines.
      for (const tag of src.matchAll(/<h([1-6])\b([^>]*?)>/gs)) {
        for (const util of tag[2].matchAll(SUB_16_UTILITY)) {
          if (!isSub16(util)) continue;
          const line = src.slice(0, tag.index).split("\n").length;
          offenders.push({ where: `${rel}:${line}`, tag: `h${tag[1]}`, utility: util[0] });
        }
      }
    }
  }
  return offenders;
}

describe("slice 6 — no heading renders below 16px", () => {
  it("finds no sub-16px font-size utility on any application heading", () => {
    const offenders = scan();
    const report = offenders.map((o) => `  ${o.where} <${o.tag}> ${o.utility}`).join("\n");
    expect(offenders, `headings below the 16px floor:\n${report}`).toEqual([]);
  });

  it("still scans a meaningful number of files", () => {
    // Guards the exemption list: if a future refactor moved most screens into
    // an exempt path, the assertion above would pass for the wrong reason.
    const scanned = SCANNED.flatMap((d) => sourceFiles(path.join(ROOT, d))).filter(
      (f) => !isExempt(posix(f))
    );
    expect(scanned.length).toBeGreaterThan(300);
  });
});
