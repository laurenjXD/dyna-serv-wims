// Three-part error: What happened / Why / Next action. Solid surface, red
// border, icon + visible labels (never colour alone).

"use client";

import { AlertTriangle, Ban, CloudOff, XCircle } from "@/components/ui/icons";
import { FloorActionButton } from "./FloorActionButton";
import { floorLabels } from "./scan-flow-copy";

export type ThreePartErrorIcon = "warning" | "wrong" | "blocked" | "offline";

export interface ThreePartErrorProps {
  what: string;
  why: string;
  next: string;
  icon?: ThreePartErrorIcon;
  action?: { label: string; onPress: () => void };
}

const icons = {
  warning: AlertTriangle,
  wrong: XCircle,
  blocked: Ban,
  offline: CloudOff,
};

export function ThreePartError({ what, why, next, icon = "warning", action }: ThreePartErrorProps) {
  const Icon = icons[icon];
  const parts: { label: string; text: string; testId: string }[] = [
    { label: floorLabels.whatHappened, text: what, testId: "error-what" },
    { label: floorLabels.why, text: why, testId: "error-why" },
    { label: floorLabels.nextAction, text: next, testId: "error-next" },
  ];
  return (
    <div
      role="alert"
      data-testid="three-part-error"
      data-surface="floor"
      data-error-icon={icon}
      className="flex w-full min-w-0 flex-col gap-3 rounded-2xl border-2 border-error bg-surface p-4"
    >
      <Icon aria-hidden="true" className="h-6 w-6 shrink-0 text-error" />
      {parts.map((part) => (
        <div key={part.testId} className="min-w-0">
          <p className="font-label text-body-md font-bold text-heading">{part.label}</p>
          <p data-testid={part.testId} className="wrap-break-word text-body-md text-text-primary">
            {part.text}
          </p>
        </div>
      ))}
      {action ? (
        <FloorActionButton
          variant="secondary"
          label={action.label}
          onPress={action.onPress}
          testId="error-recovery-action"
        />
      ) : null}
    </div>
  );
}
