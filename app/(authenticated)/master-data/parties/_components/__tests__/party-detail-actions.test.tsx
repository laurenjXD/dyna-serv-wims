// @vitest-environment jsdom

import { fireEvent, render, screen, within, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { PartyDetailActions } from "../party-detail-actions";

vi.mock("../../_actions", () => ({
  addPartyRoleAction: vi.fn(),
  removePartyRoleAction: vi.fn(),
  contactPartyAction: vi.fn(async (state: unknown) => state),
  deactivatePartyAction: vi.fn(),
}));

vi.mock("@/components/global/FormatSettingsProvider", () => ({
  useFormatSettings: () => ({ formatTime: () => "10:30 AM" }),
}));

describe("PartyDetailActions email composer", () => {
  it("renders the organization email in a familiar compose layout", () => {
    render(
      <PartyDetailActions
        partyId="org-1"
        partyName="Northwind Warehouse"
        partyEmail="ops@northwind.example"
        contactPerson="Morgan Lee"
        roles={[]}
        canManage
        hasEmail
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Contact Organization" }));

    const dialog = screen.getByRole("dialog", { name: "New Message" });
    expect(within(dialog).getByText("Morgan Lee")).toBeInTheDocument();
    expect(within(dialog).getByText("<ops@northwind.example>")).toBeInTheDocument();
    expect(within(dialog).getByLabelText("Subject")).toBeInTheDocument();
    expect(within(dialog).getByRole("textbox", { name: /^Message/ })).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "Send email" })).toBeInTheDocument();
    expect(dialog.querySelector('[name="recipientEmail"]')).not.toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: /cc/i })).toHaveAttribute("aria-expanded", "false");

    const composer = dialog.querySelector("[data-email-composer]");
    expect(composer).toHaveClass("max-w-2xl");
    expect(within(dialog).getByRole("button", { name: "Close composer" })).toHaveClass("h-11", "w-11");
    expect(within(dialog).getByLabelText(/attachments/i)).toHaveAttribute("accept", ".pdf,.png,.jpg,.jpeg,.xlsx");
  });

  it("confirms before replacing edited content with a different template", async () => {
    const user = userEvent.setup();
    render(
      <PartyDetailActions partyId="org-1" partyName="Northwind Warehouse" partyEmail="ops@northwind.example" contactPerson="Morgan Lee" roles={[]} canManage hasEmail />,
    );
    await user.click(screen.getByRole("button", { name: "Contact Organization" }));
    const dialog = screen.getByRole("dialog", { name: "New Message" });
    const message = within(dialog).getByRole("textbox", { name: /^Message/ });
    await user.clear(message);
    await user.type(message, "Keep this note");
    await user.selectOptions(within(dialog).getByLabelText("Message template"), "inbound_wrr_confirmation");
    expect(screen.getByRole("alertdialog", { name: /replace current message/i })).toBeInTheDocument();
    expect(message).toHaveValue("Keep this note");
  });

  it("asks before closing when the message has unsent edits", async () => {
    const user = userEvent.setup();
    render(
      <PartyDetailActions partyId="org-1" partyName="Northwind Warehouse" partyEmail="ops@northwind.example" contactPerson="Morgan Lee" roles={[]} canManage hasEmail />,
    );
    await user.click(screen.getByRole("button", { name: "Contact Organization" }));
    const dialog = screen.getByRole("dialog", { name: "New Message" });
    const message = within(dialog).getByRole("textbox", { name: /^Message/ });
    await user.type(message, " Additional unsent detail");
    await user.click(within(dialog).getByRole("button", { name: "Close composer" }));
    expect(screen.getByRole("alertdialog", { name: /discard unsent message/i })).toBeInTheDocument();
    expect((within(dialog).getByRole("textbox", { name: /^Message/ }) as HTMLTextAreaElement).value).toContain("Additional unsent detail");
  });

  it("lets Escape dismiss the template replacement prompt and returns focus to the composer", async () => {
    const user = userEvent.setup();
    render(<PartyDetailActions partyId="org-1" partyName="Northwind Warehouse" partyEmail="ops@northwind.example" contactPerson="Morgan Lee" roles={[]} canManage hasEmail />);
    await user.click(screen.getByRole("button", { name: "Contact Organization" }));
    const dialog = screen.getByRole("dialog", { name: "New Message" });
    await user.type(within(dialog).getByRole("textbox", { name: /^Message/ }), "Edited content");
    await user.selectOptions(within(dialog).getByLabelText("Message template"), "inbound_wrr_confirmation");
    expect(screen.getByRole("alertdialog", { name: /replace current message/i })).toBeInTheDocument();
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    await waitFor(() => expect(dialog).toHaveFocus());
  });

  it("announces queued acceptance without claiming delivery", async () => {
    const user = userEvent.setup();
    vi.mocked((await import("../../_actions")).contactPartyAction).mockImplementationOnce(async () => ({ ok: true, queued: true } as never));
    render(
      <PartyDetailActions partyId="org-1" partyName="Northwind Warehouse" partyEmail="ops@northwind.example" contactPerson="Morgan Lee" roles={[]} canManage hasEmail />,
    );
    await user.click(screen.getByRole("button", { name: "Contact Organization" }));
    const dialog = screen.getByRole("dialog", { name: "New Message" });
    await user.click(within(dialog).getByRole("button", { name: "Send email" }));
    await waitFor(() => expect(within(dialog).getByRole("status")).toHaveTextContent(/queued for sending to Northwind Warehouse/i));
    expect(within(dialog).queryByText(/delivered/i)).not.toBeInTheDocument();
  });
});
