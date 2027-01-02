import { describe, expect, it } from "vitest";
import { planStops } from "./plan-path";

const plan = ({
  before = [],
  level,
  needs = [],
}: {
  before?: string[];
  level: "gettingThere" | "needsHand";
  needs?: string[];
}) =>
  planStops({
    before,
    goal: { level, skillId: "goal" },
    needsHand: new Set(["goal", ...needs]),
  }).map(({ kind, skillId }) => `${kind} ${skillId}`);

describe(planStops, () => {
  it("starts on what the goal is built on only when that needs a hand too", () => {
    expect(
      plan({ before: ["known", "shaky"], level: "needsHand", needs: ["shaky"] }),
    ).toStrictEqual(["practice shaky", "lesson goal", "practice goal"]);

    expect(plan({ before: ["known"], level: "needsHand" })).toStrictEqual([
      "lesson goal",
      "practice goal",
    ]);
  });

  it("only practices what somebody is getting there with", () => {
    expect(plan({ before: ["shaky"], level: "gettingThere", needs: ["shaky"] })).toStrictEqual([
      "practice goal",
    ]);
  });
});
