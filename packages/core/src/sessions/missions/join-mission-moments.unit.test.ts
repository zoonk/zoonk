import { describe, expect, it } from "vitest";
import { type MissionMomentView } from "../completion-contract";
import { joinMissionMoments } from "./join-mission-moments";

const CALL_DONE = { done: 1, kind: "call", status: "done", total: 1 } as const;
const MOCK_DONE = { done: 1, kind: "mock", status: "done", total: 1 } as const;
const MOCK_LEFT = { ...MOCK_DONE, done: 0, status: "todo" } as const;

function moment(overrides: Partial<MissionMomentView>): MissionMomentView {
  return {
    completed: [],
    fullMeal: { bonus: 0, paid: false },
    missions: [CALL_DONE, MOCK_LEFT],
    ...overrides,
  };
}

describe(joinMissionMoments, () => {
  it("joins every mission completed, with the missions as the last activity left them", () => {
    const last = moment({ completed: ["mock"], missions: [CALL_DONE, MOCK_DONE] });

    expect(joinMissionMoments([moment({ completed: ["call"] }), null, last])).toStrictEqual({
      ...last,
      completed: ["call", "mock"],
    });
  });
});
