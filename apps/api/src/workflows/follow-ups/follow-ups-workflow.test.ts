import { randomUUID } from "node:crypto";
import { FREE_LESSON_LIMIT } from "@zoonk/core/entitlements/limits";
import { PlanConflictError } from "@zoonk/core/plans/plan-conflict";
import { refreshPlanSuggestion } from "@zoonk/core/plans/refresh-plan-suggestion";
import { catchUpMockReplan } from "@zoonk/core/plans/replan-after-mock";
import { refreshOwedStudyDay } from "@zoonk/core/sessions/refresh-owed-study-day";
import { prisma } from "@zoonk/db";
import { goalFixture, planFixture, planItemFixture } from "@zoonk/testing/fixtures/goals";
import { mistakeFixture } from "@zoonk/testing/fixtures/learner";
import { libraryChapterFixture } from "@zoonk/testing/fixtures/library-chapters";
import {
  chapterLessonFixture,
  lessonSkillFixture,
  libraryLessonFixture,
} from "@zoonk/testing/fixtures/library-lessons";
import { libraryStepFixture } from "@zoonk/testing/fixtures/library-steps";
import { skillFixture } from "@zoonk/testing/fixtures/skills";
import { examBlueprintFixture } from "@zoonk/testing/fixtures/sources";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it, vi } from "vitest";
import { sleep } from "workflow";
import { HookConflictError } from "workflow/errors";
import { mockHookConflict } from "../../../mocks/workflow";
import { getStartMock } from "../_test-utils/start-mock";
import { mockSupplyWorkflow } from "../goals/mock-questions-workflow";
import { placementItemsWorkflow } from "../goals/placement-items-workflow";
import { rebuildGoalCurriculumWorkflow } from "../goals/rebuild-goal-curriculum-workflow";
import {
  getSentenceOrdersToken,
  sentenceOrdersWorkflow,
} from "../language/sentence-orders-workflow";
import { getLessonContentHookToken } from "../lessons/lesson-content-result";
import { lessonContentWorkflow } from "../lessons/lesson-content-workflow";
import { chapterMindMapWorkflow } from "../mind-maps/chapter-mind-map-workflow";
import {
  examNoticePlansWorkflow,
  getExamGraphFixPlansToken,
} from "../research/exam-notice-plans-workflow";
import { backgroundTaskWorkflow } from "./background-task-workflow";
import { followUpsWorkflow } from "./follow-ups-workflow";

// Force a competing plan write after core's quick retry without timing real database writers.
vi.mock("@zoonk/core/sessions/refresh-owed-study-day", () => ({ refreshOwedStudyDay: vi.fn() }));
vi.mock("@zoonk/core/plans/refresh-plan-suggestion", () => ({ refreshPlanSuggestion: vi.fn() }));
vi.mock("@zoonk/core/plans/replan-after-mock", () => ({ catchUpMockReplan: vi.fn() }));

const CAUSE = {
  correctAnswer: "since",
  language: "en",
  learnerAnswer: "for",
  misconception: "",
  question: "I've lived here ___ 2020.",
  recentAccuracy: "3 of 5 right",
};

/** A learner who finished a chapter whose lessons are written, with its map owed. */
async function owedMindMap() {
  const user = await userFixture();

  const [chapter, lesson, goal] = await Promise.all([
    libraryChapterFixture({ title: "Cells" }),
    libraryLessonFixture({ contentStatus: "completed" }),
    goalFixture({ userId: user.id }),
  ]);

  const plan = await planFixture({ goalId: goal.id });

  await Promise.all([
    chapterLessonFixture({ chapterId: chapter.id, lessonId: lesson.id, position: 0 }),
    planItemFixture({
      chapterId: chapter.id,
      lessonId: lesson.id,
      planId: plan.id,
      position: 0,
      status: "done",
    }),
    prisma.followUp.create({
      data: {
        input: { chapterId: chapter.id, goalId: goal.id },
        key: chapter.id,
        kind: "makeChapterMindMap",
        userId: user.id,
      },
    }),
  ]);

  return { chapter, goal, user };
}

