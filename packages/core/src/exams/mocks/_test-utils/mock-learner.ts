import { type Skill, db, tables } from "@zoonk/db";
import { goalFixture, planFixture, planItemFixture } from "@zoonk/testing/fixtures/goals";
import { mockSession } from "../../../_test-utils/mock-session";
import { startAnytimeMock } from "../start-anytime-mock";

/** A signed-in learner with the blueprint's exam goal, a plan of one lesson per skill and Plus. */
export async function mockLearnerFixture({
  blueprintId,
  plus = true,
  skills,
  userId,
}: {
  blueprintId: string;
  plus?: boolean;
  skills: { area: string | null; skill: Skill }[];
  userId: string;
}) {
  const goal = await goalFixture({
    examBlueprintId: blueprintId,
    kind: "exam",
    timezone: "UTC",
    userId,
  });

  const plan = await planFixture({
    goalId: goal.id,
    graph: {
      skills: skills.map(({ area, skill }) => ({
        area,
        lessons: 1,
        name: skill.name,
        round: 0,
        skillId: skill.id,
        weight: null,
      })),
    },
  });

  await Promise.all([
    ...skills.map(({ skill }, position) =>
      planItemFixture({ kind: "lesson", planId: plan.id, position, skillId: skill.id }),
    ),
    plus
      ? db
          .insert(tables.subscriptions)
          .values({ plan: "plus", provider: "zoonk", referenceId: userId, status: "active" })
      : null,
  ]);

  mockSession(userId);
  return { goal, plan };
}

export async function startFullMock(goalId: string): Promise<string> {
  const started = await startAnytimeMock({
    goalId,
    input: { shape: { area: null, day: null, kind: "full" } },
  });

  if (started.status !== "started") {
    throw new Error(`Expected a started mock, got ${started.status}`);
  }

  return started.id;
}
