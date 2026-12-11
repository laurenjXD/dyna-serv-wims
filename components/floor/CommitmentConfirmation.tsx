// Commitment confirmation: the irreversible effect in one line directly above
// the primary button. Pessimistic: no optimistic state; the parent decides
// success after the server confirms.

"use client";

import { FloorActionButton } from "./FloorActionButton";
import { commitmentEffects, floorLabels } from "./scan-flow-copy";

export type CommitmentAction = "confirm_placement" | "dispatch" | "store";

export interface CommitmentConfirmationProps {
  action: CommitmentAction;
  effect: string;
  onConfirm: () => void;
  onCancel?: () => void;
  disabled?: boolean;
  busy?: boolean;
}

export interface CommitmentEffectParams {
  confirm_placement: Parameters<typeof commitmentEffects.confirm_placement>[0];
  dispatch: Parameters<typeof commitmentEffects.dispatch>[0];
  store: Parameters<typeof commitmentEffects.store>[0];
}

export function commitmentEffect<A extends CommitmentAction>(
  action: A,
  params: CommitmentEffectParams[A],
): string {
  const build = commitmentEffects[action] as (p: CommitmentEffectParams[A]) => string;
  return build(params);
}

const actionLabel: Record<CommitmentAction, string> = {
  confirm_placement: floorLabels.confirmPlacement,
  dispatch: floorLabels.dispatch,
  store: floorLabels.store,
};

export function CommitmentConfirmation({
  action,
  effect,
  onConfirm,
  onCancel,
  disabled,
  busy,
}: CommitmentConfirmationProps) {
  return (
    <div
      data-zone="bottom-third"
      data-testid="commitment-confirmation"
      data-surface="floor"
      className="sticky bottom-0 w-full min-w-0 border-t border-border bg-surface px-4 pt-4 pb-[env(safe-area-inset-bottom)]"
    >
      <div className="flex flex-col gap-3 pb-4">
        {onCancel ? (
          <FloorActionButton
            variant="secondary"
            label={floorLabels.cancel}
            onPress={onCancel}
            disabled={busy}
            testId="commitment-cancel"
          />
        ) : null}
        <p
          role="note"
          data-testid="commitment-effect"
          className="wrap-break-word text-body-md font-bold text-text-primary"
        >
          {effect}
        </p>
        <FloorActionButton
          variant="primary"
          label={actionLabel[action]}
          onPress={onConfirm}
          disabled={disabled}
          busy={busy}
        />
      </div>
    </div>
  );
}
