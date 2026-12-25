import { randomUUID } from "node:crypto";
import { FREE_LESSON_LIMIT } from "@zoonk/core/entitlements/limits";
import { gradeOwedMockEssay } from "@zoonk/core/exams/mocks/grade-mock-essays";
import { settleMock } from "@zoonk/core/exams/mocks/settle-mock";
import { PlanConflictError } from "@zoonk/core/plans/plan-conflict";
import { catchUpMockReplan } from "@zoonk/core/plans/replan-after-mock";
import { type Filter, db, eq, foundRow, matching, tables } from "@zoonk/db";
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
import { describe, expect, it, onTestFinished, vi } from "vitest";
import { HookConflictError } from "workflow/errors";
import {
  payingCompany,
  setAiPrice,
} from "../../../../../packages/core/src/_test-utils/company-learner";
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
import { ensureGoalExamWordsStep } from "../research/steps/exam-words-steps";
import { backgroundTaskWorkflow } from "./background-task-workflow";
import { followUpsWorkflow } from "./follow-ups-workflow";

vi.mock("../research/steps/exam-words-steps", () => ({ ensureGoalExamWordsStep: vi.fn() }));
vi.mock("@zoonk/core/exams/mocks/grade-mock-essays", () => ({ gradeOwedMockEssay: vi.fn() }));
vi.mock("@zoonk/core/exams/mocks/settle-mock", () => ({ settleMock: vi.fn() }));

