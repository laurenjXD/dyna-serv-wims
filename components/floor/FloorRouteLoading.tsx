import { Skeleton, SkeletonText } from "@/components/ui/Skeleton";

export default function FloorRouteLoading() {
  return (
    <main
      data-surface="floor"
      className="mx-auto flex min-h-[50vh] w-full max-w-2xl flex-col gap-5 p-floor-padding"
      role="status"
      aria-live="polite"
      aria-label="Loading warehouse task"
    >
      <Skeleton surface="floor" className="h-8 w-48" />
      <Skeleton surface="floor" className="h-16 w-full rounded-2xl" />
      <SkeletonText surface="floor" lines={4} className="w-full" />
      <span className="sr-only">Loading warehouse task…</span>
    </main>
  );
}
