import { prisma } from "@zoonk/db";
import { learningProfileFixture } from "@zoonk/testing/fixtures/learning-profiles";
import { studySessionBlockFixture } from "@zoonk/testing/fixtures/study-sessions";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { countDatabaseStatements } from "@zoonk/testing/statement-counter";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mockSession } from "../_test-utils/mock-session";
import { planLibraryFixture, unplannedGoalFixture } from "../plans/_test-utils/plan-library";
import { createGoalPlan } from "../plans/create-goal-plan";
import { getTodayStudySession } from "./_test-utils/open-today";
import { followPlanChangeToday } from "./_utils/refresh-day-session";
import { STUDY_SESSION_INCLUDE } from "./_utils/study-session-access";
import { getSessionPageView } from "./get-session-page-view";

const NOW = new Date("2026-09-30T12:00:00Z");

async function setupCompletionWindow() {
  const [user, library] = await Promise.all([
    userFixture(),
    planLibraryFixture({ skills: [{ lessons: 12 }] }),
  ]);

  const { goal, plan } = await unplannedGoalFixture({
    dailyMinutes: 12,
    settings: { startDate: "2026-09-30" },
    timezone: "UTC",
    userId: user.id,
  });

  await createGoalPlan({ goalId: goal.id, graph: library.graph });
  await learningProfileFixture({ activeGoalId: goal.id, userId: user.id });
  mockSession(user.id);
  const opened = await getTodayStudySession({ goalId: goal.id, timeZone: "UTC" });

  if (opened.status !== "ready") {
    throw new Error("Expected a built study day");
  }

  const day = opened.session;
  const lessonIds = day.blocks.flatMap((block) => block.lessonId ?? []);

  await prisma.$transaction([
    prisma.studySessionBlock.updateMany({
      data: { completedAt: NOW, startedAt: NOW, status: "completed" },
      where: { sessionId: day.id },
    }),
    prisma.studySession.update({
      data: { startedAt: NOW, status: "active" },
      where: { id: day.id },
    }),
    prisma.planItem.updateMany({
      data: { completedAt: NOW, status: "done" },
      where: { lessonId: { in: lessonIds }, planId: plan.id },
    }),
    prisma.goal.update({ data: { dailyMinutes: 30 }, where: { id: goal.id } }),
    prisma.plan.update({ data: { version: { increment: 1 } }, where: { id: plan.id } }),
    prisma.planItem.updateMany({
      data: { scheduledFor: day.localDate },
      where: { kind: "lesson", planId: plan.id, status: "todo" },
    }),
  ]);

  const session = await prisma.studySession.findUniqueOrThrow({
    include: STUDY_SESSION_INCLUDE,
    where: { id: day.id },
  });

  expect(session.status).toBe("active");
  expect(session.blocks.length).toBeGreaterThan(0);
  expect(session.blocks.every((block) => block.status === "completed")).toBe(true);

  return { goal, session, user };
}

async function waitForSessionWriter(holderPid: number) {
  await expect
    .poll(
      async () => prisma.$queryRaw<{ pid: number }[]>`
        SELECT pid FROM pg_stat_activity
        WHERE datname = current_database() AND ${holderPid} = ANY(pg_blocking_pids(pid))
          AND query ~* 'study_session(s|_blocks).*FOR (NO KEY )?UPDATE'
      `,
      { interval: 10, timeout: 4000 },
    )
    .not.toHaveLength(0);
}

async function changeDuringRefresh<T>({
  startBlockId,
  refresh,
  sessionId,
  waitForLock = true,
}: {
  startBlockId?: string;
  refresh: () => Promise<T>;
  sessionId: string;
  waitForLock?: boolean;
}) {
  const ready = Promise.withResolvers<number>();
  const complete = Promise.withResolvers<null>();

  const held = prisma.$transaction(
    async (tx) => {
      if (startBlockId) {
        await tx.$queryRaw`
          SELECT id FROM study_session_blocks
          WHERE session_id = ${sessionId}::uuid ORDER BY id FOR UPDATE
        `;
      }

      await tx.$queryRaw`
        SELECT id FROM study_sessions WHERE id = ${sessionId}::uuid FOR NO KEY UPDATE
      `;

      const [connection] = await tx.$queryRaw<{ pid: number }[]>`SELECT pg_backend_pid() AS pid`;
      ready.resolve(connection?.pid ?? 0);
      await complete.promise;

      if (startBlockId) {
        await tx.studySessionBlock.update({
          data: { startedAt: NOW, status: "active" },
          where: { id: startBlockId },
        });
      } else {
        await tx.studySession.update({
          data: { endedAt: NOW, status: "completed" },
          where: { id: sessionId },
        });
      }
    },
    { timeout: 12_000 },
  );

  const completing = Promise.allSettled([held]);
  void held.catch(ready.reject);
  const holderPid = await ready.promise;
  const refreshing = Promise.allSettled([refresh()]);

  try {
    // A read finishes while completion owns the row; only a writer requests that lock.
    await (waitForLock ? waitForSessionWriter(holderPid) : refreshing);
  } finally {
    complete.resolve(null);
    await completing;
    await refreshing;
  }

  const [completion] = await completing;
  const [result] = await refreshing;

  expect(completion?.status).toBe("fulfilled");

  if (result?.status !== "fulfilled") {
    throw new Error("Expected refresh to finish", {
      cause: result?.status === "rejected" ? result.reason : undefined,
    });
  }

  return result.value;
}

