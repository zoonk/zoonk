import { db, eq, foundRow, tables } from "@zoonk/db";
import { courseFixture } from "@zoonk/testing/fixtures/courses";
import { goalFixture, planFixture } from "@zoonk/testing/fixtures/goals";
import { courseBandsFixture } from "@zoonk/testing/fixtures/library-chapters";
import { skillFixture } from "@zoonk/testing/fixtures/skills";
import { examBlueprintFixture } from "@zoonk/testing/fixtures/sources";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mockSession } from "../_test-utils/mock-session";
import { MASTERY_LEVELS } from "../library/courses/course-levels";
import { getStartedCourseScope } from "../library/curriculum/course-start-graph";
import { loadGoalCurriculumInputs } from "../library/curriculum/goal-curriculum-inputs";
import { toGoalPlanGraph } from "../library/curriculum/goal-plan-graph";
import { findReusableCurriculum } from "../library/curriculum/reusable-curriculum";
import { parsePlanGraph } from "../plans/path/plan-state";
import { getPathOnboarding } from "../view-models/onboarding/get-onboarding";
import { loadCourseExam } from "./_utils/course-exam";
import { prepareCourseGoalPlan } from "./prepare-course-goal-plan";
import { startCoursePath } from "./start-course-goal";

const NOW = new Date("2020-09-28T12:00:00Z");
const EXAM_DAYS = ["2020-10-11", "2020-10-18"] as const;

async function sharedCourse({
  attrs = {},
  incomplete = false,
  primary = true,
}: { attrs?: Parameters<typeof courseFixture>[0]; incomplete?: boolean; primary?: boolean } = {}) {
  const [course, missing] = await Promise.all([
    courseFixture({ format: "core", isPublished: true, visibility: "public", ...attrs }),
    skillFixture(),
  ]);

  const bands = await courseBandsFixture({ courseId: course.id, levels: MASTERY_LEVELS });

  const exams = await Promise.all(
    EXAM_DAYS.map(async (date, index) => {
      const blueprint = await examBlueprintFixture({
        edition: {
          check: null,
          citations: [],
          dates: [
            {
              citation: { passage: "Exam day", sourceId: "notice" },
              date,
              kind: "exam",
              label: "Exam",
              startTime: null,
            },
          ],
          noticeUrl: null,
          questionCount: null,
          sourceHash: null,
          timeZone: "UTC",
          year: 2020,
        },
        examDate: new Date(date),
        name: `Public exam ${index}`,
        structure: {
          formats: [],
          mock: null,
          rules: [],
          subjects: [
            {
              citation: { passage: "Exam subjects", sourceId: "notice" },
              name: course.title,
              questions: 30,
              topics: [`Exam ${index} topic`],
              weight: 1,
            },
          ],
        },
      });

      const graph = {
        skills: [...bands.map((band) => band.skill), ...(incomplete ? [missing] : [])].map(
          (skill) => ({
            area: course.title,
            courseIds: [course.id],
            lessons: skill.id === missing.id ? 20 * (index + 1) : 1,
            name: skill.name,
            round: 0,
            skillId: skill.id,
            topics: [`${skill.name} for exam ${index}`],
            weight: skill.id === missing.id ? index + 1 : 1,
          }),
        ),
      };

      const stored = foundRow(
        await db
          .insert(tables.examSkillGraphs)
          .values({
            examBlueprintId: blueprint.id,
            generatedAt: NOW,
            graph,
            language: blueprint.language,
            model: "fixture",
            primaryCourseId: primary ? course.id : null,
            promptVersion: "fixture",
            runId: "fixture",
            updatedAt: new Date(NOW.getTime() + index * 60_000),
          })
          .returning(),
      );

      return { blueprint, graph, stored };
    }),
  );

  return { bands, course, exams };
}

async function touchFirstGraph(exams: Awaited<ReturnType<typeof sharedCourse>>["exams"]) {
  await db
    .update(tables.examSkillGraphs)
    .set({ updatedAt: new Date(NOW.getTime() + 120_000) })
    .where(eq(tables.examSkillGraphs.id, exams[0]!.stored.id));
}

