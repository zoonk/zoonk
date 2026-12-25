import { createHash } from "node:crypto";
import { db, eq, foundRow, matching, sql, tables } from "@zoonk/db";
import { lockLearner } from "@zoonk/db/learner-writes";
import { beforeNextStatement } from "@zoonk/testing/before-next-statement";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { asAnotherRequest } from "@zoonk/testing/one-connection-per-transaction";
import { MS_PER_HOUR, toUTCMidnight } from "@zoonk/utils/date";
import { revalidateTag } from "next/cache";
import { assert, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { runDeferredWork } from "../_test-utils/deferred-work";
import { mockSession, mockSessionFailure } from "../_test-utils/mock-session";
import { trackServerEvent } from "../analytics/server";
import { getUserProgressCacheTag } from "../cache/tags";
import { lessonRunFixture } from "../lesson-player/_test-utils/lesson-run-fixture";
import { checkLessonStep } from "../lesson-player/check-lesson-step";
import { completeLibraryLesson } from "../lesson-player/complete-library-lesson";
import { getLessonVisit, hasStartedLesson } from "../lesson-player/get-lesson-progress";
import { startLibraryLesson } from "../lesson-player/start-library-lesson";
import {
  AUDIO,
  SENTENCE,
  TIME_ZONE,
  dropNextHeldTake,
  sayInLesson,
  spokenLesson,
} from "./_test-utils/spoken-takes";
import { holdSpokenTake } from "./_utils/held-takes";
import { disputeSpokenTake } from "./dispute-spoken-take";
import { countAbandonedSpokenTakes } from "./spoken-take-sweeps";

const MISSED = "How much is the hent?";

async function learnerInLesson(count = 1) {
  const [{ lesson, skill, steps }, learner] = await Promise.all([
    spokenLesson(count),
    userFixture(),
  ]);

  mockSession(learner.id);
  const run = await lessonRunFixture({ lessonId: lesson.id, userId: learner.id });
  return { learner, lesson, run, skill, steps };
}

function typeRightAnswer({
  attemptId,
  runId,
  stepId,
}: {
  attemptId?: string;
  runId: string;
  stepId: string;
}) {
  return checkLessonStep({
    input: {
      answer: { kind: "spokenAnswer", text: SENTENCE },
      attemptId,
      durationMs: 2400,
      runId,
      timeZone: TIME_ZONE,
    },
    stepId,
  });
}

async function learnerRows(userId: string) {
  const [attempts, mistakes, reviews, takes] = await Promise.all([
    db.query.attempts.findMany({ orderBy: { answeredAt: "asc" }, where: { userId } }),
    db.query.mistakes.findMany({ where: { userId } }),
    db.query.pronunciationReviews.findMany({ where: { userId } }),
    db.query.spokenTakes.findMany({ where: { userId } }),
  ]);

  return { attempts, mistakes, reviews, takes };
}

describe("held lesson takes", () => {
  beforeEach(() => {
    vi.mocked(trackServerEvent).mockClear();
  });

  it("holds a wrong take instead of counting it, and counts a right one at once", async () => {
    const { learner, steps } = await learnerInLesson(2);
    const [first, second] = steps;
    assert(first && second);

    const wrong = await sayInLesson({ heard: MISSED, stepId: first.id });

    expect(wrong).toMatchObject({ disputeId: wrong.attemptId, isCorrect: false });

    const { attempts, mistakes, reviews, takes } = await learnerRows(learner.id);

    expect({ attempts, mistakes, reviews }).toStrictEqual({
      attempts: [],
      mistakes: [],
      reviews: [],
    });

    expect(takes).toMatchObject([
      {
        audioSha256: createHash("sha256").update(AUDIO.bytes).digest("hex"),
        disputedAt: null,
        id: wrong.attemptId,
        lessonId: first.lessonId,
        mediaType: "audio/webm",
        questionId: first.id,
        surface: "lesson",
        targetText: SENTENCE,
        transcript: MISSED,
      },
    ]);

    const right = await sayInLesson({ heard: SENTENCE, stepId: second.id });

    expect(right).toMatchObject({ disputeId: null, isCorrect: true });

    await expect(
      db.query.attempts.findFirst({ where: { id: right.attemptId } }).then(foundRow),
    ).resolves.toMatchObject({ isCorrect: true, stepId: second.id });
  });

  it("answers a retried wrong take with the same hold and never holds it twice", async () => {
    const { learner, steps } = await learnerInLesson();
    const [step] = steps;
    assert(step);
    const attemptId = crypto.randomUUID();

    const first = await sayInLesson({ attemptId, heard: MISSED, stepId: step.id });
    const retried = await sayInLesson({ attemptId, heard: MISSED, stepId: step.id });

    expect(retried).toStrictEqual(first);

    await expect(
      db.$count(tables.spokenTakes, eq(tables.spokenTakes.userId, learner.id)),
    ).resolves.toBe(1);

    await expect(
      db.$count(tables.usageRecords, matching.usageRecords({ kind: "assist", userId: learner.id })),
    ).resolves.toBe(1);
  });

  it("counts a held take at the time it was said when the learner answers the next screen", async () => {
    const { learner, run, skill, steps } = await learnerInLesson(2);
    const [first, second] = steps;
    assert(first && second);

    const held = await sayInLesson({ heard: MISSED, stepId: first.id });
    const take = foundRow(await db.query.spokenTakes.findFirst({ where: { id: held.attemptId } }));

    await typeRightAnswer({ runId: run.id, stepId: second.id });

    const { attempts, mistakes, reviews, takes } = await learnerRows(learner.id);

    expect(takes).toStrictEqual([]);

    expect(attempts).toMatchObject([
      {
        answer: { kind: "spoken", transcript: MISSED },
        durationMs: 2400,
        id: held.attemptId,
        isCorrect: false,
        skillId: skill.id,
        stepId: first.id,
      },
      { isCorrect: true, stepId: second.id },
    ]);

    // Counted as said: before the next answer, not when the next answer arrived.
    expect(attempts[0]?.answeredAt.getTime()).toBeLessThanOrEqual(take.createdAt.getTime());

    expect(mistakes).toMatchObject([
      { snapshot: { answer: MISSED, correctAnswer: SENTENCE, format: "spoken" }, stepId: first.id },
    ]);

    expect(reviews).toHaveLength(1);
    expect(reviews[0]?.dueAt?.getTime()).toBeGreaterThan(take.createdAt.getTime());
  });

  it("counts no take held after an answer when that answer is sent again", async () => {
    const { learner, run, steps } = await learnerInLesson(2);
    const [first, second] = steps;
    assert(first && second);
    const attemptId = crypto.randomUUID();

    await typeRightAnswer({ attemptId, runId: run.id, stepId: first.id });
    const held = await sayInLesson({ heard: MISSED, stepId: second.id });
    await typeRightAnswer({ attemptId, runId: run.id, stepId: first.id });

    await expect(disputeSpokenTake({ takeId: held.attemptId })).resolves.toMatchObject({
      status: "disputed",
    });

    await expect(
      db.$count(tables.attempts, matching.attempts({ id: held.attemptId, userId: learner.id })),
    ).resolves.toBe(0);
  });

  it("keeps a held take until the write that counts it also schedules its word's review", async () => {
    const { learner, run, steps } = await learnerInLesson(2);
    const [first, second] = steps;
    assert(first && second);

    const held = await sayInLesson({ heard: MISSED, stepId: first.id });

    // The database drops the request while it reads the sentence the word was missed in.
    beforeNextStatement(/^select .* from "sentences" as "d0"/su, () => {
      throw new Error("Connection lost");
    });

    await expect(typeRightAnswer({ runId: run.id, stepId: second.id })).rejects.toMatchObject({
      cause: { message: "Connection lost" },
    });

    await typeRightAnswer({ runId: run.id, stepId: second.id });

    const { attempts, reviews, takes } = await learnerRows(learner.id);

    expect(takes).toStrictEqual([]);
    expect(attempts.map((attempt) => attempt.id)).toContain(held.attemptId);
    expect(reviews).toHaveLength(1);
  });

  it("counts no take held after a retried take first arrived", async () => {
    const { steps } = await learnerInLesson(2);
    const [first, second] = steps;
    assert(first && second);
    const attemptId = crypto.randomUUID();

    // The database drops the first try after its grade is saved, before its take is held.
    dropNextHeldTake();

    await expect(sayInLesson({ attemptId, heard: MISSED, stepId: first.id })).rejects.toMatchObject(
      { cause: { message: "Connection lost" } },
    );

    const later = await sayInLesson({ heard: MISSED, stepId: second.id });
    await sayInLesson({ attemptId, heard: MISSED, stepId: first.id });

    await expect(disputeSpokenTake({ takeId: later.attemptId })).resolves.toMatchObject({
      status: "disputed",
    });
  });

  it("counts a held take before the next spoken take in the lesson", async () => {
    const { learner, steps } = await learnerInLesson(2);
    const [first, second] = steps;
    assert(first && second);

    const held = await sayInLesson({ heard: MISSED, stepId: first.id });
    await sayInLesson({ heard: SENTENCE, stepId: second.id });

    const { attempts, takes } = await learnerRows(learner.id);

    expect(takes).toStrictEqual([]);

    expect(attempts.map((attempt) => [attempt.id, attempt.isCorrect])).toStrictEqual([
      [held.attemptId, false],
      [expect.any(String), true],
    ]);
  });

  it("counts a held take before resuming the lesson, which then shows it answered", async () => {
    const { learner, lesson, run, steps } = await learnerInLesson();
    const [step] = steps;
    assert(step);

    const held = await sayInLesson({ heard: MISSED, stepId: step.id });

    const resumed = await startLibraryLesson({
      input: { runId: run.id, timeZone: TIME_ZONE },
      lessonId: lesson.id,
    });

    assert(resumed.status === "started");

    expect(resumed.run.answers).toMatchObject([
      { isCorrect: false, result: { checked: true }, stepId: step.id },
    ]);

    await expect(
      db.query.attempts.findFirst({ where: { id: held.attemptId } }).then(foundRow),
    ).resolves.toMatchObject({ userId: learner.id });
  });

  it("leaves a held take to the open run when a resume or an answer is refused", async () => {
    const { learner, lesson, steps } = await learnerInLesson(2);
    const [step, next] = steps;
    assert(step && next);

    const held = await sayInLesson({ heard: MISSED, stepId: step.id });

    const ended = await lessonRunFixture({
      endedAt: new Date(),
      lessonId: lesson.id,
      userId: learner.id,
    });

    const resume = (runId: string) =>
      startLibraryLesson({ input: { runId, timeZone: TIME_ZONE }, lessonId: lesson.id });

    await expect(resume(crypto.randomUUID())).resolves.toStrictEqual({ status: "notFound" });
    await expect(resume(ended.id)).resolves.toStrictEqual({ status: "notFound" });

    await expect(typeRightAnswer({ runId: ended.id, stepId: next.id })).resolves.toStrictEqual({
      status: "runEnded",
    });

    await expect(disputeSpokenTake({ takeId: held.attemptId })).resolves.toMatchObject({
      status: "disputed",
    });
  });

  it("counts the last held take before the lesson's completion reads its answers", async () => {
    const { learner, lesson, run, steps } = await learnerInLesson();
    const [step] = steps;
    assert(step);

    await sayInLesson({ heard: MISSED, stepId: step.id });

    const completed = await completeLibraryLesson({
      input: { runId: run.id, timeZone: TIME_ZONE },
      lessonId: lesson.id,
    });

    expect(completed).toMatchObject({
      completion: { correctCount: 0, incorrectCount: 1 },
      status: "completed",
    });

    await expect(
      db.$count(tables.spokenTakes, eq(tables.spokenTakes.userId, learner.id)),
    ).resolves.toBe(0);
  });

  it("counts no take held in a newer run when a finished run's completion is sent again", async () => {
    const { learner, lesson, run, steps } = await learnerInLesson();
    const [step] = steps;
    assert(step);
    const completion = { input: { runId: run.id, timeZone: TIME_ZONE }, lessonId: lesson.id };

    await sayInLesson({ heard: MISSED, stepId: step.id });

    await expect(completeLibraryLesson(completion)).resolves.toMatchObject({ status: "completed" });

    await lessonRunFixture({ lessonId: lesson.id, userId: learner.id });
    const held = await sayInLesson({ heard: MISSED, stepId: step.id });
    assert(held.disputeId);

    await expect(completeLibraryLesson(completion)).resolves.toMatchObject({ status: "completed" });

    await expect(disputeSpokenTake({ takeId: held.disputeId })).resolves.toMatchObject({
      status: "disputed",
    });
  });

  it("restores a disputed take as answered without a verdict, so it isn't asked again", async () => {
    const { lesson, run, steps } = await learnerInLesson(2);
    const [first, second] = steps;
    assert(first && second);

    const held = await sayInLesson({ heard: MISSED, stepId: first.id });
    await disputeSpokenTake({ takeId: held.attemptId });
    await typeRightAnswer({ runId: run.id, stepId: second.id });

    const resumed = await startLibraryLesson({
      input: { runId: run.id, timeZone: TIME_ZONE },
      lessonId: lesson.id,
    });

    assert(resumed.status === "started", JSON.stringify(resumed));

    expect(resumed.run.answers).toMatchObject([
      {
        answer: null,
        isCorrect: false,
        result: {
          answerText: MISSED,
          checked: false,
          correctAnswer: SENTENCE,
          disputed: true,
          isCorrect: false,
        },
        stepId: first.id,
      },
      { isCorrect: true, result: { checked: true }, stepId: second.id },
    ]);

    expect(resumed.run.answers[1]?.result).not.toHaveProperty("disputed");
  });

  it("opens the lesson page past a held take with its wrong verdict and leaves it held", async () => {
    const { learner, lesson, run, steps } = await learnerInLesson(2);
    const [first] = steps;
    assert(first);

    const visit = () => getLessonVisit({ lessonId: lesson.id });

    await expect(visit()).resolves.toMatchObject({ resume: [] });
    await expect(hasStartedLesson({ lessonId: lesson.id })).resolves.toBe(false);

    vi.mocked(revalidateTag).mockClear();
    const held = await sayInLesson({ heard: MISSED, stepId: first.id });

    const { resume } = await visit();

    expect(resume).toMatchObject([
      {
        answer: null,
        isCorrect: false,
        result: {
          answerText: MISSED,
          checked: true,
          correctAnswer: SENTENCE,
          isCorrect: false,
          savedMistake: false,
          score: held.score,
        },
        stepId: first.id,
      },
    ]);

    expect(resume[0]?.result).not.toHaveProperty("disputed");
    expect(resume[0]?.result).not.toHaveProperty("disputeId");
    expect(revalidateTag).toHaveBeenCalledWith(getUserProgressCacheTag(learner.id), { expire: 0 });
    await expect(hasStartedLesson({ lessonId: lesson.id })).resolves.toBe(true);

    await expect(learnerRows(learner.id)).resolves.toMatchObject({
      attempts: [],
      mistakes: [],
      reviews: [],
      takes: [{ disputedAt: null, id: held.attemptId }],
    });

    const continued = await startLibraryLesson({
      input: { runId: run.id, timeZone: TIME_ZONE },
      lessonId: lesson.id,
    });

    assert(continued.status === "started");

    expect(continued.run.answers).toStrictEqual(resume);
  });

  it("opens the lesson page past a disputed take, as resuming does, and offers to continue it", async () => {
    const { learner, lesson, run, steps } = await learnerInLesson(2);
    const [first] = steps;
    assert(first);

    const held = await sayInLesson({ heard: MISSED, stepId: first.id });

    vi.mocked(revalidateTag).mockClear();
    await disputeSpokenTake({ takeId: held.attemptId });

    expect(revalidateTag).toHaveBeenCalledWith(getUserProgressCacheTag(learner.id), { expire: 0 });

    const { resume } = await getLessonVisit({ lessonId: lesson.id });

    expect(resume).toMatchObject([
      { answer: null, isCorrect: false, result: { disputed: true }, stepId: first.id },
    ]);

    await expect(hasStartedLesson({ lessonId: lesson.id })).resolves.toBe(true);

    const resumed = await startLibraryLesson({
      input: { runId: run.id, timeZone: TIME_ZONE },
      lessonId: lesson.id,
    });

    assert(resumed.status === "started", JSON.stringify(resumed));

    expect(resumed.run.answers).toStrictEqual(resume);
  });

  it("leaves memory, the notebook, reviews, language evidence and the score as if the disputed take was never said", async () => {
    const { lesson, skill, steps } = await spokenLesson(2);
    const [first, second] = steps;
    assert(first && second);

    async function playLesson({ dispute }: { dispute: boolean }) {
      const learner = await userFixture();
      mockSession(learner.id);
      const run = await lessonRunFixture({ lessonId: lesson.id, userId: learner.id });

      if (dispute) {
        const held = await sayInLesson({ heard: MISSED, stepId: first!.id });
        const disputed = await disputeSpokenTake({ takeId: held.attemptId });
        assert(disputed.status === "disputed");
      }

      await typeRightAnswer({ runId: run.id, stepId: second!.id });

      const completed = await completeLibraryLesson({
        input: { runId: run.id, timeZone: TIME_ZONE },
        lessonId: lesson.id,
      });

      assert(completed.status === "completed");

      const [attempts, mistakes, reviews, memory, levels] = await Promise.all([
        db.$count(tables.attempts, eq(tables.attempts.userId, learner.id)),
        db.$count(tables.mistakes, eq(tables.mistakes.userId, learner.id)),
        db.$count(tables.pronunciationReviews, eq(tables.pronunciationReviews.userId, learner.id)),
        db.query.learnerSkills.findMany({
          columns: { lapses: true, reps: true, state: true },
          where: { skillId: skill.id, userId: learner.id },
        }),
        db.query.languageSkillLevels.findMany({
          columns: { skill: true, windowCorrect: true, windowTotal: true },
          orderBy: { skill: "asc" },
          where: { userId: learner.id },
        }),
      ]);

      const { brainPower, correctCount, incorrectCount } = completed.completion;

      return {
        attempts,
        levels,
        memory,
        mistakes,
        reviews,
        score: { brainPower, correctCount, incorrectCount },
      };
    }

    const disputed = await playLesson({ dispute: true });
    const neverSaid = await playLesson({ dispute: false });

    expect(disputed).toStrictEqual(neverSaid);
    expect(neverSaid.attempts).toBe(1);
  });

  it("counts a take nobody moved past within an hour in the daily sweep, without an app's platform", async () => {
    const { learner, steps } = await learnerInLesson();
    const [step] = steps;
    assert(step);

    const held = await sayInLesson({ heard: MISSED, stepId: step.id });
    const flush = runDeferredWork();

    // The sweep answers no request, so nothing it counts may read a session.
    mockSessionFailure(new Error("The daily sweep has no session"));

    await countAbandonedSpokenTakes();

    await expect(
      db.$count(tables.spokenTakes, eq(tables.spokenTakes.id, held.attemptId)),
    ).resolves.toBe(1);

    await db
      .update(tables.spokenTakes)
      .set({ createdAt: new Date(Date.now() - 2 * MS_PER_HOUR) })
      .where(eq(tables.spokenTakes.id, held.attemptId));

    const swept = await countAbandonedSpokenTakes();
    await flush();

    expect(swept.counted).toBeGreaterThanOrEqual(1);

    await expect(
      db.$count(tables.spokenTakes, eq(tables.spokenTakes.id, held.attemptId)),
    ).resolves.toBe(0);

    await expect(
      db.query.attempts.findFirst({ where: { id: held.attemptId } }).then(foundRow),
    ).resolves.toMatchObject({ isCorrect: false, userId: learner.id });

    const learnerEvents = vi
      .mocked(trackServerEvent)
      .mock.calls.filter(([event]) => event.distinctId === learner.id);

    expect(learnerEvents.length).toBeGreaterThan(0);
    expect(learnerEvents.every(([event]) => event.shared?.platform === null)).toBe(true);
  });

  it("holds nothing again when a retry's grade arrives while the take counts", async () => {
    const { learner, steps } = await learnerInLesson();
    const [step] = steps;
    assert(step);

    const held = await sayInLesson({ heard: MISSED, stepId: step.id });
    const take = foundRow(await db.query.spokenTakes.findFirst({ where: { id: held.attemptId } }));
    let retry: Promise<unknown> = Promise.resolve();

    await db.transaction(async (tx) => {
      await lockLearner(tx, { userId: learner.id });
      await tx.delete(tables.spokenTakes).where(eq(tables.spokenTakes.id, take.id));

      retry = asAnotherRequest(() =>
        holdSpokenTake({
          ...take,
          context: z.record(z.string(), z.json()).parse(take.context),
          recording: { audioSha256: take.audioSha256, mediaType: take.mediaType },
          saidAt: take.createdAt,
          words: z.array(z.record(z.string(), z.json())).parse(take.words),
        }),
      );

      await vi.waitFor(() => expect(asAnotherRequest(waitingOnALock)).resolves.toBe(true));

      const answeredAt = new Date();

      await tx
        .insert(tables.attempts)
        .values({
          answer: { text: MISSED },
          answeredAt,
          durationMs: 2400,
          fromLesson: true,
          hour: answeredAt.getUTCHours(),
          id: take.id,
          isCorrect: false,
          localDate: toUTCMidnight(answeredAt),
          stepId: step.id,
          userId: learner.id,
          weekday: answeredAt.getUTCDay(),
        });
    });

    await expect(retry).resolves.toBe("counted");

    await expect(db.$count(tables.spokenTakes, eq(tables.spokenTakes.id, take.id))).resolves.toBe(
      0,
    );
  });
});

/** Whether another connection is waiting on a row the test's transaction holds. */
async function waitingOnALock(): Promise<boolean> {
  const [waiting] = (
    await db.execute<{ count: bigint }>(sql`
    SELECT count(*) FROM pg_stat_activity
    WHERE datname = current_database() AND wait_event_type = 'Lock' AND pid <> pg_backend_pid()
  `)
  ).rows;

  return (waiting?.count ?? 0n) > 0n;
}
