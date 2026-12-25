import { randomUUID } from "node:crypto";
import { db, eq, foundRow, tables } from "@zoonk/db";
import { courseFixture } from "@zoonk/testing/fixtures/courses";
import { goalFixture, planFixture } from "@zoonk/testing/fixtures/goals";
import { aiOrganizationFixture } from "@zoonk/testing/fixtures/orgs";
import { skillFixture } from "@zoonk/testing/fixtures/skills";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { generatedProvenance } from "../../_test-utils/generated-provenance";
import { mockSession } from "../../_test-utils/mock-session";
import { getExplanation } from "../../view-models/explain/get-explanation";
import { marketExplanation } from "./_test-utils/market-explanation";
import { loadExplainGoal } from "./explain-goal";
import { toExplanationSteps } from "./explanation-steps";
import {
  findExplanationGoFurther,
  findExplanationLesson,
  linkExplanationToGoal,
  linkGoFurtherCourse,
  saveExplanationLesson,
} from "./save-explanation";

const provenance = generatedProvenance({ generatedAt: new Date() });

async function explainGoal() {
  const user = await userFixture();

  const goal = await goalFixture({
    details: { question: "what does it mean when the market is up 2%?" },
    kind: "explain",
    userId: user.id,
  });

  await db
    .insert(tables.plans)
    .values({ goalId: goal.id, settings: { startDate: new Date().toISOString().slice(0, 10) } });

  return { goal, user };
}

async function saveMarketExplanation({
  ownerId,
  skillId,
  workflowRunId = randomUUID(),
}: {
  ownerId: string | null;
  skillId: string;
  workflowRunId?: string;
}) {
  const explanation = marketExplanation();

  return saveExplanationLesson({
    explanation,
    provenance,
    scope: { language: "en", ownerId },
    skillId,
    steps: toExplanationSteps(explanation).steps,
    workflowRunId,
  });
}

describe(saveExplanationLesson, () => {
  it("stores the explanation once as an overview lesson for the question skill, then reuses it", async () => {
    const skill = await skillFixture();

    const saved = await saveMarketExplanation({ ownerId: null, skillId: skill.id });
    const again = await saveMarketExplanation({ ownerId: null, skillId: skill.id });

    expect(saved.status).toBe("saved");
    expect(again).toStrictEqual({ lessonId: saved.lessonId, status: "reused" });

    const lesson = foundRow(
      await db.query.lessons.findFirst({
        where: { id: saved.lessonId },
        with: { steps: { orderBy: { position: "asc" } } },
      }),
    );

    expect(lesson).toMatchObject({
      contentStatus: "completed",
      description: "What a market index measures and what a 2% rise compares with.",
      level: "overview",
      title: "What “the market is up 2%” means",
      visibility: "public",
    });

    expect(lesson.steps.map((step) => step.kind)).toStrictEqual([
      "explanation",
      "explanation",
      "explanation",
      "explanation",
      "check",
      "summary",
    ]);

    expect(lesson.steps.every((step) => step.skillId === skill.id)).toBe(true);

    await expect(findExplanationLesson({ ownerId: null, skillId: skill.id })).resolves.toBe(
      saved.lessonId,
    );
  });

  it("keeps a personal question's explanation private to its learner", async () => {
    const [user, other] = await Promise.all([userFixture(), userFixture()]);
    const skill = await skillFixture({ ownerId: user.id, visibility: "private" });

    const saved = await saveMarketExplanation({ ownerId: user.id, skillId: skill.id });

    await expect(
      db.query.lessons.findFirst({ where: { id: saved.lessonId } }).then(foundRow),
    ).resolves.toMatchObject({ ownerId: user.id, visibility: "private" });

    await expect(
      findExplanationLesson({ ownerId: other.id, skillId: skill.id }),
    ).resolves.toBeNull();
  });
});

