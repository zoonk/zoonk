import { randomUUID } from "node:crypto";
import { STAFF_READ_SCOPE } from "@zoonk/auth/cli-login-contract";
import { type Step, db, foundRow, matching, tables } from "@zoonk/db";
import { feedbackFixture } from "@zoonk/testing/fixtures/feedback";
import { goalFixture, planFixture } from "@zoonk/testing/fixtures/goals";
import { attemptFixture } from "@zoonk/testing/fixtures/learner";
import { libraryLessonFixture } from "@zoonk/testing/fixtures/library-lessons";
import { subscriptionFixture } from "@zoonk/testing/fixtures/subscriptions";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { headers } from "next/headers";
import { describe, expect, it, vi } from "vitest";
import { signInProposer } from "../content-fixes/_test-utils/content-fix-steps";
import { openingCourseFixture } from "../goals/_test-utils/opening-course";
import { lessonPlace } from "../lesson-player/_test-utils/lesson-place";
import { lessonRunFixture } from "../lesson-player/_test-utils/lesson-run-fixture";
import {
  ballProgram,
  drawLessonFixture,
  drawnLessonFixture,
} from "../library/drawings/_test-utils/drawn-lesson";
import { fakeStage } from "../library/drawings/_test-utils/fake-stage";
import { drawingBookSchema } from "../library/drawings/drawing-contract";
import { readSavedLessonMap } from "../library/lessons/lesson-map";
import { checkStaffDrawnLesson, getStaffDrawnLesson, markDrawnLessonGood } from "./drawn-lesson";
import { listDrawnLessonsToFix } from "./drawn-lessons-to-fix";

vi.mock("../library/drawings/page/open-stage", () => ({
  withStage: (_load: unknown, work: (stage: typeof fakeStage) => unknown) => work(fakeStage),
}));

function take(lessonId: string, userId: string) {
  return lessonRunFixture({ lessonId, userId });
}

async function listed() {
  const result = await listDrawnLessonsToFix({ limit: "100" });

  if (result.status !== "ready") {
    throw new Error(`Expected the lessons, got ${JSON.stringify(result)}`);
  }

  return result.lessons;
}

/** An account whose rows say nothing about learners. */
async function robotFixture() {
  const user = await userFixture();

  await db
    .update(tables.users)
    .set({ analyticsDisabled: true })
    .where(matching.users({ id: user.id }));

  return user;
}

function screenOf(steps: readonly Step[], kind: Step["kind"]): Step {
  return foundRow(steps.find((step) => step.kind === kind));
}

function toBoardAnswer(pairs: Record<string, string>) {
  return { answer: { kind: "assignment", pairs }, kind: "activity" };
}

