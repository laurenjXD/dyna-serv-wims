/*
 * Copied verbatim from the BoardUI free registry.
 *   Source: https://www.boardui.com/r/table.json  (file: components/base/table/table.tsx)
 *   Fetched: 2026-12-11 with plain `curl`; no BoardUI CLI was run.
 *   Registry item version: the registry JSON carries no version field, so the
 *     fetch date above is the provenance marker. Free tier; the component
 *     licence text is still unrecorded (open item C4 in the slice plan).
 *   Registry dependencies: `cx` (utils/cx.ts), `globals` (the .bui-table CSS,
 *     which this repo re-states in app/globals.css — see the deviations below).
 * Owner: jaime.t.quidit.jr. BoardUI slice 4 (table + pagination).
 *
 * Deviations from the registry copy — all in CSS, none in this file:
 *  1. The registry file's own doc comment claims "md (h-16 rows) and sm (h-12
 *     rows)". The registry `globals` CSS sets NO height on rows or cells at
 *     all: height falls out of px-3/py-2.5 padding plus a 14px line box, which
 *     measures ~40px, not 64px. Verified in a browser on 2026-12-11, not taken
 *     from the comment. app/globals.css therefore sets the row heights
 *     explicitly (md = 64px, the floor-safe size; sm = 48px, office-only).
 *  2. BoardUI's own colour and type tokens (text-body-medium,
 *     --color-separator-border, …) are replaced with Dyna-Serv tokens, and the
 *     `#000` mask stops become the `black` keyword — no raw hex outside the
 *     `@theme` block.
 *  3. Cell text is >= 16px at `md` (ui-ux-design-plan.md §3 floor minimum).
 *
 * This component is presentation only. Sorting, filtering, paging and fetching
 * stay with the callers' existing data logic (TanStack in DataTable.tsx).
 *
 * OPEN DECISION — ARIA grid semantics, raised by slice 4's design audit and
 * verified, not assumed, against react-aria-components 1.23.0:
 *
 *   <table role="grid">, <thead role="rowgroup">, <th role="columnheader">,
 *   <tr role="row">, <td role="rowheader"|"gridcell">, rows focusable.
 *
 * The elements are native; the ARIA roles override them for assistive
 * technology. `data-table-design-proposal-2026-12-03.md` §1 and §6 say native
 * table semantics are the default and grid semantics are for a tested
 * spreadsheet interaction model only — but that document is still "Proposed;
 * awaiting Product Owner review", while `boardui-adoption-amendment.md` is
 * Approved and its decision C3 names React Aria as the accessibility
 * primitive. The two cannot both hold for read-only ledgers. React Aria does
 * ship the keyboard model a grid implies (arrow keys, Home/End, row focus),
 * so this is not a bare role, but it is a product decision about how every
 * migrated table announces itself. It needs resolving before slice 8 applies
 * this primitive across ~78 table surfaces.
 */
"use client";

import { useEffect, useRef } from "react";
import type { Ref, RefObject } from "react";
import {
  Cell,
  Column,
  Row,
  Table as AriaTable,
  TableBody,
  TableHeader,
} from "react-aria-components";
import type { TableProps as AriaTableProps } from "react-aria-components";
import { cx } from "@/utils/cx";

/**
 * Table primitive — built on react-aria-components `Table` for semantic markup,
 * keyboard navigation, row selection and sortable columns.
 *
 * React Aria's `Column`, `Row`, `Cell`, `TableHeader` and `TableBody` are
 * *collection* components: React Aria introspects them at build time, so they
 * can't be wrapped in custom components without losing that behaviour. We
 * therefore re-export them as-is and apply BoardUI styling through scoped CSS
 * keyed on `.bui-table` (see styles/globals.css). Only the root `<Table>` is
 * wrapped — to add the scroll container and the size flag.
 *
 * Sizes: `md` (h-16 rows) and `sm` (h-12 rows), set once via `data-size`.
 *
 * Horizontal overflow: when the columns outgrow the container, the native
 * scrollbar is hidden in favour of an overlay one. Its track is transparent and
 * reserves no space; a thin thumb floats over the bottom edge, shows only while
 * the table scrolls sideways (and while the pointer rests on it, so it can be
 * grabbed and dragged). Whichever side still hides columns fades out, so the
 * overflow reads while the thumb is away.
 * Trackpad, shift + wheel, touch and keyboard scrolling are untouched.
 *
 * Pair with @tanstack/react-table when you need sorting / filtering /
 * pagination logic (see the advanced Data Table example).
 */

