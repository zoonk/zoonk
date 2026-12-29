import { describe, expect, it } from "vitest";
import { getGainedPercent } from "./gained-percent";

describe(getGainedPercent, () => {
  it("counts whole percents when the stage moved one", () => {
    expect(getGainedPercent({ from: 0.396, to: 0.427 })).toStrictEqual({
      digits: 0,
      from: 40,
      to: 43,
    });
  });

  it("shows a decimal where the whole percent would stay the same", () => {
    expect(getGainedPercent({ from: 0.142, to: 0.1442 })).toStrictEqual({
      digits: 1,
      from: 142,
      to: 144,
    });

    expect(getGainedPercent({ from: 0, to: 0.004 })).toStrictEqual({ digits: 1, from: 0, to: 4 });
  });

  it("says 100% only when every lesson is done", () => {
    expect(getGainedPercent({ from: 0.985, to: 0.998 })).toStrictEqual({
      digits: 1,
      from: 985,
      to: 998,
    });

    expect(getGainedPercent({ from: 0.96, to: 1 })).toStrictEqual({ digits: 0, from: 96, to: 100 });
  });
});
