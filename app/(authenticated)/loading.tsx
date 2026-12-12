"use client";

import { useEffect, useState } from "react";
import { Skeleton, SkeletonCard, SkeletonText } from "@/components/ui/Skeleton";

export default function AuthenticatedLoading() {
  const [isTakingLonger, setIsTakingLonger] = useState(false);

  useEffect(() => {
    const timeoutId = window.setTimeout(() => setIsTakingLonger(true), 10000);
    return () => window.clearTimeout(timeoutId);
  }, []);

  return (
    <main
      className="mx-auto flex min-h-[50vh] w-full max-w-5xl flex-col gap-6 p-6"
      role="status"
      aria-live="polite"
      aria-busy="true"
      aria-label="Loading your workspace"
    >
      <span className="sr-only">Loading your workspace…</span>
      <div aria-hidden="true" className="space-y-6">
        <div className="space-y-3">
          <Skeleton className="h-8 w-56" />
          <Skeleton className="h-4 w-full max-w-2xl" />
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          <SkeletonCard />
          <SkeletonCard />
        </div>
        <SkeletonText lines={5} />
      </div>
      {isTakingLonger && (
        <div role="alert" className="rounded-xl border border-status-pending/40 bg-status-pending/10 p-4">
          <p className="font-body text-body-md text-on-surface">
            Workspace is taking longer to load. Check your connection, then try again.
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-3 inline-flex min-h-11 items-center rounded-xl bg-brand-navy px-4 font-body text-body-md font-semibold text-surface-white hover:bg-brand-navy/90 focus:outline-hidden focus-visible:ring-2 focus-visible:ring-brand-navy"
          >
            Try again
          </button>
        </div>
      )}
    </main>
  );
}
