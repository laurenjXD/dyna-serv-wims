// Single source of truth for the shared floor scan-flow strings.
//
// Traceability: specs/00-steering/screen-change-plan-receiving-picking.md §4,
// specs/00-steering/error-message-writing-guide.md. Errors are always
// What happened / Why / Next action. Success copy states only a confirmed
// outcome plus the next useful action.

export interface ThreePartCopy {
  what: string;
  why: string;
  next: string;
}

export interface SuccessCopy {
  message: string;
  next?: string;
}

const capitalise = (value: string): string =>
  value.length === 0 ? value : value.charAt(0).toUpperCase() + value.slice(1);

export const floorLabels = {
  scannerPlaceholder: "Scan or type a code",
  scannerLabel: "Scan or type a code",
  exit: "Exit",
  cancel: "Cancel",
  currentItem: "Current item",
  notCountedYet: "Not counted yet",
  counted: "Counted",
  changeLocation: "Change location",
  locationNotSet: "Not set",
  location: "Location",
  counterShort: "Short",
  counterComplete: "Complete",
  counterOver: "Over",
  whatHappened: "What happened",
  why: "Why",
  nextAction: "Next action",
  approve: "Approve",
  reject: "Reject",
  confirmPlacement: "Confirm placement",
  dispatch: "Dispatch",
  store: "Store",
  destination: "Destination",
  lot: "Lot",
  pallet: "Pallet",
  pallets: "Pallets",
  requestedBy: "Requested by",
  proofCount: "Count proof",
  proofCarton: "Carton proof",
  ownRequest: "You can't approve your own request.",
  waitingForSupervisor: "Waiting for a supervisor to decide.",
  alternatePalletRequest: "Alternate pallet request",
  discrepancyDispositionRequest: "Discrepancy disposition request",
  scanQueuedOffline: "Scan saved on this device. It will sync when you're back online.",
  keepScanning: "Keep scanning.",
  statusPending: "Pending",
  statusApproved: "Approved",
  statusRejected: "Rejected",
  statusExpired: "Expired",
  nextApproved: "Continue the pick.",
  nextRejected: "Pick another stop or ask a supervisor.",
  nextExpired: "Request approval again.",
  stopPending: "Not started",
  stopCurrent: "Current stop",
  stopConfirmed: "Confirmed",
  stopShort: "Short",
  stopWaitingApproval: "Waiting for approval",
  stopBlocked: "Blocked",
} as const;

export const floorErrors = {
  wrongItem: ({ scanned, expected }: { scanned: string; expected: string }): ThreePartCopy => ({
    what: "Wrong item scanned",
    why: `${scanned} is not the item for this line (${expected}).`,
    next: "Scan the pallet for this line.",
  }),
  wrongPallet: ({ scanned }: { scanned: string; expected?: string }): ThreePartCopy => ({
    what: "Wrong pallet scanned",
    why: `Pallet ${scanned} is not the pallet for this stop.`,
    next: "Scan the pallet for this line.",
  }),
  wrongPalletAtPosition: ({ scanned }: { scanned: string; expected?: string }): ThreePartCopy => ({
    what: "Wrong pallet at this position",
    why: `Pallet ${scanned} is not the pallet for this stop.`,
    next: "Stop and tell a supervisor.",
  }),
  duplicatePallet: ({ palletId }: { palletId: string }): ThreePartCopy => ({
    what: "Pallet already scanned",
    why: `Pallet ${palletId} was already scanned for this line.`,
    next: "Continue to the next pallet.",
  }),
  positionOccupied: ({ position, palletId }: { position: string; palletId: string }): ThreePartCopy => ({
    what: "Position is occupied",
    why: `${position} already holds pallet ${palletId}. A position holds one pallet.`,
    next: "Choose an empty position.",
  }),
  positionWrongType: ({ position }: { position: string }): ThreePartCopy => ({
    what: "Position can't take this pallet",
    why: `${position} is not a storage position for this destination.`,
    next: "Choose a storage position.",
  }),
  overQuantity: (_params?: { counted?: number; expected?: number; unit?: string }): ThreePartCopy => ({
    what: "Count doesn't match this lot group",
    why: "The pallets counted don't add up to the lot group total.",
    next: "Recount the pallet, or send it to a supervisor.",
  }),
  offlineBlocked: ({ action }: { action: string }): ThreePartCopy => ({
    what: `Can't ${action} while offline`,
    why: "This needs a connection to be recorded.",
    next: "Reconnect to confirm.",
  }),
  notConfirmed: ({ action }: { action: string }): ThreePartCopy => ({
    what: `${capitalise(action)} not confirmed`,
    why: "We couldn't confirm it, so don't assume it was recorded.",
    next: `Check the receiving status for this line, then tap ${capitalise(action)} again only if it isn't recorded.`,
  }),
  shortfallBlocksDispatch: ({
    item,
    short,
    unit,
  }: {
    item: string;
    short: number;
    unit: string;
  }): ThreePartCopy => ({
    what: "Dispatch is blocked",
    why: `${item} is short by ${short} ${unit}. A line can't be dispatched with a shortfall.`,
    next: "Complete the remaining stops.",
  }),
  wrongLine: ({ scanned }: { scanned: string }): ThreePartCopy => ({
    what: "Wrong line scanned",
    why: `${scanned} is not a line on this pick list.`,
    next: "Scan the pallet for this line.",
  }),
  unapprovedAlternate: ({ palletId }: { palletId: string }): ThreePartCopy => ({
    what: "Alternate pallet not approved",
    why: `Pallet ${palletId} can't be used until a supervisor approves it.`,
    next: "Request approval, or scan the pallet shown for this stop.",
  }),
  selfApproval: (): ThreePartCopy => ({
    what: "You can't approve your own request",
    why: "Approvals need a different supervisor.",
    next: "Ask another supervisor.",
  }),
  staleApproval: (): ThreePartCopy => ({
    what: "Request is no longer current",
    why: "It was decided or changed after this screen loaded.",
    next: "Refresh to see the current status.",
  }),
};

