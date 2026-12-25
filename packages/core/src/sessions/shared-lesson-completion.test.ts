import { db, foundRow, matching, sql, tables } from "@zoonk/db";
import { goalFixture, planFixture } from "@zoonk/testing/fixtures/goals";
import {
  studySessionBlockFixture,
  studySessionFixture,
} from "@zoonk/testing/fixtures/study-sessions";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it, vi } from "vitest";
import { freezeClock } from "../_test-utils/frozen-clock";
import {
  LEARNER_LOCK,
  holdLearnerLock,
  waitForBlockedStatement,
} from "../_test-utils/learner-lock";
import { setupPlayableLesson } from "../lesson-player/_test-utils/playable-lesson-setup";
import { completeLibraryLesson } from "../lesson-player/complete-library-lesson";
import { startLibraryLesson } from "../lesson-player/start-library-lesson";
import { toBlockPayload } from "./block-payload";

const NOW = new Date("2020-09-28T12:00:00Z");

async function setup() {
  freezeClock();
  vi.setSystemTime(NOW);
  const { lesson, user } = await setupPlayableLesson({ steps: ["explanation", "summary"] });
  const stranger = await userFixture();

  const goals = await Promise.all([
    goalFixture({ timezone: "UTC", userId: user.id }),
    goalFixture({ timezone: "UTC", userId: user.id }),
    goalFixture({ status: "paused", timezone: "UTC", userId: user.id }),
    goalFixture({ timezone: "UTC", userId: stranger.id }),
  ]);

  await Promise.all(
    goals.map((goal) => planFixture({ goalId: goal.id, items: [{ lessonId: lesson.id }] })),
  );

  const sessions = await Promise.all(
    goals.map((goal) => studySessionFixture({ goalId: goal.id, userId: goal.userId })),
  );

  const [source, other, paused, foreign] = sessions;

  if (!source || !other || !paused || !foreign) {
    throw new Error("Missing sessions");
  }

  const future = await studySessionFixture({
    goalId: other.goalId,
    localDate: new Date("2020-09-29"),
    userId: user.id,
  });

  const ended = await studySessionFixture({
    goalId: other.goalId,
    localDate: new Date("2020-09-27"),
    userId: user.id,
  });

  const [
    current,
    skipped,
    futureSkipped,
    pausedSkipped,
    active,
    reinforcement,
    replay,
    history,
    foreignBlock,
  ] = await Promise.all([
    studySessionBlockFixture({
      lessonId: lesson.id,
      sessionId: source.id,
      startedAt: NOW,
      status: "active",
    }),
    studySessionBlockFixture({
      lessonId: lesson.id,
      position: 0,
      sessionId: other.id,
      status: "skipped",
    }),
    studySessionBlockFixture({ lessonId: lesson.id, sessionId: future.id, status: "skipped" }),
    studySessionBlockFixture({ lessonId: lesson.id, sessionId: paused.id, status: "skipped" }),
    studySessionBlockFixture({
      lessonId: lesson.id,
      payload: toBlockPayload({ timing: { activeAt: null, clock: null, elapsedMs: 0 } }),
      position: 1,
      sessionId: other.id,
      startedAt: NOW,
      status: "active",
    }),
    studySessionBlockFixture({
      lessonId: lesson.id,
      payload: toBlockPayload({ reinforcement: true }),
      position: 2,
      sessionId: other.id,
      status: "skipped",
    }),
    studySessionBlockFixture({
      lessonId: lesson.id,
      payload: toBlockPayload({ extra: true }),
      position: 3,
      sessionId: other.id,
      status: "skipped",
    }),
    studySessionBlockFixture({ lessonId: lesson.id, sessionId: ended.id, status: "skipped" }),
    studySessionBlockFixture({ lessonId: lesson.id, sessionId: foreign.id, status: "skipped" }),
  ]);

  return {
    active,
    current,
    foreignBlock,
    futureSkipped,
    history,
    lesson,
    other,
    pausedSkipped,
    reinforcement,
    replay,
    skipped,
    source,
    user,
  };
}

function readBlocks(blocks: readonly { id: string }[]) {
  return Promise.all(
    blocks.map((block) =>
      db.query.studySessionBlocks.findFirst({ where: { id: block.id } }).then(foundRow),
    ),
  );
}

async function expectCarryover(fixture: Awaited<ReturnType<typeof setup>>) {
  const ignored = [fixture.skipped, fixture.futureSkipped, fixture.pausedSkipped];

  await expect(readBlocks(ignored)).resolves.toMatchObject(
    ignored.map(() => ({ brainPower: 0, completedAt: null, status: "skipped" })),
  );

  const kept = [
    fixture.active,
    fixture.reinforcement,
    fixture.replay,
    fixture.history,
    fixture.foreignBlock,
  ];

  await expect(readBlocks(kept)).resolves.toStrictEqual(kept);
}

describe("shared lessons in saved days", () => {
  it("ignores other goals' skipped rows and preserves active work and replays", async () => {
    const fixture = await setup();
    const archived = await goalFixture({ status: "archived", userId: fixture.user.id });

    const archivedPlan = await planFixture({
      goalId: archived.id,
      items: [{ lessonId: fixture.lesson.id }],
    });

    const started = await startLibraryLesson({
      input: { studySessionId: fixture.source.id, timeZone: "UTC" },
      lessonId: fixture.lesson.id,
    });

    if (started.status !== "started") {
      throw new Error(started.status);
    }

    const complete = () =>
      completeLibraryLesson({
        input: { runId: started.run.runId, timeZone: "UTC" },
        lessonId: fixture.lesson.id,
      });

    const lock = holdLearnerLock({
      beforeCommit: (tx) =>
        tx.execute(
          sql`SELECT id FROM study_session_blocks WHERE id = ${fixture.skipped.id}::uuid FOR UPDATE`,
        ),
      userId: fixture.user.id,
    });

    const pid = await lock.pid;
    const outcomes = Promise.all([complete(), complete()]);

    try {
      await waitForBlockedStatement(pid, LEARNER_LOCK);
    } finally {
      lock.release();
      await Promise.all([lock.done, outcomes]);
    }

    await expect(outcomes).resolves.toMatchObject([
      { status: "completed" },
      { status: "completed" },
    ]);

    await expectCarryover(fixture);

    await expect(
      db.query.studySessionBlocks.findFirst({ where: { id: fixture.current.id } }).then(foundRow),
    ).resolves.toMatchObject({ status: "completed" });

    await expect(
      db.query.planItems
        .findFirst({ where: { lessonId: fixture.lesson.id, planId: archivedPlan.id } })
        .then(foundRow),
    ).resolves.toMatchObject({ completedAt: NOW, status: "done" });

    const owed = await db.$count(
      tables.followUps,
      matching.followUps({ kind: "settleSessionDay", userId: fixture.user.id }),
    );

    await complete();

    await expect(
      db.$count(
        tables.followUps,
        matching.followUps({ kind: "settleSessionDay", userId: fixture.user.id }),
      ),
    ).resolves.toBe(owed);

    await expect(
      db.query.dailyProgress.findFirst({ where: { userId: fixture.user.id } }).then(foundRow),
    ).resolves.toMatchObject({ lessonsCompleted: 1 });
  });
});
