// Facility-logo reference resolution.
//
// specs/04-services-and-infrastructure/design.md §10.5.4 ("Backward
// compatibility — hard requirement") and §10.2's named path for a branding
// asset. Closes the "Logo in Supabase Storage" item of
// specs/00-steering/settings-page-audit-2026-12-11.md §5.4.
//
// `printTemplate.logoUrl` has always been a single string, and it has to stay
// one: existing installations hold a base64 `data:` URL inside the settings
// row, and §10.5.4 forbids a forced data migration. So the field now carries
// four possible shapes and this module is the one place that tells them
// apart. Every consumer — the settings form preview, the print pages, and the
// two PDF routes — resolves through here rather than pattern-matching the
// string itself, which is what let the PDF routes silently fall back to the
// bundled default for every data-URL logo before this.
//
// Pure and dependency-free on purpose: the classifier is unit-tested without
// a database or a Storage round trip, and client components can import
// `classifyLogoRef` without pulling Supabase into the browser bundle.

/** Bucket holding the facility logo (04 §10.1, migration 0094). */
export const BRANDING_BUCKET = "branding-assets";

/**
 * Object-path prefix for branding assets, per 04 §10.2:
 * `branding/general/{asset_uuid}/{sanitized-filename}`. The second segment is
 * the `system_settings` key the logo belongs to, not a resource UUID, because
 * a branding asset has no owning record.
 */
export const BRANDING_PATH_PREFIX = "branding/general/";

export type LogoRef =
  /** A `branding-assets` object path. Needs a signed URL before a browser can load it. */
  | { kind: "storage"; path: string }
  /** A legacy base64 payload held in the settings row. Renders as-is. */
  | { kind: "dataUrl"; value: string }
  /** A file bundled in `public/`, e.g. the built-in `/logo-hd.png`. */
  | { kind: "publicAsset"; path: string }
  /** An absolute http(s) URL an administrator typed in. Renders as-is. */
  | { kind: "externalUrl"; value: string }
  /** Explicitly cleared, or never set. The caller decides what to show instead. */
  | { kind: "none" };

/**
 * Classifies a stored `logoUrl` without touching the network.
 *
 * Order matters: a `data:` URL can be megabytes long and must be matched
 * before anything tries to treat it as a path, and the storage prefix is
 * checked before the generic leading-slash case so that a stored object path
 * is never mistaken for a `public/` asset.
 */
export function classifyLogoRef(logoUrl: string | null | undefined): LogoRef {
  const value = logoUrl?.trim();
  if (!value) return { kind: "none" };

  if (value.startsWith("data:")) return { kind: "dataUrl", value };
  if (value.startsWith(BRANDING_PATH_PREFIX)) return { kind: "storage", path: value };
  if (value.startsWith("http://") || value.startsWith("https://")) {
    return { kind: "externalUrl", value };
  }
  if (value.startsWith("/")) return { kind: "publicAsset", path: value };

  // A bare relative name such as `logo-hd.png`. The PDF routes have always
  // treated this as a `public/` file; keep that reading rather than guessing
  // it is a storage object, which would break existing settings rows.
  return { kind: "publicAsset", path: `/${value}` };
}

/**
 * The `public/`-relative filename for a bundled asset, with no leading slash —
 * the shape `readFile(path.join(process.cwd(), "public", ...))` needs.
 */
export function publicAssetFilename(ref: Extract<LogoRef, { kind: "publicAsset" }>): string {
  return ref.path.replace(/^\/+/, "");
}

/**
 * Builds the object path for a newly uploaded logo, per 04 §10.2. The
 * `asset_uuid` segment is new on every upload, which makes stored objects
 * immutable and is why replacing a logo has to delete the previous object
 * rather than overwrite it.
 */
export function brandingObjectPath(assetUuid: string, filename: string): string {
  return `${BRANDING_PATH_PREFIX}${assetUuid}/${sanitizeAssetFilename(filename)}`;
}

/**
 * §10.2: "strips path separators, control characters, and non-ASCII
 * characters and is truncated to 120 characters."
 *
 * The extension is preserved separately so truncation of a long name cannot
 * produce an extensionless object, which would leave the content type to be
 * guessed on download.
 */
export function sanitizeAssetFilename(filename: string): string {
  // eslint-disable-next-line no-control-regex
  const stripped = filename.replace(/[\u0000-\u001f\u007f-￿]/g, "").replace(/[\\/]/g, "");
  const cleaned = stripped.replace(/[^A-Za-z0-9._-]/g, "-").replace(/^[.-]+/, "");
  if (cleaned === "") return "logo";

  if (cleaned.length <= 120) return cleaned;

  const lastDot = cleaned.lastIndexOf(".");
  // Only treat a trailing dot group as an extension if it looks like one.
  if (lastDot > 0 && cleaned.length - lastDot <= 6) {
    const extension = cleaned.slice(lastDot);
    return cleaned.slice(0, 120 - extension.length) + extension;
  }
  return cleaned.slice(0, 120);
}
