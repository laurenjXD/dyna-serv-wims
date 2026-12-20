import { describe, expect, it } from "vitest";
import { reconcilePickSourceCount } from "../pick-source-recount";

describe("reconcilePickSourceCount", () => {
  it("releases only the missing cartons and returns found cartons to picking", () => {
    expect(reconcilePickSourceCount({ cartonsReserved: 10, cartonsPicked: 5, cartonsReleased: 0,
      systemUnits: 500, countedUnits: 200, unitsPerCarton: 100 })).toEqual({ missingCartons: 3, availableCartons: 2 });
  });

  it("does not count damaged cartons twice when the pallet also has a shortage", () => {
    expect(reconcilePickSourceCount({ cartonsReserved: 10, cartonsPicked: 5, cartonsReleased: 2,
      systemUnits: 300, countedUnits: 200, unitsPerCarton: 100 })).toEqual({ missingCartons: 1, availableCartons: 2 });
  });

  it("releases the full remaining demand when the source pallet is empty", () => {
    expect(reconcilePickSourceCount({ cartonsReserved: 8, cartonsPicked: 3, cartonsReleased: 0,
      systemUnits: 500, countedUnits: 0, unitsPerCarton: 100 })).toEqual({ missingCartons: 5, availableCartons: 0 });
  });

  it("keeps counted cartons available when the physical count matches the snapshot", () => {
    expect(reconcilePickSourceCount({ cartonsReserved: 8, cartonsPicked: 3, cartonsReleased: 0,
      systemUnits: 500, countedUnits: 500, unitsPerCarton: 100 })).toEqual({ missingCartons: 0, availableCartons: 5 });
  });

  it("rejects surplus, fractional-carton, and over-released inputs", () => {
    expect(reconcilePickSourceCount({ cartonsReserved: 8, cartonsPicked: 3, cartonsReleased: 0,
      systemUnits: 500, countedUnits: 600, unitsPerCarton: 100 })).toBeNull();
    expect(reconcilePickSourceCount({ cartonsReserved: 8, cartonsPicked: 3, cartonsReleased: 0,
      systemUnits: 500, countedUnits: 450, unitsPerCarton: 100 })).toBeNull();
    expect(reconcilePickSourceCount({ cartonsReserved: 8, cartonsPicked: 5, cartonsReleased: 4,
      systemUnits: 100, countedUnits: 100, unitsPerCarton: 100 })).toBeNull();
  });
});
