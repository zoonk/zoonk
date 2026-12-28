import { db, eq, foundRow, tables } from "@zoonk/db";
import { courseFixture } from "@zoonk/testing/fixtures/courses";
import { examSkillGraphFixture } from "@zoonk/testing/fixtures/skills";
import { examBlueprintFixture } from "@zoonk/testing/fixtures/sources";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { mockSession } from "../_test-utils/mock-session";
import { followNoticeReading } from "../plans/_test-utils/notice-landing";
import { planLibraryFixture } from "../plans/_test-utils/plan-library";
import { parsePlanGraph, parsePlanSettings } from "../plans/path/plan-state";
import { answerPathOnboardingQuestion } from "../view-models/onboarding/answer-onboarding-question";
import { getPathOnboarding } from "../view-models/onboarding/get-onboarding";
import { examEdition } from "./_test-utils/exam-edition";
import { startCourseWithPlan } from "./_test-utils/start-course-with-plan";
import { coursePathStartInputSchema } from "./course-start-contract";

/** Before other tests' learning events, so their pace never changes these plans. */
const NOW = new Date("2020-09-28T12:00:00Z");
const EXAM_DATE = "2020-10-11";

async function examCourse(attrs: Parameters<typeof examBlueprintFixture>[0] = {}) {
  const [blueprint, library, user] = await Promise.all([
    examBlueprintFixture({
      edition: examEdition(EXAM_DATE),
      examDate: new Date(EXAM_DATE),
      ...attrs,
    }),
    planLibraryFixture({ skills: [{ area: "Engineering", lessons: 12 }] }),
    userFixture(),
  ]);

  const [course] = await Promise.all([
    courseFixture({
      examBlueprintId: blueprint.id,
      format: "exam",
      isPublished: true,
      visibility: "public",
    }),
    examSkillGraphFixture({ blueprint, generatedAt: NOW, graph: library.graph }),
  ]);

  mockSession(user.id);
  return { blueprint, course };
}

async function examCourseGraph(examBlueprintId: string) {
  const stored = await db.query.examSkillGraphs.findFirst({ where: { examBlueprintId } });
  return parsePlanGraph(stored?.graph);
}

async function readGoal(goalId: string) {
  const goal = foundRow(
    await db.query.goals.findFirst({ where: { id: goalId }, with: { plan: true } }),
  );

  return { goal, settings: parsePlanSettings(goal.plan?.settings) };
}

async function readSteps(goalId: string) {
  const result = await getPathOnboarding({ goalId });

  expect(result.status).toBe("ready");

  return result.status === "ready" ? result.onboarding.steps : [];
}

describe("course-start deadlines", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(NOW);
  });

  it("starts a linked public exam goal with the next notice date and follows its revised date", async () => {
    const { blueprint, course } = await examCourse();
    const result = await startCourseWithPlan({ courseId: course.id, input: { level: "none" } });

    expect(result).toMatchObject({
      goal: { examBlueprintId: blueprint.id, examDate: EXAM_DATE, kind: "exam" },
      status: "created",
    });

    const goalId = result.status === "created" ? result.goal.id : "";
    const saved = await readGoal(goalId);

    expect(saved.settings.noticeDate).toBe(EXAM_DATE);
    await expect(readSteps(goalId)).resolves.toContain("targetDate");

    await expect(getPathOnboarding({ goalId })).resolves.toMatchObject({
      onboarding: { examDays: { choices: [], days: [EXAM_DATE], estimated: false } },
    });

    await db
      .update(tables.examBlueprints)
      .set({ edition: examEdition("2020-10-18") })
      .where(eq(tables.examBlueprints.id, blueprint.id));

    await followNoticeReading({ goalId, graph: await examCourseGraph(blueprint.id) });

    const followed = await readGoal(goalId);

    expect(followed.goal.targetDate?.toISOString().slice(0, 10)).toBe("2020-10-18");
    expect(followed.settings.noticeDate).toBe("2020-10-18");
  });

  it("keeps an exam start's explicit date as the learner's", async () => {
    const targetDate = "2020-10-04";
    const { blueprint, course } = await examCourse();

    const result = await startCourseWithPlan({
      courseId: course.id,
      input: coursePathStartInputSchema.parse({ level: "none", targetDate }),
    });

    expect(result).toMatchObject({ goal: { examDate: targetDate }, status: "created" });

    const goalId = result.status === "created" ? result.goal.id : "";
    const saved = await readGoal(goalId);

    expect(saved.settings.noticeDate).toBeNull();

    expect(saved.goal.details).toMatchObject({ answered: expect.arrayContaining(["targetDate"]) });

    await expect(readSteps(goalId)).resolves.not.toContain("targetDate");

    await followNoticeReading({ goalId, graph: await examCourseGraph(blueprint.id) });

    const replanned = await readGoal(goalId);

    expect(replanned.goal.targetDate?.toISOString().slice(0, 10)).toBe(targetDate);
    expect(replanned.settings.noticeDate).toBeNull();
  });

  it("lets the learner change the default exam date by answering", async () => {
    const targetDate = "2020-10-04";
    const { blueprint, course } = await examCourse();
    const result = await startCourseWithPlan({ courseId: course.id, input: { level: "none" } });

    expect(result.status).toBe("created");

    const goalId = result.status === "created" ? result.goal.id : "";
    const initial = await readGoal(goalId);

    expect(initial.goal.targetDate?.toISOString().slice(0, 10)).toBe(EXAM_DATE);

    expect(initial.goal.details).toMatchObject({
      answered: expect.not.arrayContaining(["targetDate"]),
    });

    await expect(getPathOnboarding({ goalId })).resolves.toMatchObject({
      onboarding: { goal: { examDate: EXAM_DATE }, steps: expect.arrayContaining(["targetDate"]) },
      status: "ready",
    });

    await expect(
      answerPathOnboardingQuestion({ goalId, input: { question: "targetDate", targetDate } }),
    ).resolves.toMatchObject({ movedTo: null, status: "saved" });

    const answered = await readGoal(goalId);

    expect(answered.goal.targetDate?.toISOString().slice(0, 10)).toBe(targetDate);

    expect(answered.goal.details).toMatchObject({
      answered: expect.arrayContaining(["targetDate"]),
    });

    await expect(readSteps(goalId)).resolves.not.toContain("targetDate");

    await followNoticeReading({ goalId, graph: await examCourseGraph(blueprint.id) });

    const replanned = await readGoal(goalId);

    expect(replanned.goal.targetDate?.toISOString().slice(0, 10)).toBe(targetDate);

    expect(replanned.settings.noticeDate).toBe(EXAM_DATE);
    await expect(readSteps(goalId)).resolves.not.toContain("targetDate");
  });

  it("asks for a date when the exam's next day is past what a plan reaches", async () => {
    const far = "2030-10-13";

    const { course } = await examCourse({
      edition: { ...examEdition(far), year: 2030 },
      examDate: new Date(far),
    });

    const result = await startCourseWithPlan({ courseId: course.id, input: {} });

    expect(result).toMatchObject({ goal: { examDate: null, kind: "exam" }, status: "created" });

    const goalId = result.status === "created" ? result.goal.id : "";
    const saved = await readGoal(goalId);

    expect(saved.settings.noticeDate ?? null).toBeNull();
    await expect(readSteps(goalId)).resolves.toContain("targetDate");
  });
});
