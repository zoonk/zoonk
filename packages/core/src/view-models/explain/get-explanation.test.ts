import { db, eq, foundRow, tables } from "@zoonk/db";
import { courseFixture } from "@zoonk/testing/fixtures/courses";
import { goalFixture, planFixture, planItemFixture } from "@zoonk/testing/fixtures/goals";
import { organizationFixture } from "@zoonk/testing/fixtures/orgs";
import { playableLessonFixture } from "@zoonk/testing/fixtures/playable-lessons";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { mockSession } from "../../_test-utils/mock-session";
import { getEstimatedCostMicros } from "../../entitlements/limits";
import { createPathGoals } from "../../goals/create-goals";
import { recordGoalGeneration } from "../../goals/record-goal-generation";
import { declineExplanation } from "../../library/explanations/explain-goal";
import { getExplanation } from "./get-explanation";

async function explainGoalFixture({
  courseId = null,
  userId,
}: {
  courseId?: string | null;
  userId: string;
}) {
  return goalFixture({
    details: {
      question: "how does a microwave work?",
      relatedQuestions: ["How does Wi-Fi work?", ""],
    },
    kind: "explain",
    primaryCourseId: courseId,
    prompt: "how does a microwave work?",
    title: "How a microwave works",
    userId,
  });
}

describe(getExplanation, () => {
  it("says the explanation is being written until its lesson is ready", async () => {
    const user = await userFixture();
    mockSession(user.id);
    const goal = await explainGoalFixture({ userId: user.id });
    await planFixture({ goalId: goal.id });
    await recordGoalGeneration({ generationId: "run-writing-it", goalId: goal.id });

    const result = await getExplanation({ goalId: goal.id });

    expect(result).toStrictEqual({
      explanation: {
        generationId: "run-writing-it",
        goFurther: { course: null, questions: ["How does Wi-Fi work?"] },
        goalId: goal.id,
        hasStudyGoal: false,
        lesson: null,
        outline: [],
        question: "how does a microwave work?",
        recap: [],
        status: "preparing",
        title: "How a microwave works",
      },
      status: "ready",
    });
  });

  it("says a question too harmful to explain was declined, once its run said so", async () => {
    const user = await userFixture();
    mockSession(user.id);
    const goal = await explainGoalFixture({ userId: user.id });

    await declineExplanation(goal.id);

    await expect(getExplanation({ goalId: goal.id })).resolves.toMatchObject({
      explanation: { lesson: null, status: "declined" },
      status: "ready",
    });
  });

  it("plays the story and its check, and keeps the summary for the recap", async () => {
    const user = await userFixture();
    mockSession(user.id);

    const organization = await organizationFixture();

    const course = await courseFixture({
      description: "The physics behind everyday things",
      organizationId: organization.id,
      title: "Everyday physics",
      visibility: "public",
    });

    const [goal, played] = await Promise.all([
      explainGoalFixture({ courseId: course.id, userId: user.id }),
      playableLessonFixture({ steps: ["explanation", "explanation", "check", "summary"] }),
    ]);

    const plan = await planFixture({ goalId: goal.id });

    await planItemFixture({
      kind: "lesson",
      lessonId: played.lesson.id,
      planId: plan.id,
      titleSnapshot: "x",
    });

    const result = await getExplanation({ goalId: goal.id });
    const explanation = result.status === "ready" ? result.explanation : null;

    expect(explanation?.status).toBe("ready");

    expect(explanation?.lesson?.steps.map((step) => step.kind)).toStrictEqual([
      "explanation",
      "explanation",
      "check",
    ]);

    expect(explanation?.recap).toHaveLength(3);

    expect(explanation?.outline).toStrictEqual([
      "A cloud, not a little ball",
      "A cloud, not a little ball",
    ]);

    expect(explanation?.goFurther.course).toStrictEqual({
      brandSlug: organization.slug,
      courseSlug: course.slug,
      description: "The physics behind everyday things",
      id: course.id,
      title: "Everyday physics",
    });
  });

  it("says whether the learner has a plan to go back to after the explanation", async () => {
    const user = await userFixture();
    mockSession(user.id);
    const goal = await explainGoalFixture({ userId: user.id });

    const only = await getExplanation({ goalId: goal.id });

    expect(only.status === "ready" && only.explanation.hasStudyGoal).toBe(false);

    const study = await goalFixture({ status: "paused", title: "ENEM 2026", userId: user.id });
    const withPlan = await getExplanation({ goalId: goal.id });

    expect(withPlan.status === "ready" && withPlan.explanation.hasStudyGoal).toBe(true);

    await db.update(tables.goals).set({ status: "archived" }).where(eq(tables.goals.id, study.id));
    const archived = await getExplanation({ goalId: goal.id });

    expect(archived.status === "ready" && archived.explanation.hasStudyGoal).toBe(false);
  });

  it("only opens the learner's own quick explanations", async () => {
    const [owner, other] = await Promise.all([userFixture(), userFixture()]);

    const [explain, learn] = await Promise.all([
      explainGoalFixture({ userId: owner.id }),
      goalFixture({ userId: owner.id }),
    ]);

    mockSession(owner.id);

    await expect(getExplanation({ goalId: learn.id })).resolves.toStrictEqual({
      status: "notFound",
    });

    mockSession(other.id);

    await expect(getExplanation({ goalId: explain.id })).resolves.toStrictEqual({
      status: "notFound",
    });

    mockSession(null);

    await expect(getExplanation({ goalId: explain.id })).resolves.toStrictEqual({
      status: "unauthorized",
    });
  });
});

describe("asking a quick question", () => {
  it("uses the explanations allowance and leaves the goal the learner follows active", async () => {
    const user = await userFixture();
    mockSession(user.id);

    const followed = await createPathGoals({
      goals: [{ kind: "learn", language: "en", prompt: "physics", title: "Physics" }],
    });

    const asked = await createPathGoals({
      goals: [
        {
          details: { question: "how does a microwave work?" },
          kind: "explain",
          language: "en",
          prompt: "how does a microwave work?",
          title: "How a microwave works",
        },
      ],
    });

    expect(asked.status).toBe("created");

    const [profile, usage] = await Promise.all([
      db.query.userLearningProfiles.findFirst({ where: { userId: user.id } }).then(foundRow),
      db.query.usageRecords.findMany({
        columns: { costMicros: true, generated: true, kind: true },
        orderBy: { kind: "asc" },
        where: { userId: user.id },
      }),
    ]);

    expect(followed.status === "created" && profile.activeGoalId).toBe(
      followed.status === "created" ? followed.goals[0]?.id : null,
    );

    expect(usage).toStrictEqual([
      {
        costMicros: getEstimatedCostMicros({ generated: true, kind: "explanation" }),
        generated: true,
        kind: "explanation",
      },
      {
        costMicros: getEstimatedCostMicros({ generated: false, kind: "goal" }),
        generated: false,
        kind: "goal",
      },
    ]);

    expect(usage.every((record) => record.costMicros > 0)).toBe(true);
  });
});
