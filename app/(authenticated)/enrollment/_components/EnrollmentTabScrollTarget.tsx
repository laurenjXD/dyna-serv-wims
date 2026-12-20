"use client";

import { useEffect, useRef } from "react";

/** Bring the newly selected Data Management view into view without changing its query state. */
export function EnrollmentTabScrollTarget({ navigationKey }: { navigationKey: string }) {
  const previousKey = useRef(navigationKey);

  useEffect(() => {
    if (previousKey.current === navigationKey) return;
    previousKey.current = navigationKey;

    const target = document.getElementById("enrollment-tab-content");
    if (!target) return;

    target.scrollIntoView({
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
      block: "start",
    });
    target.focus({ preventScroll: true });
  }, [navigationKey]);

  return null;
}
