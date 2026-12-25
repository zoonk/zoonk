import { db, foundRow } from "@zoonk/db";
import { goalFixture, planFixture, plannedSkills } from "@zoonk/testing/fixtures/goals";
import { skillFixture } from "@zoonk/testing/fixtures/skills";
import { userFixture } from "@zoonk/testing/fixtures/users";

export async function followWithOutdatedSummary(examBlueprintId: string) {
  const [user, skill] = await Promise.all([userFixture(), skillFixture()]);

  const outdated = { asked: 0, complete: false, offerQuestions: 9, total: 9 };

  const goal = await goalFixture({
    details: { focusTest: { summary: outdated } },
    examBlueprintId,
    kind: "exam",
    userId: user.id,
  });

  await planFixture({
    goalId: goal.id,
    graph: { skills: plannedSkills([{ ...skill, area: "Reading", lessons: 2 }]) },
  });

  return goal;
}

export async function readFollowerDetails(goalId: string) {
  const { details } = foundRow(await db.query.goals.findFirst({ where: { id: goalId } }));
  return details;
}
