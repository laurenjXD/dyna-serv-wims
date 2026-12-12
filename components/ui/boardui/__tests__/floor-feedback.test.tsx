// @vitest-environment jsdom
//
// RED-step test for the design-system-auditor's findings on BoardUI slice 3.
//
// The first pass met the touch-target and text-size rules but missed four
// other rules in specs/00-steering/ui-ux-design-plan.md that the audit
// caught, and which the slice's other tests would all have passed:
//
//   §12  Floor surfaces have no hover behaviour — they need immediate press
//        feedback instead, because a tap either never paints the hover style
//        or leaves it stuck.
//   §12/§13  Reduced motion is respected per component (this repo has no
//        global prefers-reduced-motion rule; see
//        components/floor/FloorActionButton.tsx).
//   §7/§13  No text below 16px on a floor screen — labels included, not just
//        rows. The label role is Inter Bold (700), not 600.
//   §13  A 2px Vibrant Blue focus ring on every interactive element, and
//        keyboard focus stays distinguishable from the current selection.

import React from "react";
import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  Dropdown,
  DropdownGroup,
  DropdownItem,
  DropdownPopover,
  DropdownTrigger,
} from "../Dropdown";
import { Select, SelectItem } from "../Select";

function renderDropdown(surface: "office" | "floor") {
  render(
    <Dropdown surface={surface}>
      <DropdownTrigger>Line actions</DropdownTrigger>
      <DropdownPopover aria-label="Line actions">
        <DropdownGroup label="Lines">
          <DropdownItem>Edit quantity</DropdownItem>
        </DropdownGroup>
      </DropdownPopover>
    </Dropdown>,
  );
}

function renderSelect(surface: "office" | "floor") {
  render(
    <Select surface={surface} label="Item status" placeholder="Select a status">
      <SelectItem id="available" textValue="Available">
        Available
      </SelectItem>
      <SelectItem id="held" textValue="Held">
        Held
      </SelectItem>
    </Select>,
  );
}

describe("floor press feedback (ui-ux-design-plan.md §12)", () => {
  it("gives the floor dropdown trigger a press state and no hover state", () => {
    renderDropdown("floor");
    const trigger = screen.getByRole("button", { name: "Line actions" });
    expect(trigger.className).toMatch(/\bactive:/);
    expect(trigger.className).not.toMatch(/\bhover:/);
  });

  it("keeps hover on the office dropdown trigger, and still gives it a press state", () => {
    renderDropdown("office");
    const trigger = screen.getByRole("button", { name: "Line actions" });
    expect(trigger.className).toMatch(/\bhover:/);
    expect(trigger.className).toMatch(/\bactive:/);
  });

  it("gives floor dropdown rows a press state and no hover state", async () => {
    const user = userEvent.setup();
    renderDropdown("floor");
    await user.click(screen.getByRole("button", { name: "Line actions" }));
    await screen.findByRole("dialog");

    const row = screen.getByRole("button", { name: "Edit quantity" });
    expect(row.className).toMatch(/\bactive:/);
    expect(row.className).not.toMatch(/\bhover:/);
  });

  it("gives the floor select trigger a press state and no hover state", () => {
    renderSelect("floor");
    const trigger = screen.getByRole("button", { name: /item status/i });
    expect(trigger.className).toMatch(/\bactive:/);
    expect(trigger.className).not.toMatch(/\bhover:/);
  });

  it("gives floor select rows a press state and no hover state", async () => {
    const user = userEvent.setup();
    renderSelect("floor");
    await user.click(screen.getByRole("button", { name: /item status/i }));

    for (const option of await screen.findAllByRole("option")) {
      expect(option.className).toMatch(/\bactive:/);
      expect(option.className).not.toMatch(/\bhover:/);
    }
  });
});

describe("reduced motion (ui-ux-design-plan.md §12/§13)", () => {
  it("stands the dropdown trigger's transition down under reduced motion", () => {
    renderDropdown("floor");
    expect(screen.getByRole("button", { name: "Line actions" }).className).toMatch(
      /motion-reduce:/,
    );
  });

  it("stands the select trigger's transition down under reduced motion", () => {
    renderSelect("office");
    expect(screen.getByRole("button", { name: /item status/i }).className).toMatch(
      /motion-reduce:/,
    );
  });

  it("stands the open panel's entrance down under reduced motion", async () => {
    const user = userEvent.setup();
    renderDropdown("office");
    await user.click(screen.getByRole("button", { name: "Line actions" }));
    const panel = (await screen.findByRole("dialog")).parentElement;
    expect(panel?.className).toMatch(/motion-reduce:/);
  });
});

describe("label type on a floor screen (ui-ux-design-plan.md §7/§13)", () => {
  it("sets the dropdown group label to 16px bold on the floor", async () => {
    const user = userEvent.setup();
    renderDropdown("floor");
    await user.click(screen.getByRole("button", { name: "Line actions" }));
    await screen.findByRole("dialog");

    const label = screen.getByText("Lines");
    expect(label.className).toContain("text-body-md");
    expect(label.className).not.toContain("text-body-sm");
    expect(label.className).toContain("font-bold");
  });

  it("keeps the office group label at the 14px label role, still bold", async () => {
    const user = userEvent.setup();
    renderDropdown("office");
    await user.click(screen.getByRole("button", { name: "Line actions" }));
    await screen.findByRole("dialog");

    const label = screen.getByText("Lines");
    expect(label.className).toContain("text-body-sm");
    expect(label.className).toContain("font-bold");
  });

  it("sets the select's visible field label to 16px bold on the floor", () => {
    renderSelect("floor");
    const label = screen.getByText("Item status");
    expect(label.className).toContain("text-body-md");
    expect(label.className).toContain("font-bold");
  });

  it("gives the floor group label the primary text colour, not the muted one", async () => {
    const user = userEvent.setup();
    renderDropdown("floor");
    await user.click(screen.getByRole("button", { name: "Line actions" }));
    await screen.findByRole("dialog");

    const label = screen.getByText("Lines");
    expect(label.className).toContain("text-text-primary");
    expect(label.className).not.toContain("text-text-secondary");
  });
});

describe("focus ring and selection stay distinguishable (ui-ux-design-plan.md §13)", () => {
  it("rings the keyboard-focused select row", async () => {
    const user = userEvent.setup();
    renderSelect("office");

    await user.tab();
    await user.keyboard("{ArrowDown}");
    await screen.findByRole("listbox");

    const focused = (await screen.findAllByRole("option")).find((option) =>
      option.hasAttribute("data-focus-visible"),
    );
    expect(focused, "React Aria should mark a keyboard-focused option").toBeDefined();
    expect(focused!.className).toMatch(/ring-primary/);
  });

  it("does not paint keyboard focus the same as the current selection", async () => {
    const user = userEvent.setup();
    renderSelect("office");

    await user.tab();
    await user.keyboard("{ArrowDown}{ArrowDown}");
    await screen.findByRole("listbox");

    const options = await screen.findAllByRole("option");
    const selectedOnly = options.filter(
      (option) =>
        option.getAttribute("aria-selected") === "true" &&
        !option.hasAttribute("data-focus-visible"),
    );
    const focusedOnly = options.filter((option) => option.hasAttribute("data-focus-visible"));

    if (selectedOnly.length && focusedOnly.length) {
      expect(focusedOnly[0].className).not.toBe(selectedOnly[0].className);
    }
    // Whatever the state, a focused row must carry the ring the selected row does not.
    for (const option of focusedOnly) expect(option.className).toMatch(/ring-primary/);
    for (const option of selectedOnly) expect(option.className).not.toMatch(/ring-primary/);
  });
});
