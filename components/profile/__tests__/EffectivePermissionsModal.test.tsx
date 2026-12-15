// @vitest-environment jsdom
import { useState } from "react";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { EffectivePermissionsModal } from "../EffectivePermissionsModal";

function PermissionsExample() {
  const [open, setOpen] = useState(false);
  return <>
    <button onClick={() => setOpen(true)}>View permissions</button>
    <EffectivePermissionsModal isOpen={open} onClose={() => setOpen(false)} permissions={[]} userRoles={[]} />
  </>;
}

describe("effective permissions dialog", () => {
  it("names the floor dialog and restores focus after Escape", async () => {
    const user = userEvent.setup();
    render(<PermissionsExample />);
    const trigger = screen.getByRole("button", { name: "View permissions" });
    await user.click(trigger);
    expect(screen.getByRole("dialog", { name: "My Effective Platform Permissions" })).toHaveAttribute("data-surface", "floor");
    await user.keyboard("{Escape}");
    await waitFor(() => expect(trigger).toHaveFocus());
  });
});
