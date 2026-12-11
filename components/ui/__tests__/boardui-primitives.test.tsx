// @vitest-environment jsdom
/**
 * BoardUI adoption — slice 7 (buttons and inputs).
 *
 * These are the floor-rule guards for the two shared primitives every later
 * slice builds on. BoardUI ships 14px body text and 32–36px controls; this
 * file is what stops those measurements reaching a floor screen.
 *
 * Rules enforced (specs/00-steering/ui-ux-design-plan.md §8.3, §"Typography"):
 *   - office touch targets >= 44px
 *   - floor controls      >= 56px
 *   - floor primary CTA   >= 64px
 *   - no text below 16px on floor surfaces
 *   - no glassmorphism / backdrop blur anywhere
 *   - no raw hex outside app/globals.css's @theme block
 */
import React from "react";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { Button } from "../Button";
import { Input } from "../Input";

const repoRoot = join(__dirname, "..", "..", "..");

const SLICE_7_FILES = [
  "components/ui/Button.tsx",
  "components/ui/Input.tsx",
  "lib/ui/cx.ts",
  "lib/ui/directional-icon.ts",
];

/** Tailwind height utilities mapped to their pixel value (4px scale). */
const HEIGHT_PX: Record<string, number> = {
  "h-6": 24,
  "h-8": 32,
  "h-9": 36,
  "h-10": 40,
  "h-11": 44,
  "h-12": 48,
  "h-14": 56,
  "h-16": 64,
};

/** Our `--text-*` tokens mapped to their pixel value (app/globals.css @theme). */
const TEXT_PX: Record<string, number> = {
  "text-body-xs": 12,
  "text-body-sm": 14,
  "text-label": 14,
  "text-body-md": 16,
  "text-body-lg": 18,
  "text-headline-sm": 20,
};

function heightOf(el: HTMLElement): number {
  for (const cls of Array.from(el.classList)) {
    if (cls in HEIGHT_PX) return HEIGHT_PX[cls];
  }
  const minH = Array.from(el.classList).find((c) => /^min-h-\[(\d+)px\]$/.test(c));
  if (minH) return Number(/^min-h-\[(\d+)px\]$/.exec(minH)![1]);
  throw new Error(`no recognised height utility on: ${el.className}`);
}

function textSizeOf(el: HTMLElement): number {
  for (const cls of Array.from(el.classList)) {
    if (cls in TEXT_PX) return TEXT_PX[cls];
  }
  throw new Error(`no recognised text-size token on: ${el.className}`);
}

