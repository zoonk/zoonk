import { waitForSleep } from "@workflow/vitest";
import { generateWholeSkillGraph } from "@zoonk/ai/tasks/curriculum/skill-graph-calls";
import { classifyGoalSpecificity } from "@zoonk/ai/tasks/identity/goal-specificity";
import { classifyMistakeCause } from "@zoonk/ai/tasks/mistakes/mistake-cause";
import { listCurrentUserGoalPaths } from "@zoonk/core/goals/list-current-user-goals";
import { updatePathGoal } from "@zoonk/core/goals/update-path-goal";
import { getGoalPath } from "@zoonk/core/plans/get-goal-plan";
import { answerPathOnboardingQuestion } from "@zoonk/core/view-models/onboarding/answer-onboarding-question";
import { countRows, found, prisma } from "@zoonk/db";
import { goalFixture, planFixture } from "@zoonk/testing/fixtures/goals";
import { mistakeFixture } from "@zoonk/testing/fixtures/learner";
import { itemFixture } from "@zoonk/testing/fixtures/skills";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getRun } from "workflow/api";
import { createSetUpGoalPlan } from "../../../../../packages/core/src/plans/_test-utils/set-up-plan";
import { stopStalledRun } from "../_shared/run-activity";
import { startOnce } from "../_shared/run-token";
import { heldInitialCurriculum } from "../_test-utils/held-initial-curriculum";
import { taskResult } from "../_test-utils/recorded-outputs";
import { wakeUntilEnded } from "../_test-utils/wake-until-ended";
import { getGoalContentToken } from "../goals/goal-content-workflow";
import { getGoalRebuildAsk } from "../goals/goal-rebuild-ask";
import { rebuildGoalCurriculumWorkflow } from "../goals/rebuild-goal-curriculum-workflow";
import {
  CAUSE,
  WAIT,
  dispatch,
  editLevel,
  goalRun,
  retry,
  savedGoal,
} from "./_test-utils/rebuild-follow-up";

vi.mock("@zoonk/core/users/get-session", () => import("@/_test-utils/account-session"));
vi.mock("@zoonk/core/analytics/request-platform", () => ({ getRequestPlatform: async () => null }));
vi.mock("@zoonk/ai/tasks/identity/goal-specificity", () => ({ classifyGoalSpecificity: vi.fn() }));

vi.mock("@zoonk/ai/tasks/curriculum/skill-graph-calls", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  generateWholeSkillGraph: vi.fn(),
}));

vi.mock("@zoonk/ai/tasks/mistakes/mistake-cause", () => ({ classifyMistakeCause: vi.fn() }));

