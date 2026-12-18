"use client";

import { useEffect, useRef } from "react";

/** Focuses the new panel after a top-level tab route change, without resetting query state. */
export function TabChangeScrollTarget({ navigationKey, targetId = "workspace-tab-content" }: { navigationKey: string; targetId?: string }) {
  const previousKey = useRef(navigationKey);

  useEffect(() => {
    const changed = previousKey.current !== navigationKey;
    previousKey.current = navigationKey;
    const hashRequested = window.location.hash === `#${targetId}`;
    if (!changed && !hashRequested) return;

    const target = document.getElementById(targetId);
    if (!target) return;
    const heading = target.querySelector<HTMLElement>("h1,h2,h3,h4,h5,h6");
    target.scrollIntoView({
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
      block: "start",
    });
    (heading ?? target).focus({ preventScroll: true });
    if (hashRequested) window.history.replaceState(window.history.state, "", `${window.location.pathname}${window.location.search}`);
  }, [navigationKey, targetId]);

  return null;
}
