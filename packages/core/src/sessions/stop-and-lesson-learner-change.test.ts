import { found, prisma, queryRows, sql } from "@zoonk/db";
import { goalFixture, planFixture } from "@zoonk/testing/fixtures/goals";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { waitForBlockedStatement } from "../_test-utils/learner-lock";
import {
  setupPlayableLesson,
  stepOfKind,
} from "../lesson-player/_test-utils/playable-lesson-setup";
import { checkLessonStep } from "../lesson-player/check-lesson-step";
import { completeLibraryLesson } from "../lesson-player/complete-library-lesson";
import { startLibraryLesson } from "../lesson-player/start-library-lesson";
import { SESSION_NOW } from "./_test-utils/session-goal";

async function playLessonInPlan() {
  const { lesson, skill, steps, user } = await setupPlayableLesson({ steps: ["check"] });
  const goal = await goalFixture({ timezone: "UTC", userId: user.id });

  const {
    items: [planItem],
  } = await planFixture({ goalId: goal.id, items: [{ lessonId: lesson.id, skillId: skill.id }] });

  const started = await startLibraryLesson({ input: { timeZone: "UTC" }, lessonId: lesson.id });
  const runId = started.status === "started" ? started.run.runId : "";

  await checkLessonStep({
    input: {
      answer: { kind: "check", optionId: "likely" },
      durationMs: 4000,
      runId,
      timeZone: "UTC",
    },
    stepId: stepOfKind(steps, "check").id,
  });

  const complete = () =>
    completeLibraryLesson({ input: { runId, timeZone: "UTC" }, lessonId: lesson.id });

  return { complete, planItemId: planItem?.id ?? "" };
}

describe("stop and lesson writes", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(SESSION_NOW);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("keeps a test-out that takes the lesson's last item while the check-off waits", async () => {
    const { complete, planItemId } = await playLessonInPlan();

    const held = Promise.withResolvers<number>();
    const release = Promise.withResolvers<null>();

    const testOut = prisma.transaction(async (tx) => {
      await found(
        tx.orm.public.PlanItem.where({ id: planItemId }).updateAll({ status: "testedOut" }),
      );

      const [backend] = await queryRows(
        sql`SELECT pg_backend_pid() AS pid`,
        { pid: "pg/int4@1" },
        tx,
      );

      held.resolve(backend?.pid ?? 0);
      await release.promise;
    });

    const pid = await held.promise;
    const completed = complete();

    try {
      await waitForBlockedStatement(pid, /plan_items/u);
    } finally {
      release.resolve(null);
      await testOut;
    }

    await expect(completed).resolves.toMatchObject({ status: "completed" });

    await expect(
      prisma.orm.public.PlanItem.where({ id: planItemId }).firstOrThrow(),
    ).resolves.toMatchObject({ status: "testedOut" });
  });
});
