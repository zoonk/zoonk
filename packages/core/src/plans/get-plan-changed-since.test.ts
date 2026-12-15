import { prisma } from "@zoonk/db";
import { courseFixture } from "@zoonk/testing/fixtures/courses";
import { goalFixture, planFixture, planItemFixture } from "@zoonk/testing/fixtures/goals";
import { libraryLessonFixture } from "@zoonk/testing/fixtures/library-lessons";
import {
  studySessionBlockFixture,
  studySessionFixture,
} from "@zoonk/testing/fixtures/study-sessions";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it, vi } from "vitest";
import { mockSession } from "../_test-utils/mock-session";
import { getPlanChangedSince } from "./get-plan-changed-since";

const AFTER_READ_MS = 5000;

async function setup() {
  const user = await userFixture();
  const goal = await goalFixture({ userId: user.id });

  const [plan, planned, stopLesson, session] = await Promise.all([
    planFixture({ goalId: goal.id }),
    libraryLessonFixture({ title: "Being written" }),
    libraryLessonFixture({ title: "Today's stop" }),
    studySessionFixture({ goalId: goal.id, userId: user.id }),
  ]);

  const [item, stop] = await Promise.all([
    planItemFixture({ lessonId: planned.id, planId: plan.id }),
    studySessionBlockFixture({ lessonId: stopLesson.id, position: 0, sessionId: session.id }),
  ]);

  mockSession(user.id);

  return {
    goal,
    item,
    plan,
    planned,
    readAt: Date.now() + AFTER_READ_MS,
    session,
    stop,
    stopLesson,
  };
}

function afterRead(readAt: number) {
  vi.setSystemTime(readAt + AFTER_READ_MS);
}

