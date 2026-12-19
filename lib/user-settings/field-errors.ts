// Turns a ZodError into per-field messages so a settings form can mark the
// control that actually failed.
//
// Before this, `saveGeneralSettings`/`saveSecuritySettings` returned only
// `error.issues[0]?.message` — one generic sentence for a form with dozens of
// inputs, leaving the administrator to hunt for the offending field. See
// specs/00-steering/settings-page-audit-2026-12-11.md finding G10.

import type { ZodError } from "zod";

/** Dotted path -> message, e.g. `{ "facility.contactEmail": "Enter a valid email." }`. */
export type FieldErrors = Record<string, string>;

export function fieldErrorsFrom(error: ZodError): FieldErrors {
  const errors: FieldErrors = {};
  for (const issue of error.issues) {
    const path = issue.path.join(".");
    // Keep the first message per path: later issues on the same field are
    // usually downstream consequences of the first.
    if (path && !errors[path]) errors[path] = issue.message;
  }
  return errors;
}

/** A short summary for the form-level banner when individual fields are marked. */
export function summarizeFieldErrors(errors: FieldErrors): string {
  const count = Object.keys(errors).length;
  if (count === 0) return "Review the highlighted settings and try again.";
  return count === 1
    ? "One setting needs attention. Review the highlighted field and save again."
    : `${count} settings need attention. Review the highlighted fields and save again.`;
}
