import { describe, expect, it } from "vitest";
import { freezeClock } from "../_test-utils/frozen-clock";
import { changeGoalPath } from "../plans/change-goal-plan";
import { PATH_NOW, pathGoalFixture } from "./_test-utils/path-goal";
import { readNext, startedStop } from "./_test-utils/play-stop";

describe(changeGoalPath, () => {
  it.each([
    { firstArea: "Law", kind: "focusAreas", secondArea: "Ethics" },
    { firstArea: "History", kind: "skipAreas", secondArea: "Law" },
  ] as const)(
    "changes what comes next on $kind, but keeps the block once a lesson of it starts",
    async ({ kind, firstArea, secondArea }) => {
      freezeClock(PATH_NOW);

      const { goal } = await pathGoalFixture({
        chapters: [
          { area: "History", lessons: 3, title: "History" },
          { area: "Law", lessons: 6, title: "Law" },
          { area: "Strategy", lessons: 6, title: "Strategy" },
          { area: "Ethics", lessons: 6, title: "Ethics" },
        ],
        goal: { kind: "exam" },
      });

      const edit = (area: string) =>
        changeGoalPath({ goalId: goal.id, input: { operations: [{ areas: [area], kind }] } });

      const before = await readNext(goal.id);

      await expect(edit(firstArea)).resolves.toMatchObject({ status: "applied" });

      const waiting = await readNext(goal.id);

      expect(before.block.title).toBe("History");
      expect(waiting.block.title).toBe("Law");

      const { stop } = await startedStop({ goalId: goal.id, stopKey: waiting.nextKey ?? "" });

      await expect(edit(secondArea)).resolves.toMatchObject({ status: "applied" });

      const next = await readNext(goal.id);

      expect(next.nextKey).toBe(waiting.nextKey);

      expect(next.block.stops.find(({ key }) => key === stop.key)).toMatchObject({
        blockId: stop.blockId,
        status: "active",
      });
    },
  );
});
