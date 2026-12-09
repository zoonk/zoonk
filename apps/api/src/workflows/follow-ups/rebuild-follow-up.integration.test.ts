import { waitForSleep } from "@workflow/vitest";
import { generateWholeSkillGraph } from "@zoonk/ai/tasks/curriculum/skill-graph-calls";
import { classifyGoalSpecificity } from "@zoonk/ai/tasks/identity/goal-specificity";
import { classifyMistakeCause } from "@zoonk/ai/tasks/mistakes/mistake-cause";
import { getPathGoal } from "@zoonk/core/goals/get-goal";
import { updatePathGoal } from "@zoonk/core/goals/update-goal";
import { requestGoalPlacement } from "@zoonk/core/learner/placement/request-goal-placement";
import { type GoalSkillGraph } from "@zoonk/core/library/curriculum/save-goal-skills";
import { getGoalPath } from "@zoonk/core/plans/get-goal-plan";
import { answerPathOnboardingQuestion } from "@zoonk/core/view-models/onboarding/answer-onboarding-question";
import { prisma } from "@zoonk/db";
import { courseFixture } from "@zoonk/testing/fixtures/courses";
import { goalFixture, planFixture, plannedSkills } from "@zoonk/testing/fixtures/goals";
import { mistakeFixture } from "@zoonk/testing/fixtures/learner";
import { chapterSkillFixture, courseBandsFixture } from "@zoonk/testing/fixtures/library-chapters";
import { aiOrganizationFixture } from "@zoonk/testing/fixtures/orgs";
import { itemFixture } from "@zoonk/testing/fixtures/skills";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { type Run, getRun } from "workflow/api";
import { mockSession } from "../../../../../packages/core/src/_test-utils/mock-session";
import { createSetUpGoalPlan } from "../../../../../packages/core/src/plans/_test-utils/set-up-plan";
import { POST as retryGoal } from "../../app/v1/goals/[goalId]/generations/route";
import { stopStalledRun } from "../_shared/run-activity";
import { startOnce } from "../_shared/run-token";
import { heldInitialCurriculum } from "../_test-utils/held-initial-curriculum";
import { taskResult } from "../_test-utils/recorded-outputs";
import { getGoalContentToken } from "../goals/goal-content-workflow";
import { getGoalRebuildAsk } from "../goals/goal-rebuild-ask";
import { rebuildGoalCurriculumWorkflow } from "../goals/rebuild-goal-curriculum-workflow";
import { followUpsWorkflow, getFollowUpsToken } from "./follow-ups-workflow";

/* oxlint-disable no-await-in-loop -- Tests wake each durable sleep before waiting for the next. */

vi.mock("@zoonk/core/users/get-session", () => ({ getSession: vi.fn() }));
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

const WAIT = { timeout: 10_000 };

const CAUSE = {
  correctAnswer: "since",
  language: "en",
  learnerAnswer: "for",
  misconception: "",
  question: "I've lived here ___ 2020.",
  recentAccuracy: "3 of 5 right",
};

async function savedGoal() {
  const user = await userFixture();
  const organization = await aiOrganizationFixture();

  const course = await courseFixture({
    imageUrl: "https://blob.test/course.webp",
    organizationId: organization.id,
  });

  const [band] = await courseBandsFixture({ courseId: course.id, levels: ["beginner"] });

  if (!band) {
    throw new Error("Expected an outlined band");
  }

  const { chapter, lesson, skill } = band;
  await chapterSkillFixture({ chapterId: chapter.id, skillId: skill.id });
  await prisma.chapter.update({ data: { outlineStatus: "completed" }, where: { id: chapter.id } });
  await prisma.lesson.update({ data: { contentStatus: "completed" }, where: { id: lesson.id } });

  const opening = {
    course: { countrySpecific: false, id: course.id, key: "course", title: course.title },
    skill: {
      area: "Foundations",
      description: skill.description,
      estimatedLessons: 1,
      id: skill.id,
      key: "skill",
      level: "beginner" as const,
      name: skill.name,
    },
  };

  const goal = await goalFixture({
    curriculumQuestions: ["purpose", "level"],
    details: {
      answered: ["purpose", "level", "placement", "schedule", "buddy", "targetDate"],
      level: "basic",
      onboardingId: crypto.randomUUID(),
      purpose: "overview",
    },
    openingLessonId: lesson.id,
    openingSkill: opening,
    planRevealedAt: null,
    userId: user.id,
  });

  const planGraph = {
    phases: [{ milestone: null, name: "Overview" }],
    skills: plannedSkills([skill]).map((entry) => ({ ...entry, courseIds: [course.id] })),
  };

  await createSetUpGoalPlan({ goalId: goal.id, graph: planGraph });

  const graph: GoalSkillGraph = {
    courses: [{ countrySpecific: false, key: "course", levels: ["beginner"], title: course.title }],
    estimatedHours: 0.1,
    phases: [{ estimatedHours: 0.1, milestone: "Use the idea", title: "Deep foundations" }],
    skills: [
      {
        area: "Foundations",
        course: "course",
        description: skill.description,
        estimatedLessons: 1,
        examWeight: null,
        key: "skill",
        level: "beginner",
        name: skill.name,
        outcome: false,
        phase: 1,
        prerequisites: [],
        topics: [],
      },
    ],
  };

  mockSession(user.id);

  vi.mocked(generateWholeSkillGraph).mockImplementation(async () => ({
    ...taskResult(graph),
    repaired: [],
  }));

  return { course, goal, lesson, planGraph, skill, user };
}

