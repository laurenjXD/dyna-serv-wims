// @vitest-environment jsdom

import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { SearchableSelect } from "../SearchableSelect";

describe("SearchableSelect", () => {
  it("filters suggestions by typed text and commits the selected option value", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();

    render(
      <SearchableSelect aria-label="Storage location" value="" onChange={onChange}>
        <option value="">Select a location</option>
        <option value="loc-a">A-01 · 3 cartons available</option>
        <option value="loc-b">B-02 · 8 cartons available</option>
      </SearchableSelect>,
    );

    const input = screen.getByRole("combobox", { name: "Storage location" });
    await user.click(input);
    await user.type(input, "A-01");

    const suggestion = await screen.findByRole("option", { name: "A-01 · 3 cartons available" });
    expect(screen.queryByRole("option", { name: "B-02 · 8 cartons available" })).not.toBeInTheDocument();
    await user.click(suggestion);

    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({
      target: expect.objectContaining({ value: "loc-a" }),
    }));
  });
});
