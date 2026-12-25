import { db, foundRow } from "@zoonk/db";
import { goalFixture, planFixture, planItemFixture } from "@zoonk/testing/fixtures/goals";
import { learningEventFixture } from "@zoonk/testing/fixtures/learning-events";
import {
  studySessionBlockFixture,
  studySessionFixture,
} from "@zoonk/testing/fixtures/study-sessions";
import { describe, expect, it, vi } from "vitest";
import { freezeClock } from "../_test-utils/frozen-clock";
import { setupPlayableLesson } from "../lesson-player/_test-utils/playable-lesson-setup";
import { completeLibraryLesson } from "../lesson-player/complete-library-lesson";
import { startLibraryLesson } from "../lesson-player/start-library-lesson";
import { startStudyBlock } from "./start-study-block";

/** Two sittings of one session lesson, 31 minutes apart, both still open. */
async function twoSittings() {
  freezeClock();
  const now = new Date("2026-10-13T12:00:00Z");
  vi.setSystemTime(now);
  const { lesson, user } = await setupPlayableLesson({ steps: ["explanation", "summary"] });
  const goal = await goalFixture({ userId: user.id });
  const plan = await planFixture({ goalId: goal.id });
  const item = await planItemFixture({ kind: "lesson", lessonId: lesson.id, planId: plan.id });
  const session = await studySessionFixture({ goalId: goal.id, userId: user.id });

  const block = await studySessionBlockFixture({
    kind: "learn",
    lessonId: lesson.id,
    payload: {
      planItemId: item.id,
      timing: { activeAt: now.toISOString(), clock: null, elapsedMs: 0 },
    },
    sessionId: session.id,
    startedAt: now,
    status: "active",
  });

  await expect(
    startStudyBlock({ blockId: block.id, input: { timeZone: "UTC" }, sessionId: session.id }),
  ).resolves.toMatchObject({ status: "ready" });

  const first = await startLibraryLesson({
    input: { studySessionId: session.id, timeZone: "UTC" },
    lessonId: lesson.id,
  });

  vi.setSystemTime(new Date(now.getTime() + 31 * 60_000));

  const second = await startLibraryLesson({
    input: { studySessionId: session.id, timeZone: "UTC" },
    lessonId: lesson.id,
  });

  if (first.status !== "started" || second.status !== "started") {
    throw new Error("Expected two starts");
  }

  expect(first.run.runId).not.toBe(second.run.runId);

  const complete = (runId: string) =>
    completeLibraryLesson({ input: { runId, timeZone: "UTC" }, lessonId: lesson.id });

  vi.setSystemTime(new Date(now.getTime() + 33 * 60_000));
  return { complete, runIds: [first.run.runId, second.run.runId] as const, session, user };
}

async function creditedSeconds(runIds: readonly string[]) {
  const rows = await db.query.learningEvents.findMany({ where: { id: { in: [...runIds] } } });
  return rows.reduce((sum, row) => sum + row.seconds, 0);
}

describe("session lesson focus settlement", () => {
  it("replays the bound lesson's evidence when a later run finished for another block", async () => {
    freezeClock();
    const now = new Date();
    const { lesson, user } = await setupPlayableLesson({ steps: ["explanation", "summary"] });
    const session = await studySessionFixture({ userId: user.id });

    const block = await studySessionBlockFixture({
      kind: "learn",
      lessonId: lesson.id,
      sessionId: session.id,
    });

    await startStudyBlock({ blockId: block.id, input: { timeZone: "UTC" }, sessionId: session.id });

    const run = await startLibraryLesson({
      input: { studySessionId: session.id, timeZone: "UTC" },
      lessonId: lesson.id,
    });

    if (run.status !== "started") {
      throw new Error(run.status);
    }

    const input = { input: { runId: run.run.runId, timeZone: "UTC" }, lessonId: lesson.id };
    const first = await completeLibraryLesson(input);

    if (first.status !== "completed") {
      throw new Error(first.status);
    }

    vi.setSystemTime(new Date(now.getTime() + 60_000));

    await learningEventFixture({
      brainPower: 73,
      contentIds: { lessonId: lesson.id, studySessionBlockId: crypto.randomUUID() },
      correctAnswers: 9,
      endedAt: new Date(),
      kind: "review",
      seconds: 999,
      userId: user.id,
    });

    await expect(completeLibraryLesson(input)).resolves.toMatchObject({
      completion: {
        studyBlock: { brainPower: first.completion.studyBlock?.brainPower, correct: 0, total: 0 },
      },
      status: "completed",
    });

    await expect(
      db.query.studySessionBlocks.findFirst({ where: { id: block.id } }).then(foundRow),
    ).resolves.toMatchObject({ brainPower: first.completion.brainPower });
  });

  it("credits a session lesson's focused duration once when two of its runs finish at once", async () => {
    const { complete, runIds, user } = await twoSittings();
    const results = await Promise.allSettled(runIds.map((runId) => complete(runId)));

    expect(results.map((result) => result.status)).toStrictEqual(["fulfilled", "fulfilled"]);
    await expect(creditedSeconds(runIds)).resolves.toBe(120);

    await expect(
      db.query.dailyProgress.findFirst({ where: { userId: user.id } }).then(foundRow),
    ).resolves.toMatchObject({ timeSpentSeconds: 120 });
  });

  it("credits a session lesson's focused duration once when its later sitting finishes first", async () => {
    const { complete, runIds } = await twoSittings();
    const [earlier, later] = runIds;

    await expect(complete(later)).resolves.toMatchObject({ status: "completed" });
    await expect(complete(earlier)).resolves.toMatchObject({ status: "completed" });
    await expect(creditedSeconds(runIds)).resolves.toBe(120);
  });
});
