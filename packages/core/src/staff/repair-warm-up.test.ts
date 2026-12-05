import {
  STAFF_PROPOSE_SCOPE,
  STAFF_READ_SCOPE,
  STAFF_REPAIR_SCOPE,
} from "@zoonk/auth/cli-login-contract";
import { prisma } from "@zoonk/db";
import { goalFixture, planFixture } from "@zoonk/testing/fixtures/goals";
import { learningEventFixture } from "@zoonk/testing/fixtures/learning-events";
import { skillFixture } from "@zoonk/testing/fixtures/skills";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { warmUpFixture } from "@zoonk/testing/fixtures/warm-ups";
import { headers } from "next/headers";
import { describe, expect, it, vi } from "vitest";
import { cliTokenFixture } from "../../../auth/src/_test-utils/cli-tokens";
import { repairWarmUp } from "./repair-warm-up";

async function signInCli({
  role = "admin",
  scopes = [STAFF_READ_SCOPE, STAFF_REPAIR_SCOPE],
}: { role?: "admin" | "user"; scopes?: string[] } = {}) {
  const user = await userFixture({ role });
  const { accessToken } = await cliTokenFixture({ scopes, user });
  vi.mocked(headers).mockResolvedValue(new Headers({ authorization: `Bearer ${accessToken}` }));
}

async function builtGoal({
  skills = 1,
  ...attrs
}: Partial<Parameters<typeof goalFixture>[0]> & { skills?: number } = {}) {
  const user = await userFixture();
  const written = await Promise.all(Array.from({ length: skills }, () => skillFixture()));
  const goal = await goalFixture({ kind: "exam", userId: user.id, ...attrs });

  await planFixture({
    goalId: goal.id,
    graph: {
      phases: [{ milestone: null, name: "Phase" }],
      skills: written.map((skill) => ({
        area: null,
        lessons: 1,
        name: skill.name,
        phase: 0,
        skillId: skill.id,
        weight: null,
      })),
    },
  });

  return goal;
}

function owedDecks(goalId: string) {
  return prisma.followUp.count({ where: { key: goalId, kind: "prepareGoalWarmUp" } });
}

describe(repairWarmUp, () => {
  it("previews with a staff read login, applies only with the repair scope, and refuses a learner", async () => {
    const goal = await builtGoal();
    const repair = (apply: boolean) => repairWarmUp({ apply, goalId: goal.id });

    await signInCli({ scopes: [STAFF_READ_SCOPE, STAFF_PROPOSE_SCOPE] });

    await expect(repair(false)).resolves.toStrictEqual({ status: "preview" });
    await expect(repair(true)).resolves.toStrictEqual({ status: "missingScope" });

    await signInCli({ role: "user" });

    await expect(repair(false)).resolves.toStrictEqual({ status: "forbidden" });

    vi.mocked(headers).mockResolvedValue(new Headers());

    await expect(repair(true)).resolves.toStrictEqual({ status: "unauthorized" });

    await expect(owedDecks(goal.id)).resolves.toBe(0);
  });

  it("owes one deck for a built goal without one, and none while it waits", async () => {
    await signInCli();
    const goal = await builtGoal();
    const repair = () => repairWarmUp({ apply: true, goalId: goal.id });

    await expect(repair()).resolves.toStrictEqual({ status: "applied" });
    await expect(repair()).resolves.toStrictEqual({ status: "owed" });
    await expect(owedDecks(goal.id)).resolves.toBe(1);
  });

  it("owes a deck again when the linked one isn't ready, and leaves a ready one alone", async () => {
    await signInCli();

    const [ready, failed] = await Promise.all([
      warmUpFixture(),
      warmUpFixture({ status: "failed" }),
    ]);

    const [withReady, withFailed] = await Promise.all([
      builtGoal({ warmUpId: ready.id }),
      builtGoal({ warmUpId: failed.id }),
    ]);

    await expect(repairWarmUp({ apply: true, goalId: withReady.id })).resolves.toStrictEqual({
      status: "unchanged",
    });

    await expect(repairWarmUp({ apply: true, goalId: withFailed.id })).resolves.toStrictEqual({
      status: "applied",
    });

    await expect(owedDecks(withReady.id)).resolves.toBe(0);
  });

  it("leaves a goal whose learner already finished a lesson, since no wait would show its deck", async () => {
    await signInCli();
    const goal = await builtGoal();

    await learningEventFixture({ goalId: goal.id, lessonKind: "library", userId: goal.userId });

    await expect(repairWarmUp({ apply: true, goalId: goal.id })).resolves.toStrictEqual({
      status: "unchanged",
    });

    await expect(owedDecks(goal.id)).resolves.toBe(0);
  });

  it("finds no goal that is unbuilt, an explanation or not active", async () => {
    await signInCli();

    const goals = await Promise.all([
      builtGoal({ skills: 0 }),
      builtGoal({ kind: "explain" }),
      builtGoal({ status: "paused" }),
    ]);

    const results = await Promise.all(
      goals.map((goal) => repairWarmUp({ apply: true, goalId: goal.id })),
    );

    expect(results).toStrictEqual([
      { status: "notFound" },
      { status: "notFound" },
      { status: "notFound" },
    ]);
  });
});
