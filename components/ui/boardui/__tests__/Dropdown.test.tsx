// @vitest-environment jsdom
//
// RED-step test for BoardUI slice 3 (dropdown / select) - the Dropdown half.
//
// The dropdown is the free-form action menu (grouped rows, dividers), as
// distinct from Select's single-value listbox. Row heights and text size are
// overridden to meet ui-ux-design-plan.md §3; the pixel values behind the
// token classes are asserted in menu-tokens.test.ts.

import React from "react";
import { describe, it, expect, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  Dropdown,
  DropdownDivider,
  DropdownGroup,
  DropdownItem,
  DropdownPopover,
  DropdownTrigger,
} from "../Dropdown";

function renderDropdown({
  surface,
  onSelect = vi.fn(),
}: { surface?: "office" | "floor"; onSelect?: () => void } = {}) {
  render(
    <Dropdown surface={surface}>
      <DropdownTrigger>Line actions</DropdownTrigger>
      <DropdownPopover aria-label="Line actions">
        <DropdownGroup label="Lines">
          <DropdownItem onSelect={onSelect}>Edit quantity</DropdownItem>
          <DropdownItem onSelect={onSelect}>Split line</DropdownItem>
        </DropdownGroup>
        <DropdownDivider />
        <DropdownGroup>
          <DropdownItem onSelect={onSelect}>Remove line</DropdownItem>
        </DropdownGroup>
      </DropdownPopover>
    </Dropdown>,
  );
  return { onSelect };
}

/** The menu rows: not the trigger, and not React Aria's own unlabelled
 *  "dismiss" buttons, which it renders at both ends of an open popover. */
function menuRows() {
  return screen
    .getAllByRole("button")
    .filter((element) => element.textContent && element.textContent !== "Line actions");
}

describe("BoardUI Dropdown (slice 3)", () => {
  describe("touch targets and text size", () => {
    it("gives the trigger the office minimum (44px) by default", () => {
      renderDropdown();
      expect(screen.getByRole("button", { name: "Line actions" }).className).toContain(
        "min-h-office-control",
      );
    });

    it("gives the trigger the floor minimum (56px) on a floor surface", () => {
      renderDropdown({ surface: "floor" });
      expect(screen.getByRole("button", { name: "Line actions" }).className).toContain(
        "min-h-floor-control",
      );
    });

    it("gives every row the floor minimum and 16px text on a floor surface", async () => {
      const user = userEvent.setup();
      renderDropdown({ surface: "floor" });
      await user.click(screen.getByRole("button", { name: "Line actions" }));
      await screen.findByRole("dialog");

      const rows = menuRows();
      expect(rows).toHaveLength(3);
      for (const row of rows) {
        expect(row.className).toContain("min-h-floor-control");
        expect(row.className).toContain("text-body-md");
      }
    });

    it("gives every row the office minimum by default", async () => {
      const user = userEvent.setup();
      renderDropdown();
      await user.click(screen.getByRole("button", { name: "Line actions" }));
      await screen.findByRole("dialog");

      for (const row of menuRows()) {
        expect(row.className).toContain("min-h-office-control");
      }
    });
  });

  describe("React Aria semantics", () => {
    // React Aria's DialogTrigger wires the trigger to the panel with
    // aria-expanded + aria-controls rather than aria-haspopup (which it
    // reserves for its listbox/menu triggers — see the Select test).
    it("tracks the trigger's expanded state and points it at the panel", async () => {
      const user = userEvent.setup();
      renderDropdown();
      const trigger = screen.getByRole("button", { name: "Line actions" });

      expect(trigger).toHaveAttribute("aria-expanded", "false");
      expect(trigger).not.toHaveAttribute("aria-controls");

      await user.click(trigger);
      const panel = await screen.findByRole("dialog");
      expect(trigger).toHaveAttribute("aria-expanded", "true");
      expect(trigger.getAttribute("aria-controls")).toBe(
        panel.closest("[id]")?.id ?? panel.id,
      );
    });

    it("gives the panel the accessible name it was passed", async () => {
      const user = userEvent.setup();
      renderDropdown();
      await user.click(screen.getByRole("button", { name: "Line actions" }));
      expect(await screen.findByRole("dialog", { name: "Line actions" })).toBeInTheDocument();
    });

    it("marks the current row with aria-pressed", async () => {
      const user = userEvent.setup();
      render(
        <Dropdown>
          <DropdownTrigger>Sort</DropdownTrigger>
          <DropdownPopover aria-label="Sort">
            <DropdownItem selected>Newest first</DropdownItem>
            <DropdownItem>Oldest first</DropdownItem>
          </DropdownPopover>
        </Dropdown>,
      );
      await user.click(screen.getByRole("button", { name: "Sort" }));
      await screen.findByRole("dialog");

      expect(screen.getByRole("button", { name: "Newest first" })).toHaveAttribute(
        "aria-pressed",
        "true",
      );
    });
  });

  describe("keyboard navigation", () => {
    it("opens on Enter from the trigger", async () => {
      const user = userEvent.setup();
      renderDropdown();
      await user.tab();
      await user.keyboard("{Enter}");
      expect(await screen.findByRole("dialog")).toBeInTheDocument();
    });

    it("reaches each row with Tab and fires it with Enter", async () => {
      const user = userEvent.setup();
      const onSelect = vi.fn();
      renderDropdown({ onSelect });

      await user.click(screen.getByRole("button", { name: "Line actions" }));
      await screen.findByRole("dialog");

      await user.tab();
      await user.keyboard("{Enter}");
      expect(onSelect).toHaveBeenCalledTimes(1);
    });

    it("closes on Escape", async () => {
      const user = userEvent.setup();
      renderDropdown();
      await user.click(screen.getByRole("button", { name: "Line actions" }));
      await screen.findByRole("dialog");

      await user.keyboard("{Escape}");
      await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    });
  });

  it("fires the row's onSelect when it is pressed", async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    renderDropdown({ onSelect });

    await user.click(screen.getByRole("button", { name: "Line actions" }));
    await screen.findByRole("dialog");
    await user.click(screen.getByRole("button", { name: "Split line" }));

    expect(onSelect).toHaveBeenCalledTimes(1);
  });
});