describe(getPlanChangedSince, () => {
  it("sees a Focus test control written on the goal after the read", async () => {
    const { goal, readAt } = await setup();

    vi.useFakeTimers({ toFake: ["Date"] });
    afterRead(readAt);

    await prisma.goal.update({
      data: { details: { focusTest: { pausedAt: new Date().toISOString() } } },
      where: { id: goal.id },
    });

    vi.useRealTimers();

    await expect(
      getPlanChangedSince({ goalId: goal.id, since: readAt, watch: "plan" }),
    ).resolves.toStrictEqual({ changed: true, status: "ready" });
  });

  it("sees a lesson in the plan written after the read", async () => {
    const { goal, planned, readAt } = await setup();

    vi.useFakeTimers({ toFake: ["Date"] });
    afterRead(readAt);
    await prisma.lesson.update({ data: { contentStatus: "completed" }, where: { id: planned.id } });
    vi.useRealTimers();

    await expect(
      getPlanChangedSince({ goalId: goal.id, since: readAt, watch: "plan" }),
    ).resolves.toStrictEqual({ changed: true, status: "ready" });
  });

  it("sees a re-plan and an item that moved after the read", async () => {
    const first = await setup();
    const second = await setup();

    vi.useFakeTimers({ toFake: ["Date"] });
    afterRead(Math.max(first.readAt, second.readAt));

    await Promise.all([
      prisma.plan.update({ data: { version: { increment: 1 } }, where: { id: first.plan.id } }),
      prisma.planItem.update({ data: { status: "done" }, where: { id: second.item.id } }),
    ]);

    vi.useRealTimers();

    mockSession(first.goal.userId);

    await expect(
      getPlanChangedSince({ goalId: first.goal.id, since: first.readAt, watch: "plan" }),
    ).resolves.toStrictEqual({ changed: true, status: "ready" });

    mockSession(second.goal.userId);

    await expect(
      getPlanChangedSince({ goalId: second.goal.id, since: second.readAt, watch: "plan" }),
    ).resolves.toStrictEqual({ changed: true, status: "ready" });
  });

  it("sees today's session when its stops change or a stop's lesson is written", async () => {
    const first = await setup();
    const second = await setup();

    vi.useFakeTimers({ toFake: ["Date"] });
    afterRead(Math.max(first.readAt, second.readAt));

    const lesson = await libraryLessonFixture({ title: "Landed" });

    await Promise.all([
      studySessionBlockFixture({ lessonId: lesson.id, position: 1, sessionId: first.session.id }),
      prisma.lesson.update({
        data: { contentStatus: "completed" },
        where: { id: second.stopLesson.id },
      }),
    ]);

    vi.useRealTimers();

    mockSession(first.goal.userId);

    await expect(
      getPlanChangedSince({ goalId: first.goal.id, since: first.readAt, watch: "today" }),
    ).resolves.toStrictEqual({ changed: true, status: "ready" });

    mockSession(second.goal.userId);

    await expect(
      getPlanChangedSince({ goalId: second.goal.id, since: second.readAt, watch: "today" }),
    ).resolves.toStrictEqual({ changed: true, status: "ready" });
  });

  it.each(["primary", "secondary"])(
    "sees a %s course update even when the plan stayed unchanged",
    async (kind) => {
      const [user, course] = await Promise.all([
        userFixture(),
        courseFixture({ outlineStatus: "running" }),
      ]);

      const goal = await goalFixture({
        primaryCourseId: kind === "primary" ? course.id : null,
        userId: user.id,
      });

      await planFixture({
        goalId: goal.id,
        graph: {
          phases: [{ name: "Basics" }],
          skills: [
            {
              courseIds: kind === "secondary" ? [crypto.randomUUID(), course.id] : [],
              lessons: 1,
              name: "Export",
              phase: 0,
              skillId: crypto.randomUUID(),
            },
          ],
        },
      });

      mockSession(user.id);
      const readAt = Date.now() + AFTER_READ_MS;

      vi.useFakeTimers({ toFake: ["Date"] });
      afterRead(readAt);

      await prisma.course.updateMany({
        data: { outlineStatus: "completed" },
        where: { id: course.id },
      });

      vi.useRealTimers();

      await expect(
        getPlanChangedSince({ goalId: goal.id, since: readAt, watch: "today" }),
      ).resolves.toStrictEqual({ changed: true, status: "ready" });
    },
  );

  it("leaves today's session out when watching only the plan", async () => {
    const { goal, readAt, session } = await setup();

    vi.useFakeTimers({ toFake: ["Date"] });
    afterRead(readAt);
    const lesson = await libraryLessonFixture({ title: "Landed" });
    await studySessionBlockFixture({ lessonId: lesson.id, position: 1, sessionId: session.id });
    vi.useRealTimers();

    await expect(
      getPlanChangedSince({ goalId: goal.id, since: readAt, watch: "plan" }),
    ).resolves.toStrictEqual({ changed: false, status: "ready" });

    await expect(
      getPlanChangedSince({ goalId: goal.id, since: readAt, watch: "today" }),
    ).resolves.toStrictEqual({ changed: true, status: "ready" });
  });

  it("sees the learner's ask go stale after the read, so Today stops saying their lessons are coming", async () => {
    const { goal, plan, readAt } = await setup();
    const askedAt = new Date(readAt - 60_000);

    await prisma.plan.update({
      data: { lessonsAskedAt: askedAt, updatedAt: askedAt },
      where: { id: plan.id },
    });

    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(readAt + 10 * 60_000);

    const whileFresh = await getPlanChangedSince({
      goalId: goal.id,
      since: readAt,
      watch: "today",
    });

    vi.setSystemTime(readAt + 15 * 60_000);

    const onceStale = await getPlanChangedSince({ goalId: goal.id, since: readAt, watch: "today" });

    vi.useRealTimers();

    expect(whileFresh).toStrictEqual({ changed: false, status: "ready" });
    expect(onceStale).toStrictEqual({ changed: true, status: "ready" });
  });

  it("never answers about another learner's goal", async () => {
    const { goal, readAt } = await setup();
    const stranger = await userFixture();
    mockSession(stranger.id);

    await expect(
      getPlanChangedSince({ goalId: goal.id, since: readAt, watch: "today" }),
    ).resolves.toStrictEqual({ status: "notFound" });
  });

  it("refuses a visitor without a session", async () => {
    const { goal, readAt } = await setup();
    mockSession(null);

    await expect(
      getPlanChangedSince({ goalId: goal.id, since: readAt, watch: "today" }),
    ).resolves.toStrictEqual({ status: "unauthorized" });
  });
});
