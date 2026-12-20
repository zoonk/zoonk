import { playableMistakeFixture } from "@zoonk/testing/fixtures/learner";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { countDatabaseStatements } from "@zoonk/testing/statement-counter";
import { describe, expect, it } from "vitest";
import { learnerGoalFixture } from "../learner/_test-utils/learner-goal";
import { loadNotebookSkillIds } from "./notebook-skills";

async function countNotebookReads(otherGoals: number) {
  const user = await userFixture();

  const [current, ...others] = await Promise.all(
    Array.from({ length: otherGoals + 1 }, () =>
      learnerGoalFixture({ itemsPerSkill: 0, rounds: [2], userId: user.id }),
    ),
  );

  const outside = await playableMistakeFixture({ userId: user.id });
  await playableMistakeFixture({ skillId: others[0]?.skills[0]?.id, userId: user.id });

  const { result, statements } = await countDatabaseStatements(() =>
    loadNotebookSkillIds({ goalId: current?.goal.id ?? "", userId: user.id }),
  );

  expect(result).toContain(outside.skillId);
  expect(result).not.toContain(others[0]?.skills[0]?.id);

  return statements;
}

describe(loadNotebookSkillIds, () => {
  it("reads a learner's other goals in the same statements however many they have", async () => {
    const [one, five] = await Promise.all([countNotebookReads(1), countNotebookReads(5)]);

    expect(five).toBe(one);
  });
});