describe(listDrawnLessonsToFix, () => {
  it("lists what newcomers meet, then what people who pay meet, then what several people took", async () => {
    const { chapters, course } = await openingCourseFixture({ language: "pl", title: "Falling" });

    const [payer, one, other, robot] = await Promise.all([
      userFixture(),
      userFixture(),
      userFixture(),
      robotFixture(),
    ]);

    const [start, next, taken, shared, single, looked, language, robots] = await Promise.all([
      drawLessonFixture(foundRow(chapters[0]?.lessons[0])),
      drawnLessonFixture(),
      drawnLessonFixture(),
      drawnLessonFixture(),
      drawnLessonFixture(),
      drawnLessonFixture(),
      drawnLessonFixture({ targetLanguage: "es" }),
      drawnLessonFixture(),
    ]);

    const goal = await goalFixture({ primaryCourseId: course.id, userId: payer.id });

    await Promise.all([
      subscriptionFixture({ referenceId: payer.id }),
      subscriptionFixture({ referenceId: robot.id }),
      planFixture({ goalId: goal.id, items: [{ lessonId: next.lesson.id }] }),
      take(taken.lesson.id, payer.id),
      take(single.lesson.id, one.id),
      take(robots.lesson.id, robot.id),
      take(robots.lesson.id, one.id),
      ...[shared, looked, language].flatMap(({ lesson }) => [
        take(lesson.id, one.id),
        take(lesson.id, other.id),
      ]),
      signInProposer(),
    ]);

    await expect(markDrawnLessonGood({ lessonId: looked.lesson.id })).resolves.toMatchObject({
      status: "ready",
    });

    const mine = [start, next, taken, shared, single, looked, language, robots];
    const ids = new Set(mine.map(({ lesson }) => lesson.id));
    const lessons = (await listed()).filter(({ lessonId }) => ids.has(lessonId));

    expect(new Map(lessons.map(({ lessonId, why }) => [lessonId, why]))).toStrictEqual(
      new Map([
        [start.lesson.id, [{ kind: "sample" }]],
        [next.lesson.id, [{ aboutToTake: 1, kind: "paidLearners", took: 0 }]],
        [taken.lesson.id, [{ aboutToTake: 0, kind: "paidLearners", took: 1 }]],
        [shared.lesson.id, [{ kind: "severalLearners", took: 2 }]],
      ]),
    );

    expect(lessons[0]?.lessonId).toBe(start.lesson.id);
    expect(lessons.at(-1)?.lessonId).toBe(shared.lesson.id);
  });

  it("counts what learners did on the lesson as it is, and says none of their words", async () => {
    const { lesson, steps } = await drawnLessonFixture();

    const [left, finished, robot] = await Promise.all([
      userFixture(),
      userFixture(),
      robotFixture(),
    ]);

    const board = screenOf(steps, "activity");
    const stoppedAt = foundRow(steps[2]);
    const yesterday = new Date(Date.now() - 2 * MS_PER_DAY);

    await db
      .update(tables.steps)
      .set({ createdAt: new Date(yesterday.getTime() - MS_PER_DAY) })
      .where(matching.steps({ lessonId: lesson.id }));

    const run = await lessonRunFixture({
      lessonId: lesson.id,
      startedAt: yesterday,
      userId: left.id,
    });

    await db
      .update(tables.learningEvents)
      .set({ place: lessonPlace(stoppedAt.id) })
      .where(matching.learningEvents({ id: run.id }));

    const thread = foundRow(
      await db
        .insert(tables.lessonQuestionThreads)
        .values({ libraryLessonId: lesson.id, userId: left.id })
        .returning(),
    );

    const secret = "my own words";

    await Promise.all([
      lessonRunFixture({ endedAt: new Date(), lessonId: lesson.id, userId: finished.id }),
      lessonRunFixture({ lessonId: lesson.id, startedAt: yesterday, userId: robot.id }),
      ...[finished, robot].map(({ id }) =>
        attemptFixture({
          answer: toBoardAnswer({
            "situation-1": "ending-2",
            "situation-2": "ending-2",
            "situation-3": "ending-2",
          }),
          isCorrect: false,
          stepId: board.id,
          userId: id,
        }),
      ),
      db
        .insert(tables.lessonQuestions)
        .values({
          contextKind: "step",
          contextSnapshot: {},
          libraryStepId: stoppedAt.id,
          question: secret,
          requestFingerprint: "test",
          requestId: randomUUID(),
          threadId: thread.id,
        }),
      feedbackFixture({
        context: { contentId: stoppedAt.id, contentKind: "step" },
        message: secret,
        userId: left.id,
      }),
      signInProposer([STAFF_READ_SCOPE]),
    ]);

    const lessons = await listed();

    expect(lessons.find(({ lessonId }) => lessonId === lesson.id)?.learners).toStrictEqual({
      buddyQuestions: 1,
      firstTaps: [
        { answered: 1, question: "A ball", wrong: 0 },
        { answered: 1, question: "A cup", wrong: 1 },
        { answered: 1, question: "A key", wrong: 0 },
      ],
      left: 1,
      leftMostOn: { people: 1, screen: 3 },
      reports: 1,
      started: 2,
    });

    expect(JSON.stringify(lessons)).not.toContain(secret);
    expect(JSON.stringify(lessons)).not.toContain(left.id);
  });
});

