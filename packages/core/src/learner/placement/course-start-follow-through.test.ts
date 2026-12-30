import { type Filter, db, eq, foundRow, matching, tables } from "@zoonk/db";
import { planItemFixture } from "@zoonk/testing/fixtures/goals";
import { lessonSkillFixture, libraryLessonFixture } from "@zoonk/testing/fixtures/library-lessons";
import { choiceItemContent, itemFixture, skillFixture } from "@zoonk/testing/fixtures/skills";
import {
  studySessionBlockFixture,
  studySessionFixture,
} from "@zoonk/testing/fixtures/study-sessions";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { mockSession } from "../../_test-utils/mock-session";
import { pickItemInBlock } from "../../_test-utils/shown-choice";
import {
  UNIT_PLAN_SELECT,
  loadCertificateUnits,
  toUnitPlan,
} from "../../certificates/_utils/load-certificate-units";
import { getGoalPath } from "../../plans/get-goal-plan";
import { decidePathChange } from "../../plans/path/decide-path-change";
import { refreshGoalPath } from "../../plans/refresh-goal-path";
import { refreshTestedOutPlan } from "../../plans/refresh-tested-out-plan";
import { completeLessonPlanItems } from "../../sessions/_utils/plan-items";
import { answerStudyQuestion } from "../../sessions/answer-study-question";
import { startStudyBlock } from "../../sessions/start-study-block";
import { coursePlacementSitting } from "../_test-utils/course-placement-sitting";
import { learnerGoalFixture } from "../_test-utils/learner-goal";
import { loadClaimEvents } from "../_utils/load-skill-claims";
import { listKnownSkills } from "../_utils/skill-claims";
import { finishGoalPlacement } from "./finish-goal-placement";
import { getGoalPlacement } from "./get-goal-placement";

async function setup(rounds = [5]) {
  const user = await userFixture();
  const fixture = await learnerGoalFixture({ itemsPerSkill: 0, rounds, userId: user.id });
  mockSession(user.id);
  const goalId = fixture.goal.id;

  let bank: Awaited<ReturnType<typeof coursePlacementSitting>>["bank"] = [];

  const finish = async () => {
    const sitting = await coursePlacementSitting(
      goalId,
      fixture.skills.map((skill) => skill.id),
      bank,
    );

    bank = sitting.bank;
    await sitting.answerAll();
    return finishGoalPlacement({ goalId, input: { attemptId: sitting.attemptId } });
  };

  return { ...fixture, finish, goalId, user };
}