async function editPurpose(goalId: string) {
  await answerPathOnboardingQuestion({ goalId, input: { purpose: "deep", question: "purpose" } });

  const row = await prisma.followUp.findFirstOrThrow({
    where: { key: goalId, kind: "rebuildGoalCurriculum" },
  });

  return { id: row.id, revision: row.revision };
}

async function dispatch(userId: string) {
  const runId = await startOnce(followUpsWorkflow, [{ userId }], getFollowUpsToken(userId));

  await expect(getRun(runId).returnValue).resolves.toBeUndefined();

  return runId;
}

async function goalRun(goalId: string) {
  await vi.waitFor(async () => {
    const goal = await prisma.goal.findUniqueOrThrow({ where: { id: goalId } });

    expect(goal.generationRunId).not.toBeNull();
  }, WAIT);

  const goal = await prisma.goal.findUniqueOrThrow({ where: { id: goalId } });
  return getRun(goal.generationRunId!);
}

async function retry(goalId: string) {
  const response = await retryGoal(
    new NextRequest(`http://localhost/v1/goals/${goalId}/generations`, { method: "POST" }),
    { params: Promise.resolve({ goalId }) },
  );

  expect(response.status).toBe(202);

  const result = await response.json();
  return getRun(result.generationId);
}

async function drive(run: Run<unknown>) {
  for (let index = 0; index < 400; index += 1) {
    const status = await run.status;

    if (status !== "pending" && status !== "running") {
      return;
    }

    const id = await waitForSleep(run, { timeout: 1000 }).catch(() => null);

    if (id) {
      await run.wakeUp({ correlationIds: [id] });
    }
  }

  throw new Error("The rebuild did not finish");
}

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
    await editPurpose(goal.id);
    const mistake = await mistakeFixture({ cause: null, userId: user.id });

    await prisma.followUp.create({
      data: {
        input: { cause: CAUSE, mistakeId: mistake.id },
        key: mistake.id,
        kind: "classifyMistakeCause",
        userId: user.id,
      },
    });

    await dispatch(user.id);
    const rebuild = await goalRun(goal.id);

    await expect(rebuild.returnValue).rejects.toThrow();
    await expect(prisma.followUp.count({ where: { userId: user.id } })).resolves.toBe(1);

    const calls = vi.mocked(classifyGoalSpecificity).mock.calls.length;
    await dispatch(user.id);

    expect(classifyGoalSpecificity).toHaveBeenCalledTimes(calls);

    await expect(
      prisma.followUp.findFirstOrThrow({ where: { userId: user.id } }),
    ).resolves.toMatchObject({ failedAt: expect.any(Date) });

    await expect(
      prisma.plan.findUniqueOrThrow({ where: { goalId: goal.id } }),
    ).resolves.toMatchObject({ buildFailedAt: expect.any(Date) });
  });

  it(
    "holds the reveal after an edit and opens it when the actual rebuild finishes",
    { timeout: 60_000 },
    async () => {
      const { course, goal, lesson, user } = await savedGoal();

      expect(goal.primaryCourseId).toBeNull();
      await expect(getGoalPath(goal.id)).resolves.toMatchObject({ plan: { ready: true } });

      await editPurpose(goal.id);

      await expect(getGoalPath(goal.id)).resolves.toMatchObject({ plan: { ready: false } });

      await dispatch(user.id);
      const rebuild = await goalRun(goal.id);

      await expect(rebuild.returnValue).resolves.toMatchObject({ status: "built" });
      await expect(prisma.followUp.count({ where: { userId: user.id } })).resolves.toBe(0);
      await expect(getGoalPath(goal.id)).resolves.toMatchObject({ plan: { ready: true } });

      await expect(
        prisma.goal.findUniqueOrThrow({ where: { id: goal.id } }),
      ).resolves.toMatchObject({ openingLessonId: lesson.id, primaryCourseId: course.id });

      expect(generateWholeSkillGraph).toHaveBeenCalledWith(
        expect.objectContaining({ purpose: "deep", serviceTier: "priority" }),
      );
    },
  );

  it(
    "leaves failure visible, then the real Try again POST rebuilds and opens the reveal",
    { timeout: 60_000 },
    async () => {
      const { goal, user } = await savedGoal();
      await editPurpose(goal.id);
      vi.mocked(classifyGoalSpecificity).mockRejectedValue(new Error("refused"));
      await dispatch(user.id);
      const failed = await goalRun(goal.id);

      await expect(failed.returnValue).rejects.toThrow();
      await expect(getGoalPath(goal.id)).resolves.toMatchObject({ plan: { ready: false } });
      await expect(prisma.followUp.count({ where: { userId: user.id } })).resolves.toBe(1);

      vi.mocked(classifyGoalSpecificity).mockResolvedValue(
        taskResult({ generalGoal: "Foundations", personalDetails: [], privateCourse: false }),
      );

      const retried = await retry(goal.id);

      expect(retried.runId).not.toBe(failed.runId);
      await expect(retried.returnValue).resolves.toMatchObject({ status: "built" });
      await expect(getGoalPath(goal.id)).resolves.toMatchObject({ plan: { ready: true } });

      await expect(prisma.followUp.count({ where: { userId: user.id } })).resolves.toBe(0);

      expect(generateWholeSkillGraph).toHaveBeenCalledWith(
        expect.objectContaining({ purpose: "deep" }),
      );
    },
  );

  it(
    "keeps the revealed plan readable through a failed country rebuild and its retry",
    { timeout: 60_000 },
    async () => {
      const { goal, user } = await savedGoal();

      await prisma.goal.update({
        data: {
          details: { ...(goal.details as object), countryDependent: true },
          planRevealedAt: new Date(),
        },
        where: { id: goal.id },
      });

      const before = await prisma.plan.findUniqueOrThrow({ where: { goalId: goal.id } });
      await updatePathGoal({ goalId: goal.id, input: { contentCountry: "PT" } });

      await expect(getGoalPath(goal.id)).resolves.toMatchObject({ plan: { ready: true } });

      vi.mocked(classifyGoalSpecificity).mockRejectedValue(new Error("refused"));
      await dispatch(user.id);
      const failed = await goalRun(goal.id);

      await expect(failed.returnValue).rejects.toThrow();
      await expect(getGoalPath(goal.id)).resolves.toMatchObject({ plan: { ready: true } });

      await expect(getPathGoal(goal.id)).resolves.toMatchObject({
        goal: { contentCountry: { rebuild: "failed" } },
      });

      await expect(
        prisma.plan.findUniqueOrThrow({ where: { goalId: goal.id } }),
      ).resolves.toMatchObject({ buildFailedAt: null, graph: before.graph });

      vi.mocked(classifyGoalSpecificity).mockResolvedValue(
        taskResult({ generalGoal: "Foundations", personalDetails: [], privateCourse: false }),
      );

      const retried = await retry(goal.id);
      await drive(retried);

      await expect(retried.returnValue).resolves.toMatchObject({ status: "built" });
      await expect(getGoalPath(goal.id)).resolves.toMatchObject({ plan: { ready: true } });
      await expect(prisma.followUp.count({ where: { userId: user.id } })).resolves.toBe(0);
    },
  );

  it(
    "resumes two retries on a healthy revealed graph without replacing it",
    { timeout: 60_000 },
    async () => {
      const { goal, skill, user } = await savedGoal();

      await Promise.all([
        prisma.goal.update({ data: { planRevealedAt: new Date() }, where: { id: goal.id } }),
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

      const before = await prisma.plan.findUniqueOrThrow({ where: { goalId: goal.id } });

      expect(before.placementPreparedAt).toBeNull();

      const first = await retry(goal.id);
      await drive(first);

      await expect(first.returnValue).resolves.toMatchObject({ status: "prepared" });

      await vi.waitFor(async () => {
        await expect(
          prisma.plan.findUniqueOrThrow({ where: { id: before.id } }),
        ).resolves.toMatchObject({ placementPreparedAt: expect.any(Date) });
      }, WAIT);

      const second = await retry(goal.id);
      await drive(second);

      await expect(second.returnValue).resolves.toMatchObject({ status: "ready" });
      await expect(getGoalPath(goal.id)).resolves.toMatchObject({ plan: { ready: true } });
      await expect(prisma.followUp.count({ where: { userId: user.id } })).resolves.toBe(0);

      await expect(
        prisma.plan.findUniqueOrThrow({ where: { id: before.id } }),
      ).resolves.toMatchObject({ graph: before.graph, placementPreparedAt: expect.any(Date) });

      expect(generateWholeSkillGraph).not.toHaveBeenCalled();
    },
  );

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

      await editPurpose(goal.id);
      vi.mocked(requestGoalPlacement).mockRejectedValue(new Error("placement failed"));
      await dispatch(user.id);
      const failed = await goalRun(goal.id);

      await expect(failed.returnValue).rejects.toThrow("placement failed");
      expect(generateWholeSkillGraph).toHaveBeenCalledOnce();

      const saved = await prisma.plan.findUniqueOrThrow({ where: { goalId: goal.id } });

      expect(saved).toMatchObject({ buildFailedAt: expect.any(Date), generatedAt });
      expect(JSON.stringify(saved.graph)).toContain("Deep foundations");
      await expect(prisma.followUp.count({ where: { userId: user.id } })).resolves.toBe(0);

      vi.mocked(requestGoalPlacement).mockReset();
      const retried = await retry(goal.id);
      await drive(retried);

      await expect(retried.returnValue).resolves.toMatchObject({ status: "prepared" });
      await expect(getGoalPath(goal.id)).resolves.toMatchObject({ plan: { ready: true } });
      expect(generateWholeSkillGraph).toHaveBeenCalledOnce();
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
      await editPurpose(goal.id);
      await dispatch(user.id);
      const first = await goalRun(goal.id);
      await waitForSleep(first);

      await answerPathOnboardingQuestion({
        goalId: goal.id,
        input: { purpose: "refresh", question: "purpose" },
      });

      await dispatch(user.id);

      await vi.waitFor(async () => {
        const current = await prisma.goal.findUniqueOrThrow({ where: { id: goal.id } });

        expect(current.generationRunId).not.toBe(first.runId);
      }, WAIT);

      const second = await goalRun(goal.id);
      await waitForSleep(second);
      await held.wakeUp({ correlationIds: [hold] });
      await held.returnValue;
      await Promise.all([drive(first), drive(second)]);

      await expect(prisma.followUp.count({ where: { userId: user.id } })).resolves.toBe(0);
      await expect(getGoalPath(goal.id)).resolves.toMatchObject({ plan: { ready: true } });

      expect(generateWholeSkillGraph).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({ purpose: "refresh" }),
      );
    },
  );

  it(
    "waits for a slow first build past the old graph-wait limit, then opens the rebuilt reveal",
    { timeout: 180_000 },
    async () => {
      const { goal, planGraph, user } = await savedGoal();
      const saved = await prisma.plan.findUniqueOrThrow({ where: { goalId: goal.id } });
      await prisma.plan.update({ data: { graph: {} }, where: { id: saved.id } });

      const firstId = await startOnce(
        heldInitialCurriculum,
        [],
        getGoalContentToken({ goalId: goal.id }),
      );

      const first = getRun(firstId);
      const firstSleep = await waitForSleep(first);

      try {
        await editPurpose(goal.id);
        await dispatch(user.id);
        const rebuild = await goalRun(goal.id);

        for (let index = 0; index < 101; index += 1) {
          const waiting = await waitForSleep(rebuild);
          await rebuild.wakeUp({ correlationIds: [waiting] });
        }

        const waiting = await waitForSleep(rebuild);

        await expect(first.status).resolves.toBe("running");

        await expect(
          prisma.plan.findUniqueOrThrow({ where: { id: saved.id } }),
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

  it(
    "keeps a failed rebuild owed when the first graph was saved during its wait",
    { timeout: 60_000 },
    async () => {
      const { goal, planGraph, user } = await savedGoal();

      await prisma.plan.update({
        data: { generatedAt: null, graph: {} },
        where: { goalId: goal.id },
      });

      const firstId = await startOnce(
        heldInitialCurriculum,
        [],
        getGoalContentToken({ goalId: goal.id }),
      );

      const first = getRun(firstId);
      const hold = await waitForSleep(first);

      try {
        await editPurpose(goal.id);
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
          prisma.followUp.findFirstOrThrow({
            where: { key: goal.id, kind: "rebuildGoalCurriculum" },
          }),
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

      const followUp = await prisma.followUp.create({
        data: {
          input: { goalId: goal.id },
          key: goal.id,
          kind: "rebuildGoalCurriculum",
          userId: user.id,
        },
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
        await expect(prisma.followUp.count({ where: { userId: user.id } })).resolves.toBe(1);

        await expect(
          prisma.plan.findUniqueOrThrow({ where: { goalId: goal.id } }),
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
          prisma.followUp.findUniqueOrThrow({ where: { id: followUp.id } }),
        ).resolves.toMatchObject({ failedAt: expect.any(Date), revision: followUp.revision });

        await expect(
          prisma.goal.findUniqueOrThrow({ where: { id: goal.id } }),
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
