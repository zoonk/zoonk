import { and, prisma } from "@zoonk/db";
import { playableLessonFixture } from "@zoonk/testing/fixtures/playable-lessons";
import { countDatabaseStatements } from "@zoonk/testing/statement-counter";
import { describe, expect, it, vi } from "vitest";
import { freezeClock } from "../_test-utils/frozen-clock";
import { mockAccountSession } from "../_test-utils/mock-session";
import { getLearnerSummary } from "../learner/summary/get-learner-summary";
import { completeLibraryLesson } from "../lesson-player/complete-library-lesson";
import { startLibraryLesson } from "../lesson-player/start-library-lesson";
import { getBuddyStatus } from "../milestones/get-buddy-status";
import { changeGoalPath } from "../plans/change-goal-plan";
import { decidePathChange } from "../plans/path/decide-path-change";
import { getStudiedToday } from "../progress/get-studied-today";
import { getToday } from "../view-models/today/get-today";
import { pathGoalFixture, pick } from "./_test-utils/path-goal";
import { answerLessonCheck, expectStudy } from "./_test-utils/play-stop";
import { startStop } from "./start-stop";

const HOME = "Etc/GMT+12";
const AWAY = "Pacific/Kiritimati";

async function readDay(goalId: string, timeZone: string) {
  const { result, writes } = await countDatabaseStatements(() => getToday({ goalId, timeZone }));

  expect(writes).toBe(0);

  if (result.status !== "ready") {
    throw new Error(result.status);
  }

  return result.today;
}

