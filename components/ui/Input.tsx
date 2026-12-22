/**
 * Input — BoardUI adoption slice 7.
 *
 *   Source:   https://www.boardui.com/r/input.json
 *   Files:    components/base/input/input.tsx, .../label.tsx, .../hint-text.tsx
 *   Fetched:  2026-12-11 (plain curl; the BoardUI CLI was not run)
 *   Registry: https://www.boardui.com/r/registry.json carries no `version`
 *             field; the item declares `$schema`
 *             https://ui.shadcn.com/schema/registry-item.json. Free tier —
 *             the item has no `pro` flag, and nothing it needs sits behind
 *             `/api/pro/r`. Licence text still unrecorded (C4).
 *   Owner:    jaime.t.quidit.jr
 *
 * What was kept from the registry item: the field-shell layout — a bordered
 * group holding a leading slot, the editable element and a trailing slot, with
 * `ring-2 ring-inset` carrying the hover / focus / invalid state; the
 * label-above / hint-below composition; `leadingIcon` / `trailingIcon` taking a
 * Remix Icon *component reference*; and the `cx` merge so a caller's className
 * always wins.
 *
 * What was overridden, and why:
 *
 *  - Sizes. BoardUI ships medium 36px and small 32px, both under the office
 *    44px target in ui-ux-design-plan.md §8.3. The scale moves up to
 *    sm 44px · md 48px · lg 56px · floor 56px, and `surface="floor"` floors
 *    the field at the 56px floor tier whatever `sizeVariant` says, so a floor
 *    screen cannot be shrunk below the rule by a caller.
 *  - Text. BoardUI's field text is 14px and its hint text 12px. On a floor
 *    surface the field, label, helper and error text are all at least 16px
 *    (`text-body-md`); office keeps the 14px label/12px hint scale.
 *  - Colours. BoardUI's own tokens are replaced by this app's `@theme`
 *    tokens. No raw hex.
 *  - **React Aria was deliberately not adopted here.** BoardUI's `input` is a
 *    `react-aria-components` `TextField`: a controlled `onChange(value: string)`
 *    API with no native change event, no `clearable`, and no `error` string.
 *    Swapping to it would rewrite every one of this app's ~27 call sites and
 *    their form handling, which is slice 8's scope, not this slice's. The
 *    visual shell is BoardUI's; the component keeps its existing native-input
 *    contract (`value` / `onChange(event)` / `error` / `clearable` /
 *    `scannerAutofocus`) untouched. React Aria remains the accessibility
 *    primitive for dialogs per decision C3; nothing here contradicts that.
 *
 * Note for the slices that consume this (3 dropdown/select, 4 table/pagination,
 * 5 settings): `surface="floor"` here lands on 56px, the floor tier for a
 * control you type into. The same word on `Button` is 64px, because a button on
 * a floor screen is the screen's primary action (§8.3). Pairing the two on one
 * row therefore leaves an 8px delta — that is the rule, not a mistake. To line
 * a floor Button up with a floor Input, pass the Button `surface="floor"
 * size="lg"`, which is the 56px secondary tier.
 *
 * `inputStyles` is exported for composition, but the floor guards live in
 * `resolveSize` and in the component body, not in the style maps: spreading
 * `inputStyles.size.sm` into another component gets you 44px and 14px text
 * with none of the clamping. Call the component, or re-apply the guard.
 */
import React, { forwardRef, useEffect, useRef } from "react";
import { cx, sortCx } from "@/lib/ui/cx";
import { directionalIconClass } from "@/lib/ui/directional-icon";
import { X, AlertCircle } from "@/components/ui/icons";

export type InputSize = "sm" | "md" | "lg" | "floor";

/** A Remix Icon component reference (`RiSearchLine`, not `<RiSearchLine />`). */
export type InputIconComponent = React.ComponentType<{
  className?: string;
  "aria-hidden"?: boolean | "true" | "false";
}>;

export interface InputProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, "size"> {
  label?: string;
  helperText?: string;
  error?: string;
  /** Rendered element placed in the leading slot. */
  leftIcon?: React.ReactNode;
  /** Rendered element placed in the trailing slot. */
  rightIcon?: React.ReactNode;
  /** BoardUI-style icon component reference for the leading slot. */
  leadingIcon?: InputIconComponent;
  /** BoardUI-style icon component reference for the trailing slot. */
  trailingIcon?: InputIconComponent;
  clearable?: boolean;
  onClear?: () => void;
  scannerAutofocus?: boolean;
  sizeVariant?: InputSize;
  surface?: "office" | "floor";
}

const styles = sortCx({
  /** Field heights are the floor rules, not BoardUI's 36/32px. */
  size: {
    sm: "h-11 px-3.5 text-body-sm",
    md: "h-12 px-4 text-body-md",
    lg: "h-14 px-4 text-body-md",
    floor: "h-14 px-4 text-body-lg font-semibold",
  },

  icon: {
    sm: "size-4 shrink-0",
    md: "size-5 shrink-0",
    lg: "size-5 shrink-0",
    floor: "size-6 shrink-0",
  },

  /**
   * BoardUI's shell state lives on the ring; the colours are ours. The ring is
   * the full token rather than a 20–30% tint: §13 asks for a *visible* 2px
   * Vibrant Blue focus ring, and a faint one is what rugged handheld screens
   * in warehouse lighting lose first. On the floor the placeholder is usually
   * the instruction, so it keeps the full-strength text colour.
   */
  field: {
    office:
      "bg-surface border-border text-text-primary placeholder:text-text-secondary/60 focus:border-primary focus:ring-primary",
    floor:
      "bg-surface border-border text-text-primary placeholder:text-text-secondary focus:border-primary focus:ring-primary",
  },

  invalid: {
    office: "border-error focus:border-error focus:ring-error",
    floor: "border-error focus:border-error focus:ring-error",
  },
});

