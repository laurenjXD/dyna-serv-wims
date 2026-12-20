import { beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ resolver: vi.fn(), requirePermission: vi.fn(), createServiceRoleClient: vi.fn(), createSignedUploadUrl: vi.fn(), remove: vi.fn() }));
vi.mock("@/lib/auth/page-resolver", () => ({ createPageResolver: mocks.resolver }));
vi.mock("@/lib/rbac/guard", () => ({ requirePermission: mocks.requirePermission }));
vi.mock("@/lib/supabase/server", () => ({ createServiceRoleClient: mocks.createServiceRoleClient }));
import { createContactPartyAttachmentUploadAction, discardContactPartyAttachmentsAction } from "./_actions";

const userId = "11111111-1111-4111-8111-111111111111";
describe("organization email attachment actions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.resolver.mockResolvedValue({});
    mocks.requirePermission.mockResolvedValue({ kind: "authorized", context: { userId } });
    mocks.createSignedUploadUrl.mockResolvedValue({ data: { token: "signed-token" }, error: null });
    mocks.remove.mockResolvedValue({ error: null });
    mocks.createServiceRoleClient.mockReturnValue({ storage: { from: () => ({ createSignedUploadUrl: mocks.createSignedUploadUrl, remove: mocks.remove }) } });
  });

  it("mints an owner-bound signed URL only after server authorization", async () => {
    const form = new FormData(); form.set("filename", "report.pdf"); form.set("contentType", "application/pdf"); form.set("size", "2048");
    const result = await createContactPartyAttachmentUploadAction(form);
    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error(result.error);
    expect(result.path).toMatch(new RegExp(`^email-attachments/staging/\\d{8}/${userId}/[0-9a-f-]{36}/report\\.pdf$`));
    expect(result.token).toBe("signed-token");
    expect(mocks.requirePermission).toHaveBeenCalledWith(expect.anything(), "parties.manage");
  });

  it("removes only staged objects owned by the authorized actor", async () => {
    const owned = `email-attachments/staging/20261219/${userId}/22222222-2222-4222-8222-222222222222/report.pdf`;
    const foreign = "email-attachments/staging/20261219/33333333-3333-4333-8333-333333333333/44444444-4444-4444-8444-444444444444/other.pdf";
    const result = await discardContactPartyAttachmentsAction([owned, foreign]);
    expect(result).toEqual({ ok: true });
    expect(mocks.remove).toHaveBeenCalledWith([owned.slice("email-attachments/".length)]);
  });
});
