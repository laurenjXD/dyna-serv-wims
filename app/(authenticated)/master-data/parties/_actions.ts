"use server";

// Next.js 15 server action wrappers for party enrollment.
// These thin wrappers:
//   1. Create the per-request auth resolver from the Supabase SSR session.
//   2. Parse FormData into typed input objects.
//   3. Delegate to the pure action functions in lib/actions/parties.ts.
//   4. Map results to the FormState shape consumed by useActionState().
//
// Traceability:
//   lib/actions/parties.ts — pure action functions
//   specs/06-party-and-item-enrollment/design.md §4, §5, §5a

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createPageResolver } from "@/lib/auth/page-resolver";
import { requirePermission } from "@/lib/rbac/guard";
import { enrollmentResultMessage, enrollmentSaveFailure } from "@/lib/ui/user-messages";

import {
  createParty,
  updateParty,
  deactivateParty,
  addPartyRole,
  removePartyRole,
  contactParty,
} from "@/lib/actions/parties";
import { validateRbeSelection } from "@/lib/enrollment/rbe";

// ---------------------------------------------------------------------------
// FormState — shared across all party forms
// ---------------------------------------------------------------------------

export type PartyFormState = {
  ok?: boolean;
  error?: string;
  deliveryId?: string;
  status?: "queued";
  fieldErrors?: Record<string, string>;
};

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function nullableString(value: FormDataEntryValue | null): string | null {
  if (!value || typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed === "" ? null : trimmed;
}

function readEnrollmentRolesAndRbe(formData: FormData) {
  const roles = formData
    .getAll("roles")
    .filter((value): value is string => typeof value === "string" && value.trim() !== "")
    .map((role) => role.trim().toLowerCase());
  const rbe = validateRbeSelection(formData.getAll("rbe"), roles.includes("customer"));
  if (!rbe.valid) return { error: rbe.reason } as const;
  if (roles.includes("customer") && !rbe.values.length) return { fieldErrors: { rbe: "Select at least one Customer PEZA / RBE classification." } } as const;
  const flowRelationships = formData
    .getAll("flowRelationships")
    .filter((value): value is string => typeof value === "string" && value.trim() !== "")
    .map((relationship) => relationship.trim().toLowerCase());
  if (flowRelationships.some((relationship) =>
    (relationship === "vmi_customer" || relationship === "trading_customer") && !roles.includes("customer") ||
    relationship === "trading_supplier" && !roles.includes("supplier"))) {
    return { error: "Each operational relationship requires its matching business role." } as const;
  }
  return { roles, rbe: rbe.values, flowRelationships } as const;
}

// ---------------------------------------------------------------------------
// createPartyAction
// ---------------------------------------------------------------------------

export async function createPartyAction(
  _prevState: PartyFormState,
  formData: FormData,
): Promise<PartyFormState> {
  const resolver = await createPageResolver();

  const enrollment = readEnrollmentRolesAndRbe(formData);
  if ("error" in enrollment) return { error: enrollment.error };
  if ("fieldErrors" in enrollment) return { fieldErrors: enrollment.fieldErrors };

  const rawNotes = nullableString(formData.get("notes"));
  const formattedNotes = rawNotes;

  const input = {
    code: formData.get("code"),
    name: formData.get("name"),
    contactPerson: nullableString(formData.get("contactPerson")),
    email: nullableString(formData.get("email")),
    phone: nullableString(formData.get("phone")),
    taxId: nullableString(formData.get("taxId")),
    address1: nullableString(formData.get("address1")),
    address2: nullableString(formData.get("address2")),
    paymentTerms: nullableString(formData.get("paymentTerms")),
    notes: formattedNotes,
    isActive: formData.get("isActive") !== "false",
  };

  let result: Awaited<ReturnType<typeof createParty>>;
  try {
    result = await createParty(resolver, input, undefined, enrollment);
  } catch (error) {
    console.error("Organization creation failed", error);
    return { error: enrollmentSaveFailure("organization") };
  }

  if (!result.ok) {
    if ("fieldErrors" in result) {
      return { fieldErrors: result.fieldErrors };
    }
    return { error: enrollmentResultMessage(result.error, "organization") };
  }

  const partyId = result.data.id;

  revalidatePath("/master-data/parties");
  revalidatePath("/enrollment");
  redirect(`/master-data/parties/${partyId}?notice=created`);
}

// ---------------------------------------------------------------------------
// updatePartyAction
// ---------------------------------------------------------------------------

export async function updatePartyAction(
  _prevState: PartyFormState,
  formData: FormData,
): Promise<PartyFormState> {
  const resolver = await createPageResolver();

  const id = formData.get("id") as string;
  const submittedUpdatedAt = formData.get("updatedAt") as string;

  const enrollment = readEnrollmentRolesAndRbe(formData);
  if ("error" in enrollment) return { error: enrollment.error };
  if ("fieldErrors" in enrollment) return { fieldErrors: enrollment.fieldErrors };

  const rawNotes = nullableString(formData.get("notes"));
  const formattedNotes = rawNotes;

  const input = {
    code: formData.get("code"),
    name: formData.get("name"),
    contactPerson: nullableString(formData.get("contactPerson")),
    email: nullableString(formData.get("email")),
    phone: nullableString(formData.get("phone")),
    taxId: nullableString(formData.get("taxId")),
    address1: nullableString(formData.get("address1")),
    address2: nullableString(formData.get("address2")),
    paymentTerms: nullableString(formData.get("paymentTerms")),
    notes: formattedNotes,
    isActive: formData.get("isActive") !== "false",
  };

  let result;
  try {
    result = await updateParty(resolver, id, input, submittedUpdatedAt, undefined, enrollment);
  } catch (error) {
    console.error("Failed to update organization:", error);
    return {
      error: enrollmentSaveFailure("organization"),
    };
  }

  if (!result.ok) {
    if ("fieldErrors" in result) {
      return { fieldErrors: result.fieldErrors };
    }
    if (result.error === "Conflict") {
      return {
        error:
          "This record was updated by someone else after you opened the form. Please reload the page to see the latest version before editing.",
      };
    }
    return { error: enrollmentResultMessage(result.error, "organization") };
  }

  revalidatePath("/master-data/parties");
  revalidatePath("/enrollment");
  revalidatePath(`/master-data/parties/${id}`);
  redirect(`/master-data/parties/${id}?notice=updated`);
}

// ---------------------------------------------------------------------------
// deactivatePartyAction
// ---------------------------------------------------------------------------

export async function deactivatePartyAction(
  _prevState: PartyFormState,
  formData: FormData,
): Promise<PartyFormState> {
  const id = formData.get("id") as string;
  if (!id || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) return { error: "This record is no longer available. Return to Data Management and refresh the list." };

  let result: Awaited<ReturnType<typeof deactivateParty>>;
  try {
    const resolver = await createPageResolver();
    result = await deactivateParty(resolver, id);
  } catch {
    return { error: "The organization could not be deactivated. Check your connection and try again." };
  }

  if (!result.ok) {
    return { error: enrollmentResultMessage(result.error, "organization") };
  }

  revalidatePath("/master-data/parties");
  revalidatePath("/enrollment");
  revalidatePath(`/master-data/parties/${id}`);
  redirect(`/master-data/parties/${id}?notice=deactivated`);
}

// ---------------------------------------------------------------------------
// addPartyRoleAction
// ---------------------------------------------------------------------------

export async function addPartyRoleAction(
  _prevState: PartyFormState,
  formData: FormData,
): Promise<PartyFormState> {
  const partyId = formData.get("partyId") as string;
  const role = formData.get("role") as string;

  if (!partyId || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(partyId)) return { error: "This organization is no longer available. Refresh Data Management." };
  let result: Awaited<ReturnType<typeof addPartyRole>>;
  try {
    const resolver = await createPageResolver();
    result = await addPartyRole(resolver, partyId, role);
  } catch {
    return { error: "The organization role could not be changed. Try again." };
  }

  if (!result.ok) {
    return { error: enrollmentResultMessage(result.error, "organization") };
  }

  revalidatePath(`/master-data/parties/${partyId}`);
  redirect(`/master-data/parties/${partyId}?notice=role-added`);
}

// ---------------------------------------------------------------------------
// removePartyRoleAction
// ---------------------------------------------------------------------------

export async function removePartyRoleAction(
  _prevState: PartyFormState,
  formData: FormData,
): Promise<PartyFormState> {
  const partyId = formData.get("partyId") as string;
  const roleRowId = formData.get("roleRowId") as string;

  if (!partyId || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(partyId)) return { error: "This organization is no longer available. Refresh Data Management." };
  let result: Awaited<ReturnType<typeof removePartyRole>>;
  try {
    const resolver = await createPageResolver();
    result = await removePartyRole(resolver, partyId, roleRowId);
  } catch {
    return { error: "The organization role could not be changed. Try again." };
  }

  if (!result.ok) {
    return { error: enrollmentResultMessage(result.error, "organization") };
  }

  revalidatePath(`/master-data/parties/${partyId}`);
  redirect(`/master-data/parties/${partyId}?notice=role-removed`);
}

import { randomUUID } from "node:crypto";
import { createServiceRoleClient } from "@/lib/supabase/server";
import { enqueueEmailDelivery } from "@/lib/email/enqueue";
import { validateContactPartyAttachments } from "@/lib/enrollment/contact-party";

function safeAttachmentFilename(value: string): string {
  const base = value.normalize("NFKC").replace(/[^a-zA-Z0-9._-]/g, "_").replace(/^\.+/, "").slice(0, 120);
  return base || "attachment";
}

export async function createContactPartyAttachmentUploadAction(formData: FormData): Promise<{ ok: true; path: string; token: string } | { ok: false; error: string }> {
  const resolver = await createPageResolver();
  const permission = await requirePermission(resolver, "parties.manage");
  if (permission.kind !== "authorized") return { ok: false, error: "You do not have permission to attach files to an organization email." };
  const filenameValue = formData.get("filename");
  const contentTypeValue = formData.get("contentType");
  const sizeValue = Number(formData.get("size"));
  if (typeof filenameValue !== "string" || typeof contentTypeValue !== "string") return { ok: false, error: "Choose a supported attachment and try again." };
  const filename = safeAttachmentFilename(filenameValue);
  const extension = filename.toLowerCase().match(/\.[^.]+$/)?.[0];
  const allowed: Record<string, string> = { ".pdf": "application/pdf", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" };
  if (!extension || allowed[extension] !== contentTypeValue || !Number.isFinite(sizeValue) || sizeValue <= 0 || sizeValue > 10 * 1024 * 1024) return { ok: false, error: "Choose a PDF, PNG, JPEG, or XLSX file up to 10 MiB." };
  const expiry = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString().slice(0, 10).replaceAll("-", "");
  const path = `staging/${expiry}/${permission.context.userId}/${randomUUID()}/${filename}`;
  // Use the service role only to mint a path-scoped upload capability after
  // the action has verified parties.manage and generated the owner-bound path.
  const client = createServiceRoleClient();
  const { data, error } = await client.storage.from("email-attachments").createSignedUploadUrl(path);
  if (error || !data?.token) return { ok: false, error: "The attachment upload could not be prepared. Try again." };
  return { ok: true, path: `email-attachments/${path}`, token: data.token };
}

export async function discardContactPartyAttachmentsAction(paths: string[]): Promise<{ ok: true } | { ok: false; error: string }> {
  const resolver = await createPageResolver();
  const permission = await requirePermission(resolver, "parties.manage");
  if (permission.kind !== "authorized") return { ok: false, error: "You do not have permission to remove organization email attachments." };
  if (!Array.isArray(paths) || paths.length > 5) return { ok: false, error: "The attachment list is invalid." };
  const userId = permission.context.userId;
  const owned = paths.filter((path) => {
    if (typeof path !== "string") return false;
    const parts = path.split("/");
    return parts.length === 6 && parts[0] === "email-attachments" && parts[1] === "staging" && /^\d{8}$/.test(parts[2]) && parts[3] === userId && /^[0-9a-f-]{36}$/i.test(parts[4]) && Boolean(parts[5]);
  });
  if (!owned.length) return { ok: true };
  const client = createServiceRoleClient();
  const { error } = await client.storage.from("email-attachments").remove(owned.map((path) => path.slice("email-attachments/".length)));
  return error ? { ok: false, error: "Some attachments could not be removed." } : { ok: true };
}

export async function contactPartyAction(
  _prevState: PartyFormState,
  formData: FormData,
): Promise<PartyFormState> {
  const resolver = await createPageResolver();
  const partyId = formData.get("partyId") as string;
  const requestId = formData.get("requestId");
  const message = nullableString(formData.get("message"));
  const subject = nullableString(formData.get("subject"));
  const cc = nullableString(formData.get("cc"));
  const ccRecipients = cc ? cc.split(",").map((s) => s.trim()).filter(Boolean) : [];
  if (ccRecipients.some((recipient) => !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipient))) {
    return { error: "Every CC recipient must be a valid email address." };
  }
  const templateKey = "contact_party_notification_v1";
  const templateCategory = "general";
  const attachmentPaths = formData.getAll("attachmentPaths").filter((v): v is string => typeof v === "string");
  if (attachmentPaths.length > 5) return { error: "You can attach up to 5 files." };
  const session = await resolver.getContext();
  if (session.kind !== "authorized") return { error: "You must be authenticated to perform this action." };
  const userId = session.context.userId;
  const admin = createServiceRoleClient();
  const references: Array<{ path: string; filename: string; contentType: string; size: number }> = [];
  const fileChecks: import("@/lib/enrollment/contact-party").ContactPartyEmailAttachment[] = [];
  for (const path of attachmentPaths) {
    const match = /^email-attachments\/staging\/(\d{8})\/([^/]+)\/([0-9a-f-]{36})\/([^/]+)$/i.exec(path);
    if (!match || match[2] !== userId || Number(match[1]) < Number(new Date().toISOString().slice(0, 10).replaceAll("-", ""))) return { error: "One or more attachments are no longer available. Upload them again." };
    const { data, error } = await admin.storage.from("email-attachments").download(path);
    if (error || !data) return { error: "One or more attachments are no longer available. Upload them again." };
    const content = Buffer.from(await data.arrayBuffer());
    const filename = match[4];
    const ext = filename.toLowerCase().match(/\.[^.]+$/)?.[0];
    const contentType = ext === ".pdf" ? "application/pdf" : ext === ".png" ? "image/png" : ext === ".jpg" || ext === ".jpeg" ? "image/jpeg" : ext === ".xlsx" ? "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" : "application/octet-stream";
    fileChecks.push({ filename, contentType, content });
    references.push({ path, filename, contentType, size: content.length });
  }
  const validation = validateContactPartyAttachments(fileChecks);
  if (!validation.ok) return { error: validation.error };

  const result = await contactParty(
    resolver,
    partyId,
    async (payload) => {
      const envelope = {
        partyId: payload.partyId, partyName: payload.partyName ?? "Organization", recipientEmail: payload.recipientEmail,
        recipientName: payload.recipientName, cc: ccRecipients, subject: payload.subject?.trim() || "Message from Dyna-Serv Operations",
        message: payload.optionalMessage ?? "", templateKey, templateVersion: "1", templateCategory,
        attachments: references,
      };
      return enqueueEmailDelivery(envelope, {
        idempotencyKey: `email:party:${partyId}:${typeof requestId === "string" && /^[a-zA-Z0-9_-]{1,80}$/.test(requestId) ? requestId : randomUUID()}`,
        correlationId: randomUUID(),
      });
    },
    message,
    {
      subject,
      templateKey,
      templateCategory,
      cc: ccRecipients.length > 0 ? ccRecipients : undefined,
      attachments: references,
    },
  );

  if (!result.ok) {
    return { error: result.error };
  }

  return { ok: true, deliveryId: result.deliveryId, status: result.status };
}
export type ContactPartyDeliveryStatus = "queued" | "sending" | "sent" | "delivered" | "bounced" | "complained" | "suppressed" | "failed";

export async function getContactPartyDeliveryStatusAction(deliveryId: string): Promise<{ ok: true; status: ContactPartyDeliveryStatus } | { ok: false; error: string }> {
  const resolver = await createPageResolver();
  const permission = await requirePermission(resolver, "parties.manage");
  if (permission.kind !== "authorized") return { ok: false, error: "You do not have permission to view this email status." };
  if (!/^[0-9a-f-]{36}$/i.test(deliveryId)) return { ok: false, error: "The email status is unavailable." };
  const admin = createServiceRoleClient();
  const { data, error } = await admin.from("email_deliveries").select("status,actor_user_id").eq("id", deliveryId).eq("actor_user_id", permission.context.userId).maybeSingle();
  if (error || !data) return { ok: false, error: "The email status is unavailable." };
  const allowed = ["queued", "sending", "sent", "delivered", "bounced", "complained", "suppressed", "failed"] as const;
  if (!allowed.includes(data.status as ContactPartyDeliveryStatus)) return { ok: false, error: "The email status is unavailable." };
  return { ok: true, status: data.status as ContactPartyDeliveryStatus };
}
