import { randomUUID } from "node:crypto";
// oxlint-disable-next-line zoonk/no-current-prompt-version -- The go-deeper cache must skip older replies that ask for clarification.
import { getLessonQuestionPromptVersion } from "@zoonk/ai/tasks/lessons/lesson-question";
import { prisma } from "@zoonk/db";
import { type ContentAudience, type GoalAudienceChoice } from "@zoonk/db/enums";
import { courseFixture } from "@zoonk/testing/fixtures/courses";
import { goalFixture, planFixture } from "@zoonk/testing/fixtures/goals";
import { libraryChapterFixture } from "@zoonk/testing/fixtures/library-chapters";
import { playableLessonFixture } from "@zoonk/testing/fixtures/playable-lessons";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { mockSession } from "../_test-utils/mock-session";
import { findMemoryForTask } from "../memory/get-memory-for-task";
import { buildLibraryQuestionContextSnapshot } from "./_utils/library-context-snapshot";
import { getLessonQuestionAccess } from "./_utils/question-access";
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

  const reader = await userFixture();
  const access = await getLessonQuestionAccess({ lessonId: lesson.id, userId: reader.id });

  if (access.status !== "ready") {
    throw new Error("Expected a readable lesson");
  }

  const data = await Promise.all(
    [step, nextStep].map(async (screen) => {
      const snapshot = await buildLibraryQuestionContextSnapshot({
        context: { kind: "step", stepId: screen.id, stepNumber: screen.position + 1 },
        lesson: access.lesson,
        userId: reader.id,
      });

      if (snapshot.status !== "ready") {
        throw new Error("Expected a ready snapshot");
      }

      return {
        answer: SHARED_ANSWER,
        model: "openai/gpt-6-luna",
        promptVersion: getLessonQuestionPromptVersion(snapshot.contextSnapshot),
        question: "I want to go deeper",
        runId: `run-${randomUUID()}`,
        stepId: screen.id,
        suggestion: "deeper" as const,
      };
    }),
  );

  await prisma.tutorSharedAnswer.createMany({ data });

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

  const plan = await planFixture({ goalId: goal.id, graph: { phases: [], skills: [] } });

  return { goal, plan, user };
}

function proposeAudience({
  audience,
  planId,
  status,
}: {
  audience: "general" | "practitioner";
  planId: string;
  status: "declined" | "proposed";
}) {
  return prisma.planChange.create({
    data: {
      kind: "edited",
      payload: { operations: [{ audience, kind: "setAudience" }], source: "audience" },
      planId,
      reason: "Lessons written for practitioners",
      status,
    },
  });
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

    await prisma.tutorSharedAnswer.deleteMany({ where: { stepId: screen.step.id } });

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
    { case: "the judge's verdict", judgedPractitioner: true, proposal: false },
    { case: "an open switch", judgedPractitioner: null, proposal: true },
    { case: "a newer choice after declining", choice: "practitioner", judgedPractitioner: false },
  ] as const)(
    "answers an in-field general screen privately at practitioner depth after $case",
    async (setup) => {
      const screen = await screenIn(null);

      const { plan, user } = await learnerWithGoal({
        audienceChoice: "choice" in setup ? setup.choice : null,
        judgedPractitioner: setup.judgedPractitioner,
        primaryCourseId: screen.course.id,
      });

      if ("proposal" in setup && setup.proposal) {
        await proposeAudience({ audience: "practitioner", planId: plan.id, status: "proposed" });
      }

      if ("choice" in setup) {
        await proposeAudience({ audience: "practitioner", planId: plan.id, status: "declined" });
      }

      const asked = await tapDeeper({ screen, userId: user.id });

      expect(asked).toMatchObject({ answer: null, status: "pending" });

      const claim = await claimReady(asked.id);

      expect(claim).toMatchObject({ practitioner: true, shareAnswer: false });

      await answer({ questionId: asked.id, revision: claim.revision });

      const shared = await prisma.tutorSharedAnswer.findMany({ where: { stepId: screen.step.id } });

      expect(shared.map((row) => row.answer)).toStrictEqual([SHARED_ANSWER]);
    },
  );

  it.each([
    { case: "declined the switch", choice: null, declined: true },
    { case: "chose general", choice: "general", declined: false },
  ] as const)(
    "goes back to the general shared answer once the learner $case",
    async ({ choice, declined }) => {
      const screen = await screenIn(null);

      const { plan, user } = await learnerWithGoal({
        audienceChoice: choice,
        judgedPractitioner: true,
        primaryCourseId: screen.course.id,
      });

      if (declined) {
        await proposeAudience({ audience: "practitioner", planId: plan.id, status: "declined" });
      }

      const warm = await tapDeeper({ screen, userId: user.id });

      expect(warm).toMatchObject({ answer: SHARED_ANSWER, status: "completed" });
    },
  );
});

describe("an open audience switch under the tutor's answer", () => {
  beforeEach(() => {
    vi.mocked(findMemoryForTask).mockResolvedValue([]);
    mockSession(null);
  });

  it("rides on the shared answer of the warm cache, once per thread", async () => {
    const [screen, field] = await Promise.all([screenIn(null), courseFixture()]);
    const { plan, user } = await learnerWithGoal({ primaryCourseId: field.id });

    const change = await proposeAudience({
      audience: "practitioner",
      planId: plan.id,
      status: "proposed",
    });

    const first = await tapDeeper({ screen, userId: user.id });
    const again = await tapDeeper({ onNextStep: true, screen, userId: user.id });

    expect(first).toMatchObject({ answer: SHARED_ANSWER, planChange: { id: change.id } });
    expect(again).toMatchObject({ answer: SHARED_ANSWER, planChange: null });
  });

  it("comes back with a generated answer, for the stream to show", async () => {
    const screen = await screenIn(null);

    const { plan, user } = await learnerWithGoal({ primaryCourseId: screen.course.id });

    const change = await proposeAudience({
      audience: "practitioner",
      planId: plan.id,
      status: "proposed",
    });

    const asked = await tapDeeper({ screen, userId: user.id });
    const claim = await claimReady(asked.id);
    const saved = await answer({ questionId: asked.id, revision: claim.revision });

    expect(saved).toMatchObject({ planChange: { id: change.id }, status: "updated" });

    const stored = await prisma.lessonQuestion.findUniqueOrThrow({ where: { id: asked.id } });

    expect(stored.planChangeId).toBe(change.id);
  });

  it("leaves the answer alone when the learner has no open switch", async () => {
    const screen = await screenIn(null);
    const { plan, user } = await learnerWithGoal({ primaryCourseId: screen.course.id });
    await proposeAudience({ audience: "practitioner", planId: plan.id, status: "declined" });

    const warm = await tapDeeper({ screen, userId: user.id });

    expect(warm).toMatchObject({ answer: SHARED_ANSWER, planChange: null });
  });
});
