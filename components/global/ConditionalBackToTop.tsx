"use client";

import { useEffect, useState } from "react";
import { ArrowUp } from "@/components/ui/icons";

/** Only appears on long dashboard layouts after the reader has travelled well into the page. */
export function ConditionalBackToTop() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    let frame = 0;
    const update = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const viewport = window.innerHeight;
        const longPage = document.documentElement.scrollHeight > viewport * 3;
        setVisible(longPage && window.scrollY >= viewport * 2);
      });
    };
    update();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(update);
    observer?.observe(document.body);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
      observer?.disconnect();
    };
  }, []);

  if (!visible) return null;
  return <button
    type="button"
    aria-label="Back to top"
    onClick={() => window.scrollTo({ top: 0, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" })}
    className="fixed right-4 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-40 inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-border bg-surface-white text-on-surface shadow-md focus-visible:outline-2 focus-visible:outline-brand-navy md:right-6 md:bottom-6"
  ><ArrowUp size={20} aria-hidden="true" /></button>;
}
