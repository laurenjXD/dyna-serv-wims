// Compiles app/globals.css with the real Tailwind v4 pipeline and prints the
// resulting CSS to stdout.
//
// Why a standalone script: `@tailwindcss/node` installs Node module-resolution
// hooks via `module.registerHooks`, which Vitest's `vmThreads` pool does not
// allow. Tests therefore spawn this script in a plain Node process instead of
// importing the compiler in-process.
//
// Usage:
//   node scripts/compile-app-css.mjs "class-one class-two ..."
//
// The argument is the list of utility candidates to generate (Tailwind v4 only
// emits a utility whose candidate it has seen). It is passed through to
// `@source inline(...)` so the output does not depend on a scan of the repo.

import path from "node:path";
import { fileURLToPath } from "node:url";
import postcss from "postcss";
import tailwindcss from "@tailwindcss/postcss";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const APP_DIR = path.join(ROOT, "app");

const candidates = (process.argv[2] ?? "").trim();

const input = [
  `@import "./globals.css";`,
  candidates ? `@source inline("${candidates}");` : "",
]
  .filter(Boolean)
  .join("\n");

const result = await postcss([tailwindcss()]).process(input, {
  // Resolves `./globals.css` relative to app/ and roots Tailwind's own
  // source detection at the project root.
  from: path.join(APP_DIR, "__token-probe.css"),
});

process.stdout.write(result.css);
