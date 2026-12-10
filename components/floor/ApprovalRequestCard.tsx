// Approval request card (alternate pallet, discrepancy disposition).
// Self-approval is blocked in the UI; the server remains authoritative.

"use client";

import { Ban, CheckCircle2, Hourglass, ShieldCheck } from "@/components/ui/icons";
import type { LucideIcon } from "@/components/ui/icons";
import { FloorActionButton } from "./FloorActionButton";
import { FloorStatusLabel, type FloorStatusTone } from "./FloorStatusLabel";
import { ThreePartError, type ThreePartErrorIcon } from "./ThreePartError";
import { floorErrors, floorLabels, type ThreePartCopy } from "./scan-flow-copy";

export type ApprovalRequestStatus = "pending" | "approved" | "rejected" | "expired";

export interface ApprovalRequestCardProps {
  kind: "alternate_pallet" | "discrepancy_disposition";
  requestedBy: string;
  /** ISO timestamp, kept for the machine-readable <time> attribute. */
  requestedAt: string;
  /** Display string supplied by the parent to avoid locale bugs. */
  formattedRequestedAt: string;
  summary: string;
  details?: { label: string; value: string }[];
  status: ApprovalRequestStatus;
  canDecide: boolean;
  isOwnRequest: boolean;
  onApprove: () => void;
  onReject: () => void;
  busy?: boolean;
  error?: ThreePartCopy;
  errorIcon?: ThreePartErrorIcon;
}

const statusMap: Record<ApprovalRequestStatus, { label: string; tone: FloorStatusTone; icon: LucideIcon }> = {
  pending: { label: floorLabels.statusPending, tone: "pending", icon: ShieldCheck },
  approved: { label: floorLabels.statusApproved, tone: "success", icon: CheckCircle2 },
  rejected: { label: floorLabels.statusRejected, tone: "held", icon: Ban },
  expired: { label: floorLabels.statusExpired, tone: "neutral", icon: Hourglass },
};

export function ApprovalRequestCard({
  kind,
  requestedBy,
  requestedAt,
  formattedRequestedAt,
  summary,
  details,
  status,
  canDecide,
  isOwnRequest,
  onApprove,
  onReject,
  busy,
  error,
  errorIcon,
}: ApprovalRequestCardProps) {
  const mapped = statusMap[status];
  const pending = status === "pending";
  return (
    <article
      data-testid="approval-request-card"
      data-status={status}
      data-surface="floor"
      className="flex w-full min-w-0 flex-col gap-3 rounded-2xl border border-border bg-surface p-4 shadow-elevation-2"
    >
      <h3 className="wrap-break-word font-heading text-headline-sm font-semibold text-heading">
        {kind === "alternate_pallet"
          ? floorLabels.alternatePalletRequest
          : floorLabels.discrepancyDispositionRequest}
      </h3>
      <div>
        <FloorStatusLabel tone={mapped.tone} label={mapped.label} icon={mapped.icon} testId="approval-status" />
      </div>
      <p className="wrap-break-word text-body-md text-text-primary">{summary}</p>
      <p className="wrap-break-word text-body-md text-text-primary">
        {`${floorLabels.requestedBy} ${requestedBy}, `}
        <time dateTime={requestedAt}>{formattedRequestedAt}</time>
      </p>
      {details && details.length > 0 ? (
        <dl className="grid grid-cols-1 gap-2">
          {details.map((detail) => (
            <div key={detail.label} className="flex min-w-0 flex-wrap gap-x-2">
              <dt className="text-body-md font-bold text-text-primary">{detail.label}</dt>
              <dd className="min-w-0 wrap-break-word text-body-md text-text-primary">{detail.value}</dd>
            </div>
          ))}
        </dl>
      ) : null}
      {pending && isOwnRequest ? (
        <div data-testid="approval-own-request" className="flex flex-col gap-1">
          <p className="flex items-start gap-2 text-body-md font-bold text-text-primary">
            <Ban aria-hidden="true" className="h-5 w-5 shrink-0 text-error" />
            <span className="min-w-0 wrap-break-word">{floorLabels.ownRequest}</span>
          </p>
          <p data-testid="approval-next" className="wrap-break-word text-body-md text-text-primary">
            {floorErrors.selfApproval().next}
          </p>
        </div>
      ) : null}
      {pending && !isOwnRequest && !canDecide ? (
        <p
          data-testid="approval-waiting"
          className="flex items-start gap-2 text-body-md font-bold text-text-primary"
        >
          <ShieldCheck aria-hidden="true" className="h-5 w-5 shrink-0 text-status-warning-strong" />
          <span className="min-w-0 wrap-break-word">{floorLabels.waitingForSupervisor}</span>
        </p>
      ) : null}
      {!pending ? (
        <p data-testid="approval-next" className="wrap-break-word text-body-md text-text-primary">
          {status === "approved"
            ? floorLabels.nextApproved
            : status === "rejected"
              ? floorLabels.nextRejected
              : floorLabels.nextExpired}
        </p>
      ) : null}
      {error ? <ThreePartError what={error.what} why={error.why} next={error.next} icon={errorIcon} /> : null}
      {pending && !isOwnRequest && canDecide ? (
        <div className="flex flex-col gap-3" aria-busy={busy ? true : undefined}>
          <FloorActionButton variant="destructive" label={floorLabels.reject} onPress={onReject} disabled={busy} testId="approval-reject" />
          <FloorActionButton variant="secondary" label={floorLabels.approve} onPress={onApprove} disabled={busy} testId="approval-approve" />
        </div>
      ) : null}
    </article>
  );
}
