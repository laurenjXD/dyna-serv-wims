// Unit tests for lib/receiving/cipl-upload.ts's pure logic.
//
// Traceability: specs/04-services-and-infrastructure/design.md §10.2
// (object path convention, sanitized-filename rules) and §10.3 (upload
// flow step 2: validate declared MIME, extension, and size).

import { describe, expect, it } from "vitest";
import {
  sanitizeFilename,
  validateCiplFile,
  buildCiplObjectPath,
  CIPL_MAX_BYTES,
} from "../cipl-upload";

describe("sanitizeFilename", () => {
  it("strips path separators", () => {
    expect(sanitizeFilename("../../etc/passwd")).toBe(".._.._etc_passwd");
    expect(sanitizeFilename("a\\b\\c.pdf")).toBe("a_b_c.pdf");
  });

  it("strips control characters", () => {
    expect(sanitizeFilename("file\x00name.pdf")).toBe("filename.pdf");
  });

  it("strips non-ASCII characters", () => {
    expect(sanitizeFilename("CIPL-café-日本語.pdf")).toBe("CIPL-caf-.pdf");
  });

  it("truncates to 120 characters", () => {
    const long = "a".repeat(200) + ".pdf";
    const result = sanitizeFilename(long);
    expect(result.length).toBe(120);
  });

  it("falls back to 'file' when nothing survives sanitization", () => {
    expect(sanitizeFilename("日本語.pdf".slice(0, 3))).toBe("file");
  });
});

describe("validateCiplFile", () => {
  it("accepts every format the parser dispatches on", () => {
    for (const name of ["cipl.pdf", "cipl.xlsx", "cipl.xls", "cipl.csv", "CIPL.PDF"]) {
      expect(validateCiplFile({ name, size: 1024 })).toEqual({ ok: true });
    }
  });

  it("accepts PNG and JPEG for an attachment, but not for parsing", () => {
    expect(validateCiplFile({ name: "cipl.png", size: 1024 }, "attach")).toEqual({ ok: true });
    expect(validateCiplFile({ name: "cipl.jpeg", size: 1024 }, "attach")).toEqual({ ok: true });
    expect(validateCiplFile({ name: "cipl.png", size: 1024 }).ok).toBe(false);
  });

  // The validator used to check the client-declared MIME type while
  // parseCiplDocument dispatched on the extension, so a PDF declared text/csv
  // passed validation and was routed to the PDF reader.
  it("decides on the extension, not on a declared MIME type", () => {
    expect(validateCiplFile({ name: "cipl.pdf", size: 1024 })).toEqual({ ok: true });
    expect(validateCiplFile({ name: "cipl", size: 1024 }).ok).toBe(false);
    expect(validateCiplFile({ name: "cipl.pdf.zip", size: 1024 }).ok).toBe(false);
  });

  it("rejects an unsupported format", () => {
    const result = validateCiplFile({ name: "cipl.zip", size: 1024 });
    expect(result.ok).toBe(false);
  });

  // The old wording named PDF/PNG/JPEG only — the formats a .csv uploader
  // would be told to use instead of the one that actually works.
  it("names the accepted formats in its rejection", () => {
    const result = validateCiplFile({ name: "cipl.zip", size: 1024 });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toContain(".xlsx");
      expect(result.error).toContain("CSV");
      expect(result.error).toContain("PDF");
    }
  });

  it("rejects an empty file", () => {
    const result = validateCiplFile({ name: "cipl.pdf", size: 0 });
    expect(result.ok).toBe(false);
  });

  it("rejects a file exceeding the 10MB limit", () => {
    const result = validateCiplFile({ name: "cipl.pdf", size: CIPL_MAX_BYTES + 1 });
    expect(result.ok).toBe(false);
  });

  it("accepts a file exactly at the size limit", () => {
    expect(validateCiplFile({ name: "cipl.pdf", size: CIPL_MAX_BYTES })).toEqual({ ok: true });
  });
});

describe("buildCiplObjectPath", () => {
  it("builds the path per specs/04 §10.2: cipl/{wrr_id}/{upload_uuid}/{sanitized-filename}", () => {
    const path = buildCiplObjectPath(
      "11111111-1111-1111-1111-111111111111",
      "22222222-2222-2222-2222-222222222222",
      "packing list.pdf",
    );
    expect(path).toBe(
      "cipl/11111111-1111-1111-1111-111111111111/22222222-2222-2222-2222-222222222222/packing list.pdf",
    );
  });

  it("sanitizes the filename component", () => {
    const path = buildCiplObjectPath("wrr-1", "upload-1", "../evil.pdf");
    expect(path).toBe("cipl/wrr-1/upload-1/.._evil.pdf");
  });
});
