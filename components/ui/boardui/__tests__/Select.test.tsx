// @vitest-environment jsdom
//
// RED-step test for BoardUI slice 3 (dropdown / select) - the Select half.
//
// Covers what the slice brief names: the trigger and option rows carry the
// floor/office minimum heights, 16px text, React Aria's keyboard navigation
// and `aria-` semantics are genuinely present, and the copied styles keep no
// blur. Pixel heights themselves are asserted at the CSS level in
// menu-tokens.test.ts (jsdom does not apply the Tailwind stylesheet), so the
// assertions here are that the component asks for the right token classes.

import React from "react";
import { describe, it, expect, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Select, SelectItem } from "../Select";

function renderSelect(props: Partial<React.ComponentProps<typeof Select>> = {}) {
  return render(
    <Select aria-label="Item status" placeholder="Select a status" {...props}>
      <SelectItem id="available" textValue="Available">
        Available
      </SelectItem>
      <SelectItem id="held" textValue="Held">
        Held
      </SelectItem>
      <SelectItem id="allocated" textValue="Allocated">
        Allocated
      </SelectItem>
    </Select>,
  );
}

describe("BoardUI Select (slice 3)", () => {
  describe("touch targets and text size", () => {
    it("gives the trigger the office minimum (44px) by default", () => {
      renderSelect();
      const trigger = screen.getByRole("button");
      expect(trigger.className).toContain("min-h-office-control");
      expect(trigger.className).toContain("text-body-md");
    });

    it("gives the trigger the floor minimum (56px) on a floor surface", () => {
      renderSelect({ surface: "floor" });
      const trigger = screen.getByRole("button");
      expect(trigger.className).toContain("min-h-floor-control");
      expect(trigger.className).toContain("text-body-md");
    });

    it("gives every option row the floor minimum on a floor surface", async () => {
      const user = userEvent.setup();
      renderSelect({ surface: "floor" });
      await user.click(screen.getByRole("button"));

      const options = await screen.findAllByRole("option");
      expect(options).toHaveLength(3);
      for (const option of options) {
        expect(option.className).toContain("min-h-floor-control");
        expect(option.className).toContain("text-body-md");
      }
    });

    it("gives every option row the office minimum by default", async () => {
      const user = userEvent.setup();
      renderSelect();
      await user.click(screen.getByRole("button"));

      for (const option of await screen.findAllByRole("option")) {
        expect(option.className).toContain("min-h-office-control");
      }
    });
  });

  describe("React Aria semantics", () => {
    it("marks the trigger as a collapsed listbox popup", () => {
      renderSelect();
      const trigger = screen.getByRole("button");
      expect(trigger).toHaveAttribute("aria-haspopup", "listbox");
      expect(trigger).toHaveAttribute("aria-expanded", "false");
    });

    it("opens a listbox and marks the trigger expanded", async () => {
      const user = userEvent.setup();
      renderSelect();
      await user.click(screen.getByRole("button"));

      expect(await screen.findByRole("listbox")).toBeInTheDocument();
      // Not getByRole("button"): React Aria renders unlabelled "dismiss"
      // buttons at both ends of an open popover.
      expect(screen.getByRole("button", { name: /item status/i })).toHaveAttribute(
        "aria-expanded",
        "true",
      );
    });

    it("exposes the selected row through aria-selected", async () => {
      const user = userEvent.setup();
      renderSelect({ defaultSelectedKey: "held" });
      await user.click(screen.getByRole("button"));

      const selected = (await screen.findAllByRole("option")).filter(
        (option) => option.getAttribute("aria-selected") === "true",
      );
      expect(selected).toHaveLength(1);
      expect(selected[0]).toHaveTextContent("Held");
    });

    it("names the select from its visible label", () => {
      renderSelect({ "aria-label": undefined, label: "Item status" });
      expect(screen.getByRole("button", { name: /item status/i })).toBeInTheDocument();
    });
  });

  describe("keyboard navigation", () => {
    it("opens on Enter from the trigger", async () => {
      const user = userEvent.setup();
      renderSelect();
      await user.tab();
      await user.keyboard("{Enter}");
      expect(await screen.findByRole("listbox")).toBeInTheDocument();
    });

    it("moves through the rows with the arrow keys and selects with Enter", async () => {
      const user = userEvent.setup();
      const onSelectionChange = vi.fn();
      renderSelect({ onSelectionChange });

      await user.tab();
      await user.keyboard("{ArrowDown}");
      await screen.findByRole("listbox");
      await user.keyboard("{ArrowDown}{Enter}");

      await waitFor(() => expect(onSelectionChange).toHaveBeenCalled());
      expect(onSelectionChange.mock.calls.at(-1)?.[0]).toBe("held");
    });

    it("closes on Escape without changing the selection", async () => {
      const user = userEvent.setup();
      const onSelectionChange = vi.fn();
      renderSelect({ onSelectionChange });

      await user.click(screen.getByRole("button"));
      await screen.findByRole("listbox");
      await user.keyboard("{Escape}");

      await waitFor(() => expect(screen.queryByRole("listbox")).not.toBeInTheDocument());
      expect(onSelectionChange).not.toHaveBeenCalled();
    });
  });

  it("shows the placeholder until something is picked", () => {
    renderSelect();
    expect(screen.getByRole("button")).toHaveTextContent("Select a status");
  });
});
