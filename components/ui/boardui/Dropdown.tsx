/**
 * BoardUI — composable popover menu (trigger, panel, groups, rows, dividers).
 *
 * Source: https://www.boardui.com/r/dropdown.json (file
 *         `components/base/dropdown/dropdown.tsx`)
 * Fetched: 2026-12-11 with plain `curl`; the BoardUI CLI was not run.
 * Registry version: the BoardUI registry publishes no version field — its
 *         items declare `$schema: https://ui.shadcn.com/schema/registry-item.json`
 *         under registry `boardui` (https://www.boardui.com/r/registry.json).
 *         The copy is pinned instead by the fetched file's SHA-256 prefix
 *         950f154aea41bac1.
 * Licence: free registry path only (amendment decision C4).
 * Owner:  jaime.t.quidit.jr — BoardUI adoption slice 3.
 *
 * Deviations from the fetched source (the full list, with reasons, is in
 * ./menu-styles.ts):
 *   - `cx` (tailwind-merge) → the plain `joinClasses` in ./menu-styles.ts,
 *     because `cx` belongs to BoardUI slice 7 and is not on `v1` yet.
 *   - `surface` prop added. It sets the trigger's and every row's minimum
 *     touch target: 44px office, 56px floor (ui-ux-design-plan.md §3).
 *     BoardUI's own rows are about 36px.
 *   - The panel's 2px entering/exiting blur is dropped (no glass).
 *   - BoardUI colour tokens → the slice-3 `menu-*` tokens in globals.css.
 */
"use client";

import {
  createContext,
  useContext,
  useRef,
  useState,
  type ComponentProps,
  type ReactNode,
  type RefObject,
} from "react";
import {
  Button as AriaButton,
  Dialog as AriaDialog,
  DialogTrigger as AriaDialogTrigger,
  Popover as AriaPopover,
} from "react-aria-components";
import {
  joinClasses,
  MENU_CONTROL_MIN_HEIGHT,
  MENU_DIVIDER_COMPACT,
  MENU_ITEM,
  MENU_ITEM_ACTIVE,
  MENU_ITEM_COMPACT,
  MENU_ITEM_FOCUS_VISIBLE,
  menuItemFeedback,
  menuLabel,
  menuTrigger,
  MENU_POPOVER_COMPACT,
  MENU_POPOVER_SURFACE,
  MENU_POPOVER_WIDTH,
  type MenuSurface,
} from "./menu-styles";
import { useDismissOnOutsidePress, useTriggerToggle } from "./use-dismiss-on-outside-press";

/**
 * Dropdown is the free-form action menu: grouped rows of actions, headers,
 * footers, whatever the panel needs. Select (./Select.tsx) is the other half
 * of this slice and picks a single value into a trigger.
 *
 * ```tsx
 * <Dropdown surface="floor">
 *   <DropdownTrigger>Line actions</DropdownTrigger>
 *   <DropdownPopover aria-label="Line actions">
 *     <DropdownGroup label="Lines">
 *       <DropdownItem onSelect={editQuantity}>Edit quantity</DropdownItem>
 *     </DropdownGroup>
 *   </DropdownPopover>
 * </Dropdown>
 * ```
 *
 * State can be uncontrolled (omit isOpen/onOpenChange) — control it when the
 * trigger needs to react to the open state (e.g. rotating a chevron).
 */

export type DropdownVariant = "comfortable" | "compact";

/** The panel's density, read by the rows, groups and dividers inside it. */
const DropdownVariantContext = createContext<DropdownVariant>("comfortable");

/** Office (44px) or floor (56px) minimum touch targets, read by every row. */
const DropdownSurfaceContext = createContext<MenuSurface>("office");

/* ------------------------------------------------------------------- shell */

interface DropdownContextValue {
  triggerRef: RefObject<HTMLButtonElement | null>;
  popoverRef: RefObject<HTMLElement | null>;
  surface: MenuSurface;
}

const DropdownContext = createContext<DropdownContextValue | null>(null);

export interface DropdownProps {
  isOpen?: boolean;
  onOpenChange?: (isOpen: boolean) => void;
  /** `office` (default, 44px targets) or `floor` (56px targets). */
  surface?: MenuSurface;
  /** Trigger (a DropdownTrigger) followed by a DropdownPopover. */
  children: ReactNode;
}

/**
 * The popover is `isNonModal`: react-aria's modal scroll lock puts
 * `overflow: hidden` on <html>, which collapses the page scroll position and
 * visibly yanks sticky layout whenever a menu opens. Non-modal skips the
 * lock, but react-aria hard-couples outside-press dismissal to modality — so
 * open state lives here (bridging any controlled props) and dismissal is
 * restored via useDismissOnOutsidePress.
 */
export function Dropdown({
  isOpen: controlledOpen,
  onOpenChange,
  surface = "office",
  children,
}: DropdownProps) {
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLElement>(null);
  const [uncontrolledOpen, setUncontrolledOpen] = useState(false);

  const isOpen = controlledOpen ?? uncontrolledOpen;
  const setOpen = (next: boolean) => {
    setUncontrolledOpen(next);
    onOpenChange?.(next);
  };

  useDismissOnOutsidePress(isOpen, () => setOpen(false), [triggerRef, popoverRef]);
  // Pressing the trigger while open closes the menu instead of reopening
  const allowOpenChange = useTriggerToggle(isOpen, triggerRef);

  return (
    <DropdownContext.Provider value={{ triggerRef, popoverRef, surface }}>
      <DropdownSurfaceContext.Provider value={surface}>
        <AriaDialogTrigger isOpen={isOpen} onOpenChange={(o) => allowOpenChange(o) && setOpen(o)}>
          {children}
        </AriaDialogTrigger>
      </DropdownSurfaceContext.Provider>
    </DropdownContext.Provider>
  );
}