describe("exams sharing a primary course", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(NOW);
  });

  afterEach(() => vi.useRealTimers());

  it.each([true, false])(
    "keeps several public exam links ambiguous regardless of graph write order (primary: %s)",
    async (primary) => {
      const { course, exams } = await sharedCourse({ attrs: { format: "exam" }, primary });

      await expect(loadCourseExam(course.id)).resolves.toBeNull();

      await touchFirstGraph(exams);

      await expect(loadCourseExam(course.id)).resolves.toBeNull();
    },
  );

  it.each([false])(
    "starts a shared exam course as an undated exam goal of no single exam (rewritten: %s)",
    async (rewrite) => {
      const { course, exams } = await sharedCourse({ attrs: { format: "exam" } });

      if (rewrite) {
        await touchFirstGraph(exams);
      }

      const user = await userFixture();
      mockSession(user.id);

      await expect(startCoursePath({ courseId: course.id, input: {} })).resolves.toMatchObject({
        goal: { examBlueprintId: null, examDate: null, kind: "exam" },
        status: "created",
      });

      const saved = foundRow(await db.query.goals.findFirst({ where: { userId: user.id } }));

      expect(saved).toMatchObject({ examBlueprintId: null, kind: "exam", targetDate: null });
    },
  );

  it.each([true])(
    "shows only the goal's own sitting days (has sitting: %s)",
    async (hasSitting) => {
      const [{ course, exams }, user] = await Promise.all([sharedCourse(), userFixture()]);
      const own = exams[0]!.blueprint;

      if (!hasSitting) {
        await db
          .update(tables.examBlueprints)
          .set({ edition: {}, examDate: null })
          .where(eq(tables.examBlueprints.id, own.id));
      }

      const goal = await goalFixture({
        details: { answered: [] },
        examBlueprintId: own.id,
        kind: "exam",
        primaryCourseId: course.id,
        userId: user.id,
      });

      mockSession(user.id);

      await expect(getPathOnboarding({ goalId: goal.id })).resolves.toMatchObject({
        onboarding: { examDays: hasSitting ? { days: [EXAM_DAYS[0]], estimated: false } : null },
        status: "ready",
      });
    },
  );

  it("prepares a course-start plan with the goal's exam graph", async () => {
    const [{ course, exams }, user] = await Promise.all([sharedCourse(), userFixture()]);

    const goal = await goalFixture({
      details: { courseStart: { chapterId: null } },
      examBlueprintId: exams[0]!.blueprint.id,
      kind: "exam",
      primaryCourseId: course.id,
      userId: user.id,
    });

    await planFixture({ goalId: goal.id, graph: {} });

    await prepareCourseGoalPlan({ goalId: goal.id });
    const plan = foundRow(await db.query.plans.findFirst({ where: { goalId: goal.id } }));

    expect(parsePlanGraph(plan.graph).skills.map((skill) => skill.topics)).toStrictEqual(
      exams[0]!.graph.skills.map((skill) => skill.topics),
    );
  });

  it("reuses the goal's own exam curriculum when its started course is shared", async () => {
    const [{ course, exams }, user] = await Promise.all([sharedCourse(), userFixture()]);

    const goal = await goalFixture({
      details: { courseStart: { chapterId: null } },
      examBlueprintId: exams[0]!.blueprint.id,
      kind: "exam",
      primaryCourseId: course.id,
      userId: user.id,
    });

    const inputs = await loadGoalCurriculumInputs(goal.id);

    if (!inputs?.startedCourse) {
      throw new Error("Expected course-start curriculum inputs");
    }

    const reused = await findReusableCurriculum({
      inputs,
      scope: getStartedCourseScope({ course: inputs.startedCourse, goal: inputs.goal }),
    });

    expect(reused).not.toBeNull();

    expect(reused && toGoalPlanGraph(reused).skills.map((skill) => skill.topics)).toStrictEqual(
      exams[0]!.graph.skills.map((skill) => skill.topics),
    );
  });
});
