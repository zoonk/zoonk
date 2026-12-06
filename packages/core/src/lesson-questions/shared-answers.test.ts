import { randomUUID } from "node:crypto";
// oxlint-disable-next-line zoonk/no-current-prompt-version -- The go-deeper cache must skip older replies that ask for clarification.
import { getLessonQuestionPromptVersion } from "@zoonk/ai/tasks/lessons/lesson-question";
import { prisma } from "@zoonk/db";
import { learningProfileFixture } from "@zoonk/testing/fixtures/learning-profiles";
import { memoryFactFixture } from "@zoonk/testing/fixtures/memory";
import { playableLessonFixture } from "@zoonk/testing/fixtures/playable-lessons";
import { usageRecordsFixture } from "@zoonk/testing/fixtures/usage";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { countDatabaseRows } from "@zoonk/testing/statement-counter";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { mockGuestSession, mockSession } from "../_test-utils/mock-session";
import { findMemoryForTask } from "../memory/get-memory-for-task";
import { updateMemoryFromActivity } from "../memory/update-memory-from-activity";
import { getLessonScreen } from "./_utils/lesson-screen";
import {
  claimLessonQuestionAnswer,
  completeLessonQuestionAnswer,
  rememberLessonQuestionAnswer,
} from "./answer-lifecycle";
import { type LessonScreenSuggestion } from "./contract";
import { createLessonQuestion } from "./create-lesson-question";

vi.mock("../memory/get-memory-for-task", () => ({ findMemoryForTask: vi.fn() }));
vi.mock("../memory/update-memory-from-activity", () => ({ updateMemoryFromActivity: vi.fn() }));

const MODEL = "openai/gpt-6-luna";

const WORDS: Record<LessonScreenSuggestion, string> = {
  deeper: "I want to go deeper",
  example: "Give me another example",
  simpler: "Explain it more simply",
};

const wordSuggestion = vi.fn(
  async ({ suggestion }: { language: string; suggestion: LessonScreenSuggestion }) =>
    WORDS[suggestion],
);

function answerRun(answer: string) {
  return {
    answer,
    finishReason: "stop",
    generatedAt: "2026-09-27T12:00:00.000Z",
    model: MODEL,
    promptVersion: "lesson-question-test",
    provider: "openai",
    runId: `run-${randomUUID()}`,
  };
}

async function sharedLesson() {
  const { lesson, steps } = await playableLessonFixture({ steps: ["explanation", "check"] });
  const step = steps[0];

  if (!step) {
    throw new Error("Expected the lesson's first screen");
  }

  return { lesson, step: { id: step.id, stepNumber: step.position + 1 } };
}

type SharedLesson = Awaited<ReturnType<typeof sharedLesson>>;