describe(getStaffDrawnLesson, () => {
  it("gives staff a lesson's files and pictures, and tries an edit without saving it", async () => {
    const { lesson, program, words } = await drawnLessonFixture();
    const lessonId = lesson.id;
    vi.mocked(headers).mockResolvedValue(new Headers());

    await expect(getStaffDrawnLesson({ lessonId })).resolves.toStrictEqual({
      status: "unauthorized",
    });

    await signInProposer([STAFF_READ_SCOPE]);

    await expect(getStaffDrawnLesson({ lessonId })).resolves.toMatchObject({
      parts: null,
      pictures: expect.arrayContaining([
        { name: "03-watch", png: Buffer.from("picture").toString("base64") },
        expect.objectContaining({ name: "05-try" }),
      ]),
      problems: { broken: [] },
      program,
      status: "ready",
      version: 1,
      words,
    });

    const edited = { lessonId, parts: null, program: ballProgram(9), words };

    await expect(checkStaffDrawnLesson(edited)).resolves.toStrictEqual({ status: "missingScope" });

    await signInProposer();

    await expect(checkStaffDrawnLesson(edited)).resolves.toMatchObject({
      problems: { broken: [] },
      status: "ready",
    });

    await expect(
      checkStaffDrawnLesson({ ...edited, program: "tool({ draw: 1 " }),
    ).resolves.toMatchObject({
      pictures: [],
      problems: { broken: [expect.stringContaining("doesn't compile")] },
      status: "ready",
    });

    await expect(
      db.$count(tables.lessonDrawings, matching.lessonDrawings({ lessonId })),
    ).resolves.toBe(1);
  });

  it("photographs the drawing learners have, though the code packs it differently now", async () => {
    const { drawingId, lesson } = await drawnLessonFixture();
    await signInProposer([STAFF_READ_SCOPE]);

    const { book } = foundRow(
      await db.query.lessonDrawings.findFirst({
        columns: { book: true },
        where: { id: drawingId },
      }),
    );

    await db
      .update(tables.lessonDrawings)
      .set({
        book: { ...drawingBookSchema.parse(book), colors: [{ day: "#123456ff", night: null }] },
      })
      .where(matching.lessonDrawings({ id: drawingId }));

    const { summary } = foundRow(
      await db.query.lessons.findFirst({ columns: { summary: true }, where: { id: lesson.id } }),
    );

    const map = foundRow(readSavedLessonMap(summary));
    const part = { height: 31, width: 41, x: 3, y: 5 };

    const ideas = map.ideas.map((idea) => ({
      ...idea,
      ...(idea.cases && { cases: idea.cases.map((one) => ({ ...one, part })) }),
    }));

    await db
      .update(tables.lessons)
      .set({ summary: { ...map, ideas } })
      .where(matching.lessons({ id: lesson.id }));

    const shoot = vi.spyOn(fakeStage, "shoot");
    await getStaffDrawnLesson({ lessonId: lesson.id });
    const shown = shoot.mock.calls.flatMap(([items]) => items).filter(({ markup }) => markup);

    expect(shown.length).toBeGreaterThan(0);
    expect(shown.every(({ markup }) => markup.includes("#123456"))).toBe(true);
    expect(shown.filter(({ markup }) => markup.includes('viewBox="3 5 41 31"'))).toHaveLength(2);
  });

  it("answers that a lesson without a drawing has none", async () => {
    const [lesson] = await Promise.all([libraryLessonFixture(), signInProposer()]);

    await expect(getStaffDrawnLesson({ lessonId: lesson.id })).resolves.toMatchObject({
      status: "notFound",
    });
  });
});
