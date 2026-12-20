"use client";

// Client-side interactive sections on the party detail page:
//   1. Role management (add / remove)
//   2. Contact Party modal composer
//
// Both sections run within the same component to keep related state co-located.
//
// Traceability:
//   specs/06-party-and-item-enrollment/design.md §5 (party_roles), §5a (Contact Party)
//   specs/00-steering/ui-ux-design-plan.md §9 (buttons, modals)

import { useActionState, useEffect, useId, useRef, useState } from "react";
import {
  addPartyRoleAction,
  removePartyRoleAction,
  contactPartyAction,
  deactivatePartyAction,
  getContactPartyDeliveryStatusAction,
} from "../_actions";
import type { PartyFormState } from "../_actions";
import type { PartyRoleRow } from "@/lib/db/queries/parties";
import { SearchableSelect } from "@/components/ui/SearchableSelect";
import { Modal } from "@/components/ui/Modal";
import { createContactPartyAttachmentUploadAction, discardContactPartyAttachmentsAction } from "../_actions";
import { createClient as createBrowserSupabaseClient } from "@/lib/supabase/client";

const PARTY_ROLES = [
  { value: "supplier", label: "Supplier" },
  { value: "customer", label: "Customer" },
  { value: "end_customer", label: "End Customer" },
  { value: "internal_supplies", label: "Internal Supplies" },
] as const;

const ROLE_DISPLAY_LABELS: Record<string, string> = {
  vendor: "Vendor",
  supplier: "Supplier",
  customer: "Customer",
  end_customer: "End Customer",
  internal_supplies: "Internal Supplies",
};

// ---------------------------------------------------------------------------
// Role tag with remove button
// ---------------------------------------------------------------------------

function RoleTag({
  partyId,
  role,
  canManage,
}: {
  partyId: string;
  role: PartyRoleRow;
  canManage: boolean;
}) {
  const [state, formAction, isPending] = useActionState(
    removePartyRoleAction,
    {},
  );

  return (
    <span className="inline-flex items-center gap-1 rounded-sm bg-surface-light-grey px-3 py-1">
      <span className="font-label text-label text-on-surface">
        {ROLE_DISPLAY_LABELS[role.role] ?? role.role.replace(/_/g, " ")}
      </span>
      {canManage && (
        <form action={formAction}>
          <input type="hidden" name="partyId" value={partyId} />
          <input type="hidden" name="roleRowId" value={role.id} />
          <button
            type="submit"
            disabled={isPending}
            aria-label={`Remove ${role.role} role`}
            className="ml-1 flex h-11 w-11 items-center justify-center rounded text-text-grey hover:text-status-held focus:outline-hidden focus:ring-2 focus:ring-status-held disabled:opacity-50"
          >
            ×
          </button>
        </form>
      )}
      {state.error && (
        <span className="font-body text-body-sm text-brand-red" role="alert">
          {state.error}
        </span>
      )}
    </span>
  );
}

// ---------------------------------------------------------------------------
// Add Role form
// ---------------------------------------------------------------------------

