// The floor primary-action control — one obvious next action per floor
// screen (Confirm, Pass/Fail, Scan Next).
//
// Traceability: specs/00-steering/ui-ux-design-plan.md §3 (floor primary
// actions: 64px minimum height, full-width, bottom-third thumb zone) and §9
// (`active:` press state, never `hover:`). requirements.md R7.7, R7.8.
// Delegates to the shared floor button so styling lives in one place.

"use client";

import { FloorActionButton } from "@/components/floor/FloorActionButton";

export interface FloorPrimaryActionProps {
  label: string;
  onPress: () => void;
  disabled?: boolean;
}

export function FloorPrimaryAction({ label, onPress, disabled }: FloorPrimaryActionProps) {
  return (
    <FloorActionButton
      variant="primary"
      label={label}
      onPress={onPress}
      disabled={disabled}
      testId="floor-primary-action"
    />
  );
}
