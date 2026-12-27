import { db, foundRow } from "@zoonk/db";
import { courseFixture } from "@zoonk/testing/fixtures/courses";
import { examSkillGraphFixture } from "@zoonk/testing/fixtures/skills";
import { examBlueprintFixture } from "@zoonk/testing/fixtures/sources";
import { describe, expect, it } from "vitest";
import { signInLearner } from "../_test-utils/sign-in-learner";
import { loadGoalCurriculumInputs } from "../library/curriculum/goal-curriculum-inputs";
import { findReusableCurriculum } from "../library/curriculum/reusable-curriculum";
import { planLibraryFixture } from "../plans/_test-utils/plan-library";
import { createPathGoals } from "./create-goals";
import { findCoursePathStart, startCoursePath } from "./start-course-goal";

/** An exam's page as staff make it: no chapters, beside a graph that names its subject courses. */
async function examPage() {
  const [blueprint, subject, library] = await Promise.all([
    examBlueprintFixture({ language: "en", name: "Tax auditor exam" }),
    courseFixture({ isPublished: true, title: "Tax law", visibility: "public" }),
    planLibraryFixture({ skills: [{ area: "Tax law", lessons: 3 }] }),
  ]);

  const graph = {
    skills: library.graph.skills.map((skill) => ({ ...skill, courseIds: [subject.id] })),
  };

  const [page] = await Promise.all([
    courseFixture({
      examBlueprintId: blueprint.id,
      format: "exam",
      isPublished: true,
      title: "Tax Auditor",
      visibility: "public",
    }),
    examSkillGraphFixture({ blueprint, graph }),
  ]);

  return { blueprint, page, subject };
}

async function readPlanCourses(goalId: string) {
  const inputs = await loadGoalCurriculumInputs(goalId);

  const reused =
    inputs &&
    (await findReusableCurriculum({
      inputs,
      scope: {
        generalGoal: "Tax auditor exam",
        language: "en",
        ownerId: null,
        targetLanguage: null,
        teamId: null,
      },
    }));

  return reused && Object.values(reused.courseIdsByKey);
}

async function typeExam(examBlueprintId: string) {
  const result = await createPathGoals({
    goals: [
      {
        examBlueprintId,
        kind: "exam",
        language: "en",
        prompt: "tax auditor exam",
        title: "Tax auditor exam",
      },
    ],
  });

  return result.status === "created" ? (result.goals[0]?.id ?? "") : "";
}

describe("starting an exam from its page", () => {
  it("makes the goal typing the exam makes, taught in the same subject courses", async () => {
    const { blueprint, page, subject } = await examPage();

    await signInLearner();
    const typed = await typeExam(blueprint.id);

    await signInLearner();
    const started = await startCoursePath({ courseId: page.id, input: {} });

    expect(started).toMatchObject({
      goal: { examBlueprintId: blueprint.id, kind: "exam", primaryCourseId: null },
      status: "created",
    });

    const goalId = started.status === "created" ? started.goal.id : "";

    await expect(readPlanCourses(goalId)).resolves.toStrictEqual([subject.id]);
    await expect(readPlanCourses(typed)).resolves.toStrictEqual([subject.id]);
  });

  it("opens the exam's goal a learner already has, started here or typed, in any language", async () => {
    const { blueprint, page } = await examPage();

    await signInLearner();

    const [first, second] = await Promise.all([
      startCoursePath({ courseId: page.id, input: {} }),
      startCoursePath({ courseId: page.id, input: { language: "pt" } }),
    ]);

    expect([first.status, second.status].toSorted()).toStrictEqual(["created", "existing"]);

    const learner = await signInLearner();
    const { identityKey } = blueprint;
    const inPortuguese = await examBlueprintFixture({ identityKey, language: "pt" });
    const typed = await typeExam(inPortuguese.id);

    await expect(findCoursePathStart(page.id)).resolves.toMatchObject({ goalId: typed });

    await expect(startCoursePath({ courseId: page.id, input: {} })).resolves.toMatchObject({
      goal: { id: typed },
      status: "existing",
    });

    const goals = await db.query.goals.findMany({ where: { userId: learner.id } });

    expect(goals.map((goal) => goal.id)).toStrictEqual([foundRow(goals[0]).id]);
  });
});
