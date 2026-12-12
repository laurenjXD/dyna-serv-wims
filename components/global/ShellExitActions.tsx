import Link from "next/link";
import { signOutAction } from "@/app/(authenticated)/actions";

// Safe exits for blocking account states that have no other way out (for
// example, an account with no role assigned). Sign-out uses the same server
// action as the profile page so the session is cleared server-side.
export function ShellExitActions() {
  return (
    <div className="mt-4 flex flex-wrap items-center justify-center gap-3">
      <Link
        href="/"
        className="inline-flex min-h-11 items-center justify-center rounded border border-outline-variant px-5 font-label text-label uppercase tracking-wide text-brand-navy hover:bg-surface-container transition-colors"
      >
        Return home
      </Link>
      <form action={signOutAction}>
        <button
          type="submit"
          className="inline-flex min-h-11 items-center justify-center rounded bg-brand-navy px-5 font-label text-label uppercase tracking-wide text-surface-white hover:bg-brand-royal-blue transition-colors"
        >
          Sign out
        </button>
      </form>
    </div>
  );
}
