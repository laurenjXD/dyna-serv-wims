"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { Tooltip } from "@/components/ui/Tooltip";

export function TableRowActionLink({
  href,
  label,
  tooltip,
  icon,
}: {
  href: string;
  label: string;
  tooltip: string;
  icon: ReactNode;
}) {
  return (
    <Tooltip content={tooltip}>
      <Link
        href={href}
        aria-label={label}
        className="inline-flex size-11 shrink-0 items-center justify-center rounded-lg border border-border bg-surface-white text-brand-navy shadow-xs transition-colors hover:border-brand-navy hover:bg-background focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-royal-blue"
      >
        {icon}
      </Link>
    </Tooltip>
  );
}