/**
 * The element that opens the menu. It carries the surface's minimum touch
 * target and 16px text by default; `className` is appended, so a caller can
 * still restyle it (but cannot shrink it below the minimum without saying so
 * explicitly).
 */
export function DropdownTrigger({ className, ...props }: ComponentProps<typeof AriaButton>) {
  const context = useContext(DropdownContext);
  const surface = useContext(DropdownSurfaceContext);
  return (
    <AriaButton
      ref={context?.triggerRef}
      {...props}
      className={joinClasses(
        menuTrigger(surface),
        typeof className === "string" ? className : undefined,
      )}
    />
  );
}

/* ------------------------------------------------------------------- panel */

export interface DropdownPopoverProps
  extends Pick<ComponentProps<typeof AriaPopover>, "placement" | "offset" | "crossOffset"> {
  "aria-label": string;
  /** Extra classes on the panel — e.g. a width override (default w-[266px]). */
  className?: string;
  /** Classes on the inner dialog (the flex column), e.g. gap between groups. */
  dialogClassName?: string;
  /**
   * `comfortable` (default): the roomy panel at 10px padding.
   * `compact`: a tighter panel and horizontal row padding. Unlike BoardUI's
   * own compact density, rows keep their full touch height.
   */
  variant?: DropdownVariant;
  children: ReactNode;
}

export function DropdownPopover({
  "aria-label": ariaLabel,
  placement = "bottom start",
  offset = 4,
  crossOffset,
  className,
  dialogClassName,
  variant = "comfortable",
  children,
}: DropdownPopoverProps) {
  const context = useContext(DropdownContext);
  return (
    <AriaPopover
      ref={context?.popoverRef}
      isNonModal
      placement={placement}
      offset={offset}
      crossOffset={crossOffset}
      className={joinClasses(
        MENU_POPOVER_WIDTH,
        MENU_POPOVER_SURFACE,
        variant === "compact" && MENU_POPOVER_COMPACT,
        className,
      )}
    >
      {/* gap-1 keeps bare DropdownItems 4px apart, the same rhythm as the
          Select listbox; DropdownDivider's margins are sized to absorb it. */}
      <AriaDialog
        aria-label={ariaLabel}
        className={joinClasses("flex flex-col gap-1 outline-none", dialogClassName)}
      >
        <DropdownVariantContext.Provider value={variant}>{children}</DropdownVariantContext.Provider>
      </AriaDialog>
    </AriaPopover>
  );
}

/* ----------------------------------------------------------------- content */

export interface DropdownGroupProps {
  /** Heading above the rows. */
  label?: string;
  className?: string;
  children: ReactNode;
}

export function DropdownGroup({ label, className, children }: DropdownGroupProps) {
  const compact = useContext(DropdownVariantContext) === "compact";
  const surface = useContext(DropdownSurfaceContext);
  return (
    // pt-1 is spacing for the group LABEL — a label-less group must not
    // carry it, or its first row floats 4px lower than the panel padding
    // implies (visible as extra space above the first item's hover pill).
    <div
      className={joinClasses(
        "flex w-full flex-col",
        compact ? "gap-1" : "gap-1.5",
        label && "pt-1",
        className,
      )}
    >
      {label && (
        <span className={joinClasses("ps-2 uppercase tracking-wider", menuLabel(surface))}>
          {label}
        </span>
      )}
      <div className="flex w-full flex-col gap-1">{children}</div>
    </div>
  );
}

export interface DropdownItemProps {
  /** Highlights the row like the hover state (current selection). */
  selected?: boolean;
  onSelect?: () => void;
  className?: string;
  children: ReactNode;
}

/**
 * A menu row. Content is free-form — icon + label, avatar + name, label +
 * trailing badge — laid out in a gap-2 flex row. Its height never falls below
 * the surface minimum.
 */
export function DropdownItem({ selected, onSelect, className, children }: DropdownItemProps) {
  const compact = useContext(DropdownVariantContext) === "compact";
  const surface = useContext(DropdownSurfaceContext);
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onSelect}
      className={joinClasses(
        MENU_ITEM,
        MENU_ITEM_FOCUS_VISIBLE,
        MENU_CONTROL_MIN_HEIGHT[surface],
        compact && MENU_ITEM_COMPACT,
        menuItemFeedback(surface),
        selected && MENU_ITEM_ACTIVE,
        className,
      )}
    >
      {children}
    </button>
  );
}

/** Full-bleed 1px divider between groups (bleeds through the panel's p-2.5).
 *  my-1.5 + the dialog's gap-1 on both sides = the original 10px breathing room. */
export function DropdownDivider({ className }: { className?: string }) {
  const compact = useContext(DropdownVariantContext) === "compact";
  return (
    <div
      className={joinClasses(
        "-mx-2.5 my-1.5 h-px shrink-0 bg-border",
        compact && MENU_DIVIDER_COMPACT,
        className,
      )}
    />
  );
}
