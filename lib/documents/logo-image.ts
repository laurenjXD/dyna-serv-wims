import { readFile } from "node:fs/promises";
import path from "node:path";
import { BRANDING_BUCKET, classifyLogoRef, publicAssetFilename } from "@/lib/user-settings/logo";

// Loads the facility logo as embeddable bytes for the PDF routes.
//
// Why this exists: both PDF routes resolved the logo with
//
//   const logoPath = template.logoUrl?.startsWith("/") ? template.logoUrl.slice(1) : "logo-hd.png";
//
// which treats `printTemplate.logoUrl` as a `public/` filename and nothing
// else. The Settings > General upload control has always produced a base64
// `data:` URL, and a `data:` URL does not start with "/" — so it took the
// `logo-hd.png` branch every single time. Every logo any administrator has
// uploaded has been silently absent from the inventory report and the
// acknowledgement receipt, with the fallback making it look intentional.
// Neither route failed or logged; the wrong image simply rendered.
//
// Found while drafting specs/04-services-and-infrastructure/design.md §10.5
// (see specs/00-steering/settings-page-audit-2026-12-11.md §5.5). This module
// resolves legacy data URLs, bundled public assets, and the public
// `branding-assets` storage path created by the approved 04 amendment.
//
// It also deliberately does not fetch absolute http(s) URLs. Doing so would
// give a settings value the power to make the server issue outbound requests
// to an arbitrary host during document generation, which is a new capability
// and a request-forgery surface, not a bug fix. Those fall back to the
// bundled default, exactly as they do today.

export type LogoImageFormat = "png" | "jpeg";

export interface LoadedLogoImage {
  bytes: Uint8Array;
  format: LogoImageFormat;
}

/** The logo shipped in `public/`, used whenever no usable override resolves. */
const BUNDLED_DEFAULT = "logo-hd.png";

function formatFromMimeType(mimeType: string): LogoImageFormat | null {
  const normalized = mimeType.trim().toLowerCase();
  if (normalized === "image/png") return "png";
  if (normalized === "image/jpeg" || normalized === "image/jpg") return "jpeg";
  return null;
}

function formatFromExtension(filename: string): LogoImageFormat | null {
  const extension = path.extname(filename).toLowerCase();
  if (extension === ".png") return "png";
  if (extension === ".jpg" || extension === ".jpeg") return "jpeg";
  return null;
}

/**
 * Decodes `data:image/png;base64,...`.
 *
 * Only base64 payloads are accepted. `pdf-lib` embeds PNG and JPEG only, so an
 * unsupported media type resolves to null and the caller falls back rather
 * than throwing inside document generation.
 */
function decodeDataUrl(value: string): LoadedLogoImage | null {
  const match = /^data:([^;,]+)(;[^,]*)?,(.*)$/s.exec(value);
  if (!match) return null;

  const [, mimeType, parameters, payload] = match;
  if (!parameters?.toLowerCase().includes("base64")) return null;

  const format = formatFromMimeType(mimeType);
  if (!format) return null;

  try {
    const bytes = Buffer.from(payload, "base64");
    if (bytes.length === 0) return null;
    return { bytes: new Uint8Array(bytes), format };
  } catch {
    return null;
  }
}

/**
 * Reads a file from `public/`, refusing anything that escapes it.
 *
 * `logoUrl` is administrator-controlled, and the previous code passed it
 * straight into `path.join` after stripping one leading slash, so a stored
 * value containing `..` would have read outside `public/`. Resolving and
 * checking containment costs nothing and removes the question.
 */
async function readPublicAsset(filename: string): Promise<Uint8Array | null> {
  const publicDirectory = path.resolve(process.cwd(), "public");
  const resolved = path.resolve(publicDirectory, filename);
  if (resolved !== publicDirectory && !resolved.startsWith(publicDirectory + path.sep)) {
    return null;
  }
  try {
    return new Uint8Array(await readFile(resolved));
  } catch {
    return null;
  }
}

async function loadBundledDefault(): Promise<LoadedLogoImage | null> {
  const bytes = await readPublicAsset(BUNDLED_DEFAULT);
  return bytes ? { bytes, format: "png" } : null;
}

async function loadStorageAsset(objectPath: string): Promise<LoadedLogoImage | null> {
  const baseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, "");
  if (!baseUrl) return null;

  const encodedPath = objectPath.split("/").map((segment) => encodeURIComponent(segment)).join("/");
  try {
    const response = await fetch(`${baseUrl}/storage/v1/object/public/${BRANDING_BUCKET}/${encodedPath}`);
    if (!response.ok) return null;
    const bytes = new Uint8Array(await response.arrayBuffer());
    const format = formatFromMimeType(response.headers.get("content-type") ?? "") ?? formatFromExtension(objectPath);
    return format && bytes.length > 0 ? { bytes, format } : null;
  } catch {
    return null;
  }
}

/**
 * Resolves `printTemplate.logoUrl` to bytes a PDF can embed.
 *
 * Returns the bundled default when the stored value is absent, unusable, or a
 * shape this module deliberately does not resolve — so a document always gets
 * a masthead. Returns null only when even the bundled default cannot be read,
 * which is the one case a caller should render without a logo.
 */
export async function loadDocumentLogo(logoUrl: string | null | undefined): Promise<LoadedLogoImage | null> {
  const ref = classifyLogoRef(logoUrl);

  switch (ref.kind) {
    case "dataUrl": {
      // The defect this module exists for: honour the uploaded image.
      return decodeDataUrl(ref.value) ?? (await loadBundledDefault());
    }
    case "publicAsset": {
      const filename = publicAssetFilename(ref);
      const format = formatFromExtension(filename);
      if (!format) return loadBundledDefault();
      const bytes = await readPublicAsset(filename);
      return bytes ? { bytes, format } : await loadBundledDefault();
    }
    case "storage":
      return (await loadStorageAsset(ref.path)) ?? (await loadBundledDefault());
    case "externalUrl":
    case "none":
      return loadBundledDefault();
  }
}
