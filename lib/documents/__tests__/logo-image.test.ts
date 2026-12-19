import { describe, expect, it } from "vitest";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { loadDocumentLogo } from "../logo-image";

// The regression these tests exist for: both PDF routes resolved the logo with
// `template.logoUrl?.startsWith("/") ? ... : "logo-hd.png"`, so a base64 data
// URL — the only thing the Settings upload control has ever produced — took
// the bundled-default branch every time. The uploaded logo was silently
// absent from the inventory report and the acknowledgement receipt, and
// nothing failed or logged.
//
// specs/00-steering/settings-page-audit-2026-12-11.md §5.5.

/** A real 1x1 PNG, so the bytes that come back are genuinely decodable. */
const PNG_1X1_BASE64 =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";
/** A minimal JPEG header, enough to prove the format branch is taken. */
const JPEG_BASE64 = "/9j/4AAQSkZJRgABAQEAYABgAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAARCAABAAEDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/9oADAMBAAIRAxEAPwD3+iiigD//2Q==";

async function bundledDefaultBytes(): Promise<Uint8Array> {
  return new Uint8Array(await readFile(path.resolve(process.cwd(), "public", "logo-hd.png")));
}

function sameBytes(a: Uint8Array, b: Uint8Array): boolean {
  return a.length === b.length && a.every((byte, index) => byte === b[index]);
}

describe("loadDocumentLogo", () => {
  it("renders an uploaded PNG data URL instead of falling back", async () => {
    const result = await loadDocumentLogo(`data:image/png;base64,${PNG_1X1_BASE64}`);

    expect(result).not.toBeNull();
    expect(result!.format).toBe("png");
    // The decisive assertion: these are the uploaded bytes, not logo-hd.png.
    expect(sameBytes(result!.bytes, Buffer.from(PNG_1X1_BASE64, "base64"))).toBe(true);
    expect(sameBytes(result!.bytes, await bundledDefaultBytes())).toBe(false);
  });

  it("renders an uploaded JPEG data URL and reports the jpeg format", async () => {
    // The old code called embedPng unconditionally, so even a reachable JPEG
    // would have thrown into the silent catch.
    const result = await loadDocumentLogo(`data:image/jpeg;base64,${JPEG_BASE64}`);

    expect(result).not.toBeNull();
    expect(result!.format).toBe("jpeg");
    expect(sameBytes(result!.bytes, Buffer.from(JPEG_BASE64, "base64"))).toBe(true);
  });

  it("still serves the bundled default when no logo is set", async () => {
    const expected = await bundledDefaultBytes();
    for (const value of [undefined, null, ""]) {
      const result = await loadDocumentLogo(value);
      expect(result).not.toBeNull();
      expect(sameBytes(result!.bytes, expected)).toBe(true);
    }
  });

  it("still serves a public/ path logo, the one shape that always worked", async () => {
    const result = await loadDocumentLogo("/logo-hd.png");
    expect(result).not.toBeNull();
    expect(result!.format).toBe("png");
    expect(sameBytes(result!.bytes, await bundledDefaultBytes())).toBe(true);
  });

  it("falls back rather than throwing on a corrupt or unsupported data URL", async () => {
    const expected = await bundledDefaultBytes();
    for (const value of [
      "data:image/gif;base64,R0lGODlhAQABAAAAACw=", // pdf-lib cannot embed GIF
      "data:image/png,notbase64", // no base64 parameter
      "data:image/png;base64,", // empty payload
    ]) {
      const result = await loadDocumentLogo(value);
      expect(result).not.toBeNull();
      expect(sameBytes(result!.bytes, expected)).toBe(true);
    }
  });

  it("does not read outside public/ for a traversal path", async () => {
    // The previous inline code passed the stored value into path.join after
    // stripping one leading slash, with no containment check.
    const result = await loadDocumentLogo("/../../package.json");
    expect(result).not.toBeNull();
    expect(sameBytes(result!.bytes, await bundledDefaultBytes())).toBe(true);
  });

  it("does not fetch an absolute http(s) URL", async () => {
    // Deliberate: resolving these would let a settings value drive outbound
    // requests from the server during document generation.
    const result = await loadDocumentLogo("https://example.com/logo.png");
    expect(result).not.toBeNull();
    expect(sameBytes(result!.bytes, await bundledDefaultBytes())).toBe(true);
  });

  it("falls back for a branding-assets path when the public asset cannot be fetched", async () => {
    const result = await loadDocumentLogo("branding/general/some-uuid/logo.png");
    expect(result).not.toBeNull();
    expect(sameBytes(result!.bytes, await bundledDefaultBytes())).toBe(true);
  });
});
