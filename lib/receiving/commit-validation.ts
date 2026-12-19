// lib/receiving/commit-validation.ts
//
// Pure business-logic pre-commit validation for a single WRR line's receipt
// confirmation (per-line commit, Reversed 2026-08-10 — see design.md §9).
//
// Traceability:
//   specs/07-incoming-receiving/design.md §9 — Receipt commit and idempotency
//     ("Reversed 2026-08-10: per-line immediate commit, not a single
//     end-of-WRR atomic gate"). Each line's commit is validated in isolation:
//     scan totals, conformance decisions, disposition value, and (for store)
//     the target location's active `storage` state — or (for inspect) the
//     confirmed `inspection` location.
//   specs/07-incoming-receiving/design.md §5.2 — Scan-line state: under-scanned is not confirmable
//   specs/07-incoming-receiving/requirements.md R7.1 (amended 2026-08-10) — each line's commit
//     SHALL be an explicit, authorized server command executed per line rather than gated on
//     every other line in the WRR being ready first.
//   specs/07-incoming-receiving/requirements.md R7.2 (amended 2026-08-10) — each per-line commit
//     SHALL atomically validate that specific line's scan totals, conformance decisions, active
//     item/party references, flow partition, required lot metadata, disposition value, and (for
//     store) the accepted/overridden putaway location's active `storage` state — or (for
//     inspect) the confirmed `inspection` location — before posting that line alone.
//   specs/07-incoming-receiving/requirements.md R7.6 — a failed per-line commit SHALL leave no
//     partial outcome for that line and SHALL NOT affect any other line's already-committed state.
//   specs/07-incoming-receiving/requirements.md R4.3 — unresolved items block that line's confirmation
//   specs/07-incoming-receiving/requirements.md R5.1 — null disposition blocks that line's commit

export type WrrDocument = {
  id: string;
  status: string;
  flowType: string;
  vendorPartyId: string;
};

import { exactCartonCount } from "@/lib/inventory/quantities";

export type WrrLine = {
  id: string;
  itemId: string | null;
  itemBarcode: string | null;
  lotNumber?: string | null;
  /** Derived physical carton-label count; not persisted on wrr_items. */
  cartonCount?: number;
  spq?: number;
  expectedQty: number;
  scannedQty: number;
  disposition: "store" | "inspect" | null | undefined;
  putawayLocationId?: string | null;
};

// The location accepted/overridden at scan time (store) or confirmed before
// scanning (inspect) — resolved by the caller and passed in for pure
// validation, since this module has no DB access of its own.
export type CommitLocation = {
  id: string;
  isActive: boolean;
  locationType: string;
};

export type CommitValidationResult =
  | { ok: true }
  | { ok: false; errors: string[] };

/**
 * Validates all preconditions required before a single WRR line's receipt
 * can be committed. Collects ALL errors for that line rather than failing on
 * the first. This function operates on exactly one line — it has no
 * knowledge of any other line on the WRR, so one line's invalidity can never
 * affect another line's independent validation result (R7.1/R7.6).
 */
export function validateLineCommit(
  wrr: WrrDocument,
  line: WrrLine,
  location: CommitLocation | null
): CommitValidationResult {
  const errors: string[] = [];

  // WRR must be in the receiving-in-progress state before a line can commit
  if (wrr.status !== "receiving_in_progress") {
    errors.push(
      `WRR ${wrr.id} must be in 'receiving_in_progress' status to commit (current: '${wrr.status}')`
    );
  }

  // R4.3: unresolved item (not yet enrolled via 06) blocks confirmation
  if (line.itemId === null) {
    errors.push(
      `Line ${line.id} (lot: ${line.lotNumber}) has no resolved itemId; enroll the item before committing`
    );
  }

  // R3.5 / §5.2: under-scanned lines block confirmation
  const cartonCount = line.cartonCount ?? exactCartonCount(line.expectedQty, line.spq) ?? 0;
  if (cartonCount <= 0) {
    errors.push(
      `Line ${line.id} (lot: ${line.lotNumber}) has a total quantity that cannot be converted into complete cartons using the enrolled item's SPQ`
    );
  } else if (line.scannedQty < cartonCount) {
    errors.push(
      `Line ${line.id} (lot: ${line.lotNumber}) is under-scanned (scanned ${line.scannedQty} of ${cartonCount} cartons)`
    );
  }

  // R5.1: disposition must be set ('store' or 'inspect'); null/undefined blocks commit
  if (line.disposition == null) {
    errors.push(
      `Line ${line.id} (lot: ${line.lotNumber}) has no disposition set; must be 'store' or 'inspect'`
    );
  } else if (line.disposition === "store") {
    // R7.2: store disposition requires an active 'storage' location
    if (location === null) {
      errors.push(
        `Line ${line.id} (lot: ${line.lotNumber}) has no accepted/overridden putaway location for store disposition`
      );
    } else if (!location.isActive) {
      errors.push(
        `Line ${line.id} (lot: ${line.lotNumber}) putaway location ${location.id} is not active`
      );
    } else if (location.locationType !== "storage") {
      errors.push(
        `Line ${line.id} (lot: ${line.lotNumber}) putaway location ${location.id} must be of type 'storage' (got '${location.locationType}')`
      );
    }
  } else if (line.disposition === "inspect") {
    // R7.2: inspect disposition requires an active 'inspection' location
    if (location === null) {
      errors.push(
        `Line ${line.id} (lot: ${line.lotNumber}) has no confirmed inspection location for inspect disposition`
      );
    } else if (!location.isActive) {
      errors.push(
        `Line ${line.id} (lot: ${line.lotNumber}) inspection location ${location.id} is not active`
      );
    } else if (location.locationType !== "inspection") {
      errors.push(
        `Line ${line.id} (lot: ${line.lotNumber}) inspection location ${location.id} must be of type 'inspection' (got '${location.locationType}')`
      );
    }
  }

  if (errors.length > 0) {
    return { ok: false, errors };
  }

  return { ok: true };
}

