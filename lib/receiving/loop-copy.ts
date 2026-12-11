// User-facing copy for the receiving line loop (Phase 2/3 backend).
// Follows specs/00-steering/error-message-writing-guide.md: What happened /
// Why / Next action. No SQL, constraint names, capability codes or raw ids from
// the database. Success copy is only used after the server confirms the write.

export type LoopErrorCode =
  | "forbidden"
  | "network_restricted"
  | "not_found"
  | "invalid_status"
  | "line_committed"
  | "item_not_enrolled"
  | "spq_invalid"
  | "invalid_input"
  | "invalid_lot_number"
  | "invalid_count"
  | "invalid_destination"
  | "invalid_pallet_id"
  | "duplicate_pallet"
  | "over_quantity"
  | "pallet_not_on_line"
  | "split_invalid"
  | "split_count_mismatch"
  | "split_after_placement"
  | "has_child_pallets"
  | "count_required"
  | "position_not_found"
  | "position_inactive"
  | "position_wrong_type"
  | "position_occupied"
  | "over_capacity"
  | "missing_not_placeable"
  | "no_pallets"
  | "position_claimed"
  | "read_access_missing"
  | "client_request_id_required"
  | "commit_outcome_unknown"
  | "unplaced_pallets"
  | "presence_attestation_required"
  | "idempotency_key_required"
  | "idempotency_key_conflict"
  | "lot_groups_invalid"
  | "lot_group_counts_mismatch"
  | "expiry_blocks_storage"
  | "expiry_acknowledgement_required"
  | "expiry_policy_unavailable"
  | "expiry_date_required"
  | "expiry_date_invalid"
  | "stale_state"
  | "action_failed"
  | "commit_failed";

type Copy = { what: string; why: string; next: string };