describe(linkExplanationToGoal, () => {
  it("gives the explain screen its lesson, recap, Overview course and related questions", async () => {
    const [{ goal, user }, skill, organization] = await Promise.all([
      explainGoal(),
      skillFixture(),
      aiOrganizationFixture(),
    ]);

    const [course, saved] = await Promise.all([
      courseFixture({
        organizationId: organization.id,
        title: "How the stock market works",
        visibility: "public",
      }),
      saveMarketExplanation({ ownerId: null, skillId: skill.id }),
    ]);

    await expect(loadExplainGoal(goal.id)).resolves.toMatchObject({
      answered: false,
      question: "what does it mean when the market is up 2%?",
    });

    const otherGoal = await goalFixture({ userId: user.id });
    const otherPlan = await planFixture({ goalId: otherGoal.id });

    await linkExplanationToGoal({
      courseId: course.id,
      goalId: goal.id,
      relatedQuestions: marketExplanation().goFurther.relatedQuestions,
      skill: { id: skill.id, name: skill.name },
    });

    await expect(
      db.query.plans.findFirst({ where: { id: otherPlan.id } }).then(foundRow),
    ).resolves.toMatchObject({ inputVersion: otherPlan.inputVersion + 1 });

    await linkExplanationToGoal({
      courseId: course.id,
      goalId: goal.id,
      relatedQuestions: ["A new follow-up"],
      skill: { id: skill.id, name: skill.name },
    });

    await linkExplanationToGoal({
      courseId: course.id,
      goalId: goal.id,
      relatedQuestions: marketExplanation().goFurther.relatedQuestions,
      skill: { id: skill.id, name: skill.name },
    });

    await expect(loadExplainGoal(goal.id)).resolves.toMatchObject({ answered: true });

    mockSession(user.id);

    const result = await getExplanation({ goalId: goal.id });

    expect(result).toMatchObject({
      explanation: {
        goFurther: {
          course: { courseSlug: course.slug, title: "How the stock market works" },
          questions: ["What is an index fund?", "Why do stocks fall?"],
        },
        lesson: { id: saved.lessonId },
        recap: [
          "The market is an index.",
          "Big companies weigh more.",
          "Up 2% compares with yesterday's close.",
        ],
        status: "ready",
      },
      status: "ready",
    });
  });
});

describe(linkGoFurtherCourse, () => {
  it("links the course to go further after the explanation, never replacing one already linked", async () => {
    const [{ goal, user }, skill, organization] = await Promise.all([
      explainGoal(),
      skillFixture(),
      aiOrganizationFixture(),
    ]);

    const [first, second, saved] = await Promise.all([
      courseFixture({ organizationId: organization.id, title: "Investing", visibility: "public" }),
      courseFixture({ organizationId: organization.id, title: "Economics", visibility: "public" }),
      saveMarketExplanation({ ownerId: null, skillId: skill.id }),
    ]);

    await linkExplanationToGoal({
      courseId: null,
      goalId: goal.id,
      relatedQuestions: marketExplanation().goFurther.relatedQuestions,
      skill: { id: skill.id, name: skill.name },
    });

    mockSession(user.id);

    await expect(getExplanation({ goalId: goal.id })).resolves.toMatchObject({
      explanation: { goFurther: { course: null }, lesson: { id: saved.lessonId }, status: "ready" },
    });

    const readPlan = () => db.query.plans.findFirst({ where: { goalId: goal.id } }).then(foundRow);
    const planBefore = await readPlan();

    await linkGoFurtherCourse({ courseId: first.id, goalId: goal.id, lessonId: saved.lessonId });

    await expect(readPlan()).resolves.toMatchObject({ inputVersion: planBefore.inputVersion + 1 });

    await linkGoFurtherCourse({ courseId: second.id, goalId: goal.id, lessonId: saved.lessonId });

    await expect(getExplanation({ goalId: goal.id })).resolves.toMatchObject({
      explanation: { goFurther: { course: { title: "Investing" } } },
    });

    await expect(findExplanationGoFurther(saved.lessonId)).resolves.toMatchObject({
      courseId: first.id,
    });
  });
});

describe(findExplanationGoFurther, () => {
  it("gives the next learner the way to go further after the first asker is deleted", async () => {
    const [{ goal, user }, skill, organization] = await Promise.all([
      explainGoal(),
      skillFixture(),
      aiOrganizationFixture(),
    ]);

    const [course, saved] = await Promise.all([
      courseFixture({ organizationId: organization.id, title: "Markets", visibility: "public" }),
      saveMarketExplanation({ ownerId: null, skillId: skill.id }),
    ]);

    await linkExplanationToGoal({
      courseId: null,
      goalId: goal.id,
      relatedQuestions: marketExplanation().goFurther.relatedQuestions,
      skill: { id: skill.id, name: skill.name },
    });

    await linkGoFurtherCourse({ courseId: course.id, goalId: goal.id, lessonId: saved.lessonId });
    await db.delete(tables.users).where(eq(tables.users.id, user.id));

    await expect(findExplanationGoFurther(saved.lessonId)).resolves.toStrictEqual({
      courseId: course.id,
      relatedQuestions: ["What is an index fund?", "Why do stocks fall?"],
    });
  });

  it("passes on only a shared course", async () => {
    const [user, skill] = await Promise.all([userFixture(), skillFixture()]);

    const [course, saved] = await Promise.all([
      courseFixture({ userId: user.id, visibility: "private" }),
      saveMarketExplanation({ ownerId: null, skillId: skill.id }),
    ]);

    await db
      .update(tables.lessons)
      .set({ goFurtherCourseId: course.id })
      .where(eq(tables.lessons.id, saved.lessonId));

    await expect(findExplanationGoFurther(saved.lessonId)).resolves.toMatchObject({
      courseId: null,
    });
  });
});
