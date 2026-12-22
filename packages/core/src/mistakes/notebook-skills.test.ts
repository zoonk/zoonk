import { playableMistakeFixture } from "@zoonk/testing/fixtures/learner";
import { lessonSkillFixture } from "@zoonk/testing/fixtures/library-lessons";
import { skillFixture } from "@zoonk/testing/fixtures/skills";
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

  // A finer skill of another goal's lesson sits in no plan graph: only that goal's plan holds it.
  const finer = await skillFixture();

  await lessonSkillFixture({
    lessonId: others[0]?.planItems[0]?.lessonId ?? "",
    skillId: finer.id,
  });

  const outside = await playableMistakeFixture({ userId: user.id });
  await playableMistakeFixture({ skillId: finer.id, userId: user.id });

  if (!current) {
    throw new Error("The learner needs a goal of their own.");
  }

  const { result, statements } = await countDatabaseStatements(() =>
    loadNotebookSkillIds({ goal: current.goal }),
  );

  expect(result).toContain(outside.skillId);
  expect(result).not.toContain(finer.id);

  return statements;
}

describe(loadNotebookSkillIds, () => {
  it("reads a learner's other goals in the same statements however many they have", async () => {
    const [one, five] = await Promise.all([countNotebookReads(1), countNotebookReads(5)]);

    expect(five).toBe(one);
  });
});