describe("a learner's owed rebuild", () => {
  beforeEach(() => {
    vi.resetAllMocks();

    vi.mocked(classifyGoalSpecificity).mockResolvedValue(
      taskResult({ generalGoal: "Foundations", personalDetails: [], privateCourse: false }),
    );

    vi.mocked(classifyMistakeCause).mockResolvedValue({
      data: { cause: "trap" as const },
      provenance: {} as never,
      systemPrompt: "",
      usage: {} as never,
      userPrompt: "",
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
  });

  it("records a failed rebuild without blocking other owed work", { timeout: 60_000 }, async () => {
    vi.mocked(classifyGoalSpecificity).mockRejectedValue(new Error("refused"));
    const { goal, user } = await savedGoal();
    await editLevel(goal.id);
    const mistake = await mistakeFixture({ cause: null, userId: user.id });

    await prisma.orm.public.FollowUp.create({
      input: { cause: CAUSE, mistakeId: mistake.id },
      key: mistake.id,
      kind: "classifyMistakeCause",
      userId: user.id,
    });

    await dispatch(user.id);
    const rebuild = await goalRun(goal.id);

    await expect(rebuild.returnValue).rejects.toThrow();
    await expect(countRows(prisma.orm.public.FollowUp.where({ userId: user.id }))).resolves.toBe(1);

    const calls = vi.mocked(classifyGoalSpecificity).mock.calls.length;
    await dispatch(user.id);

    expect(classifyGoalSpecificity).toHaveBeenCalledTimes(calls);

    await expect(
      prisma.orm.public.FollowUp.where({ userId: user.id }).firstOrThrow(),
    ).resolves.toMatchObject({ failedAt: expect.any(Date) });

    await expect(
      prisma.orm.public.Plan.where({ goalId: goal.id }).firstOrThrow(),
    ).resolves.toMatchObject({ buildFailedAt: expect.any(Date) });
  });

  it(
    "holds the reveal after an edit and opens it when the actual rebuild finishes",
    { timeout: 60_000 },
    async () => {
      const { course, goal, lesson, user } = await savedGoal();

      expect(goal.primaryCourseId).toBeNull();
      await expect(getGoalPath(goal.id)).resolves.toMatchObject({ plan: { ready: true } });

      await editLevel(goal.id);

      await expect(getGoalPath(goal.id)).resolves.toMatchObject({ plan: { ready: false } });

      await dispatch(user.id);
      const rebuild = await goalRun(goal.id);

      await expect(rebuild.returnValue).resolves.toMatchObject({ status: "built" });

      await expect(countRows(prisma.orm.public.FollowUp.where({ userId: user.id }))).resolves.toBe(
        0,
      );

      await expect(getGoalPath(goal.id)).resolves.toMatchObject({ plan: { ready: true } });

      await expect(
        prisma.orm.public.Goal.where({ id: goal.id }).firstOrThrow(),
      ).resolves.toMatchObject({ openingLessonId: lesson.id, primaryCourseId: course.id });

      expect(generateWholeSkillGraph).toHaveBeenCalledWith(
        expect.objectContaining({ ownLevel: "basic", serviceTier: "priority" }),
      );
    },
  );

  it(
    "leaves failure visible, then the real Try again POST rebuilds and opens the reveal",
    { timeout: 60_000 },
    async () => {
      const { goal, user } = await savedGoal();
      await editLevel(goal.id);
      vi.mocked(classifyGoalSpecificity).mockRejectedValue(new Error("refused"));
      await dispatch(user.id);
      const failed = await goalRun(goal.id);

      await expect(failed.returnValue).rejects.toThrow();
      await expect(getGoalPath(goal.id)).resolves.toMatchObject({ plan: { ready: false } });

      await expect(countRows(prisma.orm.public.FollowUp.where({ userId: user.id }))).resolves.toBe(
        1,
      );

      vi.mocked(classifyGoalSpecificity).mockResolvedValue(
        taskResult({ generalGoal: "Foundations", personalDetails: [], privateCourse: false }),
      );

      const retried = await retry(goal.id);

      expect(retried.runId).not.toBe(failed.runId);
      await expect(retried.returnValue).resolves.toMatchObject({ status: "built" });
      await expect(getGoalPath(goal.id)).resolves.toMatchObject({ plan: { ready: true } });

      await expect(countRows(prisma.orm.public.FollowUp.where({ userId: user.id }))).resolves.toBe(
        0,
      );

      expect(generateWholeSkillGraph).toHaveBeenCalledWith(
        expect.objectContaining({ ownLevel: "basic" }),
      );
    },
  );

  it(
    "keeps the revealed plan readable through a failed country rebuild and its retry",
    { timeout: 60_000 },
    async () => {
      const { goal, user } = await savedGoal();

      await found(
        prisma.orm.public.Goal.where({ id: goal.id }).updateAll({
          details: { ...(goal.details as object), countryDependent: true },
          planRevealedAt: new Date(),
        }),
      );

      const before = await prisma.orm.public.Plan.where({ goalId: goal.id }).firstOrThrow();
      await updatePathGoal({ goalId: goal.id, input: { contentCountry: "PT" } });

      await expect(getGoalPath(goal.id)).resolves.toMatchObject({ plan: { ready: true } });

      vi.mocked(classifyGoalSpecificity).mockRejectedValue(new Error("refused"));
      await dispatch(user.id);
      const failed = await goalRun(goal.id);

      await expect(failed.returnValue).rejects.toThrow();
      await expect(getGoalPath(goal.id)).resolves.toMatchObject({ plan: { ready: true } });

      await expect(listCurrentUserGoalPaths()).resolves.toMatchObject({
        goals: [{ rebuild: "failed" }],
      });

      await expect(
        prisma.orm.public.Plan.where({ goalId: goal.id }).firstOrThrow(),
      ).resolves.toMatchObject({ buildFailedAt: null, graph: before.graph });

      vi.mocked(classifyGoalSpecificity).mockResolvedValue(
        taskResult({ generalGoal: "Foundations", personalDetails: [], privateCourse: false }),
      );

      const retried = await retry(goal.id);
      await wakeUntilEnded(retried);

      await expect(retried.returnValue).resolves.toMatchObject({ status: "built" });
      await expect(getGoalPath(goal.id)).resolves.toMatchObject({ plan: { ready: true } });

      await expect(countRows(prisma.orm.public.FollowUp.where({ userId: user.id }))).resolves.toBe(
        0,
      );
    },
  );

  it(
    "resumes two retries on a healthy revealed graph without replacing it",
    { timeout: 60_000 },
    async () => {
      const { goal, skill, user } = await savedGoal();

      await Promise.all([
        found(
          prisma.orm.public.Goal.where({ id: goal.id }).updateAll({ planRevealedAt: new Date() }),
        ),
        itemFixture({ skillId: skill.id }),
        ...["applying for a permit", "filing a report", "starting a class"].map((activity) =>
          itemFixture({
            content: {
              question: `Put the steps for ${activity} in order.`,
              reason: "Each step depends on the previous one.",
              steps: ["Make a plan", "Gather the materials", "Start the work", "Check the result"],
            },
            format: "order",
            skillId: skill.id,
          }),
        ),
      ]);

      const before = await prisma.orm.public.Plan.where({ goalId: goal.id }).firstOrThrow();

      expect(before.placementPreparedAt).toBeNull();

      const first = await retry(goal.id);
      await wakeUntilEnded(first);

      await expect(first.returnValue).resolves.toMatchObject({ status: "prepared" });

      await vi.waitFor(async () => {
        await expect(
          prisma.orm.public.Plan.where({ id: before.id }).firstOrThrow(),
        ).resolves.toMatchObject({ placementPreparedAt: expect.any(Date) });
      }, WAIT);

      const second = await retry(goal.id);
      await wakeUntilEnded(second);

      await expect(second.returnValue).resolves.toMatchObject({ status: "ready" });
      await expect(getGoalPath(goal.id)).resolves.toMatchObject({ plan: { ready: true } });

      await expect(countRows(prisma.orm.public.FollowUp.where({ userId: user.id }))).resolves.toBe(
        0,
      );

      await expect(
        prisma.orm.public.Plan.where({ id: before.id }).firstOrThrow(),
      ).resolves.toMatchObject({ graph: before.graph, placementPreparedAt: expect.any(Date) });

      expect(generateWholeSkillGraph).not.toHaveBeenCalled();
    },
  );

  it(
    "lets only the latest waiting answer revision rebuild the graph",
    { timeout: 90_000 },
    async () => {
      const { goal, user } = await savedGoal();

      const heldId = await startOnce(
        heldInitialCurriculum,
        [],
        getGoalContentToken({ goalId: goal.id, rebuild: true }),
      );

      const held = getRun(heldId);
      const hold = await waitForSleep(held);
      await editLevel(goal.id);
      await dispatch(user.id);
      const first = await goalRun(goal.id);
      await waitForSleep(first);

      await answerPathOnboardingQuestion({
        goalId: goal.id,
        input: { level: "none", question: "level" },
      });

      await dispatch(user.id);

      await vi.waitFor(async () => {
        const current = await prisma.orm.public.Goal.where({ id: goal.id }).firstOrThrow();

        expect(current.generationRunId).not.toBe(first.runId);
      }, WAIT);

      const second = await goalRun(goal.id);
      await waitForSleep(second);
      await held.wakeUp({ correlationIds: [hold] });
      await held.returnValue;
      await Promise.all([wakeUntilEnded(first), wakeUntilEnded(second)]);

      await expect(countRows(prisma.orm.public.FollowUp.where({ userId: user.id }))).resolves.toBe(
        0,
      );

      await expect(getGoalPath(goal.id)).resolves.toMatchObject({ plan: { ready: true } });

      expect(generateWholeSkillGraph).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({ ownLevel: "none" }),
      );
    },
  );

  it(
    "keeps a failed rebuild owed when the first graph was saved during its wait",
    { timeout: 60_000 },
    async () => {
      const { goal, planGraph, user } = await savedGoal();

      await found(
        prisma.orm.public.Plan.where({ goalId: goal.id }).updateAll({
          generatedAt: null,
          graph: {},
        }),
      );

      const firstId = await startOnce(
        heldInitialCurriculum,
        [],
        getGoalContentToken({ goalId: goal.id }),
      );

      const first = getRun(firstId);
      const hold = await waitForSleep(first);

      try {
        await editLevel(goal.id);
        await dispatch(user.id);
        const rebuild = await goalRun(goal.id);
        const waiting = await waitForSleep(rebuild);
        vi.mocked(classifyGoalSpecificity).mockRejectedValue(new Error("refused"));

        await createSetUpGoalPlan({
          goalId: goal.id,
          graph: planGraph,
          provenance: {
            generatedAt: new Date(),
            model: "first",
            promptVersion: "first",
            runId: "first",
          },
        });

        await rebuild.wakeUp({ correlationIds: [waiting] });

        await expect(rebuild.returnValue).rejects.toThrow();

        await expect(
          prisma.orm.public.FollowUp.where({
            key: goal.id,
            kind: "rebuildGoalCurriculum",
          }).firstOrThrow(),
        ).resolves.toMatchObject({ failedAt: expect.any(Date) });
      } finally {
        await first.wakeUp({ correlationIds: [hold] });
        await first.returnValue;
      }
    },
  );

  it(
    "ends a stalled rebuild's row at the actual cancellation call",
    { timeout: 60_000 },
    async () => {
      const user = await userFixture();

      const goal = await goalFixture({
        details: { level: "basic", purpose: "overview" },
        planRevealedAt: null,
        userId: user.id,
      });

      await planFixture({ goalId: goal.id });

      const followUp = await prisma.orm.public.FollowUp.create({
        input: { goalId: goal.id },
        key: goal.id,
        kind: "rebuildGoalCurriculum",
        userId: user.id,
      });

      const initialId = await startOnce(
        heldInitialCurriculum,
        [],
        getGoalContentToken({ goalId: goal.id }),
      );

      const initial = getRun(initialId);
      const initialWait = await waitForSleep(initial);

      try {
        await dispatch(user.id);
        const rebuild = await goalRun(goal.id);
        await waitForSleep(rebuild);
        vi.stubEnv("NODE_ENV", "development");
        vi.spyOn(process, "uptime").mockReturnValue(0);

        await expect(stopStalledRun(rebuild.runId)).resolves.toMatchObject({ stalled: true });
        await expect(rebuild.status).resolves.toBe("cancelled");

        await expect(
          countRows(prisma.orm.public.FollowUp.where({ userId: user.id })),
        ).resolves.toBe(1);

        await expect(
          prisma.orm.public.Plan.where({ goalId: goal.id }).firstOrThrow(),
        ).resolves.toMatchObject({ buildFailedAt: expect.any(Date) });

        await initial.wakeUp({ correlationIds: [initialWait] });
        await initial.returnValue;

        const oldAsk = {
          followUp: { id: followUp.id, revision: followUp.revision },
          goalId: goal.id,
        };

        const restartedId = await startOnce(
          rebuildGoalCurriculumWorkflow,
          [oldAsk],
          getGoalRebuildAsk(oldAsk),
        );

        await expect(getRun(restartedId).returnValue).resolves.toMatchObject({ status: "ready" });
        expect(generateWholeSkillGraph).not.toHaveBeenCalled();

        await expect(
          prisma.orm.public.FollowUp.where({ id: followUp.id }).firstOrThrow(),
        ).resolves.toMatchObject({ failedAt: expect.any(Date), revision: followUp.revision });

        await expect(
          prisma.orm.public.Goal.where({ id: goal.id }).firstOrThrow(),
        ).resolves.toMatchObject({ generationRunId: rebuild.runId });
      } finally {
        if ((await initial.status) === "running") {
          await initial.wakeUp({ correlationIds: [initialWait] });
          await initial.returnValue;
        }
      }
    },
  );
});
