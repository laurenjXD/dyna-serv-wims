// Pick stop card. State and proof level are always icon + text.

import { AlertTriangle, Ban, Box, Boxes, ScanLine, ShieldCheck } from "@/components/ui/icons";
import type { LucideIcon } from "@/components/ui/icons";
import { FloorStatusLabel, type FloorStatusTone } from "./FloorStatusLabel";
import { floorLabels } from "./scan-flow-copy";

export type StopCardState =
  | "pending"
  | "current"
  | "confirmed"
  | "short"
  | "waiting_approval"
  | "blocked";

export interface StopCardProps {
  position: number;
  totalStops: number;
  locationLabel: string;
  palletId: string;
  itemName: string;
  lotNumber: string;
  count: number;
  unit?: string;
  proofLevel: "count" | "carton";
  state: StopCardState;
}

const stateMap: Record<StopCardState, { label: string; tone: FloorStatusTone; icon?: LucideIcon }> = {
  pending: { label: floorLabels.stopPending, tone: "neutral" },
  current: { label: floorLabels.stopCurrent, tone: "current", icon: ScanLine },
  confirmed: { label: floorLabels.stopConfirmed, tone: "success" },
  short: { label: floorLabels.stopShort, tone: "pending", icon: AlertTriangle },
  waiting_approval: { label: floorLabels.stopWaitingApproval, tone: "pending", icon: ShieldCheck },
  blocked: { label: floorLabels.stopBlocked, tone: "held", icon: Ban },
};

export function StopCard({
  position,
  totalStops,
  locationLabel,
  palletId,
  itemName,
  lotNumber,
  count,
  unit,
  proofLevel,
  state,
}: StopCardProps) {
  const isCurrent = state === "current";
  const mapped = stateMap[state];
  const ProofIcon = proofLevel === "carton" ? Box : Boxes;
  return (
    <article
      data-testid="stop-card"
      data-state={state}
      data-surface="floor"
      aria-current={isCurrent ? "step" : undefined}
      className={`flex w-full min-w-0 flex-col gap-3 rounded-2xl bg-surface p-4 shadow-elevation-2 ${
        isCurrent ? "border-2 border-primary" : "border border-border"
      }`}
    >
      <p className="wrap-break-word font-heading text-headline-sm font-bold text-heading">
        {`Stop ${position} of ${totalStops}`}
      </p>
      <div className="flex flex-wrap gap-2">
        <FloorStatusLabel tone={mapped.tone} label={mapped.label} icon={mapped.icon} testId="stop-card-state" />
        <span
          data-testid="stop-card-proof"
          className="inline-flex max-w-full min-w-0 items-center gap-2 rounded-full border-2 border-text-secondary bg-surface px-3 py-1 font-label text-body-md font-bold text-text-primary"
        >
          <ProofIcon aria-hidden="true" className="h-5 w-5 shrink-0" />
          <span className="min-w-0 wrap-break-word">
            {proofLevel === "carton" ? floorLabels.proofCarton : floorLabels.proofCount}
          </span>
        </span>
      </div>
      <p data-testid="stop-card-location" className="wrap-break-word font-mono text-mono-lg font-bold text-text-primary">
        {locationLabel}
      </p>
      <p data-testid="stop-card-item" className="min-w-0 wrap-break-word text-body-md text-text-primary">
        {itemName}
      </p>
      <dl className="grid grid-cols-1 gap-2">
        <div className="flex min-w-0 flex-wrap gap-x-2">
          <dt className="text-body-md font-bold text-text-primary">{floorLabels.pallet}</dt>
          <dd data-testid="stop-card-pallet" className="min-w-0 wrap-break-word font-mono text-mono-md text-text-primary">
            {palletId}
          </dd>
        </div>
        <div className="flex min-w-0 flex-wrap gap-x-2">
          <dt className="text-body-md font-bold text-text-primary">{floorLabels.lot}</dt>
          <dd data-testid="stop-card-lot" className="min-w-0 wrap-break-word font-mono text-mono-md text-text-primary">
            {lotNumber}
          </dd>
        </div>
      </dl>
      <p data-testid="stop-card-take" className="wrap-break-word font-heading text-data-display font-bold text-heading">
        {`Take ${count}${unit ? ` ${unit}` : ""}`}
      </p>
    </article>
  );
}
