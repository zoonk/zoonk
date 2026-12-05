import {
  STAFF_PROPOSE_SCOPE,
  STAFF_READ_SCOPE,
  STAFF_REPAIR_SCOPE,
} from "@zoonk/auth/cli-login-contract";
import { type CourseLevel, prisma } from "@zoonk/db";
import { goalFixture, planFixture, planItemFixture } from "@zoonk/testing/fixtures/goals";
import { skillFixture } from "@zoonk/testing/fixtures/skills";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { headers } from "next/headers";
import { describe, expect, it, vi } from "vitest";
import { cliTokenFixture } from "../../../auth/src/_test-utils/cli-tokens";
import { repairLanguageBands } from "./repair-language-bands";

async function signInCli({
  role = "admin",
  scopes = [STAFF_READ_SCOPE, STAFF_REPAIR_SCOPE],
}: { role?: "admin" | "user"; scopes?: string[] } = {}) {
  const user = await userFixture({ role });
  const { accessToken } = await cliTokenFixture({ scopes, user });
  vi.mocked(headers).mockResolvedValue(new Headers({ authorization: `Bearer ${accessToken}` }));
}

async function languageGoal({
  levels = ["beginner", "intermediate"],
  ...attrs
}: Partial<Parameters<typeof goalFixture>[0]> & { levels?: CourseLevel[] } = {}) {
  const user = await userFixture();
  const skills = await Promise.all(levels.map((level) => skillFixture({ level })));

  const goal = await goalFixture({
    details: { level: "none", targetScore: "C1" },
    kind: "language",
    targetLanguage: "fr",
    userId: user.id,
    ...attrs,
  });

  const plan = await planFixture({
    goalId: goal.id,
    graph: {
      phases: [{ milestone: "Se présenter", name: "Premiers pas" }],
      skills: skills.map((skill) => ({
        area: "Français",
        lessons: 12,
        name: skill.name,
        phase: 0,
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

  return { finished, goal };
}

function owedRebuilds(goalId: string) {
  return prisma.followUp.count({ where: { key: goalId, kind: "rebuildGoalCurriculum" } });
}

describe(repairLanguageBands, () => {
  it("previews with a staff read login, applies only with the repair scope, and refuses a learner", async () => {
    const { goal } = await languageGoal();
    const repair = (apply: boolean) => repairLanguageBands({ apply, goalId: goal.id });

    await signInCli({ scopes: [STAFF_READ_SCOPE, STAFF_PROPOSE_SCOPE] });

    await expect(repair(false)).resolves.toStrictEqual({
      missing: ["advanced"],
      status: "preview",
    });

    await expect(repair(true)).resolves.toStrictEqual({ status: "missingScope" });

    await signInCli({ role: "user" });

    await expect(repair(false)).resolves.toStrictEqual({ status: "forbidden" });

    vi.mocked(headers).mockResolvedValue(new Headers());

    await expect(repair(true)).resolves.toStrictEqual({ status: "unauthorized" });

    await expect(owedRebuilds(goal.id)).resolves.toBe(0);
  });

  it("owes one rebuild for a graph missing a band, keeping finished lessons, and none while it waits", async () => {
    await signInCli();
    const { finished, goal } = await languageGoal();
    const repair = () => repairLanguageBands({ apply: true, goalId: goal.id });

    await expect(repair()).resolves.toStrictEqual({ missing: ["advanced"], status: "applied" });
    await expect(repair()).resolves.toStrictEqual({ missing: ["advanced"], status: "owed" });
    await expect(owedRebuilds(goal.id)).resolves.toBe(1);

    await expect(
      prisma.planItem.findUniqueOrThrow({ where: { id: finished.id } }),
    ).resolves.toMatchObject({ status: "done" });
  });

  it("leaves a graph with every band alone, and finds no goal outside active language goals with a written graph", async () => {
    await signInCli();

    const [complete, building, learn, paused] = await Promise.all([
      languageGoal({ levels: ["beginner", "intermediate", "advanced"] }),
      languageGoal({ levels: [] }),
      languageGoal({ kind: "learn" }),
      languageGoal({ status: "paused" }),
    ]);

    const results = await Promise.all(
      [complete, building, learn, paused].map(({ goal }) =>
        repairLanguageBands({ apply: true, goalId: goal.id }),
      ),
    );

    expect(results).toStrictEqual([
      { missing: [], status: "unchanged" },
      { status: "notFound" },
      { status: "notFound" },
      { status: "notFound" },
    ]);

    await expect(owedRebuilds(complete.goal.id)).resolves.toBe(0);
  });
});