export const LOOP_COPY: Record<LoopErrorCode, Copy> = {
  forbidden: {
    what: "This action is not available to your account.",
    why: "Your role does not include this receiving step.",
    next: "Ask a supervisor to complete it or to review your access.",
  },
  network_restricted: {
    what: "Receiving is blocked on this network.",
    why: "Receiving actions are limited to the warehouse network.",
    next: "Connect to the warehouse Wi-Fi and try again.",
  },
  not_found: {
    what: "The receiving record could not be found.",
    why: "It may have been cancelled or removed.",
    next: "Return to the WRR list and open the WRR again.",
  },
  invalid_status: {
    what: "This WRR is not open for receiving.",
    why: "Only a WRR that is receiving in progress accepts counts and placements.",
    next: "Open the WRR list and check the WRR status.",
  },
  line_committed: {
    what: "This line is already confirmed.",
    why: "A confirmed line cannot be changed from the receiving screen.",
    next: "Continue with the next open line, or ask a supervisor to raise a correction.",
  },
  item_not_enrolled: {
    what: "This line cannot be received yet.",
    why: "Its item is not matched to an enrolled item.",
    next: "Enroll or match the item, then return to this line.",
  },
  spq_invalid: {
    what: "This line cannot be received yet.",
    why: "The item's standard pack quantity is missing or does not divide the expected quantity into whole cartons.",
    next: "Correct the item or the expected quantity, then return to this line.",
  },
  invalid_input: {
    what: "The request could not be read.",
    why: "A required field is missing or in the wrong format.",
    next: "Check the entries on screen and try again.",
  },
  invalid_lot_number: {
    what: "The lot number was not accepted.",
    why: "A lot number must be 1 to 100 characters after spaces are removed.",
    next: "Enter the lot number printed on the cartons.",
  },
  invalid_count: {
    what: "The carton count was not accepted.",
    why: "A count must be a whole number greater than zero.",
    next: "Count the cartons on the pallet and enter the number again.",
  },
  invalid_destination: {
    what: "The destination was not accepted.",
    why: "A lot group goes to Storage, Inspection, or Missing.",
    next: "Choose one of the three destinations.",
  },
  invalid_pallet_id: {
    what: "That pallet label was not accepted.",
    why: "It is not a Dyna-Serv pallet ID.",
    next: "Scan the Dyna-Serv pallet label, or leave it blank to issue a new pallet ID. Enter a vendor label as the vendor reference instead.",
  },
  duplicate_pallet: {
    what: "This pallet was already scanned.",
    why: "Each pallet can be received once.",
    next: "Scan the next pallet on this line.",
  },
  over_quantity: {
    what: "The count was not saved.",
    why: "With this pallet, the cartons counted on this line would be more than the line's expected cartons.",
    next: "Recount the pallet. If the count is right, ask a supervisor to decide the overage.",
  },
  pallet_not_on_line: {
    what: "This pallet is not on this line.",
    why: "It was not counted against this WRR line.",
    next: "Scan a pallet counted on this line, or count it first.",
  },
  split_invalid: {
    what: "The split was not saved.",
    why: "A split needs at least one child pallet, every count must be a whole number above zero, and the original pallet must keep at least one carton.",
    next: "Correct the counts and try again.",
  },
  split_count_mismatch: {
    what: "The split was not saved.",
    why: "The counted cartons on the child pallets and the remaining pallet do not add up to the original pallet count.",
    next: "Recount the cartons. If they still differ, ask a supervisor to review the difference.",
  },
  split_after_placement: {
    what: "The pallet cannot be split.",
    why: "It already has a position.",
    next: "Split the pallet before placing it.",
  },
  has_child_pallets: {
    what: "The pallet cannot be removed.",
    why: "Child pallets were split from it.",
    next: "Remove the child pallets first.",
  },
  count_required: {
    what: "There is nothing to compare yet.",
    why: "No pallet has been counted on this line.",
    next: "Scan and count a pallet first.",
  },
  position_not_found: {
    what: "That position was not found.",
    why: "No active position matches the scan.",
    next: "Scan the position label again, or choose another position.",
  },
  position_inactive: {
    what: "That position cannot be used.",
    why: "It is not active.",
    next: "Choose another empty position.",
  },
  position_wrong_type: {
    what: "That position does not match the destination.",
    why: "Storage pallets go to storage positions and Inspection pallets go to inspection positions.",
    next: "Scan a position of the right type.",
  },
  position_occupied: {
    what: "That position is not empty.",
    why: "A position holds one pallet at a time.",
    next: "Choose another empty position.",
  },
  over_capacity: {
    what: "The pallet does not fit that position.",
    why: "The pallet volume is more than the position's capacity.",
    next: "Choose a position with more capacity.",
  },
  missing_not_placeable: {
    what: "This pallet cannot be placed.",
    why: "It belongs to a Missing group, which creates no stock.",
    next: "Place only pallets going to Storage or Inspection.",
  },
  no_pallets: {
    what: "The line was not confirmed.",
    why: "Nothing has been counted on this line yet, not even a Missing count.",
    next: "Count the pallets, or record the cartons that did not arrive as Missing, then confirm again.",
  },
  position_claimed: {
    what: "That position is already taken by another receiving line.",
    why: "A pallet on another open line was placed there first.",
    next: "Choose another empty position, or ask the other line to move its pallet.",
  },
  read_access_missing: {
    what: "This step cannot be shown to your account.",
    why: "Your role can record receiving work but cannot view part of the information it needs.",
    next: "Ask an administrator to add the missing view access, or ask a supervisor to complete this step.",
  },
  client_request_id_required: {
    what: "The request was not saved.",
    why: "A valid request ID is required so a retry cannot count the same pallet twice.",
    next: "Refresh the screen and try again.",
  },
  commit_outcome_unknown: {
    what: "The line may or may not have been confirmed.",
    why: "The connection was lost before the server answered.",
    next: "Refresh the line to see its current state. If it is still open, confirm it again; the same request is safe to repeat.",
  },
  unplaced_pallets: {
    what: "The line was not confirmed. It stays open.",
    why: "Some pallets do not have a position yet.",
    next: "Place every pallet, then confirm the line again.",
  },
  presence_attestation_required: {
    what: "The line was not confirmed.",
    why: "You must confirm that the counted cartons are physically present.",
    next: "Check the cartons, confirm presence, and try again.",
  },
  idempotency_key_required: {
    what: "The line was not confirmed.",
    why: "The request is missing its retry key.",
    next: "Refresh the screen and try again.",
  },
  idempotency_key_conflict: {
    what: "The line was not confirmed.",
    why: "This request key was already used for a different line.",
    next: "Refresh the screen and try again.",
  },
  lot_groups_invalid: {
    what: "The line was not confirmed.",
    why: "A lot group is not valid.",
    next: "Check each lot group's lot number, count, and destination.",
  },
  lot_group_counts_mismatch: {
    what: "The line was not confirmed.",
    why: "The carton count on a lot group does not match the pallets counted in it.",
    next: "Refresh the line and review each lot group, then confirm again. If it still differs, ask a supervisor.",
  },
  expiry_blocks_storage: {
    what: "The line was not confirmed.",
    why: "Expiry rules do not allow these cartons into Storage.",
    next: "Send the affected lot group to Inspection and confirm again.",
  },
  expiry_acknowledgement_required: {
    what: "The line was not confirmed.",
    why: "These cartons need a recorded expiry acknowledgement and reason before going to Storage.",
    next: "Record the acknowledgement and confirm again.",
  },
  expiry_policy_unavailable: {
    what: "The line was not confirmed.",
    why: "The item's expiry rules could not be read.",
    next: "Check the item's expiry settings in Master Data, then try again.",
  },
  expiry_date_required: {
    what: "The line was not confirmed.",
    why: "This item expires, and the line has no expiry date.",
    next: "Enter the expiry date on the WRR line, or ask a supervisor to add it, then confirm again.",
  },
  expiry_date_invalid: {
    what: "The line was not confirmed.",
    why: "The expiry date on the line is not a valid date.",
    next: "Correct the expiry date on the WRR line, or ask a supervisor to correct it, then confirm again.",
  },
  stale_state: {
    what: "The record changed while you were working.",
    why: "Another user or screen updated this line.",
    next: "Refresh the line and review it before trying again.",
  },
  action_failed: {
    what: "The change could not be confirmed.",
    why: "The server could not complete it.",
    next: "Refresh the line to see its current state, then try again. If it keeps failing, contact a supervisor.",
  },
  commit_failed: {
    what: "The line was not confirmed. Nothing was stored.",
    why: "The server could not complete the confirmation.",
    next: "Try again. If it keeps failing, contact a supervisor.",
  },
};

export function loopMessage(code: LoopErrorCode): string {
  const c = LOOP_COPY[code];
  return `${c.what} ${c.why} ${c.next}`;
}

/** Success copy. Use only after the owning write is confirmed. */
export const LOOP_SUCCESS = {
  palletCounted: (palletId: string) => `Pallet ${palletId} counted. Scan the next pallet or place this one.`,
  palletRemoved: (palletId: string) => `Pallet ${palletId} removed from this line.`,
  palletSplit: (childCount: number) => `Pallet split into ${childCount} child ${childCount === 1 ? "pallet" : "pallets"}. Place each one in its own position.`,
  palletPlaced: (palletId: string, label: string) => `Pallet ${palletId} placed at ${label}. Confirm the line when every pallet is placed.`,
  lineConfirmed: (cartons: number) => `Line confirmed. ${cartons} ${cartons === 1 ? "carton" : "cartons"} stored. Continue with the next line.`,
  lineAlreadyConfirmed: "This line was already confirmed. Nothing was stored a second time.",
} as const;