function AddRoleForm({
  partyId,
  existingRoles,
}: {
  partyId: string;
  existingRoles: string[];
}) {
  const [state, formAction, isPending] = useActionState(addPartyRoleAction, {});
  const availableRoles = PARTY_ROLES.filter(
    (r) => !existingRoles.includes(r.value),
  );

  if (availableRoles.length === 0) return null;

  return (
    <form action={formAction} className="flex items-end gap-2">
      <input type="hidden" name="partyId" value={partyId} />
      <div>
        <label
          htmlFor="role-select"
          className="block font-label text-label text-on-surface"
        >
          Add Role
        </label>
        <SearchableSelect
          id="role-select"
          name="role"
          required
          className="mt-1 h-11 rounded border border-outline-variant/30 bg-surface-white px-3 font-body text-body-md text-on-surface focus:outline-hidden focus:ring-2 focus:ring-brand-navy"
        >
          <option value="">Select role…</option>
          {availableRoles.map(({ value, label }) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </SearchableSelect>
      </div>
      <button
        type="submit"
        disabled={isPending}
        className="flex h-11 items-center justify-center rounded bg-brand-navy px-4 font-label text-label text-surface-white hover:opacity-90 active:scale-[0.97] focus:outline-hidden focus:ring-2 focus:ring-brand-red disabled:opacity-50"
      >
        {isPending ? "Adding…" : "Add"}
      </button>
      {state.error && (
        <p role="alert" className="font-body text-body-sm text-brand-red">
          {state.error}
        </p>
      )}
    </form>
  );
}

// ---------------------------------------------------------------------------
// Contact Party Email Composer Modal
// ---------------------------------------------------------------------------

import {
  EMAIL_TEMPLATES,
  generateBrandedEmailHtml,
} from "@/lib/notifications/email-composer-templates";
import {
  Mail,
  Paperclip,
  X,
} from "@/components/ui/icons";

function ContactPartyModal({ partyId, partyName = "Partner Organization", partyEmail, contactPerson, onClose }: { partyId: string; partyName?: string; partyEmail?: string; contactPerson?: string; onClose: () => void }) {
  const [state, formAction, isPending] = useActionState(contactPartyAction, {});
  const [deliveryStatus, setDeliveryStatus] = useState("queued");
  const submissionKey = useId().replace(/:/g, "");
  const custom = EMAIL_TEMPLATES.find((item) => item.id === "custom_message")!;
  const [selectedTemplateId, setSelectedTemplateId] = useState(custom.id);
  const [subject, setSubject] = useState(custom.defaultSubject);
  const [message, setMessage] = useState(custom.defaultBody);
  const [cc, setCc] = useState("");
  const [showCc, setShowCc] = useState(false);
  const [preview, setPreview] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [paths, setPaths] = useState<Array<{ path: string; name: string; size: number }>>([]);
  const [confirm, setConfirm] = useState<"close" | "template" | null>(null);
  const [pendingTemplate, setPendingTemplate] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState("");
  const [uploading, setUploading] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const hadConfirmation = useRef(false);
  const selected = EMAIL_TEMPLATES.find((item) => item.id === selectedTemplateId) ?? custom;
  const html = generateBrandedEmailHtml({ partyName, contactPerson, subject, templateCategory: selected.category, messageBody: message, attachmentNames: paths.map((file) => file.name) });
  const isEdited = dirty || paths.length > 0;

  const openConfirmation = (kind: "close" | "template") => setConfirm(kind);
  const dismissConfirmation = () => {
    setConfirm(null);
    setPendingTemplate(null);
  };

  useEffect(() => {
    if (!state.ok || !state.deliveryId) return;
    let active = true;
    let attempts = 0;
    let timer: number | undefined;
    const refresh = async () => {
      const result = await getContactPartyDeliveryStatusAction(state.deliveryId!);
      if (active && result.ok) {
        setDeliveryStatus(result.status);
        if (["delivered", "bounced", "complained", "suppressed", "failed"].includes(result.status) && timer !== undefined) window.clearInterval(timer);
      }
    };
    void refresh();
    timer = window.setInterval(() => { attempts += 1; if (attempts >= 24) window.clearInterval(timer); else void refresh(); }, 5000);
    return () => { active = false; if (timer !== undefined) window.clearInterval(timer); };
  }, [state.ok, state.deliveryId]);

  useEffect(() => {
    if (confirm !== null) {
      hadConfirmation.current = true;
      const firstAction = document.querySelector('[role="alertdialog"] button');
      if (firstAction instanceof HTMLButtonElement) firstAction.focus();
      return;
    }
    if (hadConfirmation.current) {
      hadConfirmation.current = false;
      const parentDialog = document.querySelector('[data-email-composer]')?.closest('[role="dialog"]');
      if (parentDialog instanceof HTMLElement) parentDialog.focus();
    }
  }, [confirm]);

  const requestClose = () => {
    if (isEdited && !state.ok) openConfirmation("close");
    else onClose();
  };
  const discardAndClose = async () => {
    if (paths.length) await discardContactPartyAttachmentsAction(paths.map((file) => file.path));
    setConfirm(null);
    onClose();
  };
  const applyTemplate = (templateId: string) => {
    const template = EMAIL_TEMPLATES.find((item) => item.id === templateId);
    if (!template) return;
    setSelectedTemplateId(template.id);
    setSubject(template.defaultSubject);
    setMessage(template.defaultBody);
    setDirty(false);
    setConfirm(null);
    setPendingTemplate(null);
  };
  const selectTemplate = (templateId: string) => {
    if (isEdited && templateId !== selectedTemplateId) {
      setPendingTemplate(templateId);
      openConfirmation("template");
      return;
    }
    applyTemplate(templateId);
  };
  const addFiles = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []);
    event.target.value = "";
    if (!files.length) return;
    if (paths.length + files.length > 5) { setUploadError("You can attach up to 5 files."); return; }
    if (paths.reduce((sum, file) => sum + file.size, 0) + files.reduce((sum, file) => sum + file.size, 0) > 20 * 1024 * 1024) { setUploadError("Attachments exceed the 20 MiB total size limit."); return; }
    setUploading(true); setUploadError("");
    const uploaded: Array<{ path: string; name: string; size: number }> = [];
    try {
      const supabase = createBrowserSupabaseClient();
      for (const file of files) {
        if (file.size > 10 * 1024 * 1024) throw new Error(`File "${file.name}" exceeds the maximum 10 MiB size limit.`);
        const extension = file.name.toLowerCase().match(/\.[^.]+$/)?.[0];
        const acceptedTypes: Record<string, string> = { ".pdf": "application/pdf", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" };
        if (!extension || acceptedTypes[extension] !== file.type || file.size === 0) throw new Error(`File "${file.name}" must be a valid PDF, PNG, JPEG, or XLSX file.`);
        const metadata = new FormData();
        metadata.set("filename", file.name);
        metadata.set("contentType", file.type);
        metadata.set("size", String(file.size));
        const signed = await createContactPartyAttachmentUploadAction(metadata);
        if (!signed.ok) throw new Error(signed.error);
        const objectPath = signed.path.slice("email-attachments/".length);
        const { error } = await supabase.storage.from("email-attachments").uploadToSignedUrl(objectPath, signed.token, file, { contentType: file.type, upsert: false });
        if (error) throw new Error(`Attachment "${file.name}" could not be uploaded. Try again.`);
        uploaded.push({ path: signed.path, name: file.name, size: file.size });
      }
      setPaths((current) => [...current, ...uploaded]);
      if (uploaded.length) setDirty(true);
    } catch (error) {
      if (uploaded.length) await discardContactPartyAttachmentsAction(uploaded.map((item) => item.path));
      setUploadError(error instanceof Error ? error.message : "An attachment could not be uploaded. Try again.");
    } finally { setUploading(false); }
  };

  return (
    <Modal isOpen onClose={requestClose} title="New Message" ariaLabel="New Message" size="md" closeOnBackdropClick={false} showCloseButton={false} className="max-w-2xl" >
      <div data-email-composer className="relative max-w-2xl flex min-h-0 flex-1 flex-col">
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <div className="min-w-0 text-sm"><div><span className="text-text-secondary">To </span><strong>{contactPerson || partyName}</strong> <span className="text-text-secondary">&lt;{partyEmail}&gt;</span></div><div className="mt-1 text-text-secondary">From Dyna-Serv Operations</div></div>
          <button type="button" aria-label="Close composer" onClick={requestClose} className="flex h-11 w-11 items-center justify-center rounded-md hover:bg-surface-light-grey focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-brand-navy"><X size={17} /></button>
        </div>
        {state.ok ? <div role="status" aria-live="polite" className="p-6 text-center"><h3 className="font-heading text-title-md font-bold">{deliveryStatus === "delivered" ? `Email delivered to ${partyName}` : deliveryStatus === "sent" ? `Email sent to ${partyName}` : deliveryStatus === "failed" || deliveryStatus === "bounced" || deliveryStatus === "suppressed" ? `Email could not be delivered to ${partyName}` : deliveryStatus === "complained" ? "The recipient reported this email as unwanted." : deliveryStatus === "sending" ? `Email is being sent to ${partyName}` : `Email queued for sending to ${partyName}`}</h3><p className="mt-2 text-sm text-text-secondary">{deliveryStatus === "sent" ? "Provider accepted the message. Delivery confirmation is pending." : deliveryStatus === "delivered" ? "The email provider confirmed delivery." : deliveryStatus === "failed" || deliveryStatus === "bounced" || deliveryStatus === "suppressed" ? "Review the organization email address before trying again." : deliveryStatus === "complained" ? "Do not resend this message to the same recipient." : "You can close this message. Delivery status may update after processing."}</p><button type="button" onClick={onClose} className="mt-4 h-11 rounded-lg bg-brand-navy px-6 font-semibold text-white">Done</button></div> : <>
          <form id="email-dispatch-form" action={formAction} className="min-h-0 flex-1 overflow-y-auto px-4 py-3 sm:px-5">
            <input type="hidden" name="partyId" value={partyId} />
            <input type="hidden" name="requestId" value={submissionKey} />
            <input type="hidden" name="templateKey" value={selectedTemplateId} />
            {paths.map((file) => <input key={file.path} type="hidden" name="attachmentPaths" value={file.path} />)}
            <div className="mb-2 flex items-center gap-2"><button type="button" aria-label="Cc" aria-expanded={showCc} onClick={() => setShowCc((value) => !value)} className="min-h-11 rounded px-2 text-sm text-brand-navy underline">Cc</button><span className="text-sm text-text-secondary">{partyEmail}</span></div>
            {showCc && <div className="border-b border-border py-2"><label htmlFor="party-email-cc" className="mr-2 text-sm text-text-secondary">Cc</label><input id="party-email-cc" name="cc" value={cc} onChange={(event) => { setCc(event.target.value); setDirty(true); }} className="min-h-11 w-full bg-transparent text-sm outline-none" placeholder="Add recipients, separated by commas" /></div>}
            <div className="grid gap-2 border-b border-border py-2 sm:grid-cols-[7rem_1fr] sm:items-center"><label htmlFor="email-template" className="text-sm text-text-secondary">Template</label><select id="email-template" aria-label="Message template" value={selectedTemplateId} onChange={(event) => selectTemplate(event.target.value)} className="min-h-11 bg-transparent text-sm">{EMAIL_TEMPLATES.map((template) => <option key={template.id} value={template.id}>{template.name}</option>)}</select></div>
            <div className="grid gap-2 border-b border-border py-2 sm:grid-cols-[7rem_1fr] sm:items-center"><label htmlFor="email-subject" className="text-sm text-text-secondary">Subject</label><input id="email-subject" name="subject" value={subject} onChange={(event) => { setSubject(event.target.value); setDirty(true); }} className="min-h-11 w-full bg-transparent text-sm outline-none" /></div>
            <label htmlFor="email-message" className="sr-only">Message</label>
            {preview ? <div className="my-3 overflow-hidden rounded border border-border"><iframe title="Email preview" srcDoc={html} sandbox="" className="h-80 w-full border-0" /></div> : <textarea id="email-message" name="message" aria-label="Message" value={message} onChange={(event) => { setMessage(event.target.value); setDirty(true); }} rows={9} className="mt-2 min-h-56 w-full resize-y bg-transparent p-2 text-sm leading-6 outline-none focus-visible:ring-2 focus-visible:ring-brand-navy" />}
            {paths.length > 0 && <ul aria-label="Attachments" className="my-2 flex flex-wrap gap-2">{paths.map((file) => <li key={file.path} className="flex items-center gap-2 rounded border border-border px-3 py-2 text-sm">{file.name}<span className="text-text-secondary">{(file.size / 1024).toFixed(0)} KB</span><button type="button" aria-label={`Remove ${file.name}`} onClick={async () => { await discardContactPartyAttachmentsAction([file.path]); setPaths((current) => current.filter((item) => item.path !== file.path)); }} className="min-h-11 min-w-11">×</button></li>)}</ul>}
            {uploadError && <p role="alert" className="text-sm text-brand-red">{uploadError}</p>}
            {state.error && <p role="alert" className="text-sm text-brand-red">{state.error}</p>}
            <input ref={fileInput} type="file" aria-label="Attachments" multiple accept=".pdf,.png,.jpg,.jpeg,.xlsx" onChange={addFiles} className="sr-only" />
            <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-border pt-3"><button type="button" onClick={() => fileInput.current?.click()} disabled={uploading} className="inline-flex min-h-11 items-center gap-2 rounded border border-border px-3 text-sm"><Paperclip size={16} />{uploading ? "Uploading…" : "Attach files"}</button><button type="button" onClick={() => setPreview((value) => !value)} className="min-h-11 rounded px-3 text-sm">{preview ? "Edit" : "Preview"}</button></div>
          </form>
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border bg-surface-light-grey/40 px-4 py-3"><button type="button" onClick={requestClose} className="min-h-11 px-3 text-sm text-text-secondary">Discard draft</button><button type="submit" form="email-dispatch-form" disabled={isPending || uploading} className="inline-flex min-h-11 items-center gap-2 rounded-full bg-brand-navy px-6 font-semibold text-white disabled:opacity-50"><Mail size={16} />{isPending ? "Queueing…" : "Send email"}</button></div>
        </>}
        {confirm && <div className="absolute inset-0 z-10 flex items-center justify-center bg-black/40 p-4"><div role="alertdialog" aria-modal="true" aria-label={confirm === "template" ? "Replace current message?" : "Discard unsent message?"} onKeyDown={(event) => { if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); dismissConfirmation(); } else if (event.key === "Tab") { const buttons = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>("button")); const first = buttons[0]; const last = buttons[buttons.length - 1]; if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); } else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); } } }} className="w-full max-w-sm rounded-xl bg-surface p-5 shadow-xl"><p className="font-semibold">{confirm === "template" ? "Replace the current message?" : "Discard unsent message?"}</p><p className="mt-2 text-sm text-text-secondary">{confirm === "template" ? "This replaces the subject and message with the selected template." : "Your unsent changes and attachments will be removed."}</p><div className="mt-4 flex justify-end gap-2"><button type="button" autoFocus onClick={dismissConfirmation} className="min-h-11 px-3">Keep editing</button><button type="button" onClick={() => confirm === "template" && pendingTemplate ? applyTemplate(pendingTemplate) : void discardAndClose()} className="min-h-11 rounded bg-brand-navy px-4 text-white">{confirm === "template" ? "Replace message" : "Discard"}</button></div></div></div>}
      </div>
    </Modal>
  );
}
// PartyDetailActions — exported composite component
// ---------------------------------------------------------------------------

