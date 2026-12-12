// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { PutawayLocationSelector } from "./PutawayLocationSelector";

afterEach(() => cleanup());

describe("PutawayLocationSelector whole-line receiving", () => {
  it("keeps lot-group cartons within the declared total and rebalances when adding a lot", () => {
    render(
      <PutawayLocationSelector
        candidates={[{ id: "loc-1", label: "B2-05", locationType: "storage", maxCbmCapacity: 100, occupiedCbm: 0, remainingCbm: 100 }]}
        contents={{}}
        quantity={7}
        scannedQuantity={1}
        unitCbm={1}
      />,
    );

    const cartons = screen.getByLabelText("Cartons") as HTMLInputElement;
    fireEvent.change(cartons, { target: { value: "99" } });
    expect(cartons.value).toBe("7");

    fireEvent.click(screen.getByRole("button", { name: "+ Add another lot group" }));
    expect((screen.getAllByLabelText("Cartons")[0] as HTMLInputElement).value).toBe("6");
    expect((screen.getAllByLabelText("Cartons")[1] as HTMLInputElement).value).toBe("1");
    expect(screen.queryByText(/make the lot-group carton total equal/i)).not.toBeInTheDocument();
    expect(screen.getAllByText(/7 \/ 7 cartons grouped/).length).toBeGreaterThan(0);

    fireEvent.change(screen.getAllByLabelText("Cartons")[1], { target: { value: "9" } });
    expect((screen.getAllByLabelText("Cartons")[1] as HTMLInputElement).value).toBe("1");
  });

  it("captures multiple lot groups before location assignment", () => {
    const { container } = render(
      <PutawayLocationSelector
        candidates={[{ id: "loc-1", label: "B2-05", locationType: "storage", maxCbmCapacity: 100, occupiedCbm: 0, remainingCbm: 100 }]}
        contents={{}}
        quantity={3}
        scannedQuantity={1}
        unitCbm={1}
        spq={10}
      />,
    );

    expect(screen.getByText(/Step 1 · Lot groups/)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Lot number 1"), { target: { value: "LOT-A" } });
    fireEvent.change(screen.getByLabelText("Cartons"), { target: { value: "2" } });
    fireEvent.click(screen.getByRole("button", { name: "+ Add another lot group" }));
    fireEvent.change(screen.getByLabelText("Lot number 2"), { target: { value: "LOT-B" } });

    const lotGroups = container.querySelector<HTMLInputElement>('input[name="lotGroups"]');
    expect(JSON.parse(lotGroups?.value ?? "null")).toEqual([
      { lotNumber: "LOT-A", cartonCount: 2, quantity: 20, destination: "unassigned" },
      { lotNumber: "LOT-B", cartonCount: 1, quantity: 10, destination: "unassigned" },
    ]);

    fireEvent.focus(screen.getByLabelText("Put all 3 declared boxes in"));
    fireEvent.click(screen.getByRole("button", { name: /B2-05 \(Storage\)/ }));
    expect(JSON.parse(lotGroups?.value ?? "null")).toEqual([
      { lotNumber: "LOT-A", cartonCount: 2, quantity: 20, destination: "storage" },
      { lotNumber: "LOT-B", cartonCount: 1, quantity: 10, destination: "storage" },
    ]);
  });

  it("does not classify untouched boxes as Missing", () => {
    const { container } = render(
      <PutawayLocationSelector
        candidates={[{ id: "loc-1", label: "B2-05", locationType: "storage", maxCbmCapacity: 100, occupiedCbm: 0, remainingCbm: 100 }]}
        contents={{}}
        quantity={2}
        scannedQuantity={1}
        unitCbm={1}
      />,
    );

    const lotGroups = container.querySelector<HTMLInputElement>('input[name="lotGroups"]');
    expect(JSON.parse(lotGroups?.value ?? "null")[0].destination).toBe("unassigned");
    expect(screen.queryByText(/All declared boxes are marked Missing/)).not.toBeInTheDocument();
    expect(screen.getByText(/No destination selected yet/)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Lot number 1"), { target: { value: "LOT-A" } });
    fireEvent.focus(container.querySelector<HTMLInputElement>("#box-location-1")!);
    fireEvent.click(screen.getAllByRole("button", { name: "— Missing / Shortage —" })[0]);
    fireEvent.focus(container.querySelector<HTMLInputElement>("#box-location-2")!);
    fireEvent.click(screen.getAllByRole("button", { name: "— Missing / Shortage —" })[0]);

    expect(JSON.parse(lotGroups?.value ?? "null")[0].destination).toBe("missing");
    expect(screen.getByText(/All declared boxes are marked Missing/)).toBeInTheDocument();
  });

  it("assigns the entire declared store line after one confirmation scan", () => {
    const { container } = render(
      <PutawayLocationSelector
        candidates={[
          {
            id: "loc-1",
            label: "B2-05",
            locationType: "storage",
            maxCbmCapacity: 100,
            occupiedCbm: 0,
            remainingCbm: 100,
          },
        ]}
        contents={{}}
        quantity={3}
        scannedQuantity={1}
        unitCbm={1}
        spq={30}
        uom="PCS"
      />,
    );

    expect(screen.getByText(/One valid QR scan identified this line/)).toBeInTheDocument();
    expect(screen.getByLabelText("Put all 3 declared boxes in")).toBeInTheDocument();
    expect(screen.queryByText(/How many boxes are physically present/)).not.toBeInTheDocument();

    const classNames = Array.from(container.querySelectorAll("[class]"), (node) => node.className);
    expect(classNames.some((value) => /(?:^|\s)text-(?:xs|sm|body-xs|body-sm)(?:\s|$)/.test(String(value)))).toBe(false);
    expect(classNames.some((value) => String(value).includes("text-[11px]"))).toBe(false);
    expect(classNames.some((value) => String(value).includes("min-h-11"))).toBe(false);

    const unitLocationIds = container.querySelector<HTMLInputElement>(
      'input[name="unitLocationIds"]',
    );
    const allocations = container.querySelector<HTMLInputElement>(
      'input[name="allocations"]',
    );

    expect(JSON.parse(unitLocationIds?.value ?? "null")).toEqual(["", "", ""]);
    expect(JSON.parse(allocations?.value ?? "null")).toEqual([]);

    fireEvent.focus(screen.getByLabelText("Put all 3 declared boxes in"));
    expect(screen.getByRole("button", { name: /B2-05 \(Storage\)/ }).className).toContain("min-h-14");
    fireEvent.click(screen.getByRole("button", { name: /B2-05 \(Storage\)/ }));

    expect(screen.getByText(/3\/3 Boxes Assigned/)).toBeInTheDocument();
    expect(JSON.parse(unitLocationIds?.value ?? "null")).toEqual(["loc-1", "loc-1", "loc-1"]);
    expect(JSON.parse(allocations?.value ?? "null")).toEqual([
      { locationId: "loc-1", qty: 3 },
    ]);
  });

  it("does not reduce a large line to the single confirmation QR", () => {
    const { container } = render(
      <PutawayLocationSelector
        candidates={[
          {
            id: "loc-1",
            label: "B2-05",
            locationType: "storage",
            maxCbmCapacity: 1000,
            occupiedCbm: 0,
            remainingCbm: 1000,
          },
          {
            id: "loc-2",
            label: "B2-06",
            locationType: "storage",
            maxCbmCapacity: 1000,
            occupiedCbm: 0,
            remainingCbm: 1000,
          },
        ]}
        contents={{}}
        quantity={800}
        scannedQuantity={1}
        unitCbm={1}
      />,
    );

    fireEvent.focus(screen.getByLabelText("Put all 800 declared boxes in"));
    fireEvent.click(screen.getByRole("button", { name: /B2-06 \(Storage\)/ }));

    const unitLocationIds = container.querySelector<HTMLInputElement>(
      'input[name="unitLocationIds"]',
    );
    expect(JSON.parse(unitLocationIds?.value ?? "null").filter(Boolean)).toHaveLength(800);
    expect(screen.getByText(/800\/800 Boxes Assigned/)).toBeInTheDocument();
    expect(screen.queryByText("Put the 1 scanned box in")).not.toBeInTheDocument();
  });

  it("supports quantity-based location splits for lines larger than 50 boxes", () => {
    const { container } = render(
      <PutawayLocationSelector
        candidates={[
          {
            id: "loc-1",
            label: "B2-05",
            locationType: "storage",
            maxCbmCapacity: 1000,
            occupiedCbm: 0,
            remainingCbm: 1000,
          },
          {
            id: "loc-2",
            label: "B2-06",
            locationType: "storage",
            maxCbmCapacity: 1000,
            occupiedCbm: 0,
            remainingCbm: 1000,
          },
        ]}
        contents={{}}
        quantity={70}
        scannedQuantity={1}
        unitCbm={1}
      />,
    );

    fireEvent.click(screen.getByText(/Assign Storage \/ Inspection \/ Missing by quantity/));
    fireEvent.focus(screen.getByLabelText("Location 1"));
    fireEvent.click(screen.getByRole("button", { name: /B2-05 \(Storage\)/ }));
    fireEvent.change(screen.getByLabelText("Boxes"), { target: { value: "40" } });

    fireEvent.click(screen.getByRole("button", { name: "+ Add another location" }));
    fireEvent.focus(screen.getByLabelText("Location 2"));
    fireEvent.click(screen.getByRole("button", { name: /B2-06 \(Storage\)/ }));
    fireEvent.change(screen.getAllByLabelText("Boxes")[1], { target: { value: "30" } });

    const allocations = container.querySelector<HTMLInputElement>('input[name="allocations"]');
    expect(JSON.parse(allocations?.value ?? "null")).toEqual([
      { locationId: "loc-1", qty: 40 },
      { locationId: "loc-2", qty: 30 },
    ]);
    expect(screen.getByText(/70 of 70 boxes assigned/)).toBeInTheDocument();
  });
});
