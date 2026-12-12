"use client";

import { useEffect } from "react";
import Link from "next/link";

export default function FloorRouteError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("Floor route failed to render", error);
  }, [error]);

  return (
    <main
      data-surface="floor"
      className="mx-auto flex min-h-[50vh] w-full max-w-2xl flex-col items-center justify-center gap-4 p-floor-padding text-center"
      role="alert"
    >
      <h1 className="font-heading text-headline-md font-bold text-heading">
        This warehouse task could not be loaded.
      </h1>
      <p className="max-w-lg font-body text-body-md text-text-secondary">
        The page data did not finish loading. Your work was not changed.
      </p>
      <div className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
        <button
          type="button"
          onClick={reset}
          className="min-h-16 rounded-full bg-primary px-6 font-label text-body-md font-bold text-surface-white active:bg-primary-hover focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
        >
          Try again
        </button>
        <Link
          href="/"
          className="inline-flex min-h-14 items-center justify-center rounded-full border-2 border-primary px-6 font-label text-body-md font-bold text-primary focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
        >
          Go to dashboard
        </Link>
      </div>
    </main>
  );
}