// Force a competing plan write after core's quick retry without timing real database writers.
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
    db
      .insert(tables.followUps)
      .values({
        input: { chapterId: chapter.id, goalId: goal.id },
        key: chapter.id,
        kind: "makeChapterMindMap",
        userId: user.id,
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
      db
        .insert(tables.followUps)
        .values({
          input: { skillId: skill.id, userId: user.id },
          key: skill.id,
          kind: "writeSecondTake",
          userId: user.id,
        }),
    ]);

    await followUpsWorkflow({ userId: user.id });

    const secondTake = foundRow(
      await db.query.lessons.findFirst({
        where: { identityKey: `retake:${skill.id}`, language: skill.language },
      }),
    );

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
      { hook: { token: getLessonContentHookToken(secondTake.id) } },
    );

    await expect(
      db.$count(
        tables.usageRecords,
        matching.usageRecords({ generated: true, targetId: secondTake.id, userId: user.id }),
      ),
    ).resolves.toBe(1);

    await expect(db.$count(tables.followUps, eq(tables.followUps.userId, user.id))).resolves.toBe(
      0,
    );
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
      db
        .insert(tables.usageRecords)
        .values(
          Array.from({ length: FREE_LESSON_LIMIT }, () => ({
            countedAt: new Date(),
            kind: "lessonStart" as const,
            targetId: randomUUID(),
            userId: user.id,
          })),
        ),
      db
        .insert(tables.followUps)
        .values({
          input: { skillId: skill.id, userId: user.id },
          key: skill.id,
          kind: "writeSecondTake",
          userId: user.id,
        }),
    ]);

    await followUpsWorkflow({ userId: user.id });

    expect(getStartMock()).not.toHaveBeenCalled();

    await expect(
      db.$count(tables.usageRecords, matching.usageRecords({ generated: true, userId: user.id })),
    ).resolves.toBe(0);
  });

  it("starts the word orders an approved sentence fix owes at once", async () => {
    const user = await userFixture({ role: "admin" });
    const lesson = await libraryLessonFixture({ contentStatus: "completed" });

    await db
      .insert(tables.followUps)
      .values({
        input: { lessonId: lesson.id },
        key: lesson.id,
        kind: "writeSentenceOrders",
        userId: user.id,
      });

    await followUpsWorkflow({ userId: user.id });

    expect(getStartMock()).toHaveBeenCalledWith(
      sentenceOrdersWorkflow,
      [{ lessonId: lesson.id, wait: "soon" }],
      { hook: { token: getSentenceOrdersToken(lesson.id) } },
    );

    await expect(db.$count(tables.followUps, eq(tables.followUps.userId, user.id))).resolves.toBe(
      0,
    );
  });

  it("keeps a company's pictures owed while its limit is full, and starts them once there's room", async () => {
    setAiPrice();

    onTestFinished(() => {
      vi.unstubAllEnvs();
    });

    // The plan alone fills the first limit.
    const { organizationId, owner } = await payingCompany({ limit: 49 });

    const fix = foundRow(
      await db
        .insert(tables.contentFixes)
        .values({
          batchId: randomUUID(),
          changes: [],
          effects: {},
          media: [
            {
              need: { key: "picture", kind: "picture", language: "en", request: "A bike at rest" },
              result: null,
            },
          ],
          mediaOwedAt: new Date(),
          organizationId,
          proposerClientId: "dashboard",
          proposerId: owner.id,
          reason: "",
          unit: "lesson",
          unitId: randomUUID(),
        })
        .returning(),
    );

    const owed = {
      key: fix.id,
      kind: "prepareContentFixMedia",
      userId: owner.id,
    } satisfies Filter<"followUps">;

    await db.insert(tables.followUps).values({ ...owed, input: { fixId: fix.id } });

    await followUpsWorkflow({ userId: owner.id });

    expect(getStartMock()).not.toHaveBeenCalledWith(backgroundTaskWorkflow, expect.anything());
    await expect(db.$count(tables.followUps, matching.followUps(owed))).resolves.toBe(1);

    await db
      .update(tables.brandSites)
      .set({ monthlyLimitMicros: 60_000_000n })
      .where(eq(tables.brandSites.organizationId, organizationId));

    await followUpsWorkflow({ userId: owner.id });

    expect(getStartMock().mock.calls.map(([workflow]) => workflow)).toContain(
      backgroundTaskWorkflow,
    );

    await expect(db.$count(tables.followUps, matching.followUps(owed))).resolves.toBe(0);
  });

  it("starts each owed audience judgment on a run of its own, so a newer answer isn't folded into a running one", async () => {
    const user = await userFixture();
    const goal = await goalFixture({ userId: user.id });

    const owed = foundRow(
      await db
        .insert(tables.followUps)
        .values({
          input: { goalId: goal.id },
          key: goal.id,
          kind: "judgeGoalAudience",
          revision: 1,
          userId: user.id,
        })
        .returning(),
    );

    await followUpsWorkflow({ userId: user.id });

    expect(getStartMock()).toHaveBeenCalledWith(
      backgroundTaskWorkflow,
      [expect.objectContaining({ id: owed.id, kind: "judgeGoalAudience", revision: 1 })],
      { hook: { token: `judgeGoalAudience:${user.id}:${goal.id}:${owed.id}:1` } },
    );
  });

  it("starts an approved exam graph correction's plan repair under the fix's own token", async () => {
    const [user, blueprint] = await Promise.all([userFixture(), examBlueprintFixture()]);
    const fixId = randomUUID();
    const removedSkillIds = [randomUUID()];

    await db
      .insert(tables.followUps)
      .values({
        input: { examBlueprintId: blueprint.id, fixId, removedSkillIds },
        key: fixId,
        kind: "repairExamGraphPlans",
        userId: user.id,
      });

    await followUpsWorkflow({ userId: user.id });

    expect(getStartMock()).toHaveBeenCalledWith(
      examNoticePlansWorkflow,
      [{ droppedSkillIds: removedSkillIds, examBlueprintId: blueprint.id }],
      { hook: { token: getExamGraphFixPlansToken(fixId) } },
    );

    await expect(db.$count(tables.followUps, eq(tables.followUps.userId, user.id))).resolves.toBe(
      0,
    );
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
      { hook: { token: `mind-map:${chapter.id}` } },
    );

    await expect(
      db.query.chapterMindMaps.findFirst({ where: { chapterId: chapter.id } }).then(foundRow),
    ).resolves.toMatchObject({ status: "running" });

    await expect(
      db.query.usageRecords.findMany({
        columns: { kind: true, targetId: true },
        where: { userId: user.id },
      }),
    ).resolves.toStrictEqual([{ kind: "mindMap", targetId: chapter.id }]);

    await expect(db.$count(tables.followUps, eq(tables.followUps.userId, user.id))).resolves.toBe(
      0,
    );
  });

  it("starts a map its owing write already admitted as admitted, without asking again", async () => {
    const { chapter, goal, user } = await owedMindMap();

    const launch = {
      analytics: { distinctId: user.id, goalId: goal.id, platform: "web" as const },
      forExam: false,
      lessonIds: [],
    };

    await Promise.all([
      db
        .update(tables.followUps)
        .set({ input: { chapterId: chapter.id, goalId: goal.id, launch } })
        .where(matching.followUps({ key: chapter.id, userId: user.id })),
      db
        .insert(tables.chapterMindMaps)
        .values({ chapterId: chapter.id, language: "en", status: "running" }),
      db
        .insert(tables.usageRecords)
        .values(
          [chapter.id, randomUUID(), randomUUID()].map((targetId) => ({
            generated: true,
            kind: "mindMap" as const,
            targetId,
            userId: user.id,
          })),
        ),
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
      { hook: { token: `mind-map:${chapter.id}` } },
    );

    await expect(
      db.$count(tables.usageRecords, eq(tables.usageRecords.userId, user.id)),
    ).resolves.toBe(3);

    await expect(db.$count(tables.followUps, eq(tables.followUps.userId, user.id))).resolves.toBe(
      0,
    );
  });

  it("ends an owed map the learner's limits refuse, without starting it", async () => {
    const { chapter, user } = await owedMindMap();

    await db
      .insert(tables.usageRecords)
      .values(
        Array.from({ length: 3 }, () => ({
          generated: true,
          kind: "mindMap" as const,
          targetId: randomUUID(),
          userId: user.id,
        })),
      );

    await followUpsWorkflow({ userId: user.id });

    expect(getStartMock()).not.toHaveBeenCalledWith(chapterMindMapWorkflow, expect.anything());

    await expect(
      db.$count(tables.chapterMindMaps, eq(tables.chapterMindMaps.chapterId, chapter.id)),
    ).resolves.toBe(0);

    await expect(db.$count(tables.followUps, eq(tables.followUps.userId, user.id))).resolves.toBe(
      0,
    );
  });

  it("keeps grading visible through dispatch, then releases a failed essay for learner retry", async () => {
    const { id: userId } = await userFixture();
    const mockId = randomUUID();
    const itemIds = [randomUUID(), randomUUID()];
    const input = { goalId: randomUUID(), itemIds, mockId, timeZone: "UTC" };
    const task = { input, key: mockId, kind: "gradeMockEssays" as const, userId };
    const { id, revision } = foundRow(await db.insert(tables.followUps).values(task).returning());

    await followUpsWorkflow({ userId });

    expect(getStartMock()).toHaveBeenCalledExactlyOnceWith(
      backgroundTaskWorkflow,
      [{ ...task, id, revision }],
      { hook: { token: `gradeMockEssays:${userId}:${mockId}` } },
    );

    await expect(db.query.followUps.findFirst({ where: { id } })).resolves.toBeTruthy();

    vi.mocked(gradeOwedMockEssay).mockRejectedValueOnce(new Error("Grading failed"));

    await expect(backgroundTaskWorkflow({ ...task, id, revision })).rejects.toThrow(
      "Grading failed",
    );

    expect(ensureGoalExamWordsStep).toHaveBeenCalledWith(input.goalId, userId);
    expect(ensureGoalExamWordsStep).toHaveBeenCalledBefore(vi.mocked(gradeOwedMockEssay));
    expect(gradeOwedMockEssay).toHaveBeenCalledTimes(2);
    await expect(db.query.followUps.findFirst({ where: { id } })).resolves.toBeUndefined();
  });

  it("keeps mock supply owed until the writer finishes", async () => {
    const user = await userFixture();
    const goal = await goalFixture({ userId: user.id });

    const owed = foundRow(
      await db
        .insert(tables.followUps)
        .values({
          input: { examBlueprintId: null, goalId: goal.id, later: false },
          key: goal.id,
          kind: "prepareMockSupply",
          userId: user.id,
        })
        .returning(),
    );

    await followUpsWorkflow({ userId: user.id });

    const ask = { id: owed.id, revision: owed.revision };
    const supply = { ask, examBlueprintId: null, goalId: goal.id, later: false };

    expect(getStartMock()).toHaveBeenCalledExactlyOnceWith(mockSupplyWorkflow, [supply], {
      hook: { token: `mock-supply:${goal.id}:${owed.id}:${owed.revision}` },
    });

    await expect(db.query.followUps.findFirst({ where: { id: owed.id } })).resolves.toBeTruthy();

    mockHookConflict({ returnValue: Promise.resolve(null), runId: "other-writer" });

    await expect(mockSupplyWorkflow(supply)).rejects.toThrow("still writing");
    await expect(db.query.followUps.findFirst({ where: { id: owed.id } })).resolves.toBeTruthy();

    mockHookConflict(null);
    await mockSupplyWorkflow(supply);

    await expect(db.query.followUps.findFirst({ where: { id: owed.id } })).resolves.toBeUndefined();
  });

  it("starts one rebuild for a coalesced answer revision", async () => {
    const user = await userFixture();
    const goal = await goalFixture({ userId: user.id });

    const owed = foundRow(
      await db
        .insert(tables.followUps)
        .values({
          input: { goalId: goal.id },
          key: goal.id,
          kind: "rebuildGoalCurriculum",
          revision: 2,
          userId: user.id,
        })
        .returning(),
    );

    await followUpsWorkflow({ userId: user.id });

    expect(getStartMock()).toHaveBeenCalledExactlyOnceWith(
      rebuildGoalCurriculumWorkflow,
      [{ followUp: { id: owed.id, revision: owed.revision }, goalId: goal.id }],
      { hook: { token: `goal-rebuild:${goal.id}:${owed.id}:2` } },
    );

    await expect(db.$count(tables.followUps, eq(tables.followUps.userId, user.id))).resolves.toBe(
      1,
    );
  });

  it("starts a fresh placement run for the owed topics", async () => {
    const user = await userFixture();
    const goal = await goalFixture({ userId: user.id });

    const skillIds = [randomUUID()];

    const owed = foundRow(
      await db
        .insert(tables.followUps)
        .values({
          input: { goalId: goal.id, skillIds, waitsForNotice: false },
          key: goal.id,
          kind: "preparePlacementItems",
          revision: 2,
          userId: user.id,
        })
        .returning(),
    );

    await followUpsWorkflow({ userId: user.id });

    expect(getStartMock()).toHaveBeenCalledExactlyOnceWith(
      placementItemsWorkflow,
      [{ analytics: { distinctId: user.id }, goalId: goal.id, skillIds, waitsForNotice: false }],
      { hook: { token: `placement-items:${goal.id}:${owed.id}:2` } },
    );

    await expect(db.$count(tables.followUps, eq(tables.followUps.userId, user.id))).resolves.toBe(
      0,
    );
  });

  it("runs and acknowledges the mock re-plan an opened day owes after a plan conflict", async () => {
    const user = await userFixture();
    const goal = await goalFixture({ kind: "exam", userId: user.id });
    const input = { goalId: goal.id, timeZone: "America/Sao_Paulo" };

    await db
      .insert(tables.followUps)
      .values({ input, key: goal.id, kind: "catchUpMockReplan", userId: user.id });

    vi.mocked(catchUpMockReplan)
      .mockRejectedValueOnce(new PlanConflictError())
      .mockResolvedValueOnce();

    await followUpsWorkflow({ userId: user.id });

    expect(catchUpMockReplan).toHaveBeenCalledTimes(2);
    expect(catchUpMockReplan).toHaveBeenLastCalledWith({ ...input, userId: user.id });

    await expect(db.$count(tables.followUps, eq(tables.followUps.userId, user.id))).resolves.toBe(
      0,
    );
  });

  it("settles a learner's mocks one at a time, oldest hand-in first", async () => {
    const user = await userFixture();
    const [first, second] = [randomUUID(), randomUUID()];
    const finished: string[] = [];

    await db
      .insert(tables.followUps)
      .values(
        [second, first].map((mockId) => ({
          input: { mockId, timeZone: "UTC" },
          key: mockId,
          kind: "settleMock" as const,
          requestedAt: new Date(mockId === first ? "2026-12-14T23:59:50Z" : "2026-12-15T00:00:05Z"),
          userId: user.id,
        })),
      );

    vi.mocked(settleMock).mockImplementation(async ({ mockId }) => {
      const started = [...finished];

      await new Promise((resolve) => {
        setTimeout(resolve, mockId === first ? 20 : 0);
      });

      finished.push(mockId, `after ${started.length}`);
    });

    await followUpsWorkflow({ userId: user.id });

    expect(finished).toStrictEqual([first, "after 0", second, "after 2"]);

    await expect(db.$count(tables.followUps, eq(tables.followUps.userId, user.id))).resolves.toBe(
      0,
    );
  });

  it("keeps a row whose start named a run that was never created", async () => {
    const user = await userFixture();
    const mistake = await mistakeFixture({ cause: null, userId: user.id });

    await db
      .insert(tables.followUps)
      .values({
        input: { cause: CAUSE, mistakeId: mistake.id },
        key: mistake.id,
        kind: "classifyMistakeCause",
        userId: user.id,
      });

    getStartMock().mockRejectedValue(new HookConflictError("background-task", "admitted"));

    const failure = await followUpsWorkflow({ userId: user.id }).catch((error: unknown) => error);

    await expect(db.$count(tables.followUps, eq(tables.followUps.userId, user.id))).resolves.toBe(
      1,
    );

    expect(failure).toBeInstanceOf(Error);
  });
});
