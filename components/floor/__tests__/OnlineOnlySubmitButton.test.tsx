// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { OnlineOnlySubmitButton } from "@/components/floor/OnlineOnlySubmitButton";

const useOfflineStatus = vi.hoisted(() => vi.fn());

vi.mock("@/lib/offline/provider", () => ({
  useOfflineStatus,
}));

describe("OnlineOnlySubmitButton", () => {
  it("explains the offline block in visible inline copy", () => {
    useOfflineStatus.mockReturnValue({ connectivity: "offline" });

    render(<OnlineOnlySubmitButton>Complete receive</OnlineOnlySubmitButton>);

    expect(screen.getByRole("button", { name: "Complete receive" })).toBeDisabled();
    expect(screen.getByRole("status")).toHaveTextContent(
      "Reconnect to complete this authoritative warehouse action.",
    );
  });

  it("does not render offline guidance while online", () => {
    useOfflineStatus.mockReturnValue({ connectivity: "online" });

    render(<OnlineOnlySubmitButton>Complete receive</OnlineOnlySubmitButton>);

    expect(screen.queryByRole("status")).toBeNull();
    expect(screen.getByRole("button", { name: "Complete receive" })).toBeEnabled();
  });
});
