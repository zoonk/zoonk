import { randomUUID } from "node:crypto";
import { db, eq, foundRow, matching, tables } from "@zoonk/db";
import { goalFixture } from "@zoonk/testing/fixtures/goals";
import { attemptFixture, mistakeFixture } from "@zoonk/testing/fixtures/learner";
import { choiceItemContent, itemFixture, skillFixture } from "@zoonk/testing/fixtures/skills";
import {
  studySessionBlockFixture,
  studySessionFixture,
} from "@zoonk/testing/fixtures/study-sessions";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it, vi } from "vitest";
import { freezeClock } from "../_test-utils/frozen-clock";
import { mockSession } from "../_test-utils/mock-session";
import { mistakeShowing, pickInMistake, shownOptionTexts } from "../_test-utils/shown-choice";
import { getMock } from "../exams/mocks/get-mock";
import { mockConditionsSchema } from "../exams/mocks/mock-contract";
import { recordLearnerAnswer } from "../learner/_test-utils/record-answer";
import { gradeChoiceAnswer, parseChoiceItem } from "../learner/_utils/choice-items";
import { finishStudyBlock } from "../sessions/finish-study-block";
import { answerMistakePractice } from "./answer-mistake-practice";
import { finishMistakePractice } from "./finish-mistake-practice";
import { getMistakePractice } from "./get-mistake-practice";
import { getMistakeShowing } from "./mistake-item";

async function questions(userId: string) {
  const skill = await skillFixture();

  return Promise.all(
    [0, 1, 2, 3].map(async () => {
      const item = await itemFixture({ content: choiceItemContent(), skillId: skill.id });
      const mistake = await mistakeFixture({ itemId: item.id, skillId: skill.id, userId });
      return { item, mistake };
    }),
  );
}

/** A run whose question another tab already missed: the miss reorders the options it showed. */
async function staleTabRun(scope: "block" | "mock") {
  freezeClock();
  vi.setSystemTime(new Date("2026-11-12T13:00:00Z"));

  const [user, skill] = await Promise.all([userFixture(), skillFixture()]);
  const content = choiceItemContent();

  const extras = ["Fifth", "Sixth", "Seventh", "Eighth"].map((text) => ({
    isCorrect: false,
    misconception: null,
    reason: `${text} isn't it.`,
    text,
  }));

  const item = await itemFixture({
    content: { ...content, options: [...content.options, ...extras] },
    skillId: skill.id,
  });

  const mistake = await mistakeFixture({
    cause: "gap",
    createdAt: new Date("2026-11-11T12:00:00Z"),
    itemId: item.id,
    skillId: skill.id,
    userId: user.id,
  });

  const runs = {
    block: async () => ({
      blockId: await practiceBlock({ mistakeId: mistake.id, userId: user.id }),
    }),
    mock: async () => ({
      mockId: await finishedMock({ item, mistakeId: mistake.id, userId: user.id }),
    }),
  };

  const run = await runs[scope]();

  mockSession(user.id);

  const layout = (missedAt: Date) =>
    shownOptionTexts({ blockId: getMistakeShowing({ id: mistake.id, missedAt }), item });

  const before = layout(mistake.missedAt);

  // The miss's time decides the next order, so miss at a time whose order moves the right answer.
  const missedAt = Array.from(
    { length: 60 },
    (_, minute) => new Date(Date.UTC(2026, 10, 12, 14, minute)),
  ).find((time) => layout(time).indexOf("Right answer") !== before.indexOf("Right answer"));

  if (!missedAt) {
    throw new Error("Expected a miss time that moves the right answer");
  }

  return { item, missedAt, mistake, run };
}

async function practiceBlock({ mistakeId, userId }: { mistakeId: string; userId: string }) {
  const session = await studySessionFixture({ userId });

  const block = await studySessionBlockFixture({
    kind: "review",
    payload: { mistakeIds: [mistakeId] },
    sessionId: session.id,
    status: "active",
  });

  return block.id;
}

