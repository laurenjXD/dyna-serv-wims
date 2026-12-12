// @vitest-environment jsdom

import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { CustomizableDashboard } from "../CustomizableDashboard";
import { DEFAULT_DASHBOARD_CONFIGURATION } from "@/lib/dashboard/config";
import type { DashboardKpiData } from "../types";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn() }),
}));

vi.mock("@/lib/actions/dashboard", () => ({
  saveDashboardConfiguration: vi.fn(),
  resetDashboardConfiguration: vi.fn(),
}));

vi.mock("../FlowMovementChart", () => ({
  FlowMovementChart: () => <div data-testid="flow-chart">Flow chart</div>,
}));

vi.mock("../LocationOccupancyChart", () => ({
  LocationOccupancyChart: () => <div data-testid="occupancy-chart">Occupancy chart</div>,
}));

const kpis: DashboardKpiData = {
  valuation: { total: 0, trendPct: 0, trendDirection: "flat", vmiAmount: 0, tradingAmount: 0 },
  floorQueues: { pendingReceivingWrrs: 0, activePickLists: 0, pendingQcInspections: 0 },
  stockHealth: { lowStockCount: 2, heldLotsCount: 1, qcPassRatePct: 100 },
  financialSummary: { vmiDailyCbmRate: 0, vmiClientCount: 0, tradingMarginPct: 0, tradingMarginTargetPct: 0, pendingBillingAmount: 0, pendingInvoicesCount: 0 },
  inventoryPosition: { distinctItems: 0, totalPieces: 0, totalBoxes: 0, knownPalletEquivalent: 0, stockRows: 0, rowsMissingPalletFactor: 0 },
};

function renderDashboard(canCustomize: boolean) {
  return render(
    <CustomizableDashboard
      configuration={DEFAULT_DASHBOARD_CONFIGURATION}
      updatedAt={null}
      canCustomize={canCustomize}
      hasReceivingAccess
      hasPickListAccess
      hasReportingAccess
      openWrrs={3}
      openPickLists={2}
      kpis={kpis}
      flowData={{ all: [], vmi: [], trading: [], supplies: [] }}
      occupancyData={[]}
      recentActivity={[]}
    />,
  );
}

describe("CustomizableDashboard", () => {
  it("renders the saved view without edit controls for unauthorized users", () => {
    renderDashboard(false);

    expect(screen.getByRole("heading", { name: "Operations Dashboard" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Edit Dashboard" })).not.toBeInTheDocument();
    expect(screen.getByText("Low Stock")).toBeInTheDocument();
  });

  it("opens edit mode and exposes capability-filtered widget controls", async () => {
    const user = userEvent.setup();
    renderDashboard(true);

    await user.click(screen.getByRole("button", { name: "Edit Dashboard" }));

    expect(screen.getByText("Edit Mode")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Save Changes" })).toBeInTheDocument();
    expect(screen.getAllByLabelText(/format$/i).length).toBeGreaterThan(0);
    expect(screen.getAllByLabelText(/title$/i).length).toBeGreaterThan(0);
  });
});
