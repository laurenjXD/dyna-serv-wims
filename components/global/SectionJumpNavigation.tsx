"use client";

import { useId, type MouseEvent } from "react";

export type SectionJumpTarget = { id: string; label: string };

/** In-page navigation that keeps the target heading visible below the app shell. */
export function SectionJumpNavigation({
  sections,
  label = "Sections",
  mode = "inline",
}: {
  sections: SectionJumpTarget[];
  label?: string;
  mode?: "inline" | "index";
}) {
  const selectId = useId();

  function focusTarget(id: string) {
    const target = document.getElementById(id);
    if (!target) return;
    const heading = target.matches("h1,h2,h3,h4,h5,h6")
      ? target
      : target.querySelector<HTMLElement>("h1,h2,h3,h4,h5,h6") ?? target;
    heading.focus({ preventScroll: true });
  }

  function handleLink(event: MouseEvent<HTMLAnchorElement>, id: string) {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
    event.preventDefault();
    window.history.pushState(null, "", `#${id}`);
    document.getElementById(id)?.scrollIntoView({
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
      block: "start",
    });
    focusTarget(id);
  }

  if (!sections.length) return null;
  return (
    <nav aria-label={label} className={`no-print ${mode === "index" ? "md:sticky md:top-20 md:self-start" : ""}`}>
      <label htmlFor={selectId} className="sr-only">{label}</label>
      <select
        id={selectId}
        className="min-h-11 w-full rounded-lg border border-border bg-surface-white px-3 text-body-md text-on-surface focus-visible:outline-2 focus-visible:outline-brand-navy md:hidden"
        defaultValue=""
        onChange={(event) => {
          if (event.target.value) {
            const id = event.target.value;
            window.history.pushState(null, "", `#${id}`);
            document.getElementById(id)?.scrollIntoView({
              behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
              block: "start",
            });
            focusTarget(id);
            event.target.value = "";
          }
        }}
      >
        <option value="">Jump to…</option>
        {sections.map((section) => <option key={section.id} value={section.id}>{section.label}</option>)}
      </select>
      <ul className={`hidden md:flex md:flex-col md:gap-1 ${mode === "index" ? "rounded-xl border border-border bg-surface-white p-2" : "md:flex-row md:flex-wrap md:gap-2"}`}>
        {sections.map((section) => (
          <li key={section.id}>
            <a
              href={`#${section.id}`}
              onClick={(event) => handleLink(event, section.id)}
              className="inline-flex min-h-11 items-center border-b-2 border-transparent px-3 text-sm font-semibold text-text-grey hover:border-brand-navy hover:text-on-surface focus-visible:outline-2 focus-visible:outline-brand-navy"
            >{section.label}</a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