async function finishedMock({
  item,
  mistakeId,
  userId,
}: {
  item: { id: string };
  mistakeId: string;
  userId: string;
}) {
  const mock = foundRow(
    await db
      .insert(tables.mockExams)
      .values({
        conditions: {},
        finishedAt: new Date(),
        sectionStartedAt: new Date(),
        status: "finished",
        userId,
      })
      .returning(),
  );

  const attempt = await attemptFixture({
    answer: { selectedIndex: 1 },
    answeredAt: new Date("2026-11-11T12:00:00Z"),
    isCorrect: false,
    itemId: item.id,
    mockExamId: mock.id,
    userId,
  });

  await db
    .update(tables.mistakes)
    .set({ attemptId: attempt.id })
    .where(eq(tables.mistakes.id, mistakeId));

  return mock.id;
}

describe("Scoped mistake practice", () => {
  it("keeps the block's frozen order and completes once after the last playable question", async () => {
    const [user, other] = await Promise.all([userFixture(), userFixture()]);

    const [assigned, session] = await Promise.all([
      questions(user.id),
      studySessionFixture({ userId: user.id }),
    ]);

    const [first, last, retired, outside] = assigned;

    const block = await studySessionBlockFixture({
      kind: "review",
      payload: { mistakeIds: [last!.mistake.id, retired!.mistake.id, first!.mistake.id] },
      sessionId: session.id,
      status: "active",
    });

    await db
      .update(tables.items)
      .set({ retiredAt: new Date() })
      .where(eq(tables.items.id, retired!.item.id));

    const input = { blockId: block.id, timeZone: "UTC" };
    const finish = { ...input, answerIds: [] };

    mockSession(other.id);

    await expect(getMistakePractice(input)).resolves.toStrictEqual({ status: "notFound" });
    await expect(finishMistakePractice(finish)).resolves.toStrictEqual({ status: "notFound" });

    mockSession(user.id);
    const result = await getMistakePractice(input);

    expect(
      result.status === "ready" && result.practice.map((entry) => entry.mistakeId),
    ).toStrictEqual([last!.mistake.id, first!.mistake.id]);

    const answer = async ({ item, mistake }: (typeof assigned)[number]) =>
      answerMistakePractice({
        input: {
          answer: await pickInMistake({ mistakeId: mistake.id }),
          attemptId: randomUUID(),
          durationMs: 4000,
          itemId: item.id,
          run: { answerIds: [], blockId: block.id },
          showing: await mistakeShowing(mistake.id),
          timeZone: "UTC",
        },
        mistakeId: mistake.id,
      });

    const blockRow = () =>
      db.query.studySessionBlocks.findFirst({ where: { id: block.id } }).then(foundRow);

    await expect(answer(outside!)).resolves.toStrictEqual({ status: "notFound" });
    await expect(answer(last!)).resolves.toMatchObject({ status: "ready" });
    await expect(blockRow()).resolves.toMatchObject({ completedAt: null, status: "active" });

    await expect(
      finishStudyBlock({ blockId: block.id, input, sessionId: session.id }),
    ).resolves.toStrictEqual({ status: "unanswered" });

    await expect(getMistakePractice(input)).resolves.toMatchObject({
      practice: [{ mistakeId: first!.mistake.id }],
    });

    await expect(answer(first!)).resolves.toMatchObject({ status: "ready" });

    const finished = await blockRow();

    expect(finished).toMatchObject({ completedAt: expect.any(Date), status: "completed" });

    await expect(finishMistakePractice(finish)).resolves.toMatchObject({
      result: {
        story: {
          beats: [
            { brainPower: 6, correct: 2, kind: "done", mistakesFixed: 0, total: 2 },
            { kind: "week", reminder: null },
          ],
          completionId: block.id,
        },
      },
      status: "ready",
    });

    await expect(blockRow()).resolves.toStrictEqual(finished);

    await expect(
      db.$count(
        tables.attempts,
        matching.attempts({ studySessionId: { isNull: true }, userId: user.id }),
      ),
    ).resolves.toBe(2);
  });

  it("finishes a block past the mistakes the app couldn't show, leaving them open", async () => {
    const user = await userFixture();
    const [played, unplayable, outside] = await questions(user.id);

    const session = await studySessionFixture({ userId: user.id });

    const block = await studySessionBlockFixture({
      kind: "review",
      payload: { mistakeIds: [played!.mistake.id, unplayable!.mistake.id] },
      sessionId: session.id,
      status: "active",
    });

    mockSession(user.id);

    const answered = await answerMistakePractice({
      input: {
        answer: await pickInMistake({ mistakeId: played!.mistake.id }),
        attemptId: randomUUID(),
        durationMs: 4000,
        itemId: played!.item.id,
        run: { answerIds: [], blockId: block.id },
        showing: await mistakeShowing(played!.mistake.id),
        timeZone: "UTC",
      },
      mistakeId: played!.mistake.id,
    });

    if (answered.status !== "ready") {
      throw new Error(`Expected an answer, got ${answered.status}`);
    }

    const blockRow = () =>
      db.query.studySessionBlocks.findFirst({ where: { id: block.id } }).then(foundRow);

    const finish = { answerIds: [answered.feedback.answerId], blockId: block.id, timeZone: "UTC" };

    await expect(finishMistakePractice(finish)).resolves.toMatchObject({ status: "ready" });

    await expect(blockRow()).resolves.toMatchObject({ completedAt: null });

    await expect(
      finishMistakePractice({
        ...finish,
        ended: true,
        unplayableMistakeIds: [outside!.mistake.id, unplayable!.mistake.id],
      }),
    ).resolves.toMatchObject({ result: { total: 1 }, status: "ready" });

    await expect(blockRow()).resolves.toMatchObject({
      completedAt: expect.any(Date),
      payload: { uncheckedMistakeIds: [unplayable!.mistake.id] },
      status: "completed",
    });

    await expect(
      db.query.mistakes.findMany({
        columns: { id: true, status: true },
        orderBy: { id: "asc" },
        where: { id: { in: [unplayable!.mistake.id, outside!.mistake.id] } },
      }),
    ).resolves.toStrictEqual(
      [unplayable!.mistake.id, outside!.mistake.id]
        .toSorted()
        .map((id) => ({ id, status: "open" })),
    );
  });

  it("keeps a block fixed from the notebook untouched until the empty completion POST", async () => {
    const user = await userFixture();
    const all = await questions(user.id);
    const assigned = all.slice(0, 2);

    const session = await studySessionFixture({ userId: user.id });

    const block = await studySessionBlockFixture({
      kind: "practice",
      payload: { mistakeIds: assigned.map(({ mistake }) => mistake.id) },
      sessionId: session.id,
      status: "active",
    });

    await db
      .update(tables.mistakes)
      .set({ missedAt: new Date(0) })
      .where(matching.mistakes({ id: { in: assigned.map(({ mistake }) => mistake.id) } }));

    mockSession(user.id);

    const fix = async ({ item, mistake }: (typeof assigned)[number]) =>
      answerMistakePractice({
        input: {
          answer: await pickInMistake({ mistakeId: mistake.id }),
          durationMs: 4000,
          itemId: item.id,
          showing: await mistakeShowing(mistake.id),
          timeZone: "UTC",
        },
        mistakeId: mistake.id,
      });

    const input = { blockId: block.id, timeZone: "UTC" };

    const read = () =>
      db.query.studySessionBlocks.findFirst({ where: { id: block.id } }).then(foundRow);

    await expect(fix(assigned[0]!)).resolves.toMatchObject({
      feedback: { fixed: true },
      status: "ready",
    });

    await expect(read()).resolves.toStrictEqual(block);

    await expect(fix(assigned[1]!)).resolves.toMatchObject({
      feedback: { fixed: true },
      status: "ready",
    });

    await expect(getMistakePractice(input)).resolves.toMatchObject({
      practice: [],
      status: "ready",
    });

    await expect(read()).resolves.toStrictEqual(block);

    await expect(
      finishMistakePractice({ ...input, answerIds: [], ended: true }),
    ).resolves.toMatchObject({ result: { hasMorePractice: false, total: 0 }, status: "ready" });

    await expect(read()).resolves.toMatchObject({
      completedAt: expect.any(Date),
      status: "completed",
    });
  });

  it("includes a finished mock miss that reused an older notebook entry", async () => {
    const user = await userFixture();

    const [skill, goal, otherGoal] = await Promise.all([
      skillFixture(),
      goalFixture({ userId: user.id }),
      goalFixture({ userId: user.id }),
    ]);

    const mock = foundRow(
      await db
        .insert(tables.mockExams)
        .values({
          conditions: mockConditionsSchema.parse({
            day: null,
            examQuestions: null,
            fullLength: true,
            partialCredit: "allOrNothing",
            purpose: "practice",
            reused: 0,
            scoring: "raw",
            sections: [],
            shape: null,
            startTime: null,
            timeZone: "UTC",
            timedOutSections: [],
            wrongPenalty: 0,
          }),
          finishedAt: new Date(),
          goalId: goal.id,
          sectionStartedAt: new Date(),
          status: "finished",
          userId: user.id,
        })
        .returning(),
    );

    const row = await itemFixture({ content: choiceItemContent(), skillId: skill.id });
    const item = parseChoiceItem(row);

    if (!item) {
      throw new Error("The mock question must be playable");
    }

    const answer = { selectedIndex: 1 };
    const grade = gradeChoiceAnswer({ answer, item });

    const miss = {
      answer,
      graded: { durationMs: 4000, isCorrect: false },
      itemId: item.id,
      language: "en",
      mistake: { questionText: grade.snapshot.question, snapshot: grade.snapshot },
      purpose: "learning" as const,
      skillId: skill.id,
      timeZone: "UTC",
      userId: user.id,
    };

    const earlier = await recordLearnerAnswer(miss);

    await Promise.all([
      db
        .update(tables.mistakes)
        .set({ cause: "gap" })
        .where(eq(tables.mistakes.id, earlier.mistake!.id)),
      attemptFixture({ isCorrect: true, itemId: item.id, skillId: skill.id, userId: user.id }),
      attemptFixture({ isCorrect: true, itemId: item.id, skillId: skill.id, userId: user.id }),
    ]);

    const later = await recordLearnerAnswer({ ...miss, mockExamId: mock.id });

    expect(later.attempt.cause).toBe("gap");
    expect(later.mistake?.id).toBe(earlier.mistake?.id);

    mockSession(user.id);
    const scoped = await getMistakePractice({ goalId: otherGoal.id, mockId: mock.id });

    expect(
      scoped.status === "ready" && scoped.practice.map((entry) => entry.mistakeId),
    ).toStrictEqual([earlier.mistake?.id]);

    await expect(getMock(mock.id)).resolves.toMatchObject({
      mock: { mistakes: [{ cause: "gap", count: 1 }], practiceAvailable: true },
      status: "ready",
    });

    await db
      .update(tables.mistakes)
      .set({ missedAt: new Date(0) })
      .where(eq(tables.mistakes.id, earlier.mistake!.id));

    const answered = await answerMistakePractice({
      input: {
        answer: await pickInMistake({ mistakeId: earlier.mistake!.id }),
        durationMs: 4000,
        itemId: item.id,
        run: { answerIds: [], mockId: mock.id },
        showing: await mistakeShowing(earlier.mistake!.id),
        timeZone: "UTC",
      },
      mistakeId: earlier.mistake!.id,
    });

    if (answered.status !== "ready") {
      throw new Error(answered.status);
    }

    expect(answered.feedback.fixed).toBe(true);

    await expect(
      finishMistakePractice({
        answerIds: [answered.feedback.answerId],
        ended: true,
        mockId: mock.id,
        timeZone: "UTC",
      }),
    ).resolves.toMatchObject({ result: { hasMorePractice: false, total: 1 }, status: "ready" });

    await expect(
      db.query.learningEvents.findFirst({
        where: { lessonKind: "mistakePractice", userId: user.id },
      }),
    ).resolves.toMatchObject({ goalId: goal.id });

    await expect(getMock(mock.id)).resolves.toMatchObject({
      mock: { practiceAvailable: false },
      status: "ready",
    });
  });

  it.each([false, true])(
    "offers another batch only for earlier misses (earlier: %s)",
    async (earlier) => {
      const user = await userFixture();
      const [first, next] = await questions(user.id);

      await db
        .update(tables.mistakes)
        .set({ missedAt: new Date(0) })
        .where(eq(tables.mistakes.id, first!.mistake.id));

      if (earlier) {
        await db
          .update(tables.mistakes)
          .set({ missedAt: new Date(0) })
          .where(eq(tables.mistakes.id, next!.mistake.id));
      }

      mockSession(user.id);

      const answered = await answerMistakePractice({
        input: {
          answer: await pickInMistake({ mistakeId: first!.mistake.id }),
          durationMs: 4000,
          itemId: first!.item.id,
          showing: await mistakeShowing(first!.mistake.id),
          timeZone: "UTC",
        },
        mistakeId: first!.mistake.id,
      });

      if (answered.status !== "ready") {
        throw new Error(answered.status);
      }

      await expect(
        finishMistakePractice({
          answerIds: [answered.feedback.answerId],
          ended: true,
          skillId: next!.mistake.skillId ?? undefined,
          timeZone: "UTC",
        }),
      ).resolves.toMatchObject({ result: { hasMorePractice: earlier }, status: "ready" });
    },
  );

  it("returns only an owned finished mock's mistakes, including today's", async () => {
    const [user, other] = await Promise.all([userFixture(), userFixture()]);

    const [assigned, mock] = await Promise.all([
      questions(user.id),
      db
        .insert(tables.mockExams)
        .values({ conditions: {}, sectionStartedAt: new Date(), userId: user.id })
        .returning()
        .then(foundRow),
    ]);

    const [miss] = assigned;

    const attempt = await attemptFixture({
      answer: { selectedIndex: 1 },
      isCorrect: false,
      itemId: miss!.item.id,
      mockExamId: mock.id,
      userId: user.id,
    });

    await db
      .update(tables.mistakes)
      .set({ attemptId: attempt.id })
      .where(eq(tables.mistakes.id, miss!.mistake.id));

    mockSession(user.id);

    await expect(getMistakePractice({ mockId: mock.id })).resolves.toStrictEqual({
      status: "notFound",
    });

    const notebook = await getMistakePractice({});

    expect(
      notebook.status === "ready" && notebook.practice.map((entry) => entry.mistakeId),
    ).not.toContain(miss!.mistake.id);

    await db
      .update(tables.mockExams)
      .set({ finishedAt: new Date(), status: "finished" })
      .where(eq(tables.mockExams.id, mock.id));

    const scoped = await getMistakePractice({ mockId: mock.id });

    expect(
      scoped.status === "ready" && scoped.practice.map((entry) => entry.mistakeId),
    ).toStrictEqual([miss!.mistake.id]);

    mockSession(other.id);

    await expect(getMistakePractice({ mockId: mock.id })).resolves.toStrictEqual({
      status: "notFound",
    });
  });

  it.each(["block", "mock"] as const)(
    "grades each tab of a %s run in the order that tab showed",
    async (scope) => {
      const { item, missedAt, mistake, run } = await staleTabRun(scope);
      const practice = await getMistakePractice({ ...run, timeZone: "UTC" });

      if (practice.status !== "ready" || !practice.practice[0]) {
        throw new Error(`The ${scope} run didn't load its mistake`);
      }

      const [{ questions: shown, showing }] = practice.practice;
      const options = shown[0]?.options ?? [];
      const pick = (text: string) => ({ selectedIndex: options.indexOf(text) });

      const send = (answer: { selectedIndex: number }, attemptId: string, sent = showing) =>
        answerMistakePractice({
          input: {
            answer,
            attemptId,
            durationMs: 4000,
            itemId: item.id,
            run: { ...run, answerIds: [] },
            showing: sent,
            timeZone: "UTC",
          },
          mistakeId: mistake.id,
        });

      const firstTab = randomUUID();
      vi.setSystemTime(missedAt);

      const missed = await send(pick("Wrong answer"), firstTab);

      expect(missed).toMatchObject({ feedback: { isCorrect: false }, status: "ready" });

      const moved = await mistakeShowing(mistake.id);

      expect(moved).not.toBe(showing);

      await expect(send(pick("Right answer"), randomUUID())).resolves.toMatchObject({
        feedback: { correctAnswer: pick("Right answer"), isCorrect: true },
        status: "ready",
      });

      await expect(send(pick("Right answer"), firstTab, moved)).resolves.toStrictEqual(missed);

      await expect(
        send(
          pick("Right answer"),
          randomUUID(),
          getMistakeShowing({ ...mistake, id: randomUUID() }),
        ),
      ).resolves.toStrictEqual({ status: "invalidItem" });
    },
  );
});
