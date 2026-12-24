import { describe, expect, it } from "vitest";
import { type WorkNeed } from "../../work/work-facts";
import { toWhatsLeft } from "./whats-left";

const ALONE = { isLaw: true, wasTaught: false };
const IN_A_ROOM = { isLaw: true, wasTaught: true };

/** Every point of a course somebody may be at, but the end of what they do on a screen. */
const HALFWAY: WorkNeed[][] = [
  ["lessons", "check", "signature"],
  ["check", "signature"],
  ["check"],
  ["time"],
  ["practice"],
  ["practice", "lessons"],
  ["check", "signedSheet"],
];

describe(toWhatsLeft, () => {
  it("says nothing of how far somebody is who learns by themselves", () => {
    expect(new Set(HALFWAY.map((needs) => toWhatsLeft(needs, ALONE)))).toStrictEqual(
      new Set([null]),
    );
  });

  it("says the same of everybody taught in a room, however far they are on their own", () => {
    expect(new Set(HALFWAY.map((needs) => toWhatsLeft(needs, IN_A_ROOM)))).toStrictEqual(
      new Set(["lessons"]),
    );

    expect(toWhatsLeft(["practice", "signature"], { isLaw: false, wasTaught: true })).toBe(
      "practice",
    );
  });

  it("names a signature once nothing else is left, and the paper one alone", () => {
    expect(toWhatsLeft(["signature"], ALONE)).toBe("signature");
    expect(toWhatsLeft(["signature", "signedSheet"], IN_A_ROOM)).toBe("signature");
    expect(toWhatsLeft(["signedSheet"], ALONE)).toBe("sheet");
    expect(toWhatsLeft([], IN_A_ROOM)).toBeNull();
  });
});
