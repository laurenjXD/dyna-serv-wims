import type { ReactNode } from "react";

export function KpiCardGroup({ children }: { children: ReactNode }) {
  return <div className="grid min-w-0 grid-cols-1 gap-gutter md:grid-cols-2 2xl:grid-cols-3">{children}</div>;
}