/**
 * A floor surface never renders a control under 56px or text under 16px, so
 * the office tiers are lifted to the floor tier there.
 */
function resolveSize(sizeVariant: InputSize, isFloor: boolean): InputSize {
  if (!isFloor) return sizeVariant;
  return sizeVariant === "sm" || sizeVariant === "md" ? "floor" : sizeVariant;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  {
    label,
    helperText,
    error,
    leftIcon,
    rightIcon,
    leadingIcon: Leading,
    trailingIcon: Trailing,
    clearable = false,
    onClear,
    scannerAutofocus = false,
    sizeVariant = "md",
    surface = "office",
    className,
    id,
    disabled,
    value,
    onChange,
    ...props
  },
  forwardedRef,
) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const generatedId = React.useId();
  const inputId = id || generatedId;
  const errorId = `${inputId}-error`;
  const helperId = `${inputId}-helper`;

  useEffect(() => {
    if (scannerAutofocus && inputRef.current) {
      inputRef.current.focus();
    }
  }, [scannerAutofocus]);

  const isFloor = surface === "floor";
  const effectiveSize = resolveSize(sizeVariant, isFloor);
  const hasValue = value !== undefined && value !== "" && value !== null;
  const iconClass = styles.icon[effectiveSize];

  /** Floor copy never drops below 16px; office keeps the 14/12px scale. */
  const labelClass = isFloor ? "text-body-md" : "text-body-xs";
  const captionClass = isFloor ? "text-body-md" : "text-body-xs";
  /**
   * Floor helper text and icons use the primary text colour: the
   * `text-secondary` token clears AA on white but not the AAA bar §13 sets
   * for time-critical floor content.
   */
  const captionColour = isFloor ? "text-text-primary" : "text-text-secondary";
  const adornmentColour = isFloor ? "text-text-primary" : "text-text-secondary";
  /** The clear control is a floor touch target in its own right. */
  const clearButtonClass = isFloor ? "h-14 w-14" : "h-11 w-11";

  const hasLeading = Boolean(leftIcon || Leading);
  const hasTrailing = Boolean(rightIcon || Trailing || clearable || error);

  return (
    <div className="w-full">
      {label && (
        <label
          htmlFor={inputId}
          className={cx(
            "block font-label font-bold uppercase tracking-wider mb-1.5 text-text-primary",
            labelClass,
          )}
        >
          {label}
        </label>
      )}

      <div className="relative flex items-center">
        {hasLeading && (
          <div className={cx("absolute left-3 flex items-center pointer-events-none", adornmentColour)}>
            {leftIcon}
            {Leading && <Leading className={cx(iconClass, directionalIconClass(Leading))} aria-hidden />}
          </div>
        )}

        <input
          id={inputId}
          ref={(node) => {
            inputRef.current = node;
            if (typeof forwardedRef === "function") {
              forwardedRef(node);
            } else if (forwardedRef) {
              forwardedRef.current = node;
            }
          }}
          value={value}
          onChange={onChange}
          disabled={disabled}
          aria-invalid={!!error}
          aria-describedby={error ? errorId : helperText ? helperId : undefined}
          className={cx(
            "w-full rounded-xl border font-body transition-all duration-150",
            "outline-hidden focus:ring-2 disabled:opacity-50 disabled:cursor-not-allowed",
            styles.size[effectiveSize],
            isFloor ? styles.field.floor : styles.field.office,
            error && (isFloor ? styles.invalid.floor : styles.invalid.office),
            hasLeading && (isFloor ? "pl-14" : "pl-11"),
            hasTrailing && (isFloor ? "pr-14" : "pr-11"),
            className,
          )}
          {...props}
        />

        <div className="absolute right-2 flex items-center">
          {clearable && hasValue && !disabled && (
            <button
              type="button"
              onClick={() => {
                if (onClear) onClear();
              }}
              className={cx(
                "inline-flex items-center justify-center rounded-full transition-colors",
                "text-text-secondary hover:text-text-primary hover:bg-background",
                // §12: the floor has no hover, so the press state has to carry
                // the feedback. §13: a focus ring on every interactive element.
                "active:scale-[0.92] active:bg-background active:text-text-primary",
                "outline-hidden focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-1",
                clearButtonClass,
              )}
              aria-label="Clear input"
            >
              <X className={iconClass} />
            </button>
          )}

          {error && !clearable && (
            <AlertCircle className={cx(iconClass, "text-error")} aria-hidden="true" />
          )}

          {!error && (rightIcon || Trailing) && (
            <div className={cx("flex items-center pointer-events-none px-2", adornmentColour)}>
              {rightIcon}
              {Trailing && (
                <Trailing className={cx(iconClass, directionalIconClass(Trailing))} aria-hidden />
              )}
            </div>
          )}
        </div>
      </div>

      {error ? (
        <p
          id={errorId}
          role="alert"
          className={cx(
            "mt-1 font-body font-semibold flex items-center gap-1 text-error",
            captionClass,
          )}
        >
          {error}
        </p>
      ) : helperText ? (
        <p id={helperId} className={cx("mt-1 font-body", captionColour, captionClass)}>
          {helperText}
        </p>
      ) : null}
    </div>
  );
});

Input.displayName = "Input";

/** Style maps, exported for the slices that compose on top of this input. */
export const inputStyles = styles;