// ---------------------------------------------------------------------------
// Lot groups (amendment 2026-12-10, R-LG-2, R-LG-3, R-LG-6, R-LG-7)
//
// A lot group is a set of cartons on ONE WRR line that share exactly one lot
// number and one destination. The expected quantity of the line is the
// control total. Missing groups are the recorded OS&D shortage and create no
// inventory, so received quantity = storage + inspection. A shortage or
// overage is reported before commit but does not by itself block it.
// ---------------------------------------------------------------------------

export const LOT_NUMBER_MAX_LENGTH = 100;

export const LOT_GROUP_DESTINATIONS = ["storage", "inspection", "missing"] as const;
export type LotGroupDestination = (typeof LOT_GROUP_DESTINATIONS)[number];

export type LotGroupInput = {
  lotNumber: string;
  cartonCount: number;
  /** Base units, same unit as WrrLine.expectedQty. */
  quantity: number;
  destination: LotGroupDestination;
};

export type LotGroupReconciliation = {
  expectedQty: number;
  /** Storage + inspection. Missing is not received. */
  receivedQty: number;
  missingQty: number;
  shortageQty: number;
  overageQty: number;
  balanced: boolean;
};

export type LotGroupValidationResult = (
  | { ok: true }
  | { ok: false; errors: string[] }
) & { reconciliation: LotGroupReconciliation };

export function reconcileLotGroups(
  groups: readonly LotGroupInput[],
  expectedQty: number,
): LotGroupReconciliation {
  let receivedQty = 0;
  let missingQty = 0;
  for (const group of groups) {
    const qty = Number.isFinite(group.quantity) ? group.quantity : 0;
    if (group.destination === "missing") missingQty += qty;
    else receivedQty += qty;
  }
  const shortageQty = Math.max(0, expectedQty - receivedQty);
  const overageQty = Math.max(0, receivedQty - expectedQty);
  return {
    expectedQty,
    receivedQty,
    missingQty,
    shortageQty,
    overageQty,
    balanced: shortageQty === 0 && overageQty === 0,
  };
}

export function validateLotGroups(
  groups: readonly LotGroupInput[],
  expectedQty: number,
): LotGroupValidationResult {
  const errors: string[] = [];
  const reconciliation = reconcileLotGroups(groups, expectedQty);

  if (groups.length === 0) {
    errors.push("Add at least one lot group before committing this line");
  }

  const seen = new Set<string>();
  groups.forEach((group, index) => {
    const label = `Lot group ${index + 1}`;
    const lotNumber = typeof group.lotNumber === "string" ? group.lotNumber.trim() : "";

    if (lotNumber === "") {
      errors.push(`${label}: lot number is required`);
    } else if (lotNumber.length > LOT_NUMBER_MAX_LENGTH) {
      errors.push(`${label}: lot number must be ${LOT_NUMBER_MAX_LENGTH} characters or fewer`);
    }

    if (!Number.isInteger(group.cartonCount) || group.cartonCount <= 0) {
      errors.push(`${label}: carton count must be a whole number greater than zero`);
    }
    if (!Number.isInteger(group.quantity) || group.quantity <= 0) {
      errors.push(`${label}: quantity must be a whole number greater than zero`);
    }
    if (!LOT_GROUP_DESTINATIONS.includes(group.destination)) {
      errors.push(`${label}: destination must be storage, inspection, or missing`);
    }

    if (lotNumber !== "") {
      const key = `${lotNumber}\u0000${group.destination}`;
      if (seen.has(key)) {
        errors.push(
          `${label}: lot ${lotNumber} for ${group.destination} is entered twice on this line; combine the cartons into one group`,
        );
      }
      seen.add(key);
    }
  });

  return errors.length > 0 ? { ok: false, errors, reconciliation } : { ok: true, reconciliation };
}