export const floorSuccess = {
  placementConfirmed: ({ palletId, position }: { palletId: string; position: string }): SuccessCopy => ({
    message: `Placement confirmed: pallet ${palletId} is in ${position}.`,
    next: "Place the next pallet.",
  }),
  stopConfirmed: ({
    position,
    total,
    count,
    unit,
    palletId,
  }: {
    position: number;
    total: number;
    count: number;
    unit: string;
    palletId: string;
  }): SuccessCopy => ({
    message: `Stop ${position} of ${total} confirmed: ${count} ${unit} taken from pallet ${palletId}.`,
    next: position === total ? "Go to dispatch." : "Go to the next stop.",
  }),
  dispatchConfirmed: ({ pickList }: { pickList: string }): SuccessCopy => ({
    message: `Dispatch confirmed for ${pickList}.`,
    next: "Print the acknowledgement receipt.",
  }),
  dispatchConfirmedDocumentFailed: ({ pickList }: { pickList: string }): SuccessCopy => ({
    message: `Dispatch confirmed for ${pickList}. The acknowledgement receipt is not ready.`,
    next: "Retry the receipt.",
  }),
  storeConfirmed: ({ palletId, position }: { palletId: string; position: string }): SuccessCopy => ({
    message: `Stored: pallet ${palletId} is in ${position} and available.`,
    next: "Place the next pallet.",
  }),
  approvalRequested: (): SuccessCopy => ({
    message: "Request sent for approval. The line stays open until a supervisor decides.",
    next: "Continue other stops.",
  }),
  approvalApproved: ({ palletId }: { palletId: string }): SuccessCopy => ({
    message: `Alternate pallet ${palletId} approved.`,
    next: "Continue the pick.",
  }),
  approvalRejected: (): SuccessCopy => ({
    message: "Request rejected. The line stays open.",
    next: "Pick another stop or ask a supervisor.",
  }),
};

export const commitmentEffects = {
  confirm_placement: ({
    count,
    unit,
    item,
    position,
  }: {
    count: number;
    unit: string;
    item: string;
    position: string;
  }): string =>
    `Confirming records ${count} ${unit} of ${item} as received into ${position}; it can't be undone on this screen.`,
  dispatch: ({ count, lines }: { count: number; lines: number }): string =>
    `Dispatching removes ${count} ${count === 1 ? "unit" : "units"} across ${lines} ${lines === 1 ? "line" : "lines"} from stock and can't be undone.`,
  store: ({ palletId, position }: { palletId: string; position: string }): string =>
    `Storing puts pallet ${palletId} in ${position} and makes its stock available.`,
};
