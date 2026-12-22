import Link from "next/link";

export default function FloorRouteNotFound() {
  return (
    <main
      data-surface="floor"
      className="mx-auto flex min-h-[50vh] w-full max-w-2xl flex-col items-center justify-center gap-4 p-floor-padding text-center"
      role="status"
    >
      <h1 className="font-heading text-headline-md font-bold text-heading">
        This warehouse task is not available.
      </h1>
      <p className="max-w-lg font-body text-body-md text-text-secondary">
        The task may have been completed, removed, or the link may be out of date.
      </p>
      <Link
        href="/"
        className="inline-flex min-h-16 items-center justify-center rounded-full bg-primary px-6 font-label text-body-md font-bold text-surface-white active:bg-primary-hover focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
      >
        Go to dashboard
      </Link>
    </main>
  );
}