describe("day refresh races a completed parent with unchanged finished blocks", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(NOW);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("reopens the freshly completed day when the learner's change adds work", async () => {
    const { goal, session, user } = await setupCompletionWindow();

    const result = await changeDuringRefresh({
      refresh: () =>
        followPlanChangeToday({
          goalId: goal.id,
          localDate: session.localDate,
          timeZone: "UTC",
          userId: user.id,
        }),
      sessionId: session.id,
    });

    expect(result).toBe("rebuilt");

    const refreshed = await prisma.studySession.findUniqueOrThrow({
      include: STUDY_SESSION_INCLUDE,
      where: { id: session.id },
    });

    expect(refreshed.blocks.some((block) => block.status === "pending")).toBe(true);

    expect(refreshed.blocks.filter((block) => block.status === "completed")).toStrictEqual(
      session.blocks,
    );

    expect(refreshed.endedAt).toStrictEqual(NOW);
    expect(refreshed.status).toBe("active");
  });

  it("leaves the queue unchanged when a block starts while refresh waits for its lock", async () => {
    const { goal, session, user } = await setupCompletionWindow();

    const block = await studySessionBlockFixture({
      estimatedMinutes: 1,
      payload: { extra: true },
      position: Math.max(...session.blocks.map((entry) => entry.position)) + 1,
      sessionId: session.id,
    });

    const result = await changeDuringRefresh({
      refresh: () =>
        followPlanChangeToday({
          goalId: goal.id,
          localDate: session.localDate,
          timeZone: "UTC",
          userId: user.id,
        }),
      sessionId: session.id,
      startBlockId: block.id,
    });

    expect(result).toBe("kept");

    const blocks = await prisma.studySessionBlock.findMany({
      orderBy: { position: "asc" },
      where: { sessionId: session.id },
    });

    expect(blocks.slice(0, -1)).toStrictEqual(session.blocks);

    expect(blocks.at(-1)).toMatchObject({
      id: block.id,
      payload: block.payload,
      position: block.position,
      startedAt: NOW,
      status: "active",
    });
  });

  it("reads around concurrent completion without appending newly available lessons", async () => {
    const { goal, session } = await setupCompletionWindow();

    const during = await changeDuringRefresh({
      refresh: () =>
        countDatabaseStatements(() => getSessionPageView({ goalId: goal.id, timeZone: "UTC" })),
      sessionId: session.id,
      waitForLock: false,
    });

    expect(during.writes).toBe(0);

    expect(during.result).toMatchObject({
      session: { id: session.id, status: "active" },
      status: "ready",
    });

    const completed = await prisma.studySession.findUniqueOrThrow({
      include: STUDY_SESSION_INCLUDE,
      where: { id: session.id },
    });

    expect(completed).toMatchObject({ endedAt: NOW, status: "completed" });
    expect(completed.blocks).toStrictEqual(session.blocks);
    expect(completed.plannedMinutes).toBe(session.plannedMinutes);
    expect(completed.planVersion).toBe(session.planVersion);

    const after = await countDatabaseStatements(() =>
      getSessionPageView({ goalId: goal.id, timeZone: "UTC" }),
    );

    expect(after.writes).toBe(0);

    expect(after.result).toMatchObject({
      session: { id: session.id, status: "completed" },
      status: "ready",
    });

    await expect(
      prisma.studySession.findUniqueOrThrow({
        include: STUDY_SESSION_INCLUDE,
        where: { id: session.id },
      }),
    ).resolves.toStrictEqual(completed);
  });
});
