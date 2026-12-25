import { db, eq, foundRow, matching, sql, tables } from "@zoonk/db";
import { beforeNextStatement } from "@zoonk/testing/before-next-statement";
import { pronunciationReviewFixture } from "@zoonk/testing/fixtures/pronunciation-reviews";
import {
  studySessionBlockFixture,
  studySessionFixture,
} from "@zoonk/testing/fixtures/study-sessions";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { MS_PER_HOUR } from "@zoonk/utils/date";
import { assert, beforeEach, describe, expect, it, vi } from "vitest";
import { linkGuestAccount } from "../../../auth/src/guests/link-guest-account";
import { mockSession, mockSessionFailure } from "../_test-utils/mock-session";
import { finishPronunciationRound } from "../language/pronunciation/finish-pronunciation-round";
import { getPronunciationReviews } from "../language/pronunciation/get-pronunciation-reviews";
import { lessonRunFixture } from "../lesson-player/_test-utils/lesson-run-fixture";
import { checkLessonStep } from "../lesson-player/check-lesson-step";
import { MISTAKE_PRACTICE_EVENT } from "../mistakes/_utils/practice-runs";
import { finishMistakePractice } from "../mistakes/finish-mistake-practice";
import { moveOnFromHeldTakes } from "./_test-utils/move-on";
import {
  SENTENCE,
  TIME_ZONE,
  dropNextHeldTake,
  learnerWithReview,
  sayInLesson,
  sayInReplay,
  sayReview,
  spokenLesson,
  spokenMistake,
} from "./_test-utils/spoken-takes";
import { disputeSpokenTake } from "./dispute-spoken-take";
import { MAX_STORED_SPOKEN_TAKES } from "./spoken-take-contract";
import { countAbandonedSpokenTakes } from "./spoken-take-sweeps";

const MISSED = "How much is the hent?";

async function heldLessonTake() {
  const [{ lesson, steps }, learner] = await Promise.all([spokenLesson(2), userFixture()]);
  const [step, next] = steps;
  assert(step && next);
  mockSession(learner.id);
  const run = await lessonRunFixture({ lessonId: lesson.id, userId: learner.id });
  const grade = await sayInLesson({ heard: MISSED, stepId: step.id });
  assert(grade.disputeId);
  return { learner, next, run, step, takeId: grade.disputeId };
}

