import { prisma } from "@zoonk/db";
import { learningProfileFixture } from "@zoonk/testing/fixtures/learning-profiles";
import {
  studySessionBlockFixture,
  studySessionFixture,
} from "@zoonk/testing/fixtures/study-sessions";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mockSession } from "../_test-utils/mock-session";
import { getFreePlanLimits } from "../entitlements/plan-limits";
import { toProduceBlock } from "../exams/essays/produce-block";
import { getTodayView } from "../view-models/today/get-today-view";
import { getTodayStudySession } from "./_test-utils/open-today";
import { SESSION_NOW, SESSION_TODAY, sessionGoalFixture } from "./_test-utils/session-goal";
import { loadCompletionQueue } from "./_utils/completion-queue";
import { getSessionPageView } from "./get-session-page-view";
import { openStudyBlock } from "./open-block";
import { openStudyDay } from "./open-study-day";
import { startStudyBlock } from "./start-study-block";

async function setup() {
  const user = await userFixture();
  const fixture = await sessionGoalFixture({ userId: user.id });
  await learningProfileFixture({ activeGoalId: fixture.goal.id, userId: user.id });
  mockSession(user.id);

  return { ...fixture, user };
}

function readDay({ goalId, userId }: { goalId: string; userId: string }) {
  return prisma.studySession.findMany({
    include: { blocks: { orderBy: { position: "asc" } } },
    orderBy: { id: "asc" },
    where: { goalId, userId },
  });
}