describe("slice 7 — source-level floor rules", () => {
  const sources = SLICE_7_FILES.map((rel) => ({
    rel,
    src: readFileSync(join(repoRoot, rel), "utf8"),
  }));

  it.each(SLICE_7_FILES)("%s carries a BoardUI provenance header (C5)", (rel) => {
    const { src } = sources.find((s) => s.rel === rel)!;
    const header = src.slice(0, 1600);
    expect(header).toMatch(/boardui\.com\/r\//i);
    expect(header).toMatch(/2026-12-11/);
    expect(header).toMatch(/registry/i);
  });

  it.each(SLICE_7_FILES)("%s uses no glassmorphism or blur", (rel) => {
    const { src } = sources.find((s) => s.rel === rel)!;
    expect(src).not.toMatch(/backdrop-blur/);
    expect(src).not.toMatch(/\bblur-\[/);
    expect(src).not.toMatch(/\bblur-(none|xs|sm|md|lg|xl|2xl|3xl)\b/);
  });

  it.each(SLICE_7_FILES)("%s contains no raw hex colours", (rel) => {
    const { src } = sources.find((s) => s.rel === rel)!;
    // Allow hex only inside the header comment's source URL fragment (none today).
    const matches = src.match(/#[0-9a-fA-F]{3,8}\b/g) ?? [];
    expect(matches).toEqual([]);
  });
});

describe("Button — floor sizing", () => {
  it("floor primary CTA is at least 64px high", () => {
    render(<Button variant="floor-primary">Confirm scan</Button>);
    const btn = screen.getByRole("button", { name: /confirm scan/i });
    expect(heightOf(btn)).toBeGreaterThanOrEqual(64);
    expect(btn).toHaveClass("min-h-[64px]");
  });

  it.each(["floor-primary", "floor-success", "floor-danger"] as const)(
    "%s renders floor text of at least 16px",
    (variant) => {
      render(<Button variant={variant}>Floor action</Button>);
      const btn = screen.getByRole("button", { name: /floor action/i });
      expect(textSizeOf(btn)).toBeGreaterThanOrEqual(16);
    },
  );

  it("the explicit floor size is at least 64px", () => {
    render(<Button size="floor">Pick</Button>);
    expect(heightOf(screen.getByRole("button", { name: /pick/i }))).toBeGreaterThanOrEqual(64);
  });

  it.each(["sm", "md", "lg"] as const)(
    "a floor variant cannot be shrunk below 64px by size=%s",
    (size) => {
      render(
        <Button variant="floor-primary" size={size}>
          Confirm
        </Button>,
      );
      const btn = screen.getByRole("button", { name: /confirm/i });
      expect(heightOf(btn)).toBeGreaterThanOrEqual(64);
      expect(textSizeOf(btn)).toBeGreaterThanOrEqual(16);
    },
  );

  it.each(["sm", "md", "lg"] as const)(
    "surface=floor holds a secondary action at 56px and 16px text at size=%s",
    (size) => {
      render(
        <Button variant="secondary" surface="floor" size={size}>
          Back
        </Button>,
      );
      const btn = screen.getByRole("button", { name: /back/i });
      expect(heightOf(btn)).toBeGreaterThanOrEqual(56);
      expect(textSizeOf(btn)).toBeGreaterThanOrEqual(16);
    },
  );

  it("uses the brand focus ring on floor variants, not a white one", () => {
    render(<Button variant="floor-primary">Go</Button>);
    const btn = screen.getByRole("button", { name: /go/i });
    expect(btn).toHaveClass("focus-visible:ring-primary");
    expect(btn).not.toHaveClass("focus-visible:ring-white");
  });

  it.each(["sm", "md", "lg"] as const)(
    "office size %s meets the 44px touch target",
    (size) => {
      render(<Button size={size}>Save</Button>);
      expect(heightOf(screen.getByRole("button", { name: /save/i }))).toBeGreaterThanOrEqual(44);
    },
  );

  it("does not mark link buttons with a height utility", () => {
    render(<Button variant="link">Read more</Button>);
    const btn = screen.getByRole("button", { name: /read more/i });
    expect(btn.className).toMatch(/h-auto/);
  });
});

describe("Button — API the existing callers rely on", () => {
  it.each([
    ["primary", "bg-primary"],
    ["secondary", "bg-surface"],
    ["outline", "border-border"],
    ["destructive", "bg-error"],
    ["ghost", "text-text-primary"],
    ["link", "text-primary"],
    ["floor-primary", "bg-primary"],
    ["floor-success", "bg-success"],
    ["floor-danger", "bg-error"],
  ] as const)("variant %s still resolves to %s", (variant, expected) => {
    render(<Button variant={variant}>Act</Button>);
    expect(screen.getByRole("button", { name: /act/i })).toHaveClass(expected);
  });

  it("passes data-testid straight through", () => {
    render(<Button data-testid="confirm-receipt">Confirm</Button>);
    expect(screen.getByTestId("confirm-receipt")).toBeInTheDocument();
  });

  it("keeps the caller's className last so overrides win", () => {
    render(<Button className="h-20">Tall</Button>);
    const btn = screen.getByRole("button", { name: /tall/i });
    expect(btn).toHaveClass("h-20");
    expect(btn).not.toHaveClass("h-12");
  });

  it("still supports fullWidth, leftIcon and rightIcon", () => {
    render(
      <Button
        fullWidth
        leftIcon={<span data-testid="left-icon">L</span>}
        rightIcon={<span data-testid="right-icon">R</span>}
      >
        Icons
      </Button>,
    );
    const btn = screen.getByRole("button", { name: /icons/i });
    expect(btn).toHaveClass("w-full");
    expect(screen.getByTestId("left-icon")).toBeInTheDocument();
    expect(screen.getByTestId("right-icon")).toBeInTheDocument();
  });

  it("renders a BoardUI icon-component reference and mirrors it in RTL when directional", async () => {
    const { RiArrowRightLine, RiAddLine } = await import("@remixicon/react");
    const { container } = render(
      <Button leadingIcon={RiAddLine} trailingIcon={RiArrowRightLine}>
        Continue
      </Button>,
    );
    const svgs = container.querySelectorAll("svg");
    expect(svgs).toHaveLength(2);
    // RiAddLine is not directional; RiArrowRightLine is.
    expect(svgs[0].getAttribute("class")).not.toMatch(/rtl:rotate-180/);
    expect(svgs[1].getAttribute("class")).toMatch(/rtl:rotate-180/);
  });
});

describe("Input — floor sizing", () => {
  it("a floor-surface field is at least 56px high", () => {
    render(<Input label="Location code" surface="floor" />);
    expect(heightOf(screen.getByLabelText(/location code/i))).toBeGreaterThanOrEqual(56);
  });

  it("a floor-surface field renders text of at least 16px", () => {
    render(<Input label="Quantity" surface="floor" />);
    expect(textSizeOf(screen.getByLabelText(/quantity/i))).toBeGreaterThanOrEqual(16);
  });

  it("a floor-surface label and helper text are at least 16px", () => {
    render(<Input label="Carton" surface="floor" helperText="Scan the carton" />);
    expect(textSizeOf(screen.getByText("Carton"))).toBeGreaterThanOrEqual(16);
    expect(textSizeOf(screen.getByText("Scan the carton"))).toBeGreaterThanOrEqual(16);
  });

  it("a floor-surface error message is at least 16px", () => {
    render(<Input label="Carton" surface="floor" error="Enter a carton code." />);
    expect(textSizeOf(screen.getByRole("alert"))).toBeGreaterThanOrEqual(16);
  });

  it("a floor-surface clear control has a press state and a focus ring", () => {
    render(
      <Input
        label="Carton"
        surface="floor"
        clearable
        value="CTN-1"
        onChange={() => {}}
        onClear={() => {}}
      />,
    );
    const clear = screen.getByLabelText(/clear input/i);
    expect(clear.className).toMatch(/active:/);
    expect(clear).toHaveClass("focus-visible:ring-primary");
  });

  it("a floor-surface field uses a full-strength focus ring", () => {
    render(<Input label="Code" surface="floor" />);
    const input = screen.getByLabelText(/code/i);
    expect(input).toHaveClass("focus:ring-primary");
    expect(input.className).not.toMatch(/focus:ring-primary\/\d/);
  });

  it("a floor-surface clear control meets the 56px touch target", () => {
    render(
      <Input
        label="Carton"
        surface="floor"
        clearable
        value="CTN-1"
        onChange={() => {}}
        onClear={() => {}}
      />,
    );
    expect(heightOf(screen.getByLabelText(/clear input/i))).toBeGreaterThanOrEqual(56);
  });

  it("a floor-surface field cannot be shrunk below 56px by sizeVariant", () => {
    render(<Input label="Code" surface="floor" sizeVariant="sm" />);
    expect(heightOf(screen.getByLabelText(/code/i))).toBeGreaterThanOrEqual(56);
  });

  it.each(["sm", "md", "lg"] as const)(
    "office size %s meets the 44px touch target",
    (sizeVariant) => {
      render(<Input label="Reference" sizeVariant={sizeVariant} />);
      expect(heightOf(screen.getByLabelText(/reference/i))).toBeGreaterThanOrEqual(44);
    },
  );
});

describe("Input — API the existing callers rely on", () => {
  it("passes data-testid straight through to the input element", () => {
    render(<Input label="Code" data-testid="carton-code" />);
    expect(screen.getByTestId("carton-code").tagName).toBe("INPUT");
  });

  it("keeps the caller's className last so overrides win", () => {
    render(<Input label="Code" className="h-20" />);
    const input = screen.getByLabelText(/code/i);
    expect(input).toHaveClass("h-20");
    expect(input).not.toHaveClass("h-12");
  });

  it("supports a BoardUI icon-component reference in the leading slot", async () => {
    const { RiSearchLine } = await import("@remixicon/react");
    const { container } = render(<Input label="Search" leadingIcon={RiSearchLine} />);
    expect(container.querySelector("svg")).toBeTruthy();
  });
});

describe("cx — our text tokens survive next to a colour class", () => {
  it("keeps the text size when a text colour is merged after it", async () => {
    const { cx } = await import("@/lib/ui/cx");
    const merged = cx("text-body-lg", "text-text-primary");
    expect(merged).toContain("text-body-lg");
    expect(merged).toContain("text-text-primary");
  });

  it("still lets a later text size win over an earlier one", async () => {
    const { cx } = await import("@/lib/ui/cx");
    expect(cx("text-body-sm", "text-body-lg")).toBe("text-body-lg");
  });

  it("merges conflicting heights last-write-wins", async () => {
    const { cx } = await import("@/lib/ui/cx");
    expect(cx("h-12", "h-16")).toBe("h-16");
  });
});
