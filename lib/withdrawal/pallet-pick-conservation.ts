export type PickAllocationConservation = {
  status: string;
  cartonsReserved: number;
  quantityReserved: number;
  cartonsPicked: number;
  quantityPicked: number;
  cartonsReleased: number;
  quantityReleased: number;
  pickCondition?: "good" | "missing" | "damaged";
  recoveryApplied?: boolean;
};

/** A short stop is dispatchable only after every reserved carton is either picked or released. */
export function isResolvedPickAllocation(row: PickAllocationConservation): boolean {
  const quantitiesConserved = row.cartonsPicked + row.cartonsReleased === row.cartonsReserved
    && row.quantityPicked + row.quantityReleased === row.quantityReserved;
  if (!quantitiesConserved || row.cartonsPicked < 0 || row.quantityPicked < 0 || row.cartonsReleased < 0 || row.quantityReleased < 0) return false;
  if (row.pickCondition === "damaged") return false;
  if (row.status === "short" && row.cartonsPicked < row.cartonsReserved && row.recoveryApplied !== true) return false;
  return row.status === "picked"
    ? row.pickCondition !== "missing" && row.cartonsPicked === row.cartonsReserved && row.quantityPicked === row.quantityReserved
    : row.status === "short";
}

export function hasPickedQuantity(row: PickAllocationConservation): boolean {
  return row.cartonsPicked > 0 && row.quantityPicked > 0;
}