describe("the narrow session page read", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(SESSION_NOW);
  });

  afterEach(() => vi.useRealTimers());

  it("reports an unopened day without creating a session", async () => {
    const { goal, user } = await setup();

    await expect(getSessionPageView({})).resolves.toMatchObject({
      goal: { id: goal.id, kind: goal.kind },
      status: "unstarted",
    });

    await expect(readDay({ goalId: goal.id, userId: user.id })).resolves.toStrictEqual([]);
  });

  it("reads the actual saved queue and its lessons' readiness without extending the day", async () => {
    const { goal, user } = await setup();
    const opened = await getTodayStudySession({ goalId: goal.id, timeZone: "UTC" });

    if (opened.status !== "ready") {
      throw new Error("Expected the test-owned day to be opened");
    }

    const input = { goalId: goal.id, userId: user.id };
    const before = await readDay(input);
    const result = await getSessionPageView({ goalId: goal.id, timeZone: "UTC" });

    if (result.status !== "ready") {
      throw new Error("Expected the learner's saved session");
    }

    expect(result.goal).toStrictEqual({ id: goal.id, kind: goal.kind });
    expect(result.session.id).toBe(opened.session.id);

    expect(result.session.blocks.map((block) => block.id)).toStrictEqual(
      opened.session.blocks.map((block) => block.id),
    );

    expect(
      result.session.blocks.flatMap((block) => (block.lesson ? [block.lessonId] : [])),
    ).toStrictEqual(
      opened.session.blocks.flatMap((block) =>
        block.kind === "learn" && block.lessonId ? [block.lessonId] : [],
      ),
    );

    await expect(readDay(input)).resolves.toStrictEqual(before);
  });

  it("goes on past new lessons at the lesson cap, and holds one opened by name before any tap", async () => {
    const { goal, user } = await setup();
    const opened = await getTodayStudySession({ goalId: goal.id, timeZone: "UTC" });

    if (opened.status !== "ready") {
      throw new Error("Expected the test-owned day to be opened");
    }

    const [lesson] = opened.session.blocks;

    expect(opened.session.nextBlockId).toBe(lesson?.id);

    await expect(getSessionPageView({ goalId: goal.id, timeZone: "UTC" })).resolves.toMatchObject({
      held: null,
      session: { nextBlockId: lesson?.id },
    });

    await prisma.usageRecord.createMany({
      data: Array.from({ length: getFreePlanLimits().lessonsPer30Days ?? 0 }, () => ({
        countedAt: SESSION_NOW,
        kind: "lessonStart" as const,
        targetId: crypto.randomUUID(),
        userId: user.id,
      })),
    });

    const practice = await studySessionBlockFixture({
      kind: "practice",
      position: opened.session.blocks.length,
      sessionId: opened.session.id,
    });

    await expect(getSessionPageView({ goalId: goal.id, timeZone: "UTC" })).resolves.toMatchObject({
      held: null,
      session: { nextBlockId: practice.id, nextPosition: practice.position },
    });

    await expect(
      getSessionPageView({ blockId: lesson?.id, timeZone: "UTC" }),
    ).resolves.toMatchObject({
      held: {
        limit: { period: "rolling30Days", resource: "lessonStart", tier: "free" },
        status: "limitReached",
      },
      session: { nextBlockId: lesson?.id },
    });
  });

  it("never reveals another learner's goal or creates their day", async () => {
    const { goal, user } = await setup();
    const other = await userFixture();
    mockSession(other.id);

    await expect(getSessionPageView({ goalId: goal.id })).resolves.toStrictEqual({
      status: "notFound",
    });

    await expect(readDay({ goalId: goal.id, userId: user.id })).resolves.toStrictEqual([]);
  });

  it.each([
    {
      after: {
        kind: "checkpoint" as const,
        payload: {
          checkpoint: {
            kind: "boss",
            mock: false,
            passMark: 4,
            phase: 0,
            rematch: false,
            timeLimitMinutes: null,
          },
        },
      },
      lessons: 2,
      name: "a phase challenge behind two lessons",
    },
    {
      after: toProduceBlock({ minutes: 8, taskKey: "policy", title: "Policy", unit: "drill" }),
      lessons: 1,
      name: "a writing drill behind its lesson",
    },
  ])(
    "holds the first capped lesson before $name until free practice is available",
    async ({ after, lessons }) => {
      const { goal, planItems, user } = await setup();
      const lessonIds = planItems.flatMap(({ lessonId }) => lessonId ?? []).slice(0, lessons);

      expect(lessonIds).toHaveLength(lessons);

      const session = await studySessionFixture({
        goalId: goal.id,
        localDate: SESSION_TODAY,
        status: "active",
        userId: user.id,
      });

      const [finished, waiting, [lesson]] = await Promise.all([
        studySessionBlockFixture({ position: 0, sessionId: session.id, status: "completed" }),
        studySessionBlockFixture({ ...after, position: lessons + 1, sessionId: session.id }),
        Promise.all(
          lessonIds.map((lessonId, index) =>
            studySessionBlockFixture({
              kind: "learn",
              lessonId,
              position: index + 1,
              sessionId: session.id,
            }),
          ),
        ),
        prisma.usageRecord.createMany({
          data: Array.from({ length: getFreePlanLimits().lessonsPer30Days ?? 0 }, () => ({
            countedAt: SESSION_NOW,
            kind: "lessonStart" as const,
            targetId: crypto.randomUUID(),
            userId: user.id,
          })),
        }),
      ]);

      if (!lesson) {
        throw new Error("Expected the capped lesson");
      }

      const queue = () =>
        loadCompletionQueue({
          blockId: finished.id,
          sessionId: session.id,
          timeZone: "UTC",
          userId: user.id,
        });

      const page = () => getSessionPageView({ goalId: goal.id, timeZone: "UTC" });
      const today = () => getTodayView({ goalId: goal.id, timeZone: "UTC" });

      const open = () =>
        openStudyBlock({ target: { kind: "next", sessionId: session.id }, timeZone: "UTC" });

      const held = { limit: { resource: "lessonStart" }, status: "limitReached" };

      const blockOpening = (blockId: string) => ({
        opening: { blockId, kind: "session", sessionId: session.id },
        status: "ready",
      });

      await expect(
        startStudyBlock({ blockId: waiting.id, input: { timeZone: "UTC" }, sessionId: session.id }),
      ).resolves.toStrictEqual({ reason: "lessons", status: "earlierFirst" });

      await expect
        .soft(queue())
        .resolves.toMatchObject({
          alternativePosition: null,
          held,
          next: { availability: held, block: { id: lesson.id } },
        });

      await expect
        .soft(page())
        .resolves.toMatchObject({
          held,
          session: { alternativePosition: null, nextBlockId: lesson.id },
          status: "ready",
        });

      await expect
        .soft(today())
        .resolves.toMatchObject({
          status: "ready",
          today: { session: { alternativePosition: null, held, nextBlockId: lesson.id } },
        });

      await expect.soft(open()).resolves.toStrictEqual(blockOpening(lesson.id));

      await expect(
        openStudyDay({
          goalId: goal.id,
          shownDate: "2026-09-30",
          target: { kind: "next", shown: null },
          timeZone: "UTC",
        }),
      ).resolves.toMatchObject({
        opening: { blockId: lesson.id, sessionId: session.id },
        session: { held, nextBlockId: lesson.id },
        status: "opened",
      });

      const { _max } = await prisma.studySessionBlock.aggregate({
        _max: { position: true },
        where: { sessionId: session.id },
      });

      const practice = await studySessionBlockFixture({
        kind: "practice",
        position: (_max.position ?? waiting.position) + 1,
        sessionId: session.id,
      });

      await expect
        .soft(queue())
        .resolves.toMatchObject({
          alternativePosition: practice.position,
          held: null,
          next: { availability: { status: "allowed" }, block: { id: practice.id } },
        });

      await expect
        .soft(page())
        .resolves.toMatchObject({
          held: null,
          session: { alternativePosition: practice.position, nextBlockId: practice.id },
          status: "ready",
        });

      await expect
        .soft(today())
        .resolves.toMatchObject({
          status: "ready",
          today: {
            session: {
              alternativePosition: practice.position,
              held: null,
              nextBlockId: practice.id,
            },
          },
        });

      await expect.soft(open()).resolves.toStrictEqual(blockOpening(practice.id));
    },
  );
});
