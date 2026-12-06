import { describe, expect, it } from "vitest";
import { placeChartUnit } from "./chart-unit";

describe(placeChartUnit, () => {
  it("keeps a currency on each number, so its cents still show", () => {
    expect(placeChartUnit({ label: "Price", unit: "R$" })).toStrictEqual({
      label: "Price",
      numberUnit: "BRL",
    });
  });

  it("shows the rest of a money unit beside the axis label", () => {
    expect(placeChartUnit({ label: "Cost", unit: "USD per response" })).toStrictEqual({
      label: "Cost (per response)",
      numberUnit: "USD",
    });

    expect(placeChartUnit({ label: "Pay", unit: "R$ per hour" })).toStrictEqual({
      label: "Pay (per hour)",
      numberUnit: "BRL",
    });
  });
});
