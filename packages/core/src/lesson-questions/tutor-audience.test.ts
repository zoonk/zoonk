import { randomUUID } from "node:crypto";
import { db, eq, tables } from "@zoonk/db";
import { type ContentAudience, type GoalAudienceChoice } from "@zoonk/db/enums";
import { courseFixture } from "@zoonk/testing/fixtures/courses";
import { goalFixture, planFixture } from "@zoonk/testing/fixtures/goals";
import { libraryChapterFixture } from "@zoonk/testing/fixtures/library-chapters";
import { playableLessonFixture } from "@zoonk/testing/fixtures/playable-lessons";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { mockSession } from "../_test-utils/mock-session";
import { findMemoryForTask } from "../memory/get-memory-for-task";
import { claimLessonQuestionAnswer, completeLessonQuestionAnswer } from "./answer-lifecycle";
import { createLessonQuestion } from "./create-lesson-question";

vi.mock("../memory/get-memory-for-task", () => ({ findMemoryForTask: vi.fn() }));

const SHARED_ANSWER = "The answer everyone who taps it on this screen reads.";

const wordSuggestion = vi.fn(async () => "I want to go deeper");

async function screenIn(audience: ContentAudience | null) {
  const course = await courseFixture({ audience });
  const chapter = await libraryChapterFixture({ homeCourseId: course.id });

  const { lesson, steps } = await playableLessonFixture({
    lesson: { homeChapterId: chapter.id },
    steps: ["explanation", "check"],
  });

  const [step, nextStep] = steps;

  if (!step || !nextStep) {
    throw new Error("Expected the lesson's two screens");
  }

  await db
    .insert(tables.tutorSharedAnswers)
    .values(
      [step, nextStep].map((screen) => ({
        answer: SHARED_ANSWER,
        model: "openai/gpt-6-luna",
        promptVersion: "earlier-tutor-prompt",
        question: "I want to go deeper",
        runId: `run-${randomUUID()}`,
        stepId: screen.id,
        suggestion: "deeper" as const,
      })),
    );

  return { course, lesson, nextStep, step };
}

type Screen = Awaited<ReturnType<typeof screenIn>>;

async function learnerWithGoal({
  audience = null,
  audienceChoice = null,
  judgedPractitioner = null,
  primaryCourseId = null,
}: {
  audience?: ContentAudience | null;
  audienceChoice?: GoalAudienceChoice | null;
  judgedPractitioner?: boolean | null;
  primaryCourseId?: string | null;
}) {
  const user = await userFixture();

  const goal = await goalFixture({
    audience,
    audienceChoice,
    audienceJudgedPractitioner: judgedPractitioner,
    primaryCourseId,
    title: "Understand recurrent pregnancy loss",
    userId: user.id,
  });

  const plan = await planFixture({ goalId: goal.id, graph: { skills: [] } });

  return { goal, plan, user };
}

async function tapDeeper({
  onNextStep = false,
  screen,
  userId,
}: {
  onNextStep?: boolean;
  screen: Screen;
  userId: string;
}) {
  mockSession(userId);
  const step = onNextStep ? screen.nextStep : screen.step;

  const created = await createLessonQuestion({
    input: {
      context: { kind: "step", stepId: step.id, stepNumber: step.position + 1 },
      question: "ignored",
      requestId: randomUUID(),
      suggestion: "deeper",
    },
    target: { kind: "lesson", lessonId: screen.lesson.id },
    wordSuggestion,
  });

  if (created.status !== "created") {
    throw new Error(`Expected a created question, received ${created.status}`);
  }

  return created.question;
}

async function claimReady(questionId: string) {
  const claimed = await claimLessonQuestionAnswer({ questionId });

  if (claimed.status !== "ready") {
    throw new Error(`Expected a ready claim, received ${claimed.status}`);
  }

  return claimed.claim;
}

async function answer({ questionId, revision }: { questionId: string; revision: number }) {
  return completeLessonQuestionAnswer({
    answer: "A private answer.",
    finishReason: "stop",
    generatedAt: new Date().toISOString(),
    model: "openai/gpt-6-luna",
    promptVersion: "goal-tutor-test",
    provider: "openai",
    questionId,
    revision,
    runId: `run-${randomUUID()}`,
  });
}

describe("who the tutor writes for on a screen", () => {
  beforeEach(() => {
    vi.mocked(findMemoryForTask).mockResolvedValue([]);
    mockSession(null);
  });

  it("shares a practitioner course's answer among its learners, written for practitioners", async () => {
    const screen = await screenIn("practitioner");

    const [doctor, other] = await Promise.all([
      learnerWithGoal({ audience: "practitioner", primaryCourseId: screen.course.id }),
      learnerWithGoal({ judgedPractitioner: true }),
    ]);

    const warm = await tapDeeper({ screen, userId: doctor.user.id });

    expect(warm).toMatchObject({ answer: SHARED_ANSWER, status: "completed" });

    await db
      .delete(tables.tutorSharedAnswers)
      .where(eq(tables.tutorSharedAnswers.stepId, screen.step.id));

    const fresh = await tapDeeper({ screen, userId: other.user.id });

    expect(fresh.status).toBe("pending");

    const claim = await claimReady(fresh.id);

    expect(claim).toMatchObject({ practitioner: true, shareAnswer: true });
  });

  it("keeps a general course general in a practitioner's plan, shared with everyone", async () => {
    const [screen, field] = await Promise.all([screenIn(null), courseFixture()]);

    const doctor = await learnerWithGoal({ audience: "practitioner", primaryCourseId: field.id });

    const warm = await tapDeeper({ screen, userId: doctor.user.id });

    expect(warm).toMatchObject({ answer: SHARED_ANSWER, status: "completed" });
  });

  it.each([
    { case: "the judge's verdict", judgedPractitioner: true },
    { case: "their own choice", choice: "practitioner", judgedPractitioner: false },
  ] as const)(
    "answers an in-field general screen privately at practitioner depth after $case",
    async (setup) => {
      const screen = await screenIn(null);

      const { user } = await learnerWithGoal({
        audienceChoice: "choice" in setup ? setup.choice : null,
        judgedPractitioner: setup.judgedPractitioner,
        primaryCourseId: screen.course.id,
      });

      const asked = await tapDeeper({ screen, userId: user.id });

      expect(asked).toMatchObject({ answer: null, status: "pending" });

      const claim = await claimReady(asked.id);

      expect(claim).toMatchObject({ practitioner: true, shareAnswer: false });

      await answer({ questionId: asked.id, revision: claim.revision });

      const shared = await db.query.tutorSharedAnswers.findMany({
        where: { stepId: screen.step.id },
      });

      expect(shared.map((row) => row.answer)).toStrictEqual([SHARED_ANSWER]);
    },
  );

  it("goes back to the general shared answer once the learner chose general", async () => {
    const screen = await screenIn(null);

    const { user } = await learnerWithGoal({
      audienceChoice: "general",
      judgedPractitioner: true,
      primaryCourseId: screen.course.id,
    });

    const warm = await tapDeeper({ screen, userId: user.id });

    expect(warm).toMatchObject({ answer: SHARED_ANSWER, status: "completed" });
  });
});
