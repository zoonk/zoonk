import { getStreamedEvents } from "@/workflows/_test-utils/parse-stream-events";
import { taskResult } from "@/workflows/_test-utils/recorded-outputs";
import { backgroundTaskWorkflow } from "@/workflows/follow-ups/background-task-workflow";
import { prepareWarmUp } from "@/workflows/goals/goal-warm-up";
import { classifyGoalSpecificity } from "@zoonk/ai/tasks/identity/goal-specificity";
import { checkWarmUpCards } from "@zoonk/ai/tasks/warm-up/check-warm-up-cards";
import { generateWarmUpCards } from "@zoonk/ai/tasks/warm-up/write-warm-up-cards";
import { STAFF_READ_SCOPE, STAFF_REPAIR_SCOPE } from "@zoonk/auth/cli-login-contract";
import { listFollowUps } from "@zoonk/core/follow-ups/follow-up-rows";
import { toPrivateScope } from "@zoonk/core/library/curriculum/curriculum-scope";
import { claimWarmUp, failWarmUp } from "@zoonk/core/library/warm-ups/claim-warm-up";
import { prisma } from "@zoonk/db";
import { goalFixture, planFixture } from "@zoonk/testing/fixtures/goals";
import { learningEventFixture } from "@zoonk/testing/fixtures/learning-events";
import {
  examBlueprintFixture,
  learnerSourceFixture,
  sourceFixture,
} from "@zoonk/testing/fixtures/sources";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { cliTokenFixture } from "../../../../../../packages/auth/src/_test-utils/cli-tokens";
import { staffRequest } from "../_test-utils/requests";
import { sendStaffAuthorization } from "../_test-utils/staff-authorization";
import { POST as postRepair } from "./route";

async function staff(scopes = [STAFF_READ_SCOPE, STAFF_REPAIR_SCOPE]) {
  const user = await userFixture({ role: "admin" });
  const { accessToken } = await cliTokenFixture({ scopes, user });
  sendStaffAuthorization(`Bearer ${accessToken}`);
}

async function classTest() {
  const user = await userFixture();

  const goal = await goalFixture({
    details: {
      classTest: true,
      followUps: [{ answer: "Single digits", question: "Which numbers?" }],
    },
    kind: "exam",
    prompt: "My class test",
    title: "Addition",
    userId: user.id,
  });

  await planFixture({
    goalId: goal.id,
    graph: {
      phases: [{ name: "Phase" }],
      skills: [{ lessons: 1, name: "Addition", phase: 0, skillId: crypto.randomUUID() }],
    },
  });

  return goal;
}

function request(goalId: string, apply = false) {
  return postRepair(staffRequest({ body: { apply, goalId }, path: "/staff/warm-up-repair" }));
}

async function repair(goalId: string, apply = false) {
  const response = await request(goalId, apply);

  expect(response.status).toBe(200);

  const body: unknown = await response.json();
  return body;
}

async function runRepair(userId: string) {
  const tasks = await listFollowUps(userId);
  const task = tasks.find(({ kind }) => kind === "prepareGoalWarmUp");

  if (task?.kind !== "prepareGoalWarmUp") {
    throw new Error("Expected the goal to owe a deck");
  }

  await backgroundTaskWorkflow(task);
}

