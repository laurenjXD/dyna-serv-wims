import { describe, expect, it } from "vitest";
import {
  BRANDING_PATH_PREFIX,
  brandingObjectPath,
  classifyLogoRef,
  publicAssetFilename,
  sanitizeAssetFilename,
} from "../logo";

// specs/04-services-and-infrastructure/design.md §10.5.4 makes backward
// compatibility a hard requirement: an existing base64 data-URL logo must keep
// rendering with no migration. These tests are the guard on that promise.

describe("classifyLogoRef", () => {
  it("treats a blank, missing, or whitespace-only value as no logo", () => {
    expect(classifyLogoRef(undefined)).toEqual({ kind: "none" });
    expect(classifyLogoRef(null)).toEqual({ kind: "none" });
    expect(classifyLogoRef("")).toEqual({ kind: "none" });
    expect(classifyLogoRef("   ")).toEqual({ kind: "none" });
  });

  it("keeps a legacy data-URL logo renderable", () => {
    const dataUrl = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUg==";
    expect(classifyLogoRef(dataUrl)).toEqual({ kind: "dataUrl", value: dataUrl });
  });

  it("classifies a data URL before anything can read it as a path", () => {
    // A base64 payload can contain slashes, so ordering inside the classifier
    // is load-bearing rather than incidental.
    const withSlashes = "data:image/png;base64,iV/BORw0K/GgoAAAA=";
    expect(classifyLogoRef(withSlashes).kind).toBe("dataUrl");
  });

  it("recognises a branding-assets object path", () => {
    const path = `${BRANDING_PATH_PREFIX}3f1b5f0e-0f3a-4a1e-9c2b-7d0a1f2e3b4c/logo.png`;
    expect(classifyLogoRef(path)).toEqual({ kind: "storage", path });
  });

  it("recognises the built-in bundled default", () => {
    expect(classifyLogoRef("/logo-hd.png")).toEqual({ kind: "publicAsset", path: "/logo-hd.png" });
  });

  it("reads a bare relative name as a bundled asset, as the PDF routes always have", () => {
    expect(classifyLogoRef("logo-hd.png")).toEqual({ kind: "publicAsset", path: "/logo-hd.png" });
  });

  it("passes an absolute http(s) URL through untouched", () => {
    expect(classifyLogoRef("https://cdn.example.com/logo.png")).toEqual({
      kind: "externalUrl",
      value: "https://cdn.example.com/logo.png",
    });
  });

  it("does not mistake a storage path for a public asset", () => {
    // The storage prefix has no leading slash, so the generic path branch must
    // not claim it first.
    const path = `${BRANDING_PATH_PREFIX}abc/logo.png`;
    expect(classifyLogoRef(path).kind).toBe("storage");
  });
});

describe("publicAssetFilename", () => {
  it("strips the leading slash for readFile under public/", () => {
    expect(publicAssetFilename({ kind: "publicAsset", path: "/logo-hd.png" })).toBe("logo-hd.png");
  });
});

describe("sanitizeAssetFilename", () => {
  it("strips path separators so an upload cannot escape its prefix", () => {
    // Separators go first, then the leading dot group, so a traversal attempt
    // cannot survive as a relative segment.
    expect(sanitizeAssetFilename("../../etc/passwd.png")).toBe("etcpasswd.png");
    expect(sanitizeAssetFilename("a\\b/c.png")).toBe("abc.png");
  });

  it("strips control and non-ASCII characters per §10.2", () => {
    expect(sanitizeAssetFilename("lo\u0000goé.png")).toBe("logo.png");
  });

  it("replaces other unsafe characters rather than dropping them", () => {
    expect(sanitizeAssetFilename("my logo (final).png")).toBe("my-logo--final-.png");
  });

  it("never returns an empty name", () => {
    expect(sanitizeAssetFilename("...")).toBe("logo");
    expect(sanitizeAssetFilename("\u0000")).toBe("logo");
  });

  it("truncates to 120 characters while keeping the extension", () => {
    const long = `${"a".repeat(200)}.png`;
    const result = sanitizeAssetFilename(long);
    expect(result).toHaveLength(120);
    expect(result.endsWith(".png")).toBe(true);
  });
});

describe("brandingObjectPath", () => {
  it("builds the §10.2 path with a fresh asset uuid segment", () => {
    expect(brandingObjectPath("3f1b5f0e-0f3a-4a1e-9c2b-7d0a1f2e3b4c", "logo.png")).toBe(
      "branding/general/3f1b5f0e-0f3a-4a1e-9c2b-7d0a1f2e3b4c/logo.png",
    );
  });

  it("sanitizes the filename it is given", () => {
    expect(brandingObjectPath("uuid", "../logo.png")).toBe("branding/general/uuid/logo.png");
  });
});
