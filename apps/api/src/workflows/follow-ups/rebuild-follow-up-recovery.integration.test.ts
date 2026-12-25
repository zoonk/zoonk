import { waitForSleep } from "@workflow/vitest";
import { generateWholeSkillGraph } from "@zoonk/ai/tasks/curriculum/skill-graph-calls";
import { classifyGoalSpecificity } from "@zoonk/ai/tasks/identity/goal-specificity";
import { classifyMistakeCause } from "@zoonk/ai/tasks/mistakes/mistake-cause";
import { oweGoalCurriculumRebuild } from "@zoonk/core/goals/goal-rebuild-follow-up";
import { requestGoalPlacement } from "@zoonk/core/learner/placement/request-goal-placement";
import { getGoalPath } from "@zoonk/core/plans/get-goal-plan";
import { db, eq, foundRow, tables } from "@zoonk/db";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getRun } from "workflow/api";
import { createSetUpGoalPlan } from "../../../../../packages/core/src/plans/_test-utils/set-up-plan";
import { startOnce } from "../_shared/run-token";
import { heldInitialCurriculum } from "../_test-utils/held-initial-curriculum";
import { taskResult } from "../_test-utils/recorded-outputs";
import { wakeUntilEnded } from "../_test-utils/wake-until-ended";
import { getGoalContentToken } from "../goals/goal-content-workflow";
import { dispatch, editLevel, goalRun, retry, savedGoal } from "./_test-utils/rebuild-follow-up";

/* oxlint-disable no-await-in-loop -- Tests wake each durable sleep before waiting for the next. */

vi.mock("@zoonk/core/users/get-session", () => import("@/_test-utils/account-session"));
vi.mock("@zoonk/core/analytics/request-platform", () => ({ getRequestPlatform: async () => null }));
vi.mock("@zoonk/ai/tasks/identity/goal-specificity", () => ({ classifyGoalSpecificity: vi.fn() }));

vi.mock("@zoonk/ai/tasks/curriculum/skill-graph-calls", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  generateWholeSkillGraph: vi.fn(),
}));

vi.mock("@zoonk/ai/tasks/mistakes/mistake-cause", () => ({ classifyMistakeCause: vi.fn() }));

// Fault injection after the graph commits: ordinary fixtures cannot make this write fail reliably.
vi.mock("@zoonk/core/learner/placement/request-goal-placement", async (importOriginal) => {
  const actual = await importOriginal<{ requestGoalPlacement: typeof requestGoalPlacement }>();
  return { ...actual, requestGoalPlacement: vi.fn(actual.requestGoalPlacement) };
});

describe("a learner's owed rebuild recovery", () => {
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

  it.each(["older", "newer"])(
    "resumes after a later failure when the saved graph's provenance is %s than this run",
    { timeout: 60_000 },
    async (age) => {
      const { goal, user } = await savedGoal();
      const generatedAt = new Date(Date.now() + (age === "older" ? -1 : 1) * 86_400_000);

      const generate = vi.mocked(generateWholeSkillGraph).getMockImplementation()!;

      vi.mocked(generateWholeSkillGraph).mockImplementation(async (...args) => {
        const result = await generate(...args);

        return {
          ...result,
          provenance: { ...result.provenance, generatedAt: generatedAt.toISOString() },
        };
      });

      await db.transaction((client) => oweGoalCurriculumRebuild({ db: client, goal }));
      vi.mocked(requestGoalPlacement).mockRejectedValue(new Error("placement failed"));
      await dispatch(user.id);
      const failed = await goalRun(goal.id);

      await expect(failed.returnValue).rejects.toThrow("placement failed");
      expect(generateWholeSkillGraph).toHaveBeenCalledOnce();

      const saved = foundRow(await db.query.plans.findFirst({ where: { goalId: goal.id } }));

      expect(saved).toMatchObject({ buildFailedAt: expect.any(Date), generatedAt });
      expect(saved.graph).toMatchObject({ skills: [{ area: "Foundations" }] });

      await expect(db.$count(tables.followUps, eq(tables.followUps.userId, user.id))).resolves.toBe(
        0,
      );

      vi.mocked(requestGoalPlacement).mockReset();
      const retried = await retry(goal.id);
      await wakeUntilEnded(retried);

      await expect(retried.returnValue).resolves.toMatchObject({ status: "prepared" });
      await expect(getGoalPath(goal.id)).resolves.toMatchObject({ plan: { ready: true } });
      expect(generateWholeSkillGraph).toHaveBeenCalledOnce();
    },
  );

  it(
    "waits for a slow first build past the old graph-wait limit, then opens the rebuilt reveal",
    { timeout: 180_000 },
    async () => {
      const { goal, planGraph, user } = await savedGoal();
      const saved = foundRow(await db.query.plans.findFirst({ where: { goalId: goal.id } }));
      await db.update(tables.plans).set({ graph: {} }).where(eq(tables.plans.id, saved.id));

      const firstId = await startOnce(
        heldInitialCurriculum,
        [],
        getGoalContentToken({ goalId: goal.id }),
      );

      const first = getRun(firstId);
      const firstSleep = await waitForSleep(first);

      try {
        await editLevel(goal.id);
        await dispatch(user.id);
        const rebuild = await goalRun(goal.id);

        for (let index = 0; index < 101; index += 1) {
          const waiting = await waitForSleep(rebuild);
          await rebuild.wakeUp({ correlationIds: [waiting] });
        }

        const waiting = await waitForSleep(rebuild);

        await expect(first.status).resolves.toBe("running");

        await expect(
          db.query.plans.findFirst({ where: { id: saved.id } }).then(foundRow),
        ).resolves.toMatchObject({ buildFailedAt: null });

        await createSetUpGoalPlan({ goalId: goal.id, graph: planGraph });
        await rebuild.wakeUp({ correlationIds: [waiting] });

        await expect(rebuild.returnValue).resolves.toMatchObject({ status: "built" });
        await expect(getGoalPath(goal.id)).resolves.toMatchObject({ plan: { ready: true } });
        expect(generateWholeSkillGraph).toHaveBeenCalledOnce();
      } finally {
        await first.wakeUp({ correlationIds: [firstSleep] });
        await first.returnValue;
      }
    },
  );
});
