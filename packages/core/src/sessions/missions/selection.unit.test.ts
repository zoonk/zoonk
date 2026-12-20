import { describe, expect, it } from "vitest";
import { type MissionPick } from "./catalog";
import { pickGoalMissions } from "./pick-goal-missions";

const next = { exam: null, mistakes: null, status: "preparing", writing: false } as const;

function outside(kind: MissionPick["kind"]): MissionPick {
  return { anchor: {}, kind, total: 1 };
}

describe(pickGoalMissions, () => {
  it("fills the remaining slots by least recent kind", () => {
    const picks = pickGoalMissions({
      items: [],
      next,
      outside: (["askBuddy", "call", "practice", "pronunciation"] as const).map((kind) =>
        outside(kind),
      ),
      recentPicks: [["practice"], ["pronunciation"]],
    });

    expect(picks.map(({ kind }) => kind)).toStrictEqual(["call", "askBuddy", "pronunciation"]);
  });

  it("offers one practice when two candidates teach the same kind of work", () => {
    const picks = pickGoalMissions({
      items: [],
      next,
      outside: (["practice", "weakSpot", "askBuddy"] as const).map((kind) => outside(kind)),
      recentPicks: [],
    });

    expect(picks.map(({ kind }) => kind)).toStrictEqual(["practice", "askBuddy"]);
  });
});
