// Authorization boundary for the CIPL document import Server Action.
//
// `uploadAndParseCiplDocument` lives in a "use server" module, so every export
// is a POST endpoint. It previously ran with no capability check and no
// validation of the client-supplied `wrrId` that it interpolates into the
// Storage object path.
//
// Traceability:
//   specs/07-incoming-receiving/design.md §4 — every mutation follows
//     session → capability/scope → input/schema → … before any write.
//   specs/07-incoming-receiving/requirements.md R7.1 — all mutations require an
//     authenticated, authorized user.
//   specs/04-services-and-infrastructure/design.md §10.2 — object path
//     convention `cipl/{wrr_id}/{upload_uuid}/{sanitized-filename}`.
//   supabase/migrations/0030_cipl_documents_storage.sql — the bucket's own
//     INSERT policy checks the same receiving.confirm capability.

import { beforeEach, describe, expect, it, vi } from "vitest";
import { uploadAndParseCiplDocument } from "../receiving";
import { createPageResolver } from "@/lib/auth/page-resolver";
import { requirePermission } from "@/lib/rbac/guard";
import { getStorageClient } from "@/lib/supabase/storage";
import { parseCiplDocument } from "@/lib/parsers/cipl-parser";

vi.mock("@/lib/auth/page-resolver", () => ({ createPageResolver: vi.fn() }));
vi.mock("@/lib/rbac/guard", () => ({ requirePermission: vi.fn() }));
vi.mock("@/lib/supabase/storage", () => ({ getStorageClient: vi.fn() }));
vi.mock("@/lib/parsers/cipl-parser", () => ({ parseCiplDocument: vi.fn() }));

const WRR_ID = "11111111-1111-1111-1111-111111111111";
const upload = vi.fn();

const parsed = {
  ok: true,
  fileName: "cipl.csv",
  header: { ciplReference: "INV-2026-77" },
  rows: [{ itemCode: "ITEM-101", expectedQty: 100, uom: "BOX" }],
  errors: [],
  warnings: [],
};

function document(name = "cipl.csv", type = "text/csv", contents: BlobPart = "Item Code,Expected Qty\nITEM-101,100"): FormData {
  const data = new FormData();
  data.set("file", new File([contents], name, { type }));
  return data;
}

describe("R7.1 authorized CIPL document import boundary", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    upload.mockResolvedValue({ error: null });
    vi.mocked(createPageResolver).mockResolvedValue({ actorId: "actor-1" } as never);
    vi.mocked(requirePermission).mockResolvedValue({ kind: "authorized" } as never);
    vi.mocked(getStorageClient).mockResolvedValue({ from: () => ({ upload }) } as never);
    vi.mocked(parseCiplDocument).mockResolvedValue(parsed as never);
  });

  it("requires receiving.confirm before reading or storing an uploaded document", async () => {
    vi.mocked(requirePermission).mockResolvedValueOnce({ kind: "forbidden" } as never);

    const result = await uploadAndParseCiplDocument(WRR_ID, document());

    expect(result.ok).toBe(false);
    expect(requirePermission).toHaveBeenCalledWith(expect.anything(), "receiving.confirm");
    expect(parseCiplDocument).not.toHaveBeenCalled();
    expect(upload).not.toHaveBeenCalled();
  });

  it("refuses an unauthenticated caller", async () => {
    vi.mocked(requirePermission).mockResolvedValueOnce({ kind: "unauthenticated" } as never);

    const result = await uploadAndParseCiplDocument(WRR_ID, document());

    expect(result.ok).toBe(false);
    expect(upload).not.toHaveBeenCalled();
  });

  it.each([
    ["path traversal", "../../../other-bucket"],
    ["path separator", "11111111-1111-1111-1111-111111111111/nested"],
    ["free-form text", "not-a-uuid"],
    ["empty", ""],
  ])("rejects a %s WRR reference before it can steer the storage object path", async (_label, wrrId) => {
    const result = await uploadAndParseCiplDocument(wrrId, document());

    expect(result.ok).toBe(false);
    expect(parseCiplDocument).not.toHaveBeenCalled();
    expect(upload).not.toHaveBeenCalled();
  });

  it("writes under the WRR's own path prefix and never overwrites an existing object", async () => {
    const result = await uploadAndParseCiplDocument(WRR_ID, document());

    expect(result.ok).toBe(true);
    expect(upload).toHaveBeenCalledOnce();
    const [objectPath, , options] = upload.mock.calls[0];
    expect(objectPath).toMatch(new RegExp(`^cipl/${WRR_ID}/[0-9a-f-]{36}/cipl\\.csv$`));
    expect(options).toMatchObject({ upsert: false });
  });

  it("returns the parse result to an authorized caller", async () => {
    const result = await uploadAndParseCiplDocument(WRR_ID, document());

    expect(result).toMatchObject({ ok: true, parseResult: parsed });
    expect(parseCiplDocument).toHaveBeenCalledWith(expect.any(Buffer), "cipl.csv");
  });

  it("rejects an unsupported or oversized file before parsing", async () => {
    const oversized = await uploadAndParseCiplDocument(WRR_ID, document("cipl.csv", "text/csv", new Uint8Array(10 * 1024 * 1024 + 1)));
    expect(oversized.ok).toBe(false);

    const unsupported = await uploadAndParseCiplDocument(WRR_ID, document("cipl.zip", "application/zip"));
    expect(unsupported.ok).toBe(false);

    expect(parseCiplDocument).not.toHaveBeenCalled();
  });

  // A9 — validation used to read the client-declared MIME type while
  // parseCiplDocument dispatched on the extension, so the two could disagree
  // about the same file.
  it("validates the same signal the parser dispatches on", async () => {
    // A browser that types a .csv as "" no longer has it rejected…
    const untyped = await uploadAndParseCiplDocument(WRR_ID, document("cipl.csv", ""));
    expect(untyped.ok).toBe(true);

    // …and a declared text/csv no longer routes a non-parseable file through.
    const mislabelled = await uploadAndParseCiplDocument(WRR_ID, document("cipl.zip", "text/csv"));
    expect(mislabelled.ok).toBe(false);
    if (!mislabelled.ok) {
      expect(mislabelled.error).toContain(".xlsx");
      expect(mislabelled.error).not.toContain("PNG");
    }
  });

  // A8 — the stored object's path is what links the WRR back to the document
  // it was parsed from. The caller cannot write wrr_documents.cipl_file_url
  // without it.
  it("returns the stored object's path alongside the parse result", async () => {
    const result = await uploadAndParseCiplDocument(WRR_ID, document());

    expect(result.ok).toBe(true);
    expect(result.path).toMatch(new RegExp(`^cipl/${WRR_ID}/[0-9a-f-]{36}/cipl\\.csv$`));
  });

  it("reports a null path, not a failure, when the object could not be stored", async () => {
    upload.mockResolvedValueOnce({ error: { message: "bucket missing" } });

    const result = await uploadAndParseCiplDocument(WRR_ID, document());

    expect(result).toMatchObject({ ok: true, path: null });
  });
});
