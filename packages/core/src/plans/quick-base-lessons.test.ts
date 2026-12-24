import { likePattern, prisma } from "@zoonk/db";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mockSession } from "../_test-utils/mock-session";
import { enemBiologyGoal, setClock } from "./_test-utils/enem-biology";
import * as quickBases from "./_utils/quick-bases";
import { changeGoalPath } from "./change-goal-plan";
import { createGoalPath } from "./create-goal-plan";

async function setup() {
  const built = await enemBiologyGoal({ days: 30 });
  mockSession(built.user.id);
  await createGoalPath({ goalId: built.goal.id, graph: built.graph });
  return built;
}

function findQuickLessons(skillId: string) {
  return prisma.orm.public.Lesson.where((row) =>
    row.identityKey.like(likePattern.endsWith(`quick:${skillId}`)),
  )
    .select("id")
    .all();
}

async function skillLessons({ planId, skillId }: { planId: string; skillId: string }) {
  const items = await prisma.orm.public.PlanItem.where({ kind: "lesson", planId, skillId })
    .orderBy((row) => row.position.asc())
    .all();

  return items.map((item) => item.lessonId);
}

describe("a base's quick lesson, created when the learner picks it", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    setClock(0);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("places one quick lesson when another run creates it at the same moment", async () => {
    const { goal, living, plan } = await setup();
    const ensure = quickBases.ensureQuickBaseLessons;

    vi.spyOn(quickBases, "ensureQuickBaseLessons").mockImplementationOnce(async (settings) => {
      await Promise.all([ensure(settings), ensure(settings)]);
    });

    await expect(
      changeGoalPath({
        goalId: goal.id,
        input: {
          operations: [
            { choices: [{ choice: "quick", skillId: living.id }], kind: "setBaseChoices" },
          ],
          timeZone: "UTC",
        },
      }),
    ).resolves.toMatchObject({ status: "applied" });

    const quick = await findQuickLessons(living.id);

    expect(quick).toHaveLength(1);

    await expect(skillLessons({ planId: plan.id, skillId: living.id })).resolves.toStrictEqual([
      quick[0]?.id,
    ]);
  });
});