export type TableSize = "sm" | "md";

export interface TableProps extends Omit<AriaTableProps, "className"> {
  size?: TableSize;
  className?: string;
  /** Class for the scroll container that wraps the table. */
  containerClassName?: string;
  ref?: Ref<HTMLTableElement>;
}

/** Width, in px, of an edge fade once fully in. */
const EDGE_FADE_WIDTH = 32;
/** Scroll distance, in px, over which an edge fade ramps from 0 to full. */
const EDGE_FADE_DISTANCE = 24;
/** The thumb never shrinks below this, however wide the table. */
const MIN_THUMB_WIDTH = 32;
/** How long the thumb stays after the last scroll event. */
const SCROLL_IDLE_MS = 800;

/**
 * Drives the overlay scrollbar without React state: every scroll writes the
 * thumb geometry and the fade widths straight to the DOM, and the visibility
 * flags (`data-overflow`, `data-scrolling`, `data-dragging`) go on the root,
 * so a scrolling table never re-renders its rows.
 */
function useOverlayScrollbar(
  rootRef: RefObject<HTMLDivElement | null>,
  scrollerRef: RefObject<HTMLDivElement | null>,
  trackRef: RefObject<HTMLDivElement | null>,
  thumbRef: RefObject<HTMLDivElement | null>,
) {
  useEffect(() => {
    const root = rootRef.current;
    const scroller = scrollerRef.current;
    const track = trackRef.current;
    const thumb = thumbRef.current;
    if (!root || !scroller || !track || !thumb) return;

    let rtl = false;
    let lastScrollLeft = scroller.scrollLeft;
    let idleTimer: ReturnType<typeof setTimeout> | undefined;
    let drag: { pointerId: number; startX: number; startScroll: number } | null = null;

    const update = () => {
      const max = scroller.scrollWidth - scroller.clientWidth;
      if (max < 1) {
        delete root.dataset.overflow;
        return;
      }
      root.dataset.overflow = "";

      // Physical sides, so RTL (where scrollLeft runs from 0 down to -max)
      // needs no separate branch below.
      const hiddenLeft = Math.min(max, Math.max(0, rtl ? max + scroller.scrollLeft : scroller.scrollLeft));
      const hiddenRight = max - hiddenLeft;
      const fade = (hidden: number) => `${Math.min(1, hidden / EDGE_FADE_DISTANCE) * EDGE_FADE_WIDTH}px`;
      scroller.style.setProperty("--bui-table-fade-left", fade(hiddenLeft));
      scroller.style.setProperty("--bui-table-fade-right", fade(hiddenRight));

      const trackWidth = track.clientWidth;
      const thumbWidth = Math.min(
        trackWidth,
        Math.max(MIN_THUMB_WIDTH, (trackWidth * scroller.clientWidth) / scroller.scrollWidth),
      );
      thumb.style.width = `${thumbWidth}px`;
      thumb.style.transform = `translateX(${(hiddenLeft / max) * (trackWidth - thumbWidth)}px)`;
    };

    const measure = () => {
      rtl = getComputedStyle(scroller).direction === "rtl";
      update();
    };

    const onScroll = () => {
      // Only sideways movement reveals the thumb; a vertical scroll (when the
      // container is given a max height) leaves it hidden.
      if (scroller.scrollLeft === lastScrollLeft) return;
      lastScrollLeft = scroller.scrollLeft;
      update();
      root.dataset.scrolling = "";
      clearTimeout(idleTimer);
      idleTimer = setTimeout(() => delete root.dataset.scrolling, SCROLL_IDLE_MS);
    };

    const onPointerDown = (event: PointerEvent) => {
      if (event.button !== 0) return;
      event.preventDefault();
      thumb.setPointerCapture(event.pointerId);
      drag = { pointerId: event.pointerId, startX: event.clientX, startScroll: scroller.scrollLeft };
      root.dataset.dragging = "";
    };

    const onPointerMove = (event: PointerEvent) => {
      if (!drag || event.pointerId !== drag.pointerId) return;
      const max = scroller.scrollWidth - scroller.clientWidth;
      const range = track.clientWidth - thumb.offsetWidth;
      if (max < 1 || range <= 0) return;
      // Moving the thumb right always raises scrollLeft, in LTR and RTL alike.
      scroller.scrollLeft = drag.startScroll + ((event.clientX - drag.startX) * max) / range;
    };

    const endDrag = () => {
      drag = null;
      delete root.dataset.dragging;
    };

    measure();
    scroller.addEventListener("scroll", onScroll, { passive: true });
    thumb.addEventListener("pointerdown", onPointerDown);
    thumb.addEventListener("pointermove", onPointerMove);
    thumb.addEventListener("pointerup", endDrag);
    thumb.addEventListener("pointercancel", endDrag);
    thumb.addEventListener("lostpointercapture", endDrag);

    // The scroller resizes with its container; the table inside resizes with
    // its content (columns, density, rows). Either can start or end overflow.
    const observer = new ResizeObserver(measure);
    observer.observe(scroller);
    if (scroller.firstElementChild) observer.observe(scroller.firstElementChild);

    return () => {
      clearTimeout(idleTimer);
      observer.disconnect();
      scroller.removeEventListener("scroll", onScroll);
      thumb.removeEventListener("pointerdown", onPointerDown);
      thumb.removeEventListener("pointermove", onPointerMove);
      thumb.removeEventListener("pointerup", endDrag);
      thumb.removeEventListener("pointercancel", endDrag);
      thumb.removeEventListener("lostpointercapture", endDrag);
    };
  }, [rootRef, scrollerRef, trackRef, thumbRef]);
}

