// Lot group card for the receiving loop. Blind count: the expected quantity
// is deliberately not a prop, so it can never be shown before counting.

"use client";

import { useId } from "react";
import { FloorActionButton } from "./FloorActionButton";
import { FloorStatusLabel, type FloorStatusTone } from "./FloorStatusLabel";
import { floorLabels } from "./scan-flow-copy";

export interface LotGroupCardProps {
  lotNumber: string;
  destination: string;
  blindCount: { state: "not_counted" | "counted"; count?: number; unit?: string };
  pallets: { scanned: number; total?: number };
  status?: { label: string; tone?: FloorStatusTone };
  primaryAction: { label: string; onPress: () => void; disabled?: boolean };
  secondaryAction?: { label: string; onPress: () => void };
}

export function LotGroupCard({
  lotNumber,
  destination,
  blindCount,
  pallets,
  status,
  primaryAction,
  secondaryAction,
}: LotGroupCardProps) {
  const headingId = useId();
  const counted = blindCount.state === "counted" && blindCount.count !== undefined;
  return (
    <article
      aria-labelledby={headingId}
      data-testid="lot-group-card"
      data-surface="floor"
      className="flex w-full min-w-0 flex-col gap-3 rounded-2xl border border-border bg-surface p-4 shadow-elevation-2"
    >
      <h3
        id={headingId}
        data-testid="lot-group-number"
        className="wrap-break-word font-mono text-mono-lg font-semibold text-heading"
      >
        {lotNumber}
      </h3>
      {status ? (
        <div>
          <FloorStatusLabel tone={status.tone ?? "neutral"} label={status.label} testId="lot-group-status" />
        </div>
      ) : null}
      <dl className="grid grid-cols-1 gap-2">
        <div className="flex min-w-0 flex-wrap gap-x-2">
          <dt className="text-body-md font-bold text-text-primary">{floorLabels.destination}</dt>
          <dd className="min-w-0 wrap-break-word text-body-md text-text-primary">{destination}</dd>
        </div>
        <div className="flex min-w-0 flex-wrap gap-x-2">
          <dt className="text-body-md font-bold text-text-primary">{floorLabels.counted}</dt>
          <dd data-testid="lot-group-blind-count" className="min-w-0 wrap-break-word text-body-md text-text-primary">
            {counted
              ? `${blindCount.count}${blindCount.unit ? ` ${blindCount.unit}` : ""}`
              : floorLabels.notCountedYet}
          </dd>
        </div>
        <div className="flex min-w-0 flex-wrap gap-x-2">
          <dt className="text-body-md font-bold text-text-primary">{floorLabels.pallets}</dt>
          <dd data-testid="lot-group-pallets" className="min-w-0 wrap-break-word text-body-md text-text-primary">
            {pallets.total !== undefined
              ? `${pallets.scanned} of ${pallets.total} scanned`
              : `${pallets.scanned} scanned`}
          </dd>
        </div>
      </dl>
      {secondaryAction ? (
        <FloorActionButton
          variant="secondary"
          label={secondaryAction.label}
          onPress={secondaryAction.onPress}
          testId={`lot-group-secondary-${lotNumber}`}
        />
      ) : null}
      <FloorActionButton
        variant="primary"
        label={primaryAction.label}
        onPress={primaryAction.onPress}
        disabled={primaryAction.disabled}
        testId={`lot-group-primary-${lotNumber}`}
      />
    </article>
  );
}