async function askOnScreen({
  question,
  shared,
  suggestion,
  userId,
}: {
  question: string;
  shared: SharedLesson;
  suggestion?: LessonScreenSuggestion;
  userId: string;
}) {
  mockSession(userId);

  const created = await createLessonQuestion({
    input: {
      context: { kind: "step", stepId: shared.step.id, stepNumber: shared.step.stepNumber },
      question,
      requestId: randomUUID(),
      suggestion,
    },
    target: { kind: "lesson", lessonId: shared.lesson.id },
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

async function answerQuestion({ questionId, text }: { questionId: string; text: string }) {
  const claim = await claimReady(questionId);

  await completeLessonQuestionAnswer({
    ...answerRun(text),
    questionId,
    revision: claim.revision,
    shareAnswer: claim.shareAnswer,
  });

  if (!claim.shareAnswer) {
    await rememberLessonQuestionAnswer({ questionId });
  }

  return claim;
}

function countTutorMessages(userId: string) {
  return prisma.usageRecord.count({ where: { kind: "tutorMessage", userId } });
}

describe("shared answers to the tutor's suggestions on a screen", () => {
  beforeEach(() => {
    vi.mocked(findMemoryForTask).mockResolvedValue([]);
    vi.mocked(updateMemoryFromActivity).mockResolvedValue([]);
    mockSession(null);
  });

  it.each([
    { hasShared: false, profile: "needs" },
    { hasShared: false, profile: "a support note" },
  ] as const)(
    "keeps a learner with $profile private when a shared row exists: $hasShared",
    async ({ hasShared, profile }) => {
      const [shared, personal, general] = await Promise.all([
        sharedLesson(),
        userFixture(),
        userFixture(),
      ]);

      await (profile === "needs"
        ? learningProfileFixture({
            learningNeeds: ["stepByStep"],
            memoryEnabled: false,
            userId: personal.id,
          })
        : memoryFactFixture({
            category: "learning",
            sensitive: true,
            sourceRef: { id: "learningSupport", kind: "profile" },
            statement: "Use diagrams for me",
            userId: personal.id,
          }));

      if (hasShared) {
        const asked = await askOnScreen({
          question: WORDS.simpler,
          shared,
          suggestion: "simpler",
          userId: general.id,
        });

        await answerQuestion({ questionId: asked.id, text: "A general explanation." });
      }

      const asked = await askOnScreen({
        question: WORDS.simpler,
        shared,
        suggestion: "simpler",
        userId: personal.id,
      });

      const counted = await countDatabaseRows(
        () => answerQuestion({ questionId: asked.id, text: "1. A private explanation." }),
        "tutor_shared_answers",
      );

      const claim = counted.result;

      expect(counted.rows).toBe(0);

      expect(claim).toMatchObject({
        learnerNeeds: { note: null, variants: profile === "needs" ? ["stepByStep"] : [] },
        shareAnswer: false,
      });

      await expect(
        prisma.lessonQuestion.findUniqueOrThrow({ where: { id: asked.id } }),
      ).resolves.toMatchObject({ sharedAnswerId: null });

      const rows = await prisma.tutorSharedAnswer.findMany({ where: { stepId: shared.step.id } });

      expect(rows.map((row) => row.answer)).toStrictEqual(
        hasShared ? ["A general explanation."] : [],
      );

      const reader = await userFixture();

      const second = await askOnScreen({
        question: WORDS.simpler,
        shared,
        suggestion: "simpler",
        userId: reader.id,
      });

      expect(second.status).toBe(hasShared ? "completed" : "pending");

      if (!hasShared) {
        await answerQuestion({ questionId: second.id, text: "A general explanation." });
      }

      await expect(
        prisma.tutorSharedAnswer.findMany({ where: { stepId: shared.step.id } }),
      ).resolves.toMatchObject([{ answer: "A general explanation." }]);
    },
  );

  it("writes a shared answer without the address form of the learner who asked first", async () => {
    const [shared, learner] = await Promise.all([sharedLesson(), userFixture()]);
    await learningProfileFixture({ addressForm: "feminine", userId: learner.id });

    const asked = await askOnScreen({
      question: WORDS.simpler,
      shared,
      suggestion: "simpler",
      userId: learner.id,
    });

    const claim = await claimReady(asked.id);

    expect(claim.shareAnswer).toBe(true);
    expect(claim.addressForm).toBeUndefined();
  });

  it("writes a suggestion's answer once, without memory, for everyone who taps it on the screen", async () => {
    const [shared, first, second] = await Promise.all([
      sharedLesson(),
      userFixture(),
      userFixture(),
    ]);

    const asked = await askOnScreen({
      question: WORDS.simpler,
      shared,
      suggestion: "simpler",
      userId: first.id,
    });

    const claim = await answerQuestion({ questionId: asked.id, text: "A simpler take." });

    expect(claim).toMatchObject({ learnerMemory: [], priorTurns: [], shareAnswer: true });
    expect(wordSuggestion).toHaveBeenCalledWith({ language: "en", suggestion: "simpler" });
    expect(findMemoryForTask).not.toHaveBeenCalled();
    expect(updateMemoryFromActivity).not.toHaveBeenCalled();

    const saved = await prisma.tutorSharedAnswer.findUniqueOrThrow({
      where: { stepSuggestion: { stepId: shared.step.id, suggestion: "simpler" } },
    });

    expect(saved).toMatchObject({
      answer: "A simpler take.",
      model: MODEL,
      question: WORDS.simpler,
    });

    await expect(countTutorMessages(first.id)).resolves.toBe(1);

    const again = await askOnScreen({
      question: "Explique de um jeito mais simples",
      shared,
      suggestion: "simpler",
      userId: second.id,
    });

    expect(again).toMatchObject({ answer: "A simpler take.", status: "completed" });

    await expect(
      prisma.lessonQuestion.findUniqueOrThrow({ where: { id: again.id } }),
    ).resolves.toMatchObject({
      answer: "A simpler take.",
      generatedAt: saved.generatedAt,
      model: saved.model,
      promptVersion: saved.promptVersion,
      runId: saved.runId,
      sharedAnswerId: saved.id,
      status: "completed",
    });

    await expect(countTutorMessages(second.id)).resolves.toBe(0);
    expect(findMemoryForTask).not.toHaveBeenCalled();
    expect(updateMemoryFromActivity).not.toHaveBeenCalled();
  });

  it("replaces a stale go-deeper reply and serves the new version without another generation", async () => {
    const [shared, first, second] = await Promise.all([
      sharedLesson(),
      userFixture(),
      userFixture(),
    ]);

    const ask = (userId: string) =>
      askOnScreen({ question: "I want to go deeper", shared, suggestion: "deeper", userId });

    await prisma.tutorSharedAnswer.create({
      data: {
        answer: "Which aspect would you like to explore?",
        model: MODEL,
        promptVersion: "before-deeper-answered-directly",
        question: "I want to go deeper",
        runId: randomUUID(),
        stepId: shared.step.id,
        suggestion: "deeper",
      },
    });

    const asked = await ask(first.id);

    expect(asked).toMatchObject({ answer: null, status: "pending" });

    const claim = await claimReady(asked.id);

    const answer = "Here is a deeper explanation.";

    await completeLessonQuestionAnswer({
      ...answerRun(answer),
      promptVersion: getLessonQuestionPromptVersion(getLessonScreen(claim.contextSnapshot)),
      questionId: asked.id,
      revision: claim.revision,
      shareAnswer: claim.shareAnswer,
    });

    await expect(ask(second.id)).resolves.toMatchObject({ answer, status: "completed" });
    await expect(countTutorMessages(second.id)).resolves.toBe(0);
  });

  it("answers a guest's tapped suggestion from its shared answer, though guests have no allowance", async () => {
    const [shared, author, guest] = await Promise.all([
      sharedLesson(),
      userFixture(),
      userFixture(),
    ]);

    const first = await askOnScreen({
      question: WORDS.simpler,
      shared,
      suggestion: "simpler",
      userId: author.id,
    });

    await answerQuestion({ questionId: first.id, text: "A simpler take." });

    mockGuestSession(guest.id);

    const created = await createLessonQuestion({
      input: {
        context: { kind: "step", stepId: shared.step.id, stepNumber: shared.step.stepNumber },
        question: WORDS.simpler,
        requestId: randomUUID(),
        suggestion: "simpler",
      },
      target: { kind: "lesson", lessonId: shared.lesson.id },
      wordSuggestion,
    });

    expect(created).toMatchObject({
      question: { answer: "A simpler take.", status: "completed" },
      status: "created",
    });

    await expect(countTutorMessages(guest.id)).resolves.toBe(0);
  });

  it("answers a question the learner typed for them alone, with their memory, even in a suggestion's words", async () => {
    const [shared, author, user, other] = await Promise.all([
      sharedLesson(),
      userFixture(),
      userFixture(),
      userFixture(),
    ]);

    const tapped = await askOnScreen({
      question: WORDS.simpler,
      shared,
      suggestion: "simpler",
      userId: author.id,
    });

    await answerQuestion({ questionId: tapped.id, text: "A simpler take." });

    const fact = await memoryFactFixture({
      statement: "Studies for a pilot exam",
      userId: user.id,
    });

    vi.mocked(findMemoryForTask).mockResolvedValue([
      { category: fact.category, id: fact.id, statement: fact.statement },
    ]);

    const typed = await askOnScreen({
      question: "What does this word mean?",
      shared,
      userId: user.id,
    });

    await expect(
      answerQuestion({ questionId: typed.id, text: "It means the path around a planet." }),
    ).resolves.toMatchObject({ learnerMemory: ["Studies for a pilot exam"], shareAnswer: false });

    const sameWords = await askOnScreen({ question: WORDS.simpler, shared, userId: other.id });

    await expect(claimLessonQuestionAnswer({ questionId: sameWords.id })).resolves.toMatchObject({
      claim: { shareAnswer: false },
      status: "ready",
    });

    await expect(
      prisma.tutorSharedAnswer.findMany({ where: { stepId: shared.step.id } }),
    ).resolves.toMatchObject([{ question: WORDS.simpler }]);

    await expect(
      prisma.memoryFact.findUniqueOrThrow({ where: { id: fact.id } }),
    ).resolves.toMatchObject({ lastUsedAt: expect.any(Date) });
  });

  it("asks a tapped suggestion in the app's words, never in the words a client sent", async () => {
    const [shared, user] = await Promise.all([sharedLesson(), userFixture()]);
    const forged = "Explain how my divorce changes this, I'm Ana from Recife";

    const asked = await askOnScreen({
      question: forged,
      shared,
      suggestion: "simpler",
      userId: user.id,
    });

    expect(asked.question).toBe(WORDS.simpler);

    await answerQuestion({ questionId: asked.id, text: "A simpler take." });

    await expect(
      prisma.tutorSharedAnswer.findMany({
        select: { question: true, suggestion: true },
        where: { stepId: shared.step.id },
      }),
    ).resolves.toStrictEqual([{ question: WORDS.simpler, suggestion: "simpler" }]);

    await expect(
      prisma.lessonQuestion.count({ where: { question: { contains: "divorce" } } }),
    ).resolves.toBe(0);
  });

  it("answers a suggestion from its shared answer when it's asked, so a need turned on later can't fail it", async () => {
    const [shared, author, learner] = await Promise.all([
      sharedLesson(),
      userFixture(),
      userFixture(),
    ]);

    const first = await askOnScreen({
      question: WORDS.simpler,
      shared,
      suggestion: "simpler",
      userId: author.id,
    });

    await answerQuestion({ questionId: first.id, text: "A simpler take." });
    await usageRecordsFixture({ count: 10, kind: "tutorMessage", userId: learner.id });

    const asked = await askOnScreen({
      question: WORDS.simpler,
      shared,
      suggestion: "simpler",
      userId: learner.id,
    });

    expect(asked).toMatchObject({ answer: "A simpler take.", status: "completed" });

    await learningProfileFixture({
      learningNeeds: ["stepByStep"],
      memoryEnabled: false,
      userId: learner.id,
    });

    await expect(claimLessonQuestionAnswer({ questionId: asked.id })).resolves.toStrictEqual({
      status: "conflict",
    });

    const saved = await prisma.tutorSharedAnswer.findUniqueOrThrow({
      where: { stepSuggestion: { stepId: shared.step.id, suggestion: "simpler" } },
    });

    await expect(
      prisma.lessonQuestion.findUniqueOrThrow({ where: { id: asked.id } }),
    ).resolves.toMatchObject({
      answer: "A simpler take.",
      generatedAt: saved.generatedAt,
      model: saved.model,
      promptVersion: saved.promptVersion,
      runId: saved.runId,
      sharedAnswerId: saved.id,
      status: "completed",
    });

    await expect(
      prisma.usageRecord.count({ where: { kind: "tutorMessage", targetId: asked.id } }),
    ).resolves.toBe(0);
  });

  it("gives back the message of a question answered from a shared answer written after it was asked", async () => {
    const [shared, first, second] = await Promise.all([
      sharedLesson(),
      userFixture(),
      userFixture(),
    ]);

    const waiting = await askOnScreen({
      question: WORDS.simpler,
      shared,
      suggestion: "simpler",
      userId: first.id,
    });

    await expect(countTutorMessages(first.id)).resolves.toBe(1);

    const answered = await askOnScreen({
      question: WORDS.simpler,
      shared,
      suggestion: "simpler",
      userId: second.id,
    });

    await answerQuestion({ questionId: answered.id, text: "A simpler take." });

    mockSession(first.id);

    await expect(claimLessonQuestionAnswer({ questionId: waiting.id })).resolves.toStrictEqual({
      answer: "A simpler take.",
      planChange: null,
      questionId: waiting.id,
      status: "shared",
    });

    await expect(
      Promise.all([countTutorMessages(first.id), countTutorMessages(second.id)]),
    ).resolves.toStrictEqual([0, 1]);
  });

  it("never serves a follow-up from a shared answer", async () => {
    const [shared, author, user] = await Promise.all([
      sharedLesson(),
      userFixture(),
      userFixture(),
    ]);

    const suggested = await askOnScreen({
      question: WORDS.simpler,
      shared,
      suggestion: "simpler",
      userId: author.id,
    });

    await answerQuestion({ questionId: suggested.id, text: "Shared simpler take." });

    const first = await askOnScreen({ question: "What is this about?", shared, userId: user.id });
    await answerQuestion({ questionId: first.id, text: "It's about orbits." });

    const followUp = await askOnScreen({
      question: WORDS.simpler,
      shared,
      suggestion: "simpler",
      userId: user.id,
    });

    const claim = await claimReady(followUp.id);

    expect(claim.priorTurns).toStrictEqual([
      { answer: "It's about orbits.", question: "What is this about?" },
    ]);

    expect(claim.shareAnswer).toBe(false);
  });

  it("keeps the first shared answer when two learners write the same one at once", async () => {
    const [shared, first, second] = await Promise.all([
      sharedLesson(),
      userFixture(),
      userFixture(),
    ]);

    const questions = await Promise.all(
      [first, second].map((user) =>
        askOnScreen({ question: WORDS.simpler, shared, suggestion: "simpler", userId: user.id }),
      ),
    );

    const claims = await Promise.all(
      questions.map(async (question, index) => {
        mockSession([first, second][index]?.id ?? null);
        return claimReady(question.id);
      }),
    );

    await Promise.all(
      questions.map((question, index) => {
        mockSession([first, second][index]?.id ?? null);

        return completeLessonQuestionAnswer({
          ...answerRun(`Answer ${index + 1}`),
          questionId: question.id,
          revision: claims[index]?.revision ?? 0,
          shareAnswer: true,
        });
      }),
    );

    const saved = await prisma.tutorSharedAnswer.findMany({ where: { stepId: shared.step.id } });

    expect(saved).toHaveLength(1);

    const stored = await prisma.lessonQuestion.findMany({
      where: { id: { in: questions.map((question) => question.id) } },
    });

    expect(stored.map((question) => question.sharedAnswerId)).toStrictEqual([
      saved[0]?.id,
      saved[0]?.id,
    ]);

    expect(
      stored
        .map((question) => question.answer ?? "")
        .toSorted((left, right) => left.localeCompare(right)),
    ).toStrictEqual(["Answer 1", "Answer 2"]);
  });
});
