import { describe, expect, it } from "vitest";
import { getTeamStep, pickNextInRace } from "./room-answers";

const questions = [
  { id: "easy", level: -1 },
  { id: "easy2", level: -1 },
  { id: "middle", level: 0 },
  { id: "middle2", level: 0 },
  { id: "hard", level: 1 },
];

describe("a race between tables", () => {
  it("starts easy and follows the room up and down", () => {
    expect(pickNextInRace({ asked: [], questions, share: null })?.id).toBe("easy");
    expect(pickNextInRace({ asked: ["easy"], questions, share: 0.9 })?.id).toBe("middle");
    expect(pickNextInRace({ asked: ["middle"], questions, share: 0.5 })?.id).toBe("middle2");
    expect(pickNextInRace({ asked: ["middle"], questions, share: 0.1 })?.id).toBe("easy");
  });

  it("asks the closest one left, and none twice", () => {
    const asked = ["easy", "easy2", "middle", "middle2"];

    expect(pickNextInRace({ asked, questions, share: 0 })?.id).toBe("hard");

    expect(pickNextInRace({ asked: [...asked, "hard"], questions, share: 1 })).toBeNull();
  });

  it("moves a table by how many of it got it, so a table of three isn't behind one of six", () => {
    const right = { isRight: true };
    const wrong = { isRight: false };

    expect(getTeamStep([right, right, wrong])).toBeCloseTo(
      getTeamStep([right, right, right, right, wrong, wrong]),
    );

    expect(getTeamStep([])).toBe(0);
  });
});