describe(followUpsWorkflow, () => {
  it("dispatches a second take on its lesson token and acknowledges the ask", async () => {
    const [user, skill, original] = await Promise.all([
      userFixture(),
      skillFixture(),
      libraryLessonFixture({
        contentStatus: "completed",
        summary: { ideas: [{ text: "The denominator names the size of each equal part." }] },
      }),
    ]);

    await Promise.all([
      lessonSkillFixture({ lessonId: original.id, skillId: skill.id }),
      libraryStepFixture({ lessonId: original.id, skillId: skill.id }),
      prisma.followUp.create({
        data: {
          input: { skillId: skill.id, userId: user.id },
          key: skill.id,
          kind: "writeSecondTake",
          userId: user.id,
        },
      }),
    ]);

    await followUpsWorkflow({ userId: user.id });

    const secondTake = await prisma.lesson.findFirstOrThrow({
      where: { identityKey: `retake:${skill.id}`, language: skill.language },
    });

    expect(getStartMock()).toHaveBeenCalledExactlyOnceWith(
      lessonContentWorkflow,
      [
        expect.objectContaining({
          analytics: expect.objectContaining({ distinctId: user.id }),
          lessonId: secondTake.id,
          remedial: true,
          wait: "learner",
        }),
      ],
      { experimental_hook: { token: getLessonContentHookToken(secondTake.id) } },
    );

    await expect(
      prisma.usageRecord.count({
        where: { generated: true, targetId: secondTake.id, userId: user.id },
      }),
    ).resolves.toBe(1);

    await expect(prisma.followUp.count({ where: { userId: user.id } })).resolves.toBe(0);
  });

  it("starts no paid second-take work when the learner has used their lesson allowance", async () => {
    const [user, skill, original] = await Promise.all([
      userFixture(),
      skillFixture(),
      libraryLessonFixture({
        contentStatus: "completed",
        summary: { ideas: [{ text: "The denominator names the size of each equal part." }] },
      }),
    ]);

    await Promise.all([
      lessonSkillFixture({ lessonId: original.id, skillId: skill.id }),
      libraryStepFixture({ lessonId: original.id, skillId: skill.id }),
      prisma.usageRecord.createMany({
        data: Array.from({ length: FREE_LESSON_LIMIT }, () => ({
          countedAt: new Date(),
          kind: "lessonStart",
          targetId: randomUUID(),
          userId: user.id,
        })),
      }),
      prisma.followUp.create({
        data: {
          input: { skillId: skill.id, userId: user.id },
          key: skill.id,
          kind: "writeSecondTake",
          userId: user.id,
        },
      }),
    ]);

    await followUpsWorkflow({ userId: user.id });

    expect(getStartMock()).not.toHaveBeenCalled();

    await expect(
      prisma.usageRecord.count({ where: { generated: true, userId: user.id } }),
    ).resolves.toBe(0);
  });

  it("starts the word orders an approved sentence fix owes at once", async () => {
    const user = await userFixture({ role: "admin" });
    const lesson = await libraryLessonFixture({ contentStatus: "completed" });

    await prisma.followUp.create({
      data: {
        input: { lessonId: lesson.id },
        key: lesson.id,
        kind: "writeSentenceOrders",
        userId: user.id,
      },
    });

    await followUpsWorkflow({ userId: user.id });

    expect(getStartMock()).toHaveBeenCalledWith(
      sentenceOrdersWorkflow,
      [{ lessonId: lesson.id, wait: "soon" }],
      { experimental_hook: { token: getSentenceOrdersToken(lesson.id) } },
    );

    await expect(prisma.followUp.count({ where: { userId: user.id } })).resolves.toBe(0);
  });

  it("starts each owed warm-up deck ask on a run of its own, so a newer scope's ask isn't folded into a running one", async () => {
    const user = await userFixture();
    const goal = await goalFixture({ userId: user.id });

    const owed = await prisma.followUp.create({
      data: {
        input: { goalId: goal.id },
        key: goal.id,
        kind: "prepareGoalWarmUp",
        revision: 1,
        userId: user.id,
      },
    });

    await followUpsWorkflow({ userId: user.id });

    expect(getStartMock()).toHaveBeenCalledWith(
      backgroundTaskWorkflow,
      [expect.objectContaining({ id: owed.id, kind: "prepareGoalWarmUp", revision: 1 })],
      { experimental_hook: { token: `prepareGoalWarmUp:${user.id}:${goal.id}:${owed.id}:1` } },
    );
  });

  it("starts an approved exam graph correction's plan repair under the fix's own token", async () => {
    const [user, blueprint] = await Promise.all([userFixture(), examBlueprintFixture()]);
    const fixId = randomUUID();
    const removedSkillIds = [randomUUID()];

    await prisma.followUp.create({
      data: {
        input: { examBlueprintId: blueprint.id, fixId, removedSkillIds },
        key: fixId,
        kind: "repairExamGraphPlans",
        userId: user.id,
      },
    });

    await followUpsWorkflow({ userId: user.id });

    expect(getStartMock()).toHaveBeenCalledWith(
      examNoticePlansWorkflow,
      [{ droppedSkillIds: removedSkillIds, examBlueprintId: blueprint.id }],
      { experimental_hook: { token: getExamGraphFixPlansToken(fixId) } },
    );

    await expect(prisma.followUp.count({ where: { userId: user.id } })).resolves.toBe(0);
  });

  it("makes an owed map through the learner's own admission, as a tap would", async () => {
    const { chapter, goal, user } = await owedMindMap();

    await followUpsWorkflow({ userId: user.id });

    expect(getStartMock()).toHaveBeenCalledWith(
      chapterMindMapWorkflow,
      [
        {
          analytics: { distinctId: user.id, goalId: goal.id, platform: null },
          chapterId: chapter.id,
          lessons: { forExam: false, ids: [] },
        },
      ],
      { experimental_hook: { token: `mind-map:${chapter.id}` } },
    );

    await expect(
      prisma.chapterMindMap.findUniqueOrThrow({ where: { chapterId: chapter.id } }),
    ).resolves.toMatchObject({ status: "running" });

    await expect(
      prisma.usageRecord.findMany({
        select: { kind: true, targetId: true },
        where: { userId: user.id },
      }),
    ).resolves.toStrictEqual([{ kind: "mindMap", targetId: chapter.id }]);

    await expect(prisma.followUp.count({ where: { userId: user.id } })).resolves.toBe(0);
  });

  it("starts a map its owing write already admitted as admitted, without asking again", async () => {
    const { chapter, goal, user } = await owedMindMap();

    const launch = {
      analytics: { distinctId: user.id, goalId: goal.id, platform: "web" as const },
      forExam: false,
      lessonIds: [],
    };

    await Promise.all([
      prisma.followUp.updateMany({
        data: { input: { chapterId: chapter.id, goalId: goal.id, launch } },
        where: { key: chapter.id, userId: user.id },
      }),
      prisma.chapterMindMap.create({
        data: { chapterId: chapter.id, language: "en", status: "running" },
      }),
      prisma.usageRecord.createMany({
        data: [chapter.id, randomUUID(), randomUUID()].map((targetId) => ({
          generated: true,
          kind: "mindMap" as const,
          targetId,
          userId: user.id,
        })),
      }),
    ]);

    await followUpsWorkflow({ userId: user.id });

    expect(getStartMock()).toHaveBeenCalledWith(
      chapterMindMapWorkflow,
      [
        {
          analytics: launch.analytics,
          chapterId: chapter.id,
          lessons: { forExam: false, ids: [] },
        },
      ],
      { experimental_hook: { token: `mind-map:${chapter.id}` } },
    );

    await expect(prisma.usageRecord.count({ where: { userId: user.id } })).resolves.toBe(3);
    await expect(prisma.followUp.count({ where: { userId: user.id } })).resolves.toBe(0);
  });

  it("ends an owed map the learner's limits refuse, without starting it", async () => {
    const { chapter, user } = await owedMindMap();

    await prisma.usageRecord.createMany({
      data: Array.from({ length: 3 }, () => ({
        generated: true,
        kind: "mindMap" as const,
        targetId: randomUUID(),
        userId: user.id,
      })),
    });

    await followUpsWorkflow({ userId: user.id });

    expect(getStartMock()).not.toHaveBeenCalledWith(chapterMindMapWorkflow, expect.anything());

    await expect(prisma.chapterMindMap.count({ where: { chapterId: chapter.id } })).resolves.toBe(
      0,
    );

    await expect(prisma.followUp.count({ where: { userId: user.id } })).resolves.toBe(0);
  });

  it("keeps mock supply owed until the writer finishes", async () => {
    const user = await userFixture();
    const goal = await goalFixture({ userId: user.id });

    const owed = await prisma.followUp.create({
      data: {
        input: { examBlueprintId: null, goalId: goal.id, later: false },
        key: goal.id,
        kind: "prepareMockSupply",
        userId: user.id,
      },
    });

    await followUpsWorkflow({ userId: user.id });

    const ask = { id: owed.id, revision: owed.revision };
    const supply = { ask, examBlueprintId: null, goalId: goal.id, later: false };

    expect(getStartMock()).toHaveBeenCalledExactlyOnceWith(mockSupplyWorkflow, [supply], {
      experimental_hook: { token: `mock-supply:${goal.id}:${owed.id}:${owed.revision}` },
    });

    await expect(prisma.followUp.findUnique({ where: { id: owed.id } })).resolves.toBeTruthy();
    mockHookConflict({ returnValue: Promise.resolve(null), runId: "other-writer" });
    await expect(mockSupplyWorkflow(supply)).rejects.toThrow("still writing");
    await expect(prisma.followUp.findUnique({ where: { id: owed.id } })).resolves.toBeTruthy();

    mockHookConflict(null);
    await mockSupplyWorkflow(supply);
    await expect(prisma.followUp.findUnique({ where: { id: owed.id } })).resolves.toBeNull();
  });

  it("starts one rebuild for a coalesced answer revision", async () => {
    const user = await userFixture();
    const goal = await goalFixture({ userId: user.id });

    const owed = await prisma.followUp.create({
      data: {
        input: { goalId: goal.id },
        key: goal.id,
        kind: "rebuildGoalCurriculum",
        revision: 2,
        userId: user.id,
      },
    });

    await followUpsWorkflow({ userId: user.id });

    expect(getStartMock()).toHaveBeenCalledExactlyOnceWith(
      rebuildGoalCurriculumWorkflow,
      [{ followUp: { id: owed.id, revision: owed.revision }, goalId: goal.id }],
      { experimental_hook: { token: `goal-rebuild:${goal.id}:${owed.id}:2` } },
    );

    await expect(prisma.followUp.count({ where: { userId: user.id } })).resolves.toBe(1);
  });

  it("starts a fresh placement run for the owed topics", async () => {
    const user = await userFixture();
    const goal = await goalFixture({ userId: user.id });

    const skillIds = [randomUUID()];

    const owed = await prisma.followUp.create({
      data: {
        input: { goalId: goal.id, skillIds, waitsForNotice: false },
        key: goal.id,
        kind: "preparePlacementItems",
        revision: 2,
        userId: user.id,
      },
    });

    await followUpsWorkflow({ userId: user.id });

    expect(getStartMock()).toHaveBeenCalledExactlyOnceWith(
      placementItemsWorkflow,
      [{ analytics: { distinctId: user.id }, goalId: goal.id, skillIds, waitsForNotice: false }],
      { experimental_hook: { token: `placement-items:${goal.id}:${owed.id}:2` } },
    );

    await expect(prisma.followUp.count({ where: { userId: user.id } })).resolves.toBe(0);
  });

  it("runs and acknowledges a goal's owed time suggestion after a plan conflict", async () => {
    const user = await userFixture();
    const goal = await goalFixture({ userId: user.id });

    await prisma.followUp.create({
      data: {
        input: { goalId: goal.id },
        key: goal.id,
        kind: "refreshPlanSuggestion",
        userId: user.id,
      },
    });

    vi.mocked(refreshPlanSuggestion)
      .mockRejectedValueOnce(new PlanConflictError())
      .mockResolvedValueOnce();

    await followUpsWorkflow({ userId: user.id });

    expect(refreshPlanSuggestion).toHaveBeenCalledTimes(2);
    expect(refreshPlanSuggestion).toHaveBeenLastCalledWith({ goalId: goal.id, userId: user.id });
    await expect(prisma.followUp.count({ where: { userId: user.id } })).resolves.toBe(0);
  });

  it("runs and acknowledges the mock re-plan an opened day owes after a plan conflict", async () => {
    const user = await userFixture();
    const goal = await goalFixture({ kind: "exam", userId: user.id });
    const input = { goalId: goal.id, timeZone: "America/Sao_Paulo" };

    await prisma.followUp.create({
      data: { input, key: goal.id, kind: "catchUpMockReplan", userId: user.id },
    });

    vi.mocked(catchUpMockReplan)
      .mockRejectedValueOnce(new PlanConflictError())
      .mockResolvedValueOnce();

    await followUpsWorkflow({ userId: user.id });

    expect(catchUpMockReplan).toHaveBeenCalledTimes(2);
    expect(catchUpMockReplan).toHaveBeenLastCalledWith({ ...input, userId: user.id });
    await expect(prisma.followUp.count({ where: { userId: user.id } })).resolves.toBe(0);
  });

  it("waits out a refresh plan conflict and completes the pass's other owed work", async () => {
    const user = await userFixture();
    const mistake = await mistakeFixture({ cause: null, userId: user.id });
    const sessionId = crypto.randomUUID();

    await prisma.followUp.createMany({
      data: [
        {
          input: { sessionId, timeZone: "UTC" },
          key: sessionId,
          kind: "refreshStudyDay",
          userId: user.id,
        },
        {
          input: { cause: CAUSE, mistakeId: mistake.id },
          key: mistake.id,
          kind: "classifyMistakeCause",
          userId: user.id,
        },
      ],
    });

    vi.mocked(refreshOwedStudyDay)
      .mockRejectedValueOnce(new PlanConflictError())
      .mockResolvedValueOnce();

    await expect(followUpsWorkflow({ userId: user.id })).resolves.toBeUndefined();
    expect(refreshOwedStudyDay).toHaveBeenCalledTimes(2);

    expect(refreshOwedStudyDay).toHaveBeenLastCalledWith({
      sessionId,
      timeZone: "UTC",
      userId: user.id,
    });

    expect(sleep).toHaveBeenCalledExactlyOnceWith("5s");
    expect(getStartMock()).toHaveBeenCalledOnce();
    await expect(prisma.followUp.count({ where: { userId: user.id } })).resolves.toBe(0);
  });

  it("keeps a row whose start named a run that was never created", async () => {
    const user = await userFixture();
    const mistake = await mistakeFixture({ cause: null, userId: user.id });

    await prisma.followUp.create({
      data: {
        input: { cause: CAUSE, mistakeId: mistake.id },
        key: mistake.id,
        kind: "classifyMistakeCause",
        userId: user.id,
      },
    });

    getStartMock().mockRejectedValue(new HookConflictError("background-task", "admitted"));

    const failure = await followUpsWorkflow({ userId: user.id }).catch((error: unknown) => error);

    await expect(prisma.followUp.count({ where: { userId: user.id } })).resolves.toBe(1);
    expect(failure).toBeInstanceOf(Error);
  });
});
