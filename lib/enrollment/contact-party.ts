// Contact Party email action helpers.
//
// Traceability:
//   specs/06-party-and-item-enrollment/requirements.md R1.9, R6.3, R6.8
//   specs/06-party-and-item-enrollment/design.md §5a
//   lib/rbac/guard.ts — PermissionResult type

import type { PermissionResult } from "@/lib/rbac/guard";

export type ContactPartyActionResult =
  | { ok: true; deliveryId?: string; status?: "queued" }
  | { ok: false; error: string };

export type ContactPartyEmailAttachment = {
  filename: string;
  content: Buffer | string;
  contentType?: string;
};
export type ContactPartyAttachmentReference = { path: string; filename: string; contentType: string; size: number };

export type ContactPartyEmailPayload = {
  partyId: string;
  partyName?: string;
  recipientEmail: string;       // resolved from DB — never client-supplied
  recipientName: string | null; // contact_person from DB — never client-supplied
  cc?: string | string[];       // optional CC recipients
  subject?: string | null;
  templateKey: string;          // identifies the transactional template in 04's pipeline
  templateCategory?: string;
  resourceType: "party";
  resourceId: string;           // = partyId
  optionalMessage: string | null;
  attachments?: ContactPartyAttachmentReference[];
};

const attachmentTypes = {
  ".pdf": { type: "application/pdf", signature: (b: Buffer) => b.subarray(0, 5).toString("ascii") === "%PDF-" },
  ".png": { type: "image/png", signature: (b: Buffer) => b.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10])) },
  ".jpg": { type: "image/jpeg", signature: (b: Buffer) => b[0] === 255 && b[1] === 216 && b[2] === 255 },
  ".jpeg": { type: "image/jpeg", signature: (b: Buffer) => b[0] === 255 && b[1] === 216 && b[2] === 255 },
  ".xlsx": { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", signature: (b: Buffer) => b[0] === 0x50 && b[1] === 0x4b && b[2] === 0x03 && b[3] === 0x04 && b.includes(Buffer.from("[Content_Types].xml")) && b.includes(Buffer.from("xl/workbook.xml")) },
} as const;

export function validateContactPartyAttachments(files: ContactPartyEmailAttachment[]): ContactPartyActionResult {
  if (files.length > 5) return { ok: false, error: "You can attach up to 5 files." };
  let total = 0;
  for (const file of files) {
    const bytes = Buffer.isBuffer(file.content) ? file.content : Buffer.from(file.content);
    const ext = file.filename.toLowerCase().match(/\.[^.]+$/)?.[0] as keyof typeof attachmentTypes | undefined;
    const spec = ext ? attachmentTypes[ext] : undefined;
    if (!spec || file.contentType !== spec.type || !spec.signature(bytes)) return { ok: false, error: `File "${file.filename}" must be a valid PDF, PNG, JPEG, or XLSX file.` };
    if (!bytes.length || bytes.length > 10 * 1024 * 1024) return { ok: false, error: `File "${file.filename}" exceeds the maximum 10 MiB size limit.` };
    total += bytes.length;
  }
  if (total > 20 * 1024 * 1024) return { ok: false, error: "Attachments exceed the 20 MiB total size limit." };
  return { ok: true };
}

/**
 * Checks whether the calling user has the parties.manage capability.
 * Returns { ok: true } only when permissionResult.kind === "authorized".
 * R6.8: Contact Party action requires parties.manage.
 */
export function checkContactPartyPermission(
  permissionResult: PermissionResult,
): ContactPartyActionResult {
  if (permissionResult.kind === "authorized") {
    return { ok: true };
  }
  if (permissionResult.kind === "unauthenticated") {
    return {
      ok: false,
      error:
        "You must be authenticated to perform this action.",
    };
  }
  // kind === "forbidden"
  return {
    ok: false,
    error:
      "You do not have permission to send a Contact Party email. The 'parties.manage' capability is required.",
  };
}

/**
 * Validates that the server-resolved party email address is present and non-empty.
 * Returns { ok: false, error } for null, undefined, or blank strings.
 * R1.9: The Contact Party action must reject parties with no email on record.
 *
 * Does NOT validate format — format is the enrollment schema's responsibility.
 */
export function validatePartyEmailPresence(
  email: string | null | undefined,
): ContactPartyActionResult {
  if (email == null || email.trim() === "") {
    return {
      ok: false,
      error:
        "This party does not have an email address on record. Add an email address to the party before sending a contact notification.",
    };
  }
  return { ok: true };
}

/**
 * Constructs the payload for the 04-services-and-infrastructure Resend pipeline.
 * resourceType is always 'party'. resourceId is always party.id.
 * The recipient email and name are always taken from the server-resolved party row —
 * no client-supplied recipient is accepted (R6.3).
 */
export function buildContactPartyPayload(
  party: { id: string; name?: string; email: string; contactPerson: string | null },
  optionalMessage?: string | null,
  options?: {
    subject?: string | null;
    templateKey?: string;
    templateCategory?: string;
    cc?: string | string[];
    attachments?: ContactPartyAttachmentReference[];
  },
): ContactPartyEmailPayload {
  return {
    partyId: party.id,
    partyName: party.name,
    recipientEmail: party.email,
    recipientName: party.contactPerson,
    cc: options?.cc,
    subject: options?.subject ?? null,
    templateKey: options?.templateKey ?? "contact_party_notification_v1",
    templateCategory: options?.templateCategory ?? "general",
    resourceType: "party",
    resourceId: party.id,
    optionalMessage: optionalMessage ?? null,
    attachments: options?.attachments ?? [],
  };
}
