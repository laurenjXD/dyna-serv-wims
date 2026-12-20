export type PickSourceRecountInput = {
  cartonsReserved: number;
  cartonsPicked: number;
  cartonsReleased: number;
  systemUnits: number;
  countedUnits: number;
  unitsPerCarton: number;
};

export type PickSourceRecountResult = {
  missingCartons: number;
  availableCartons: number;
};

/**
 * Reconcile the remaining source demand with an exact pallet count.
 * `cartonsReleased` includes damaged cartons already isolated to Inspection.
 * Found cartons return to normal picking; only the difference from the source
 * snapshot is released as missing stock.
 */
export function reconcilePickSourceCount(input: PickSourceRecountInput): PickSourceRecountResult | null {
  const values = Object.values(input);
  if (!values.every(Number.isSafeInteger) || input.cartonsReserved < 0 || input.cartonsPicked < 0
      || input.cartonsReleased < 0 || input.systemUnits < 0 || input.countedUnits < 0
      || input.unitsPerCarton <= 0 || input.countedUnits > input.systemUnits
      || input.systemUnits % input.unitsPerCarton !== 0 || input.countedUnits % input.unitsPerCarton !== 0) return null;
  const outstanding = input.cartonsReserved - input.cartonsPicked - input.cartonsReleased;
  if (outstanding < 0) return null;
  const shortageCartons = (input.systemUnits - input.countedUnits) / input.unitsPerCarton;
  const missingCartons = Math.min(outstanding, shortageCartons);
  const availableCartons = Math.min(input.countedUnits / input.unitsPerCarton, outstanding - missingCartons);
  return { missingCartons, availableCartons };
}