describe(disputeSpokenTake, () => {
  beforeEach(() => {
    vi.stubEnv("PRIVATE_BLOB_STORE_ID", "store_private");
  });

  it("needs a signed-in learner", async () => {
    mockSession(null);

    await expect(disputeSpokenTake({ takeId: crypto.randomUUID() })).resolves.toStrictEqual({
      status: "unauthorized",
    });
  });

  it("doesn't find an unknown or malformed take, another learner's or a right one", async () => {
    const { learner, takeId } = await heldLessonTake();
    const { steps } = await spokenLesson();
    const right = await sayInLesson({ heard: SENTENCE, stepId: steps[0]!.id });

    const other = await userFixture();
    mockSession(other.id);

    for (const id of [crypto.randomUUID(), "not-a-take", takeId]) {
      // oxlint-disable-next-line no-await-in-loop -- Each refusal is checked on its own.
      await expect(disputeSpokenTake({ takeId: id })).resolves.toStrictEqual({
        status: "notFound",
      });
    }

    mockSession(learner.id);

    await expect(disputeSpokenTake({ takeId: right.attemptId })).resolves.toStrictEqual({
      status: "notFound",
    });

    await expect(
      db.query.spokenTakes.findFirst({ where: { id: takeId } }).then(foundRow),
    ).resolves.toMatchObject({ disputedAt: null });
  });

  it("takes the take back once, and a repeat answers the same without changing it", async () => {
    const { learner, takeId } = await heldLessonTake();

    const first = await disputeSpokenTake({ takeId });

    expect(first).toStrictEqual({ recording: "wanted", status: "disputed" });

    const disputed = foundRow(await db.query.spokenTakes.findFirst({ where: { id: takeId } }));

    await expect(disputeSpokenTake({ takeId })).resolves.toStrictEqual(first);

    await expect(
      db.query.spokenTakes.findFirst({ where: { id: takeId } }).then(foundRow),
    ).resolves.toMatchObject({ disputedAt: disputed.disputedAt });

    await moveOnFromHeldTakes(learner.id);

    await expect(db.$count(tables.attempts, eq(tables.attempts.userId, learner.id))).resolves.toBe(
      0,
    );

    await expect(db.$count(tables.mistakes, eq(tables.mistakes.userId, learner.id))).resolves.toBe(
      0,
    );
  });

  it("answers counted, changing nothing, once the learner's next step counted the take", async () => {
    const { next, run, takeId } = await heldLessonTake();

    await checkLessonStep({
      input: {
        answer: { kind: "spokenAnswer", text: SENTENCE },
        durationMs: 2400,
        runId: run.id,
        timeZone: TIME_ZONE,
      },
      stepId: next.id,
    });

    await expect(disputeSpokenTake({ takeId })).resolves.toStrictEqual({
      recording: "notWanted",
      status: "counted",
    });

    await expect(
      db.query.attempts.findFirst({ where: { id: takeId } }).then(foundRow),
    ).resolves.toMatchObject({ isCorrect: false });
  });

  it("lets exactly one of a dispute and the next step win when they arrive together", async () => {
    const { learner, takeId } = await heldLessonTake();

    const [dispute] = await Promise.all([
      disputeSpokenTake({ takeId }),
      moveOnFromHeldTakes(learner.id),
    ]);

    const [attempts, take] = await Promise.all([
      db.$count(tables.attempts, eq(tables.attempts.id, takeId)),
      db.query.spokenTakes.findFirst({ where: { id: takeId } }),
    ]);

    const outcome = { attempts, dispute: dispute.status, held: Boolean(take) };

    expect([
      { attempts: 0, dispute: "disputed", held: true },
      { attempts: 1, dispute: "counted", held: false },
    ]).toContainEqual(outcome);
  });

  it("answers the same to two disputes sent at once", async () => {
    const { takeId } = await heldLessonTake();

    const [first, second] = await Promise.all([
      disputeSpokenTake({ takeId }),
      disputeSpokenTake({ takeId }),
    ]);

    expect(first).toStrictEqual({ recording: "wanted", status: "disputed" });
    expect(second).toStrictEqual(first);
  });

  it("doesn't ask for a recording once the learner keeps the most, or recordings can't be kept", async () => {
    const { learner, step, takeId } = await heldLessonTake();
    const take = foundRow(await db.query.spokenTakes.findFirst({ where: { id: takeId } }));
    const now = new Date();

    await db
      .insert(tables.spokenTakes)
      .values(
        Array.from({ length: MAX_STORED_SPOKEN_TAKES }, () => ({
          ...take,
          context: {},
          disputedAt: now,
          id: crypto.randomUUID(),
          recordingUrl: "https://store.private.blob.vercel-storage.com/audio/kept.webm",
          sharedAt: now,
          words: [],
        })),
      );

    await expect(disputeSpokenTake({ takeId })).resolves.toStrictEqual({
      recording: "notWanted",
      status: "disputed",
    });

    vi.stubEnv("PRIVATE_BLOB_STORE_ID", "");
    mockSession(learner.id);
    const another = await sayInLesson({ heard: MISSED, stepId: step.id });
    assert(another.disputeId);

    await expect(disputeSpokenTake({ takeId: another.disputeId })).resolves.toStrictEqual({
      recording: "notWanted",
      status: "disputed",
    });
  });

  it("stops a day block asking a disputed replay's mistake, which stays open and unanswered", async () => {
    const user = await userFixture();
    const { mistake, step } = await spokenMistake(user.id);

    const session = await studySessionFixture({ userId: user.id });

    const block = await studySessionBlockFixture({
      kind: "review",
      payload: { mistakeIds: [mistake.id] },
      sessionId: session.id,
      status: "active",
    });

    const held = await sayInReplay({
      blockId: block.id,
      heard: "How much rent?",
      mistakeId: mistake.id,
      stepId: step.id,
    });

    expect(held).toMatchObject({
      disputeId: held.attemptId,
      isCorrect: false,
      practice: { answerId: held.attemptId, fixed: false, mistakeStatus: "open" },
    });

    await expect(disputeSpokenTake({ takeId: held.attemptId })).resolves.toMatchObject({
      status: "disputed",
    });

    const finished = await finishMistakePractice({
      answerIds: [held.attemptId],
      blockId: block.id,
      ended: true,
      timeZone: TIME_ZONE,
    });

    expect(finished).toMatchObject({ result: { correct: 0, total: 0 }, status: "ready" });

    const [payload, attempts, open] = await Promise.all([
      db.query.studySessionBlocks.findFirst({ where: { id: block.id } }).then(foundRow),
      db.$count(tables.attempts, eq(tables.attempts.userId, user.id)),
      db.query.mistakes.findFirst({ where: { id: mistake.id } }).then(foundRow),
    ]);

    expect(payload.payload).toMatchObject({ uncheckedMistakeIds: [mistake.id] });
    expect({ attempts, status: open.status }).toStrictEqual({ attempts: 0, status: "open" });
  });

  it("finishes a notebook run whose every answer was disputed with nothing counted", async () => {
    const user = await userFixture();
    const { mistake, step } = await spokenMistake(user.id);

    const held = await sayInReplay({
      heard: "How much rent?",
      mistakeId: mistake.id,
      stepId: step.id,
    });

    await disputeSpokenTake({ takeId: held.attemptId });

    await expect(
      finishMistakePractice({ answerIds: [held.attemptId], ended: true, timeZone: TIME_ZONE }),
    ).resolves.toMatchObject({ result: { brainPower: 0, correct: 0, total: 0 }, status: "ready" });
  });

  it("finishes a notebook run, each time it's sent, when another device fixed its held take's mistake first", async () => {
    const user = await userFixture();
    const { mistake, step } = await spokenMistake(user.id);
    const question = { mistakeId: mistake.id, stepId: step.id };
    const held = await sayInReplay({ ...question, heard: MISSED });
    const elsewhere = await sayInReplay({ ...question, heard: SENTENCE });

    expect(elsewhere.practice?.fixed).toBe(true);

    const finish = () =>
      finishMistakePractice({ answerIds: [held.attemptId], ended: true, timeZone: TIME_ZONE });

    await expect(finish()).resolves.toMatchObject({ result: { total: 0 }, status: "ready" });
    await expect(finish()).resolves.toMatchObject({ result: { total: 0 }, status: "ready" });
  });

  it("counts a held replay take when the run's next count names it", async () => {
    const user = await userFixture();
    const { mistake, step } = await spokenMistake(user.id);

    const held = await sayInReplay({
      heard: "How much rent?",
      mistakeId: mistake.id,
      stepId: step.id,
    });

    await expect(
      finishMistakePractice({ answerIds: [held.attemptId], timeZone: TIME_ZONE }),
    ).resolves.toMatchObject({ result: { correct: 0, total: 1 }, status: "ready" });

    await expect(
      db.query.attempts.findFirst({ where: { id: held.attemptId } }).then(foundRow),
    ).resolves.toMatchObject({ evidence: "replay", isCorrect: false });

    await expect(disputeSpokenTake({ takeId: held.attemptId })).resolves.toMatchObject({
      status: "counted",
    });
  });

  it("counts a notebook run the learner left after a held take when the daily sweep counts it", async () => {
    const user = await userFixture();
    const { mistake, step } = await spokenMistake(user.id);
    const held = await sayInReplay({ heard: MISSED, mistakeId: mistake.id, stepId: step.id });

    await db
      .update(tables.spokenTakes)
      .set({ createdAt: new Date(Date.now() - 2 * MS_PER_HOUR) })
      .where(eq(tables.spokenTakes.id, held.attemptId));

    mockSessionFailure(new Error("The daily sweep has no session"));

    let swept = await countAbandonedSpokenTakes();

    while (swept.remaining) {
      // oxlint-disable-next-line no-await-in-loop -- Each batch waits for the last.
      swept = await countAbandonedSpokenTakes();
    }

    await expect(
      db.query.attempts.findFirst({ where: { id: held.attemptId } }).then(foundRow),
    ).resolves.toMatchObject({ evidence: "replay", isCorrect: false });

    await expect(
      db.query.learningEvents.findFirst({ where: { ...MISTAKE_PRACTICE_EVENT, userId: user.id } }),
    ).resolves.toMatchObject({ correctAnswers: 0, incorrectAnswers: 1 });
  });

  it("counts only the takes held past the hour when the daily sweep settles a day block the learner came back to", async () => {
    const user = await userFixture();
    const [first, second] = [await spokenMistake(user.id), await spokenMistake(user.id)];
    mockSession(user.id);

    const session = await studySessionFixture({ userId: user.id });

    const block = await studySessionBlockFixture({
      kind: "review",
      payload: { mistakeIds: [first.mistake.id, second.mistake.id] },
      sessionId: session.id,
      status: "active",
    });

    const left = await sayInReplay({
      blockId: block.id,
      heard: MISSED,
      mistakeId: first.mistake.id,
      stepId: first.step.id,
    });

    await db
      .update(tables.spokenTakes)
      .set({ createdAt: new Date(Date.now() - 2 * MS_PER_HOUR) })
      .where(eq(tables.spokenTakes.id, left.attemptId));

    // Back in the same block, a new wrong take the learner hasn't moved past yet.
    const fresh = await sayInReplay({
      blockId: block.id,
      heard: MISSED,
      mistakeId: second.mistake.id,
      stepId: second.step.id,
    });

    let swept = await countAbandonedSpokenTakes();

    while (swept.remaining) {
      // oxlint-disable-next-line no-await-in-loop -- Each batch waits for the last.
      swept = await countAbandonedSpokenTakes();
    }

    await expect(db.$count(tables.attempts, eq(tables.attempts.id, left.attemptId))).resolves.toBe(
      1,
    );

    await expect(db.$count(tables.attempts, eq(tables.attempts.id, fresh.attemptId))).resolves.toBe(
      0,
    );

    await expect(disputeSpokenTake({ takeId: fresh.attemptId })).resolves.toMatchObject({
      status: "disputed",
    });
  });

  it("settles a day block from the learner's own facts when the daily sweep counts a take left in it", async () => {
    const user = await userFixture();
    const [first, second] = [await spokenMistake(user.id), await spokenMistake(user.id)];
    mockSession(user.id);

    const session = await studySessionFixture({ userId: user.id });

    const block = await studySessionBlockFixture({
      kind: "review",
      payload: { mistakeIds: [first.mistake.id, second.mistake.id] },
      sessionId: session.id,
      status: "active",
    });

    const left = await sayInReplay({
      blockId: block.id,
      heard: MISSED,
      mistakeId: first.mistake.id,
      stepId: first.step.id,
    });

    await db
      .update(tables.spokenTakes)
      .set({ createdAt: new Date(Date.now() - 2 * MS_PER_HOUR) })
      .where(eq(tables.spokenTakes.id, left.attemptId));

    // The sweep answers no request, so nothing it settles may read a session.
    mockSessionFailure(new Error("The daily sweep has no session"));

    let swept = await countAbandonedSpokenTakes();

    while (swept.remaining) {
      // oxlint-disable-next-line no-await-in-loop -- Each batch waits for the last.
      swept = await countAbandonedSpokenTakes();
    }

    await expect(db.$count(tables.attempts, eq(tables.attempts.id, left.attemptId))).resolves.toBe(
      1,
    );

    // The second spoken replay is still to come, and the learner can still be heard.
    await expect(
      db.query.studySessionBlocks.findFirst({ where: { id: block.id } }).then(foundRow),
    ).resolves.toMatchObject({ status: "active" });
  });

  it("counts a 'Say it again' take the learner left over an hour in the daily sweep", async () => {
    const { goal, review, user } = await learnerWithReview();

    const held = await sayReview({
      goalId: goal.id,
      heard: "hent",
      reviewId: review.id,
      roundId: crypto.randomUUID(),
    });

    await db
      .update(tables.spokenTakes)
      .set({ createdAt: new Date(Date.now() - 2 * MS_PER_HOUR) })
      .where(eq(tables.spokenTakes.id, held.attemptId));

    mockSessionFailure(new Error("The daily sweep has no session"));

    let swept = await countAbandonedSpokenTakes();

    while (swept.remaining) {
      // oxlint-disable-next-line no-await-in-loop -- Each batch waits for the last.
      swept = await countAbandonedSpokenTakes();
    }

    await expect(
      db.query.attempts.findFirst({ where: { id: held.attemptId } }).then(foundRow),
    ).resolves.toMatchObject({ isCorrect: false, userId: user.id });

    await expect(
      db.$count(tables.spokenTakes, eq(tables.spokenTakes.id, held.attemptId)),
    ).resolves.toBe(0);
  });

  it("replays a held 'Say it again' take's verdict when its grade wasn't saved, so the round still ends", async () => {
    const { goal, review, user, word } = await learnerWithReview();
    const roundId = crypto.randomUUID();
    const attemptId = crypto.randomUUID();
    const take = { attemptId, goalId: goal.id, reviewId: review.id, roundId };

    // The grade's claim runs out once the take is held, so its final grade isn't saved.
    expireGradeClaimOnceHeld(user.id);

    await expect(sayReview({ ...take, heard: "hent" })).rejects.toThrow("slowDown");

    await db
      .update(tables.workClaims)
      .set({ createdAt: new Date(Date.now() - MS_PER_HOUR) })
      .where(eq(tables.workClaims.userId, user.id));

    // The retry hears the same recording as right; the verdict the learner was shown stands.
    await expect(sayReview({ ...take, heard: word.word })).resolves.toMatchObject({
      isCorrect: false,
    });

    await expect(
      finishPronunciationRound({ input: { goalId: goal.id, timeZone: TIME_ZONE }, roundId }),
    ).resolves.toMatchObject({ result: { correct: 0, total: 1 }, status: "ready" });
  });

  it("grades a notebook take again when its saved grade names no recording, as grades saved before November 28 didn't", async () => {
    const user = await userFixture();
    const { mistake, step } = await spokenMistake(user.id);
    const take = { attemptId: crypto.randomUUID(), mistakeId: mistake.id, stepId: step.id };

    dropNextHeldTake();

    await expect(sayInReplay({ ...take, heard: MISSED })).rejects.toMatchObject({
      cause: { message: "Connection lost" },
    });

    const rewritten = await db
      .update(tables.modelGrades)
      .set({ result: sql`jsonb_build_object('grade', ${tables.modelGrades.result} -> 'grade')` })
      .where(matching.modelGrades({ questionId: step.id, userId: user.id }));

    expect(rewritten.rowCount).toBe(1);

    await expect(sayInReplay({ ...take, heard: MISSED })).resolves.toMatchObject({
      disputeId: expect.any(String),
      isCorrect: false,
    });
  });

  it("defers a disputed pronunciation review until the next local day without counting it", async () => {
    vi.useFakeTimers({ now: new Date("2026-12-05T01:00:00.000Z"), toFake: ["Date"] });

    try {
      const { goal, review, user } = await learnerWithReview({ stage: 2 });
      const roundId = crypto.randomUUID();
      const lastReviewedAt = new Date("2026-11-28T03:00:00.000Z");

      await Promise.all([
        db.update(tables.goals).set({ timezone: TIME_ZONE }).where(eq(tables.goals.id, goal.id)),
        db
          .update(tables.pronunciationReviews)
          .set({ lastReviewedAt })
          .where(eq(tables.pronunciationReviews.id, review.id)),
      ]);

      const held = await sayReview({
        goalId: goal.id,
        heard: "hent",
        reviewId: review.id,
        roundId,
      });

      expect(held).toMatchObject({ disputeId: held.attemptId, isCorrect: false });

      const dispute = () => disputeSpokenTake({ takeId: held.attemptId });
      const loadReviews = () => getPronunciationReviews({ goalId: goal.id });

      const loadReview = () =>
        db.query.pronunciationReviews.findFirst({ where: { id: review.id } }).then(foundRow);

      await expect(dispute()).resolves.toMatchObject({ status: "disputed" });

      const tomorrow = new Date("2026-12-05T03:00:00.000Z");

      await expect(loadReview()).resolves.toMatchObject({
        dueAt: tomorrow,
        lastReviewedAt,
        stage: 2,
      });

      await expect(loadReviews()).resolves.toMatchObject({
        reviews: { nextDay: { count: 1, day: "2026-12-05" }, sentences: [] },
      });

      await expect(
        finishPronunciationRound({ input: { goalId: goal.id, timeZone: TIME_ZONE }, roundId }),
      ).resolves.toStrictEqual({ status: "invalid" });

      await expect(db.$count(tables.attempts, eq(tables.attempts.userId, user.id))).resolves.toBe(
        0,
      );

      vi.setSystemTime(tomorrow);

      await expect(dispute()).resolves.toMatchObject({ status: "disputed" });

      await expect(loadReview()).resolves.toMatchObject({
        dueAt: tomorrow,
        lastReviewedAt,
        stage: 2,
      });

      await expect(loadReviews()).resolves.toMatchObject({
        reviews: { sentences: [{ id: review.id }] },
      });
    } finally {
      vi.useRealTimers();
    }
  });

  it.each([new Date("2099-01-01T00:00:00.000Z"), null])(
    "leaves a pronunciation review untouched when its due date is %s",
    async (dueAt) => {
      const { goal, review } = await learnerWithReview({ stage: 2 });

      const held = await sayReview({
        goalId: goal.id,
        heard: "hent",
        reviewId: review.id,
        roundId: crypto.randomUUID(),
      });

      const scheduled = foundRow(
        await db
          .update(tables.pronunciationReviews)
          .set({ dueAt })
          .where(eq(tables.pronunciationReviews.id, review.id))
          .returning(),
      );

      await expect(disputeSpokenTake({ takeId: held.attemptId })).resolves.toMatchObject({
        status: "disputed",
      });

      await expect(
        db.query.pronunciationReviews.findFirst({ where: { id: review.id } }),
      ).resolves.toStrictEqual(scheduled);
    },
  );

  it("counts a held review take when the word is said again or the round ends", async () => {
    const { goal, review, user } = await learnerWithReview({ stage: 2 });
    const roundId = crypto.randomUUID();

    const first = await sayReview({ goalId: goal.id, heard: "hent", reviewId: review.id, roundId });
    await sayReview({ goalId: goal.id, heard: "hent", reviewId: review.id, roundId });

    await expect(
      db.query.attempts.findFirst({ where: { id: first.attemptId } }).then(foundRow),
    ).resolves.toMatchObject({ isCorrect: false, userId: user.id });

    await expect(
      finishPronunciationRound({ input: { goalId: goal.id, timeZone: TIME_ZONE }, roundId }),
    ).resolves.toMatchObject({ result: { correct: 0, total: 1 }, status: "ready" });

    await expect(
      db.query.pronunciationReviews.findFirst({ where: { id: review.id } }).then(foundRow),
    ).resolves.toMatchObject({ stage: 0 });
  });

  it("counts a guest's held review take toward the account's review of the same word once they sign up", async () => {
    const { goal, review, user, word } = await learnerWithReview({ stage: 2 });
    const account = await userFixture();

    const [kept] = await Promise.all([
      pronunciationReviewFixture({ stage: 3, userId: account.id, wordId: word.id }),
      db
        .update(tables.users)
        .set({ isAnonymous: true })
        .where(eq(tables.users.id, user.id))
        .returning()
        .then(foundRow),
    ]);

    const roundId = crypto.randomUUID();
    const held = await sayReview({ goalId: goal.id, heard: "hent", reviewId: review.id, roundId });

    await linkGuestAccount({ account, guestUserId: user.id });
    mockSession(account.id);

    await expect(
      finishPronunciationRound({ input: { goalId: goal.id, timeZone: TIME_ZONE }, roundId }),
    ).resolves.toMatchObject({ result: { correct: 0, total: 1 }, status: "ready" });

    await expect(
      db.query.attempts.findFirst({ where: { id: held.attemptId } }).then(foundRow),
    ).resolves.toMatchObject({ isCorrect: false, userId: account.id });

    await expect(
      db.query.pronunciationReviews.findFirst({ where: { id: kept.id } }).then(foundRow),
    ).resolves.toMatchObject({ stage: 0 });
  });

  it("counts no review take said after a take that is sent again", async () => {
    const { goal, review, user, word } = await learnerWithReview({ stage: 2 });
    const said = { goalId: goal.id, reviewId: review.id, roundId: crypto.randomUUID() };
    const attemptId = crypto.randomUUID();

    await sayReview({ ...said, attemptId, heard: word.word });
    const held = await sayReview({ ...said, heard: "hent" });
    await sayReview({ ...said, attemptId, heard: word.word });

    await expect(disputeSpokenTake({ takeId: held.attemptId })).resolves.toMatchObject({
      status: "disputed",
    });

    await expect(
      db.$count(tables.attempts, matching.attempts({ id: held.attemptId, userId: user.id })),
    ).resolves.toBe(0);
  });

  it("keeps a held replay take until the write that counts it also schedules its word's review", async () => {
    const user = await userFixture();
    const { mistake, step } = await spokenMistake(user.id);
    const held = await sayInReplay({ heard: MISSED, mistakeId: mistake.id, stepId: step.id });

    const finish = () =>
      finishMistakePractice({ answerIds: [held.attemptId], timeZone: TIME_ZONE });

    // The database drops the request while it reads the sentence the word was missed in.
    beforeNextStatement(/^select .* from "sentences" as "d0"/su, () => {
      throw new Error("Connection lost");
    });

    await expect(finish()).rejects.toMatchObject({ cause: { message: "Connection lost" } });

    await expect(finish()).resolves.toMatchObject({
      result: { correct: 0, total: 1 },
      status: "ready",
    });

    await expect(
      db.$count(tables.pronunciationReviews, eq(tables.pronunciationReviews.userId, user.id)),
    ).resolves.toBe(1);
  });
});

/**
 * The next answer grade's claim is gone by the time it saves, once the learner holds a take, as a
 * grade that ran past its claim: the grade isn't saved, and the claim stays until it expires.
 */
function expireGradeClaimOnceHeld(userId: string) {
  beforeNextStatement(/^insert into "spoken_takes"/u, () => {
    beforeNextStatement(/^delete from "test_out_claims"/u, () =>
      db
        .update(tables.workClaims)
        .set({ createdAt: new Date(Date.now() + MS_PER_HOUR) })
        .where(eq(tables.workClaims.userId, userId)),
    );
  });
}