export interface PartyDetailActionsProps {
  partyId: string;
  partyName?: string;
  partyEmail?: string;
  contactPerson?: string;
  roles: PartyRoleRow[];
  canManage: boolean;
  hasEmail: boolean;
}

export function PartyDetailActions({
  partyId,
  partyName,
  partyEmail,
  contactPerson,
  roles,
  canManage,
  hasEmail,
}: PartyDetailActionsProps) {
  const [showContactModal, setShowContactModal] = useState(false);

  return (
    <>
      {/* Business Roles section */}
      <section aria-labelledby="roles-heading">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h3
            id="roles-heading"
            className="font-heading font-semibold text-data-display text-on-surface"
          >
            Business Roles
          </h3>
          {canManage && hasEmail && (
            <button
              type="button"
              onClick={() => setShowContactModal(true)}
              className="flex h-11 items-center gap-2 rounded-lg bg-brand-navy px-4 font-label text-label font-bold text-surface-white hover:bg-brand-royal-blue active:scale-[0.97] focus:outline-hidden focus:ring-2 focus:ring-brand-red transition-all"
            >
              <Mail size={16} />
              <span>Contact Organization</span>
            </button>
          )}
        </div>

        <div className="mt-3 flex flex-wrap gap-2">
          {roles.length === 0 ? (
            <p className="font-body text-body-md text-text-grey">
              No business roles assigned.
            </p>
          ) : (
            roles.map((role) => (
              <RoleTag
                key={role.id}
                partyId={partyId}
                role={role}
                canManage={canManage}
              />
            ))
          )}
        </div>

        {canManage && roles.length === 0 && (
          <p className="mt-3 font-body text-body-sm text-text-grey">
            Assign business roles from Edit Organization.
          </p>
        )}
      </section>

      {/* Contact Party modal */}
      {showContactModal && (
        <ContactPartyModal
          partyId={partyId}
          partyName={partyName}
          partyEmail={partyEmail}
          contactPerson={contactPerson}
          onClose={() => setShowContactModal(false)}
        />
      )}
    </>
  );
}

