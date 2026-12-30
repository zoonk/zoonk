import { describe, expect, it } from "vitest";
import { getGainedPercent } from "./gained-percent";

describe(getGainedPercent, () => {
  it("shows the fewest decimals that read differently before and after", () => {
    expect(getGainedPercent({ from: 0.396, to: 0.427 })).toStrictEqual({
      digits: 0,
      from: 40,
      to: 43,
    });

    expect(getGainedPercent({ from: 0.142, to: 0.1442 })).toStrictEqual({
      digits: 1,
      from: 142,
      to: 144,
    });

    expect(getGainedPercent({ from: 0.1421, to: 0.1424 })).toStrictEqual({
      digits: 2,
      from: 1421,
      to: 1424,
    });
  });

  it("says nothing under 1%, which reads as nothing done", () => {
    expect(getGainedPercent({ from: 0, to: 0.0099 })).toBeNull();
    expect(getGainedPercent({ from: 0.008, to: 0.011 })).toMatchObject({ from: 8, to: 11 });
  });

  it("says 100% only when every lesson is done", () => {
    expect(getGainedPercent({ from: 0.985, to: 0.998 })).toStrictEqual({
      digits: 1,
      from: 985,
      to: 998,
    });

    expect(getGainedPercent({ from: 0.99991, to: 0.99996 })).toMatchObject({ from: 99, to: 99 });
    expect(getGainedPercent({ from: 0.96, to: 1 })).toStrictEqual({ digits: 0, from: 96, to: 100 });
  });
});