describe("the day Today opens", () => {
  it("previews travel without saving, then keeps the day started even on a second device", async () => {
    freezeClock();
    vi.setSystemTime(new Date("2026-11-08T16:00:00Z"));
    const { goal, plan } = await pathGoalFixture({ goal: { timezone: HOME } });
    const today = await readDay(goal.id, AWAY);
    const saved = () => prisma.orm.public.Goal.where({ id: goal.id }).firstOrThrow();

    expect(today.week.today).toBe("2026-11-09");
    expect(today.dayEndsAt).toBe(Date.parse("2026-11-09T10:00:00Z"));
    await expect(saved()).resolves.toMatchObject({ timezone: HOME });

    const next = expectStudy(today.next);
    const input = { goalId: goal.id, timeZone: AWAY };

    await expect(startStop({ ...input, stopKey: "gone" })).resolves.toMatchObject({
      status: "changed",
    });

    await expect(saved()).resolves.toMatchObject({ timezone: HOME });

    const started = await startStop({ ...input, stopKey: pick(next.block.stops, 0).key });

    expect(started).toMatchObject({ status: "started" });
    await expect(saved()).resolves.toMatchObject({ timezone: AWAY });

    await expect(
      prisma.orm.public.Plan.where({ id: plan.id }).firstOrThrow(),
    ).resolves.toMatchObject({ inputVersion: plan.inputVersion, version: plan.version });

    await expect(
      prisma.orm.public.StudySession.where({ goalId: goal.id }).all(),
    ).resolves.toMatchObject([{ localDate: new Date("2026-11-09T00:00:00Z") }]);

    const other = await readDay(goal.id, HOME);

    expect(other.week.today).toBe(today.week.today);
  });

  it("keeps the day shown after a lesson outside the path, including Zu and the tab badge", async () => {
    freezeClock();
    vi.setSystemTime(new Date("2026-11-08T16:00:00Z"));
    const { goal, user } = await pathGoalFixture({ goal: { timezone: HOME } });
    mockAccountSession({ user });
    const before = await readDay(goal.id, AWAY);
    const { lesson } = await playableLessonFixture({ steps: ["explanation", "summary"] });
    const lessonId = lesson.id;
    const started = await startLibraryLesson({ input: { timeZone: AWAY }, lessonId });

    if (started.status !== "started") {
      throw new Error(started.status);
    }

    const other = await readDay(goal.id, HOME);

    expect(other.week.today).toBe(before.week.today);

    vi.setSystemTime(new Date("2026-11-08T16:05:00Z"));

    await completeLibraryLesson({ input: { runId: started.run.runId, timeZone: AWAY }, lessonId });

    const after = await readDay(goal.id, AWAY);
    const day = { goalId: goal.id, localDate: before.week.today };

    expect(after.week.today).toBe(before.week.today);
    expect(after.week.days[0]).toMatchObject({ date: before.week.today, studied: true });
    await expect(getLearnerSummary(AWAY)).resolves.toMatchObject({ day });
    await expect(getStudiedToday(AWAY)).resolves.toBe(true);

    await expect(getBuddyStatus({ timeZone: AWAY })).resolves.toMatchObject({
      buddy: { today: day },
    });
  });

  it("credits a library lesson after midnight where the learner started it", async () => {
    freezeClock();
    vi.setSystemTime(new Date("2026-12-12T23:50:00Z"));
    const timeZone = "Europe/London";
    const { goal, user } = await pathGoalFixture({ goal: { timezone: "America/New_York" } });
    mockAccountSession({ user });
    const { lesson, steps } = await playableLessonFixture({ steps: ["check"] });
    const lessonId = lesson.id;

    const before = await readDay(goal.id, timeZone);

    expect(before.dayEndsAt).toBe(Date.parse("2026-12-13T00:00:00Z"));

    const runId = await answerLessonCheck({ lessonId, steps, timeZone });

    vi.setSystemTime(new Date("2026-12-13T00:05:00Z"));
    const finish = () => completeLibraryLesson({ input: { runId, timeZone }, lessonId });

    await expect(finish()).resolves.toMatchObject({ status: "completed" });

    await finish();

    await expect(
      prisma.orm.public.DailyProgress.where((row) =>
        and(row.lessonsCompleted.gt(0), row.userId.eq(user.id)),
      ).all(),
    ).resolves.toMatchObject([{ date: new Date("2026-12-13T00:00:00Z"), lessonsCompleted: 1 }]);

    const today = await readDay(goal.id, timeZone);

    expect(today.week.today).toBe("2026-12-13");
    expect(today.dayEndsAt).toBe(Date.parse("2026-12-14T00:00:00Z"));
  });

  it("opens just one local day when devices in different zones start together", async () => {
    freezeClock();
    vi.setSystemTime(new Date("2026-11-08T16:00:00Z"));
    const { goal } = await pathGoalFixture({ goal: { timezone: HOME } });
    const today = await readDay(goal.id, AWAY);
    const { block } = expectStudy(today.next);
    const stop = { goalId: goal.id, stopKey: pick(block.stops, 0).key };

    const results = await Promise.all([
      startStop({ ...stop, timeZone: HOME }),
      startStop({ ...stop, timeZone: AWAY }),
    ]);

    expect(results.some(({ status }) => status === "started")).toBe(true);

    const saved = await prisma.orm.public.Goal.where({ id: goal.id }).firstOrThrow();
    const date = saved.timezone === HOME ? "2026-11-08" : "2026-11-09";

    await expect(
      prisma.orm.public.StudySession.where({ goalId: goal.id }).all(),
    ).resolves.toMatchObject([{ localDate: new Date(date) }]);
  });

  it("keeps Undo available when a start saves a missing zone after a plan edit", async () => {
    freezeClock();
    vi.setSystemTime(new Date("2026-11-08T16:00:00Z"));
    const { goal, plan } = await pathGoalFixture({ goal: { timezone: null } });
    const goalId = goal.id;

    const edit = await changeGoalPath({
      goalId,
      input: {
        operations: [{ amount: "more", kind: "setPractice", until: null }],
        timeZone: "UTC",
      },
    });

    if (edit.status !== "applied") {
      throw new Error(edit.status);
    }

    expect(edit.change.canUndo).toBe(true);

    const today = await readDay(goalId, AWAY);
    const next = expectStudy(today.next);
    const first = pick(next.block.stops, 0);

    await expect(startStop({ goalId, stopKey: first.key, timeZone: AWAY })).resolves.toMatchObject({
      status: "started",
    });

    await expect(
      decidePathChange({
        changeId: edit.change.id,
        decision: { status: "undone", timeZone: AWAY },
        goalId,
      }),
    ).resolves.toMatchObject({ change: { status: "undone" }, status: "updated" });

    await expect(
      prisma.orm.public.Plan.where({ id: plan.id }).firstOrThrow(),
    ).resolves.not.toMatchObject({ settings: { practice: { amount: "more" } } });

    await expect(
      prisma.orm.public.Goal.where({ id: goalId }).firstOrThrow(),
    ).resolves.toMatchObject({ timezone: AWAY });
  });

  it("credits a Sunday lesson once on Monday at local midnight, even on replay", async () => {
    freezeClock();
    vi.setSystemTime(new Date("2026-11-09T02:45:00Z"));
    const timeZone = "America/Sao_Paulo";
    const { goal, chapters } = await pathGoalFixture({ goal: { timezone: timeZone } });
    const { lesson, steps } = pick(pick(chapters, 0).rows, 0);
    const sunday = await readDay(goal.id, timeZone);

    expect(sunday.week.today).toBe("2026-11-08");
    expect(sunday.dayEndsAt).toBe(Date.parse("2026-11-09T03:00:00Z"));

    const started = await startStop({ goalId: goal.id, stopKey: `lesson:${lesson.id}`, timeZone });

    if (started.status !== "started" || started.opening.kind !== "lesson") {
      throw new Error("Expected the lesson to start");
    }

    const runId = await answerLessonCheck({
      lessonId: lesson.id,
      sessionId: started.opening.sessionId,
      steps,
    });

    vi.setSystemTime(new Date("2026-11-09T03:00:00Z"));
    const finish = () => completeLibraryLesson({ input: { runId, timeZone }, lessonId: lesson.id });

    await expect(finish()).resolves.toMatchObject({ status: "completed" });

    await finish();
    const monday = await readDay(goal.id, HOME);

    expect(monday.week).toMatchObject({ daysStudied: 1, today: "2026-11-09" });
    expect(monday.week.days[0]).toMatchObject({ date: "2026-11-09", studied: true });

    await expect(
      prisma.orm.public.DailyProgress.where((row) =>
        and(row.lessonsCompleted.gt(0), row.userId.eq(goal.userId)),
      ).all(),
    ).resolves.toMatchObject([{ date: new Date("2026-11-09T00:00:00Z"), lessonsCompleted: 1 }]);
  });
});
