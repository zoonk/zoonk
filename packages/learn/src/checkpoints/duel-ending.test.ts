import { describe, expect, it } from "vitest";
import { getAnswerBeat, getEndingBeat, getShieldCracks } from "./duel-ending";

describe(getShieldCracks, () => {
  it("leaves the shield whole until the first right answer", () => {
    expect(getShieldCracks({ broken: 0, segments: 7 })).toBe(0);
  });

  it("cracks it once with the first right answer, twice from half the pass mark", () => {
    expect(getShieldCracks({ broken: 1, segments: 7 })).toBe(1);
    expect(getShieldCracks({ broken: 3, segments: 7 })).toBe(1);
    expect(getShieldCracks({ broken: 4, segments: 7 })).toBe(2);
    expect(getShieldCracks({ broken: 6, segments: 7 })).toBe(2);
  });
});

describe(getAnswerBeat, () => {
  it("takes a right answer on the shield and blocks a miss", () => {
    expect(getAnswerBeat(true)).toStrictEqual({ act: "flinch", sound: "crack" });
    expect(getAnswerBeat(false)).toStrictEqual({ act: "smug", sound: "knock" });
  });
});

describe(getEndingBeat, () => {
  it("breaks the shield on a win and lets him laugh on a loss", () => {
    expect(getEndingBeat(true)).toStrictEqual({ act: "defeat", sound: "shatter" });
    expect(getEndingBeat(false)).toStrictEqual({ act: "triumph", sound: "encore" });
  });
});
