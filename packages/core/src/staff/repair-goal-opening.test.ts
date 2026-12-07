import {
  STAFF_PROPOSE_SCOPE,
  STAFF_READ_SCOPE,
  STAFF_REPAIR_SCOPE,
} from "@zoonk/auth/cli-login-contract";
import { DbNull, prisma } from "@zoonk/db";
import { goalFixture, planFixture, planItemFixture } from "@zoonk/testing/fixtures/goals";
import { skillFixture } from "@zoonk/testing/fixtures/skills";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { headers } from "next/headers";
import { describe, expect, it, vi } from "vitest";
import { cliTokenFixture } from "../../../auth/src/_test-utils/cli-tokens";
import { repairGoalOpening } from "./repair-goal-opening";

async function signInCli({
  role = "admin",
  scopes = [STAFF_READ_SCOPE, STAFF_REPAIR_SCOPE],
}: { role?: "admin" | "user"; scopes?: string[] } = {}) {
  const user = await userFixture({ role });
  const { accessToken } = await cliTokenFixture({ scopes, user });
  vi.mocked(headers).mockResolvedValue(new Headers({ authorization: `Bearer ${accessToken}` }));
}

/** A learn goal whose graph opens with `vectors`, the skill its first lesson teaches. */
async function openingGoal({
  needsAlgebra = true,
  ...attrs
}: Partial<Parameters<typeof goalFixture>[0]> & { needsAlgebra?: boolean } = {}) {
  const user = await userFixture();
  const [vectors, algebra] = await Promise.all([skillFixture(), skillFixture()]);

  if (needsAlgebra) {
    await prisma.skillPrerequisite.create({
      data: { prerequisiteId: algebra.id, skillId: vectors.id },
    });
  }

  const goal = await goalFixture({
    details: { level: "none" },
    kind: "learn",
    openingSkill: {
      course: { countrySpecific: false, id: "course-id", key: "math", title: "Mathematics" },
      skill: {
        area: "Vectors",
        description: vectors.description,
        estimatedLessons: 6,
        id: vectors.id,
        key: "vectors",
        level: "beginner",
        name: vectors.name,
      },
    },
    userId: user.id,
    ...attrs,
  });

  const plan = await planFixture({
    goalId: goal.id,
    graph: {
      phases: [
        { milestone: "Vectors", name: "Getting oriented" },
        { milestone: "Functions", name: "Working locally" },
      ],
      skills: [vectors, algebra].map((skill, phase) => ({
        area: "Mathematics",
        lessons: 6,
        name: skill.name,
        phase,
        skillId: skill.id,
        weight: null,
      })),
    },
  });

  const finished = await planItemFixture({
    completedAt: new Date(),
    planId: plan.id,
    status: "done",
  });

  return { algebra, finished, goal };
}

function owedRebuilds(goalId: string) {
  return prisma.followUp.count({ where: { key: goalId, kind: "rebuildGoalCurriculum" } });
}

describe(repairGoalOpening, () => {
  it("previews with a staff read login, applies only with the repair scope, and refuses a learner", async () => {
    const { algebra, goal } = await openingGoal();
    const repair = (apply: boolean) => repairGoalOpening({ apply, goalId: goal.id });

    await signInCli({ scopes: [STAFF_READ_SCOPE, STAFF_PROPOSE_SCOPE] });

    await expect(repair(false)).resolves.toStrictEqual({
      builtOn: [algebra.id],
      status: "preview",
    });

    await expect(repair(true)).resolves.toStrictEqual({ status: "missingScope" });

    await signInCli({ role: "user" });

    await expect(repair(false)).resolves.toStrictEqual({ status: "forbidden" });

    vi.mocked(headers).mockResolvedValue(new Headers());

    await expect(repair(true)).resolves.toStrictEqual({ status: "unauthorized" });

    await expect(owedRebuilds(goal.id)).resolves.toBe(0);
  });

  it("owes one rebuild without the saved opening for a plan that opens before what its first skill builds on, keeping finished lessons", async () => {
    await signInCli();
    const { algebra, finished, goal } = await openingGoal();
    const repair = () => repairGoalOpening({ apply: true, goalId: goal.id });

    await expect(repair()).resolves.toStrictEqual({ builtOn: [algebra.id], status: "applied" });
    await expect(repair()).resolves.toStrictEqual({ status: "notFound" });
    await expect(owedRebuilds(goal.id)).resolves.toBe(1);

    await expect(prisma.goal.findUniqueOrThrow({ where: { id: goal.id } })).resolves.toMatchObject({
      openingLessonId: null,
      openingSkill: null,
    });

    await expect(
      prisma.planItem.findUniqueOrThrow({ where: { id: finished.id } }),
    ).resolves.toMatchObject({ status: "done" });
  });

  it("leaves an opening that builds on nothing after it alone, and finds no goal outside active learn goals with an opening", async () => {
    await signInCli();

    const [fine, exam, paused, noOpening] = await Promise.all([
      openingGoal({ needsAlgebra: false }),
      openingGoal({ kind: "exam" }),
      openingGoal({ status: "paused" }),
      openingGoal({ openingSkill: DbNull }),
    ]);

    const results = await Promise.all(
      [fine, exam, paused, noOpening].map(({ goal }) =>
        repairGoalOpening({ apply: true, goalId: goal.id }),
      ),
    );

    expect(results).toStrictEqual([
      { builtOn: [], status: "unchanged" },
      { status: "notFound" },
      { status: "notFound" },
      { status: "notFound" },
    ]);

    await expect(owedRebuilds(fine.goal.id)).resolves.toBe(0);
  });
});
