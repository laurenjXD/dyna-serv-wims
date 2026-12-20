export function enrollmentSaveFailure(record: "organization" | "material" | "location"): string {
  return `The ${record} could not be saved. Check your connection and try again.`;
}

export function enrollmentResultMessage(message: string, record: "organization" | "material" | "location"): string {
  if (message === "Forbidden") return `You do not have access to change this ${record}. Return to Data Management.`;
  if (message === "Not found") return `This ${record} is no longer available. Return to Data Management and refresh the list.`;
  if (message === "Conflict") return `This ${record} changed after you opened it. Reload and review the latest details before saving.`;
  return message;
}

export function inspectionDispositionFailureMessage(reason: string): string {
  if (reason.includes("forbidden")) return "You do not have access to resolve this inspection case.";
  if (reason.includes("case_already_resolved")) return "This inspection case has already changed. Refresh the case and review its current status.";
  if (reason.includes("outbound_disposition_type_invalid")) return "Choose Write off or Return to party for this outbound damage case.";
  if (reason.includes("outbound_disposition_quantity_or_link_invalid")) return "The held quantity or pallet link no longer matches this case. Refresh the case before resolving it.";
  if (reason.includes("outbound_disposition_source_mismatch")) return "The source pick record changed. Refresh the case and review the pallet details.";
  if (reason.includes("outbound_disposition_child_pallet_mismatch")) return "The Inspection Pallet changed or moved. Refresh the case and verify its current location.";
  if (reason.includes("outbound_disposition_location_mismatch")) return "The Inspection Pallet quantity could not be reconciled. Refresh the case and recount the held cartons.";
  if (reason.includes("outbound_disposition_balance_changed")) return "Inspection stock changed while this case was open. Refresh and recount before resolving it.";
  if (reason.includes("outbound_disposition_child_pallet_changed")) return "The Inspection Pallet changed during resolution. Refresh the case and try again.";
  return "The disposition was not recorded. The quantity remains held and the pick list stays blocked. Review the case and try again.";
}

export function dispatchFailureMessage(reason: string): string {
  if (reason === "forbidden") return "You do not have access to dispatch this pick list.";
  if (reason === "network_restricted") return "Connect to the approved warehouse network before saving dispatch activity.";
  if (reason === "pallet_pick_incomplete" || reason === "pallet_pick_quantity_mismatch") return "Some picked cartons are not accounted for. Review the source quantities before dispatch.";
  if (reason === "outbound_manifest_unverified" || reason === "outbound_manifest_mismatch" || reason === "outbound_discrepancy_open") return "Dispatch is blocked until every outbound Pallet ID and its item/lot quantities are verified.";
  if (reason === "commitment_expired") return "This pick list reservation expired. Review the list and create a new reservation before dispatch.";
  if (reason === "concurrent_modification" || reason === "dispatch_stock_conflict") return "Inventory changed while dispatch was being saved. Refresh the page and review the pallet counts.";
  if (reason === "pick_list_paused") return "This pick list is paused. Resume it before continuing dispatch.";
  return "Dispatch was not completed. No success was recorded; refresh the pick list and review its current status.";
}