export function Table({ size = "md", className, containerClassName, ref, ...props }: TableProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const thumbRef = useRef<HTMLDivElement>(null);
  useOverlayScrollbar(rootRef, scrollerRef, trackRef, thumbRef);

  return (
    <div ref={rootRef} className="group/table-scroll relative isolate w-full">
      <div ref={scrollerRef} className={cx("bui-table-scroller w-full overflow-x-auto", containerClassName)}>
        <AriaTable
          ref={ref}
          {...props}
          className={cx("bui-table", size === "sm" && "bui-table-sm", className)}
        />
      </div>
      <div
        ref={trackRef}
        aria-hidden
        className={cx(
          "pointer-events-none absolute inset-x-1 -bottom-px z-10 hidden h-3 opacity-0 transition-opacity duration-500",
          "group-data-[overflow]/table-scroll:block",
          "has-[>div:hover]:opacity-100 has-[>div:hover]:duration-150",
          "group-data-[scrolling]/table-scroll:opacity-100 group-data-[scrolling]/table-scroll:duration-150",
          "group-data-[dragging]/table-scroll:opacity-100",
        )}
      >
        <div
          ref={thumbRef}
          className={cx(
            "group/thumb pointer-events-none absolute inset-y-0 left-0 flex touch-none items-center",
            "group-data-[scrolling]/table-scroll:pointer-events-auto group-data-[dragging]/table-scroll:pointer-events-auto hover:pointer-events-auto",
          )}
        >
          <div
            className={cx(
              "h-1 w-full rounded-full bg-background-quaternary-default transition-[height,background-color] duration-150",
              "group-hover/thumb:h-1.5 group-hover/thumb:bg-background-quaternary-hover",
              "group-data-[dragging]/table-scroll:h-1.5 group-data-[dragging]/table-scroll:bg-background-quaternary-hover",
            )}
          />
        </div>
      </div>
    </div>
  );
}

export {
  TableHeader,
  Column as TableColumn,
  TableBody,
  Row as TableRow,
  Cell as TableCell,
};
