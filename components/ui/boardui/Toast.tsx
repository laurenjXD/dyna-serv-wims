"use client";

/**
 * BoardUI — the app's one toast region.
 *
 * Source: https://www.boardui.com/r/toast.json (file
 *         `components/base/toast/toast.tsx`)
 * Fetched: 2026-12-12 with plain `curl`; the BoardUI CLI was not run.
 * Registry schema: the BoardUI registry publishes no version field — its items
 *         declare `$schema: https://ui.shadcn.com/schema/registry-item.json`
 *         under registry `boardui` (https://www.boardui.com/r/registry.json).
 *         The copy is pinned by the fetch date instead (decision C5).
 * Licence: free registry path only (amendment decision C4 — the component
 *         licence text is still not recorded).
 * Owner:  jaime.t.quidit.jr — BoardUI adoption slice 9.
 *
 * The store, the `toast()` / `.success` / `.error` / `.update` / `.dismiss`
 * shape, the single-owner Toaster and the pause-while-read behaviour are
 * BoardUI's. Deviations, all deliberate:
 *
 *   - **The copy gate.** `toast.success` refuses a vague statement
 *     ("Success", "Done", "OK", "Everything is complete").
 *     `error-message-writing-guide.md` is canonical for every user-facing
 *     message and says success copy reports a completed, confirmed outcome
 *     naming the action and record. A toast is the one surface where that is
 *     easiest to get wrong, because the caller writes the string inline at the
 *     moment of the action, so the rule is enforced where it is broken.
 *   - **A toast that carries an action never counts itself down.** The guide
 *     asks success feedback to be "visible long enough to understand"; a
 *     message offering Retry or Open that removes itself mid-reach is a
 *     message the user cannot act on.
 *   - `toast.clear()` is added for tests: the store is module state, so it
 *     outlives a render.
 *   - **No `Infinity` default.** The source's default duration is 5000ms and
 *     so is this one.
 *   - The region's `z-130` becomes `z-(--z-toast)`, the top rung of the slice 9
 *     stacking ladder (see `app/globals.css`, "BoardUI slice 9").
 *
 * Where it mounts, and on which surfaces, is a product decision — see
 * `specs/00-steering/boardui-slice-plan.md` row 9.
 */

import { useEffect, useId, useState, useSyncExternalStore } from "react";
import type { ReactNode } from "react";
import {
  Notification,
  NotificationViewport,
  type NotificationAction,
  type NotificationPosition,
  type NotificationStatus,
} from "@/components/ui/boardui/Notification";
import { cx } from "@/lib/ui/cx";

export type ToastId = string | number;

export interface ToastOptions {
  /** Reuse an id to replace a toast that is still showing. */
  id?: ToastId;
  description?: ReactNode;
  status?: NotificationStatus;
  /** Small buttons under the message. Pressing one also dismisses the toast. */
  actions?: NotificationAction[];
  /** Milliseconds before it dismisses itself; `Infinity` keeps it until closed.
   *  Default from the Toaster (5000). A toast with `actions` never counts down. */
  duration?: number;
  /** Show the close control. Default true. */
  dismissible?: boolean;
  /** Called once the toast has left the screen. */
  onDismiss?: () => void;
}

interface ToastRecord extends ToastOptions {
  id: ToastId;
  title: ReactNode;
  dismissed: boolean;
}

/* ------------------------------------------------------------------- copy */

/**
 * Statements that say nothing. `error-message-writing-guide.md`, "Success
 * states and statements": avoid vague statements such as "Success", "Done" or
 * "Everything is complete" when the user needs to know what changed.
 */
const VAGUE_SUCCESS = new Set([
  "success",
  "successful",
  "done",
  "ok",
  "okay",
  "complete",
  "completed",
  "saved",
  "everything is complete",
  "all done",
  "it worked",
]);

function assertSuccessCopy(title: ReactNode): void {
  if (typeof title !== "string") return;
  const normalised = title.trim().replace(/[.!]+$/, "").toLowerCase();
  if (!VAGUE_SUCCESS.has(normalised) && normalised.length > 0) return;

  const message =
    `Toast success copy "${title}" states no outcome. ` +
    "Name what completed and the record it completed for, as " +
    "specs/00-steering/error-message-writing-guide.md requires — " +
    'for example "Receiving confirmed for WRR-1042."';

  // Loud in development and in tests, where the copy is being written; in
  // production the toast still shows. Some of these strings come back from a
  // Server Action, and a guard rail that throws in a user's browser would turn
  // a wording problem into a blank screen.
  if (process.env.NODE_ENV === "production") {
    console.error(message);
    return;
  }
  throw new Error(message);
}

/* ------------------------------------------------------------------ store */

let toasts: ToastRecord[] = [];
let nextId = 1;
const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function show(title: ReactNode, options: ToastOptions = {}): ToastId {
  const id = options.id ?? nextId++;
  const record: ToastRecord = { ...options, id, title, dismissed: false };
  const existing = toasts.findIndex((item) => item.id === id);
  toasts =
    existing >= 0
      ? toasts.map((item, index) => (index === existing ? record : item))
      : [...toasts, record];
  emit();
  return id;
}

