import { randomUUID } from "node:crypto";
import { countRows, found, prisma } from "@zoonk/db";
import { skillFixture, skillPrerequisiteFixture } from "@zoonk/testing/fixtures/skills";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { listOwed } from "../_test-utils/follow-ups";
import { mockSession } from "../_test-utils/mock-session";
import { planLibraryFixture, unplannedGoalFixture } from "./_test-utils/plan-library";
import { seenQuote } from "./_test-utils/seen-quote";
import * as replan from "./_utils/replan";
import { changeGoalPath } from "./change-goal-plan";
import { changeOwnLevel } from "./change-own-level";
import { createGoalPath } from "./create-goal-plan";
import { decidePathChange } from "./path/decide-path-change";
import { proposePathChange } from "./path/edit-path";

const NOW = new Date("2020-09-28T12:00:00Z");

async function setup() {
  const user = await userFixture();

  const library = await planLibraryFixture({
    skills: [
      { area: "Math", lessons: 8 },
      { area: "Biology", lessons: 6 },
    ],
  });

  const { goal, plan } = await unplannedGoalFixture({
    details: { level: "intermediate" },
    settings: { startDate: "2020-09-28" },
    timezone: "UTC",
    userId: user.id,
  });

  await createGoalPath({ goalId: goal.id, graph: library.graph });
  mockSession(user.id);

  return { goal, library, plan, user };
}

async function proposeRemovingMath() {
  const fixture = await setup();

  const proposal = await proposePathChange({
    goalId: fixture.goal.id,
    operations: [{ areas: ["Math"], kind: "skipAreas" }],
    reason: "Remove the math topic.",
    source: "memory",
  });

  if (!("changeId" in proposal)) {
    throw new Error(`Expected a waiting proposal, received ${proposal.status}`);
  }

  return { ...fixture, changeId: proposal.changeId };
}

async function forgetOwedLessons({ planId, userId }: { planId: string; userId: string }) {
  await prisma.orm.public.FollowUp.where({ userId }).deleteAndCount();
  await found(prisma.orm.public.Plan.where({ id: planId }).updateAll({ lessonsAskedAt: null }));
}

/** A request that dies after its write commits can't be produced with the real dependencies. */
function dieAfterCommit() {
  vi.spyOn(replan, "revalidatePlanTags").mockImplementationOnce(() => {
    throw new Error("request died after the commit");
  });
}

async function expectOwedLessons({ goalId, userId }: { goalId: string; userId: string }) {
  await expect(listOwed(userId)).resolves.toStrictEqual([
    { input: { goalId, lessonsAskedAt: NOW.getTime() }, key: goalId, kind: "prepareGoalLessons" },
  ]);

  await expect(prisma.orm.public.Plan.where({ goalId }).firstOrThrow()).resolves.toMatchObject({
    lessonsAskedAt: NOW,
  });
}

describe("a plan change owes its lessons in the transaction that saves it", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(NOW);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("applying a proposal still owes them when the request dies after the commit", async () => {
    const { changeId, goal, plan, user } = await proposeRemovingMath();

    await forgetOwedLessons({ planId: plan.id, userId: user.id });
    dieAfterCommit();

    await expect(
      decidePathChange({
        changeId,
        decision: { quote: await seenQuote(changeId), status: "applied", timeZone: "UTC" },
        goalId: goal.id,
      }),
    ).rejects.toThrow("request died after the commit");

    await expect(
      prisma.orm.public.PlanChange.where({ id: changeId }).firstOrThrow(),
    ).resolves.toMatchObject({ status: "applied" });

    await expectOwedLessons({ goalId: goal.id, userId: user.id });
  });

  it("undoing a change still owes them when the request dies after the commit", async () => {
    const { changeId, goal, plan, user } = await proposeRemovingMath();

    await decidePathChange({
      changeId,
      decision: { quote: await seenQuote(changeId), status: "applied", timeZone: "UTC" },
      goalId: goal.id,
    });

    await forgetOwedLessons({ planId: plan.id, userId: user.id });
    dieAfterCommit();

    await expect(
      decidePathChange({
        changeId,
        decision: { status: "undone", timeZone: "UTC" },
        goalId: goal.id,
      }),
    ).rejects.toThrow("request died after the commit");

    await expect(
      prisma.orm.public.PlanChange.where({ id: changeId }).firstOrThrow(),
    ).resolves.toMatchObject({ status: "proposed" });

    await expectOwedLessons({ goalId: goal.id, userId: user.id });
  });

  it("a learner's own change still owes them when the request dies after the commit", async () => {
    const { goal, plan, user } = await setup();

    await forgetOwedLessons({ planId: plan.id, userId: user.id });
    dieAfterCommit();

    await expect(
      changeGoalPath({
        goalId: goal.id,
        input: { operations: [{ areas: ["Math"], kind: "skipAreas" }], timeZone: "UTC" },
      }),
    ).rejects.toThrow("request died after the commit");

    await expect(countRows(prisma.orm.public.PlanChange.where({ planId: plan.id }))).resolves.toBe(
      1,
    );

    await expectOwedLessons({ goalId: goal.id, userId: user.id });
  });

  it("lowering their own level still owes them when the request dies after the commit", async () => {
    const { goal, library, plan, user } = await setup();
    const foundation = await skillFixture({ name: `Counting ${randomUUID()}` });

    await skillPrerequisiteFixture({
      prerequisiteId: foundation.id,
      skillId: library.skills[0]?.id ?? "",
    });

    await forgetOwedLessons({ planId: plan.id, userId: user.id });
    dieAfterCommit();

    await expect(
      changeOwnLevel({ goalId: goal.id, input: { level: "basic", timeZone: "UTC" } }),
    ).rejects.toThrow("request died after the commit");

    await expect(
      prisma.orm.public.PlanItem.where({ planId: plan.id, skillId: foundation.id }).first(),
    ).resolves.not.toBeNull();

    await expectOwedLessons({ goalId: goal.id, userId: user.id });
  });

  it("owes no lessons for a base choice that leaves the plan as it was", async () => {
    const { goal, library, plan, user } = await setup();
    await forgetOwedLessons({ planId: plan.id, userId: user.id });
    const [base] = library.skills;

    await expect(
      changeGoalPath({
        goalId: goal.id,
        input: {
          operations: [
            { choices: [{ choice: "essential", skillId: base?.id ?? "" }], kind: "setBaseChoices" },
          ],
          timeZone: "UTC",
        },
      }),
    ).resolves.toStrictEqual({ onboardingMissions: null, status: "unchanged" });

    await expect(listOwed(user.id)).resolves.toStrictEqual([]);
  });
});