// ---------------------------------------------------------------------------
// DeactivatePartySection — self-contained client component, importable from
// server component pages.
// ---------------------------------------------------------------------------

export function DeactivatePartySection({ partyId }: { partyId: string }) {
  const [state, formAction, isPending] = useActionState<PartyFormState, FormData>(
    deactivatePartyAction,
    {},
  );
  const [confirmed, setConfirmed] = useState(false);

  if (state.ok) {
    return (
      <p role="status" className="font-body text-body-md text-status-available">
        Organization deactivated. Refresh this page to see the updated status.
      </p>
    );
  }

  return (
    <div>
      {!confirmed ? (
        <button
          type="button"
          onClick={() => setConfirmed(true)}
          className="flex h-11 items-center justify-center rounded border border-status-held px-4 font-label text-label text-status-held hover:bg-status-held/5 active:scale-[0.97] focus:outline-hidden focus:ring-2 focus:ring-status-held"
        >
          Deactivate Organization
        </button>
      ) : (
        <form action={formAction} className="flex flex-wrap items-center gap-3">
          <input type="hidden" name="id" value={partyId} />
          <p className="font-body text-body-md text-on-surface">
            Deactivate this organization? This cannot be undone through this form.
          </p>
          <button
            type="button"
            onClick={() => setConfirmed(false)}
            className="flex h-11 items-center px-2 font-label text-label text-text-grey underline focus:outline-hidden focus:ring-2 focus:ring-brand-navy"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={isPending}
            className="flex h-11 items-center justify-center rounded-lg bg-primary px-5 font-label text-label font-semibold tracking-wide text-surface-white shadow-xs transition-all hover:brightness-95 active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-50 focus:outline-hidden focus:ring-2 focus:ring-primary focus:ring-offset-2"
          >
            {isPending ? "Deactivating…" : "Confirm Deactivate"}
          </button>
        </form>
      )}
      {state.error && (
        <p role="alert" className="mt-2 font-body text-body-sm text-brand-red">
          {state.error}
        </p>
      )}
    </div>
  );
}