function remove(id: ToastId) {
  const record = toasts.find((item) => item.id === id);
  toasts = toasts.filter((item) => item.id !== id);
  emit();
  record?.onDismiss?.();
}

/** Show a toast. Returns its id, for `toast.update` and `toast.dismiss`. */
export function toast(title: ReactNode, options?: ToastOptions): ToastId {
  return show(title, options);
}

/**
 * A confirmed outcome. Raise it only once the owning operation has confirmed —
 * never optimistically, and never for queued, syncing or partial work
 * (`error-message-writing-guide.md`).
 */
toast.success = (title: ReactNode, options?: Omit<ToastOptions, "status">) => {
  assertSuccessCopy(title);
  return show(title, { ...options, status: "success" });
};

toast.error = (title: ReactNode, options?: Omit<ToastOptions, "status">) =>
  show(title, { ...options, status: "error" });

toast.info = (title: ReactNode, options?: Omit<ToastOptions, "status">) =>
  show(title, { ...options, status: "information" });

/** Change a toast that is showing. A new `duration` restarts its countdown. */
toast.update = (id: ToastId, options: ToastOptions & { title?: ReactNode }) => {
  const current = toasts.find((item) => item.id === id && !item.dismissed);
  if (!current) return;
  const { title = current.title, ...rest } = options;
  if ((rest.status ?? current.status) === "success") assertSuccessCopy(title);
  show(title, { ...current, ...rest, id });
};

/** Dismiss one toast, or every toast when called without an id. */
toast.dismiss = (id?: ToastId) => {
  toasts = toasts.map((item) =>
    id === undefined || item.id === id ? { ...item, dismissed: true } : item,
  );
  emit();
};

/** Drop every toast with no exit transition. For tests and for sign-out. */
toast.clear = () => {
  toasts = [];
  emit();
};

/* ---------------------------------------------------------------- toaster */

// Only the first mounted Toaster draws the stack; the rest stand by and take
// over if it unmounts.
let owners: string[] = [];
const ownerListeners = new Set<() => void>();

function subscribeOwners(listener: () => void) {
  ownerListeners.add(listener);
  return () => {
    ownerListeners.delete(listener);
  };
}

export interface ToasterProps {
  /** Edge the stack is anchored to. Default `bottom-end`. */
  position?: NotificationPosition;
  /** How many show at once; older ones leave as new ones arrive. Default 3. */
  limit?: number;
  /** Default countdown in milliseconds. Default 5000. */
  duration?: number;
  /** Accessible name of the region. */
  "aria-label"?: string;
  className?: string;
}

export function Toaster({
  position = "bottom-end",
  limit = 3,
  duration = 5000,
  "aria-label": ariaLabel = "Notifications",
  className,
}: ToasterProps) {
  const ownerId = useId();
  const items = useSyncExternalStore(
    subscribe,
    () => toasts,
    () => toasts,
  );
  const isOwner = useSyncExternalStore(
    subscribeOwners,
    () => owners[0] === ownerId,
    () => false,
  );
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    owners = [...owners, ownerId];
    ownerListeners.forEach((listener) => listener());
    return () => {
      owners = owners.filter((owner) => owner !== ownerId);
      ownerListeners.forEach((listener) => listener());
    };
  }, [ownerId]);

  // Past the limit, the oldest toasts play their exit and make room.
  useEffect(() => {
    if (!isOwner) return;
    const active = items.filter((item) => !item.dismissed);
    if (active.length > limit) {
      const overflow = new Set(
        active.slice(0, active.length - limit).map((item) => item.id),
      );
      toasts = toasts.map((item) =>
        overflow.has(item.id) ? { ...item, dismissed: true } : item,
      );
      emit();
    }
  }, [items, limit, isOwner]);

  // A toast removed from under the pointer or focus fires no leave or blur, so
  // an emptied stack resets both, or the next toast would start paused.
  const empty = items.length === 0;
  const [wasEmpty, setWasEmpty] = useState(empty);
  if (empty !== wasEmpty) {
    setWasEmpty(empty);
    if (empty) {
      setHovered(false);
      setFocused(false);
    }
  }

  if (!isOwner) return null;

  return (
    <NotificationViewport
      position={position}
      aria-label={ariaLabel}
      className={cx(className)}
      onPointerEnter={() => setHovered(true)}
      onPointerLeave={() => setHovered(false)}
      onFocus={() => setFocused(true)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
          setFocused(false);
        }
      }}
    >
      {items.map((item) => {
        // A toast offering the user something to press waits for them.
        const timeout = item.actions?.length ? Infinity : item.duration ?? duration;
        return (
          <Notification
            // A toast replaced under the same id remounts, so its countdown restarts.
            key={`${item.id}:${timeout}`}
            title={item.title}
            description={item.description}
            status={item.status}
            dismissible={item.dismissible ?? true}
            actions={item.actions?.map((action) => ({
              ...action,
              onClick: () => {
                action.onClick?.();
                toast.dismiss(item.id);
              },
            }))}
            autoDismissDuration={
              Number.isFinite(timeout) && timeout > 0 ? timeout : undefined
            }
            paused={hovered || focused}
            dismissed={item.dismissed}
            onDismiss={() => remove(item.id)}
          />
        );
      })}
    </NotificationViewport>
  );
}
