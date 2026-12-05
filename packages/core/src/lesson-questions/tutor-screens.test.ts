import { randomUUID } from "node:crypto";
import { prisma } from "@zoonk/db";
import { learningEventFixture } from "@zoonk/testing/fixtures/learning-events";
import {
  catalogCourseFixture,
  privateCourseFixture,
} from "@zoonk/testing/fixtures/library-courses";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { runDeferredWork } from "../_test-utils/deferred-work";
import { mockSession } from "../_test-utils/mock-session";
import { trackServerEvent } from "../analytics/server";
import { scheduledMockSetup } from "../exams/mocks/_test-utils/scheduled-mock";
import { startMock } from "../exams/mocks/start-mock";
import { submitMockSection } from "../exams/mocks/submit-mock-section";
import { getTodayStudySession } from "../sessions/_test-utils/open-today";
import { SESSION_NOW, sessionGoalFixture } from "../sessions/_test-utils/session-goal";
import { buddyTarget } from "./_test-utils/buddy-target";
import { parseLessonQuestionContextSnapshot } from "./_utils/context-snapshot-schema";
import { type LessonQuestionContextInput, type TutorTarget } from "./contract";
import { createLessonQuestion } from "./create-lesson-question";
import { getLessonQuestion } from "./get-lesson-question";
import { getLessonQuestionThread } from "./get-lesson-question-thread";

async function ask({
  context,
  question = "What will I be able to do after this?",
  target,
}: {
  context: LessonQuestionContextInput;
  question?: string;
  target: TutorTarget;
}) {
  return createLessonQuestion({ input: { context, question, requestId: randomUUID() }, target });
}

async function askCreated(input: Parameters<typeof ask>[0]) {
  const result = await ask(input);

  if (result.status !== "created") {
    throw new Error(`Expected a created question, received ${result.status}`);
  }

  return result.question;
}

async function storedSnapshot(questionId: string) {
  const stored = await prisma.lessonQuestion.findUniqueOrThrow({ where: { id: questionId } });
  return parseLessonQuestionContextSnapshot(stored.contextSnapshot);
}