describe("first lesson warm-ups", () => {
  beforeEach(() => {
    vi.mocked(generateWarmUpCards).mockResolvedValue(
      taskResult({
        cards: [1, 2].map((number) => ({
          options: [
            { correct: true, text: String(number + 1) },
            { correct: false, text: String(number + 2) },
          ],
          question: `What is ${number} + 1?`,
          reveal: `Adding one gives ${number + 1}.`,
        })),
      }),
    );

    vi.mocked(checkWarmUpCards).mockImplementation(async ({ cards }) =>
      taskResult({ verdicts: cards.map(({ id }) => ({ id, keep: true, problem: null })) }),
    );
  });

  it("publishes the same ready event for a private quiz built from the class material", async () => {
    const goal = await classTest();

    const source = await sourceFixture({
      extractedText: "Addition with counters",
      kind: "upload",
      visibility: "private",
    });

    await learnerSourceFixture({ goalId: goal.id, sourceId: source.id, userId: goal.userId });

    const context = {
      analytics: { distinctId: goal.userId, goalId: goal.id },
      workflowRunId: crypto.randomUUID(),
    };

    await prepareWarmUp({ context, goalId: goal.id, scope: toPrivateScope(goal) });
    const stored = await prisma.goal.findUniqueOrThrow({ where: { id: goal.id } });

    expect(getStreamedEvents()).toStrictEqual([
      { entityId: goal.id, status: "completed", step: "warmUpReady", warmUpId: stored.warmUpId },
    ]);

    const input = vi.mocked(generateWarmUpCards).mock.calls[0]![0];

    expect(input.goal).toContain("Addition with counters");
    expect(input.goal).toContain("Single digits");
    expect(input.analytics?.contentScope).toBe("personal");
    expect(vi.mocked(checkWarmUpCards).mock.calls[0]![0].analytics?.contentScope).toBe("personal");
  });

  it("previews for a read login, queues once with repair access, and replays without paying again", async () => {
    const goal = await classTest();
    await staff([STAFF_READ_SCOPE]);

    await expect(repair(goal.id)).resolves.toStrictEqual({ status: "preview" });

    const refused = await request(goal.id, true);

    expect(refused.status).toBe(403);
    await expect(listFollowUps(goal.userId)).resolves.toStrictEqual([]);

    await staff();
    const applied = await Promise.all([repair(goal.id, true), repair(goal.id, true)]);

    expect(applied).toStrictEqual(
      expect.arrayContaining([{ status: "applied" }, { status: "owed" }]),
    );

    await runRepair(goal.userId);

    const stored = await prisma.goal.findUniqueOrThrow({
      include: { warmUp: true },
      where: { id: goal.id },
    });

    expect(stored.warmUp).toMatchObject({ privateGoalId: goal.id, status: "ready" });

    await runRepair(goal.userId);

    await expect(repair(goal.id)).resolves.toStrictEqual({ status: "unchanged" });
    expect(classifyGoalSpecificity).not.toHaveBeenCalled();
    expect(generateWarmUpCards).toHaveBeenCalledOnce();
    expect(checkWarmUpCards).toHaveBeenCalledOnce();
  });

  it("links a shared exam deck to a second goal without reclassifying or generating twice", async () => {
    const [first, second, blueprint] = await Promise.all([
      classTest(),
      classTest(),
      examBlueprintFixture({ name: `Arithmetic ${crypto.randomUUID()}` }),
    ]);

    await prisma.goal.updateMany({
      data: { details: {}, examBlueprintId: blueprint.id },
      where: { id: { in: [first.id, second.id] } },
    });

    await staff();

    await expect(repair(first.id, true)).resolves.toStrictEqual({ status: "applied" });

    await runRepair(first.userId);

    await expect(repair(second.id, true)).resolves.toStrictEqual({ status: "applied" });

    await runRepair(second.userId);

    const decks = await prisma.warmUp.findMany({
      include: { goals: true },
      where: { goals: { some: { id: { in: [first.id, second.id] } } } },
    });

    expect(decks).toMatchObject([{ privateGoalId: null, status: "ready" }]);
    expect(decks[0]?.goals).toHaveLength(2);
    expect(classifyGoalSpecificity).not.toHaveBeenCalled();
    expect(generateWarmUpCards).toHaveBeenCalledOnce();
    expect(vi.mocked(generateWarmUpCards).mock.calls[0]![0].goal).toBe(blueprint.name);
    expect(checkWarmUpCards).toHaveBeenCalledOnce();
  });

  it("skips a terminal key even without a link and rechecks a finished lesson before spending", async () => {
    const [failed, finished] = await Promise.all([classTest(), classTest()]);
    await staff();
    const workflowRunId = crypto.randomUUID();

    const claim = await claimWarmUp({
      goalId: failed.id,
      scope: toPrivateScope(failed),
      workflowRunId,
    });

    if (claim.status !== "claimed") {
      throw new Error("Expected a new deck");
    }

    await failWarmUp({ id: claim.id, workflowRunId });
    await prisma.goal.update({ data: { warmUpId: null }, where: { id: failed.id } });

    await expect(repair(finished.id, true)).resolves.toStrictEqual({ status: "applied" });

    await learningEventFixture({
      goalId: finished.id,
      lessonKind: "library",
      userId: finished.userId,
    });

    await runRepair(finished.userId);

    const results = await Promise.all(
      [failed, finished].flatMap(({ id }) => [repair(id), repair(id, true)]),
    );

    expect(results).toStrictEqual(Array.from({ length: 4 }, () => ({ status: "unchanged" })));
    await expect(listFollowUps(failed.userId)).resolves.toStrictEqual([]);
    expect(classifyGoalSpecificity).not.toHaveBeenCalled();
    expect(generateWarmUpCards).not.toHaveBeenCalled();
    expect(checkWarmUpCards).not.toHaveBeenCalled();
  });
});
