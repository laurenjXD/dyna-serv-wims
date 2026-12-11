// Internal helper: floor status is always icon + text, never colour alone.
// Solid surface. Edges use contrast-safe tokens (>=3:1); state is carried by
// icon shape and the text label.

import { Ban, CheckCircle2, Circle, Clock, ScanLine, type LucideIcon } from "@/components/ui/icons";

export type FloorStatusTone = "success" | "pending" | "held" | "neutral" | "current";

export interface FloorStatusLabelProps {
  tone: FloorStatusTone;
  label: string;
  icon?: LucideIcon;
  testId?: string;
}

const toneBorder: Record<FloorStatusTone, string> = {
  success: "border-status-success-strong",
  pending: "border-status-warning-strong",
  held: "border-error",
  neutral: "border-text-secondary",
  current: "border-primary",
};

const toneIconColor: Record<FloorStatusTone, string> = {
  success: "text-status-success-strong",
  pending: "text-status-warning-strong",
  held: "text-error",
  neutral: "text-text-primary",
  current: "text-primary",
};

const toneIcon: Record<FloorStatusTone, LucideIcon> = {
  success: CheckCircle2,
  pending: Clock,
  held: Ban,
  neutral: Circle,
  current: ScanLine,
};

export function FloorStatusLabel({ tone, label, icon, testId }: FloorStatusLabelProps) {
  const Icon = icon ?? toneIcon[tone];
  return (
    <span
      data-testid={testId}
      className={`inline-flex max-w-full min-w-0 items-center gap-2 rounded-full border-2 bg-surface px-3 py-1 font-label text-body-md font-bold uppercase text-text-primary ${toneBorder[tone]}`}
    >
      <Icon aria-hidden="true" className={`h-5 w-5 shrink-0 ${toneIconColor[tone]}`} />
      <span className="min-w-0 wrap-break-word">{label}</span>
    </span>
  );
}