describe("course placement after completion", () => {
  it("keeps the saved stages through a start and Undo", async () => {
    const { finish, goalId, plan, planItems, user } = await setup([3, 2]);
    await refreshGoalPath({ goalId });

    const items = () =>
      db.query.planItems.findMany({
        columns: { id: true, stage: true, status: true },
        orderBy: { position: "asc" },
        where: { planId: plan.id },
      });

    const before = await items();
    const finished = await finish();

    if (finished.status !== "ready" || !finished.completion.changeId) {
      throw new Error("Expected an applied start");
    }

    const result = {
      course: { done: 0, lessons: 5, skipped: 4 },
      nextLesson: { id: planItems[4]!.lessonId },
      stage: 3,
    };

    expect(finished.completion.result).toMatchObject(result);

    await refreshTestedOutPlan({ goalId, userId: user.id });

    await expect(getGoalPath(goalId)).resolves.toMatchObject({
      plan: {
        changes: expect.arrayContaining([
          expect.objectContaining({
            id: finished.completion.changeId,
            lessonsKnown: 4,
            skippedLessons: planItems.slice(0, 4).map((item) => item.titleSnapshot),
          }),
        ]),
      },
    });

    await expect(getGoalPlacement({ goalId })).resolves.toMatchObject({ placement: { result } });

    const after = await items();

    expect(after.map(({ id, stage }) => ({ id, stage }))).toStrictEqual(
      before.map(({ id, stage }) => ({ id, stage })),
    );

    await decidePathChange({
      changeId: finished.completion.changeId,
      decision: { status: "undone" },
      goalId,
    });

    await expect(items()).resolves.toStrictEqual(before);
  });

  it("returns the lessons on the first practice miss", async () => {
    const { finish, goalId, plan, planItems, skills, user } = await setup([2, 3]);
    await finish();

    const skillId = skills[0]!.id;
    const where = { kind: "lesson", planId: plan.id, skillId } satisfies Filter<"planItems">;

    await expect(db.query.planItems.findFirst({ where }).then(foundRow)).resolves.toMatchObject({
      status: "testedOut",
    });

    const item = await itemFixture({ content: choiceItemContent(), skillId });
    const session = await studySessionFixture({ goalId, userId: user.id });

    const block = await studySessionBlockFixture({
      kind: "practice",
      payload: { itemIds: [item.id], skillIds: [skillId] },
      sessionId: session.id,
    });

    await startStudyBlock({ blockId: block.id, input: {}, sessionId: session.id });

    await answerStudyQuestion({
      blockId: block.id,
      input: { answer: { dontKnow: true }, durationMs: 4000, itemId: item.id },
      sessionId: session.id,
    });

    await expect(db.query.planItems.findFirst({ where }).then(foundRow)).resolves.toMatchObject({
      status: "todo",
    });

    await expect(getGoalPlacement({ goalId })).resolves.toMatchObject({
      placement: {
        result: {
          course: { done: 0, lessons: 5, skipped: 3 },
          lessonsSkipped: 3,
          nextLesson: { id: planItems[0]!.lessonId },
        },
      },
    });
  });

  it("starts after lessons filed under a topic that teach finer Library skills", async () => {
    const { finish, planItems, skills } = await setup();
    const finer = await skillFixture();

    await db
      .update(tables.lessonSkills)
      .set({ skillId: finer.id })
      .where(matching.lessonSkills({ lessonId: planItems[0]!.lessonId!, skillId: skills[0]!.id }));

    const finished = await finish();

    expect(finished).toMatchObject({
      completion: {
        lessonsSkipped: 4,
        result: {
          course: { done: 0, lessons: 5, skipped: 4 },
          nextLesson: { id: planItems[4]!.lessonId },
        },
      },
    });
  });

  it("separates completed lessons from this start when finishing and reopening the result", async () => {
    const { finish, goalId, planItems, user } = await setup([2, 5]);

    await db
      .update(tables.planItems)
      .set({ chapterId: planItems[0]!.chapterId })
      .where(eq(tables.planItems.id, planItems[2]!.id));

    const study = (index: number) =>
      db.transaction((tx) =>
        completeLessonPlanItems(tx, {
          lessonId: planItems[index]!.lessonId!,
          now: new Date(),
          runOrganizationId: null,
          userId: user.id,
        }),
      );

    await study(0);

    await db
      .update(tables.planItems)
      .set({ completedAt: new Date(), status: "testedOut" })
      .where(eq(tables.planItems.id, planItems[1]!.id));

    const result = (done: number, skipped: number) => ({
      course: { done, lessons: 7, skipped },
      lessonsSkipped: skipped,
      nextLesson: { id: planItems[6]!.lessonId },
    });

    await expect(finish()).resolves.toMatchObject({
      completion: { lessonsSkipped: 4, result: result(2, 4) },
    });

    await expect(getGoalPlacement({ goalId })).resolves.toMatchObject({
      placement: { result: result(2, 4) },
    });

    await study(2);

    await expect(getGoalPlacement({ goalId })).resolves.toMatchObject({
      placement: { result: result(3, 3) },
    });
  });

  it("keeps earlier skipped items provisional after a second test", async () => {
    const { chapters, finish, goalId, plan, skills, user } = await setup();
    const first = skills[0]!.id;
    const last = skills[4]!.id;
    const chapterId = chapters[0]!.id;
    const lesson = await libraryLessonFixture({ homeChapterId: chapterId });
    await lessonSkillFixture({ lessonId: lesson.id, skillId: last });

    await planItemFixture({
      chapterId,
      lessonId: lesson.id,
      planId: plan.id,
      position: 5,
      skillId: first,
    });

    await finish();

    const known = async () =>
      listKnownSkills({
        events: await loadClaimEvents({ goalId, skillIds: [first], userId: user.id }),
      });

    const before = await known();

    expect(before.has(first)).toBe(false);

    await finish();
    const after = await known();

    expect(after.has(first)).toBe(false);
  });

  it("withholds credit after one right practice answer and releases it after studying the lesson", async () => {
    const { finish, goal, goalId, plan, planItems, skills, user } = await setup();
    await finish();
    const skillId = skills[0]!.id;

    await db
      .update(tables.planItems)
      .set({ completedAt: new Date(), status: "done" })
      .where(matching.planItems({ planId: plan.id, skillId: { ne: skillId } }));

    // The stage's fight was won, so only the lesson decides the credit.
    await planItemFixture({
      completedAt: new Date(),
      kind: "boss",
      planId: plan.id,
      position: planItems.length,
      status: "done",
    });

    const units = async () => {
      const saved = foundRow(
        await db.query.plans.findFirst({ ...UNIT_PLAN_SELECT, where: { id: plan.id } }),
      );

      return loadCertificateUnits({ goal, plan: toUnitPlan(saved) });
    };

    const item = await itemFixture({ content: choiceItemContent(), skillId });
    const session = await studySessionFixture({ goalId, userId: user.id });

    const block = await studySessionBlockFixture({
      kind: "practice",
      payload: { itemIds: [item.id], skillIds: [skillId] },
      sessionId: session.id,
    });

    await startStudyBlock({ blockId: block.id, input: {}, sessionId: session.id });
    const answer = await pickItemInBlock({ blockId: block.id, itemId: item.id });

    await answerStudyQuestion({
      blockId: block.id,
      input: { answer, durationMs: 4000, itemId: item.id },
      sessionId: session.id,
    });

    await expect(
      db.query.attempts.findFirst({ where: { itemId: item.id, userId: user.id } }).then(foundRow),
    ).resolves.toMatchObject({ isCorrect: true });

    const afterAnswer = await units();

    expect(afterAnswer.units.some((unit) => !unit.finished)).toBe(true);

    await db.transaction((tx) =>
      completeLessonPlanItems(tx, {
        lessonId: planItems[0]!.lessonId!,
        now: new Date(),
        runOrganizationId: null,
        userId: user.id,
      }),
    );

    const afterStudy = await units();

    expect(afterStudy.units.every((unit) => unit.finished)).toBe(true);
  });
});
