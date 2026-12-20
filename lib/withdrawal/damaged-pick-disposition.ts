export type DamagedPickDispositionEvidence = {
  cartonsDamaged: number;
  quantityDamaged: number;
  inspectionCaseId: string | null;
  caseStatus?: string | null;
  caseContext?: string | null;
  caseAllocationId?: string | null;
  caseHeldCartons?: number | null;
  caseHeldQuantity?: number | null;
  dispositions?: Array<{ type: string; quantity: number }>;
};

/** Alternate recovery is allowed only after the supervisor removes the exact
 * damaged quantity from pickable stock through a terminal disposition. */
export function hasTerminalDamagedPickDisposition(
  evidence: DamagedPickDispositionEvidence,
  allocationId: string,
): boolean {
  if (evidence.cartonsDamaged === 0 && evidence.quantityDamaged === 0) return true;
  if (evidence.cartonsDamaged <= 0 || evidence.quantityDamaged <= 0 || !evidence.inspectionCaseId) return false;
  if (evidence.caseStatus !== "failed" || evidence.caseContext !== "outbound"
      || evidence.caseAllocationId !== allocationId
      || evidence.caseHeldCartons !== evidence.cartonsDamaged
      || evidence.caseHeldQuantity !== evidence.quantityDamaged) return false;

  return (evidence.dispositions ?? []).some((disposition) =>
    (disposition.type === "write_off" || disposition.type === "return_to_party")
    && disposition.quantity === evidence.quantityDamaged,
  );
}
