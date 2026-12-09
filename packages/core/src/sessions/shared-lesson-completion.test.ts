import { prisma } from "@zoonk/db";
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
import { startStudyBlock } from "./start-study-block";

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
    goals.map((goal) =>
      studySessionFixture({
        goalId: goal.id,
        startedAt: NOW,
        status: "active",
        userId: goal.userId,
      }),
    ),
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
    status: "completed",
    userId: user.id,
  });

  const [
    current,
    pending,
    futurePending,
    pausedPending,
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
      status: "pending",
    }),
    studySessionBlockFixture({ lessonId: lesson.id, sessionId: future.id, status: "pending" }),
    studySessionBlockFixture({ lessonId: lesson.id, sessionId: paused.id, status: "pending" }),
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
      status: "pending",
    }),
    studySessionBlockFixture({
      lessonId: lesson.id,
      payload: toBlockPayload({ extra: true }),
      position: 3,
      sessionId: other.id,
      status: "pending",
    }),
    studySessionBlockFixture({ lessonId: lesson.id, sessionId: ended.id, status: "pending" }),
    studySessionBlockFixture({ lessonId: lesson.id, sessionId: foreign.id, status: "pending" }),
  ]);

  return {
    active,
    current,
    foreignBlock,
    futurePending,
    history,
    lesson,
    other,
    pausedPending,
    pending,
    reinforcement,
    replay,
    source,
    user,
  };
}

function readBlocks(blocks: readonly { id: string }[]) {
  return Promise.all(
    blocks.map((block) => prisma.studySessionBlock.findUniqueOrThrow({ where: { id: block.id } })),
  );
}

async function expectCarryover(fixture: Awaited<ReturnType<typeof setup>>) {
  const ignored = [fixture.pending, fixture.futurePending, fixture.pausedPending];

  await expect(readBlocks(ignored)).resolves.toMatchObject(
    ignored.map(() => ({ brainPower: 0, completedAt: null, status: "pending" })),
  );

  const kept = [
    fixture.active,
    fixture.reinforcement,
    fixture.replay,
    fixture.history,
    fixture.foreignBlock,
  ];

  await expect(readBlocks(kept)).resolves.toStrictEqual(kept);

  await expect(
    startStudyBlock({ blockId: fixture.pending.id, input: {}, sessionId: fixture.other.id }),
  ).resolves.toStrictEqual({ status: "notFound" });
}

describe("shared lessons in saved days", () => {
  it("ignores other goals' pending rows and preserves active work and replays", async () => {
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
        tx.$queryRaw`SELECT id FROM study_session_blocks WHERE id = ${fixture.pending.id}::uuid FOR UPDATE`,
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
      prisma.studySessionBlock.findUniqueOrThrow({ where: { id: fixture.current.id } }),
    ).resolves.toMatchObject({ status: "completed" });

    await expect(
      prisma.planItem.findFirstOrThrow({
        where: { lessonId: fixture.lesson.id, planId: archivedPlan.id },
      }),
    ).resolves.toMatchObject({ completedAt: NOW, status: "done" });

    const owed = await prisma.followUp.count({
      where: { kind: "settleSessionDay", userId: fixture.user.id },
    });

    await complete();

    await expect(
      prisma.followUp.count({ where: { kind: "settleSessionDay", userId: fixture.user.id } }),
    ).resolves.toBe(owed);

    await expect(
      prisma.dailyProgress.findFirstOrThrow({ where: { userId: fixture.user.id } }),
    ).resolves.toMatchObject({ lessonsCompleted: 1 });
  });
});