describe("the tutor beyond lessons", () => {
  beforeEach(() => {
    mockSession(null);
  });

  it("asks about a chapter with its lessons and the ones the learner finished", async () => {
    const [user, { chapters, lessons }] = await Promise.all([
      userFixture(),
      catalogCourseFixture({ lessonCounts: [2] }),
    ]);

    const [chapter] = chapters;
    const [finished, next] = lessons[0] ?? [];

    if (!chapter || !finished || !next) {
      throw new Error("Expected a chapter with two lessons");
    }

    await learningEventFixture({ contentIds: { lessonId: finished.id }, userId: user.id });
    mockSession(user.id);
    const flush = runDeferredWork();

    const target = { chapterId: chapter.id, kind: "chapter" } as const;
    const question = await askCreated({ context: { kind: "chapter" }, target });
    await flush();

    expect(question).toMatchObject({ context: { kind: "chapter" }, status: "pending" });

    await expect(storedSnapshot(question.id)).resolves.toMatchObject({
      chapter: { objectives: chapter.objectives, title: chapter.title },
      lessons: [
        { finished: true, title: finished.title },
        { finished: false, title: next.title },
      ],
      scope: { kind: "chapter" },
    });

    expect(trackServerEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        name: "Tutor Asked",
        properties: { chapter_id: chapter.id, scope: "chapter" },
      }),
    );

    await expect(
      prisma.lessonQuestionThread.findMany({ where: { userId: user.id } }),
    ).resolves.toMatchObject([{ chapterId: chapter.id, kind: "chapter", libraryLessonId: null }]);

    await expect(getLessonQuestionThread({ target })).resolves.toMatchObject({
      status: "ready",
      thread: { lessonId: null, questions: [{ id: question.id }] },
    });

    await expect(getLessonQuestion({ questionId: question.id })).resolves.toMatchObject({
      question: { id: question.id },
      status: "ready",
    });
  });

  it("asks about the learner's own private chapters and keeps other learners' hidden", async () => {
    const [user, other] = await Promise.all([userFixture(), userFixture()]);

    const [own, theirs] = await Promise.all([
      privateCourseFixture({ ownerId: user.id }),
      privateCourseFixture({ ownerId: other.id }),
    ]);

    mockSession(user.id);
    const context = { kind: "chapter" } as const;

    const [ownResult, theirsResult] = await Promise.all([
      ask({ context, target: { chapterId: own.chapters[0]?.id ?? "", kind: "chapter" } }),
      ask({ context, target: { chapterId: theirs.chapters[0]?.id ?? "", kind: "chapter" } }),
    ]);

    expect(ownResult.status).toBe("created");
    expect(theirsResult).toStrictEqual({ status: "notFound" });
  });

  it("refuses a context that isn't about the thread's subject", async () => {
    const [user, { chapters }] = await Promise.all([userFixture(), catalogCourseFixture()]);
    const target = { chapterId: chapters[0]?.id ?? "", kind: "chapter" } as const;
    mockSession(user.id);

    const results = await Promise.all([
      ask({ context: { kind: "lesson" }, target }),
      ask({ context: { kind: "plan" }, target }),
    ]);

    expect(results).toStrictEqual([{ status: "invalidContext" }, { status: "invalidContext" }]);

    await expect(
      prisma.lessonQuestion.count({ where: { thread: { userId: user.id } } }),
    ).resolves.toBe(0);
  });

  describe("with the learner's plan and mock", () => {
    beforeEach(() => {
      vi.useFakeTimers({ toFake: ["Date"] });
      vi.setSystemTime(SESSION_NOW);
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    it("explains today's plan and its course from why each item is there, only to its owner", async () => {
      const [user, other, { course }] = await Promise.all([
        userFixture(),
        userFixture(),
        catalogCourseFixture({ lessonCounts: [2, 1] }),
      ]);

      const { goal } = await sessionGoalFixture({
        goal: { primaryCourseId: course.id },
        userId: user.id,
      });

      mockSession(user.id);

      await getTodayStudySession({ goalId: goal.id });

      const target = buddyTarget(goal.id);

      const question = await askCreated({
        context: { kind: "plan" },
        question: "Why am I studying this today?",
        target,
      });

      const snapshot = await storedSnapshot(question.id);

      expect(snapshot).toMatchObject({
        course: {
          levels: [{ chapters: ["Chapter 1", "Chapter 2"], level: "beginner" }],
          title: course.title,
        },
        goal: { title: goal.title },
        scope: { kind: "plan" },
        today: { date: "2026-09-30", source: "session" },
      });

      const reasons = "today" in snapshot ? snapshot.today?.items.map((item) => item.reason) : [];

      expect(reasons).toContain("newSkill");

      mockSession(other.id);

      await expect(ask({ context: { kind: "plan" }, target })).resolves.toStrictEqual({
        status: "notFound",
      });
    });

    it("answers about a mock only once it's finished, from its result and the goal's plan", async () => {
      const { blockId } = await scheduledMockSetup();
      const target = { blockId, kind: "mock" } as const;

      await expect(startMock({ blockId, input: {} })).resolves.toStrictEqual({ status: "ready" });

      await expect(ask({ context: { kind: "mock" }, target })).resolves.toStrictEqual({
        status: "notFound",
      });

      await expect(submitMockSection({ blockId, input: {}, section: 0 })).resolves.toStrictEqual({
        status: "finished",
      });

      const question = await askCreated({
        context: { kind: "mock" },
        question: "What should I practice first?",
        target,
      });

      const snapshot = await storedSnapshot(question.id);

      expect(snapshot).toMatchObject({
        goal: { kind: "exam" },
        scope: { kind: "plan" },
        screen: {
          exam: { number: 1 },
          result: { blank: expect.any(Number), estimate: null },
          scope: { kind: "mock" },
        },
      });

      const screen = "screen" in snapshot ? snapshot.screen : null;
      const missed = screen && "missed" in screen ? screen.missed : [];

      expect(missed.length).toBeGreaterThan(0);
      expect(missed.every((entry) => entry.skill !== null)).toBe(true);
    });
  });
});
