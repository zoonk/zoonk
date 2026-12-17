import { prisma } from "@zoonk/db";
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
import { decidePathChange } from "../plans/decide-plan-change";
import { getStudiedToday } from "../progress/get-studied-today";
import { getToday } from "../view-models/today/get-today";
import { answerLessonCheck, expectSet } from "./_test-utils/play-stop";
import { pick, setGoalFixture } from "./_test-utils/set-goal";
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
    const { goal, plan } = await setGoalFixture({ goal: { timezone: HOME } });
    const today = await readDay(goal.id, AWAY);
    const saved = () => prisma.goal.findUniqueOrThrow({ where: { id: goal.id } });

    expect(today.week.today).toBe("2026-11-09");
    expect(today.dayEndsAt).toBe(Date.parse("2026-11-09T10:00:00Z"));
    await expect(saved()).resolves.toMatchObject({ timezone: HOME });

    const next = expectSet(today.next);
    const input = { goalId: goal.id, setId: next.set.id, timeZone: AWAY };

    await expect(startStop({ ...input, stopKey: "gone" })).resolves.toMatchObject({
      status: "changed",
    });

    await expect(saved()).resolves.toMatchObject({ timezone: HOME });

    const started = await startStop({ ...input, stopKey: pick(next.set.stops, 0).key });

    expect(started).toMatchObject({ status: "started" });
    await expect(saved()).resolves.toMatchObject({ timezone: AWAY });

    await expect(prisma.plan.findUniqueOrThrow({ where: { id: plan.id } })).resolves.toMatchObject({
      inputVersion: plan.inputVersion,
      version: plan.version,
    });

    await expect(
      prisma.studySession.findMany({ where: { goalId: goal.id } }),
    ).resolves.toMatchObject([{ localDate: new Date("2026-11-09T00:00:00Z") }]);

    const other = await readDay(goal.id, HOME);

    expect(other.week.today).toBe(today.week.today);
  });

  it("keeps the day shown after a lesson outside the set, including Zu and the tab badge", async () => {
    freezeClock();
    vi.setSystemTime(new Date("2026-11-08T16:00:00Z"));
    const { goal, user } = await setGoalFixture({ goal: { timezone: HOME } });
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
    const { goal, user } = await setGoalFixture({ goal: { timezone: "America/New_York" } });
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
      prisma.dailyProgress.findMany({ where: { lessonsCompleted: { gt: 0 }, userId: user.id } }),
    ).resolves.toMatchObject([{ date: new Date("2026-12-13T00:00:00Z"), lessonsCompleted: 1 }]);

    const today = await readDay(goal.id, timeZone);

    expect(today.week.today).toBe("2026-12-13");
    expect(today.dayEndsAt).toBe(Date.parse("2026-12-14T00:00:00Z"));
  });

  it("opens just one local day when devices in different zones start together", async () => {
    freezeClock();
    vi.setSystemTime(new Date("2026-11-08T16:00:00Z"));
    const { goal } = await setGoalFixture({ goal: { timezone: HOME } });
    const today = await readDay(goal.id, AWAY);
    const { set } = expectSet(today.next);
    const stop = { goalId: goal.id, setId: set.id, stopKey: pick(set.stops, 0).key };

    const results = await Promise.all([
      startStop({ ...stop, timeZone: HOME }),
      startStop({ ...stop, timeZone: AWAY }),
    ]);

    expect(results.some(({ status }) => status === "started")).toBe(true);

    const saved = await prisma.goal.findUniqueOrThrow({ where: { id: goal.id } });
    const date = saved.timezone === HOME ? "2026-11-08" : "2026-11-09";

    await expect(
      prisma.studySession.findMany({ where: { goalId: goal.id } }),
    ).resolves.toMatchObject([{ localDate: new Date(date) }]);
  });

  it("keeps Undo available when a start saves a missing zone after a plan edit", async () => {
    freezeClock();
    vi.setSystemTime(new Date("2026-11-08T16:00:00Z"));
    const { goal, plan } = await setGoalFixture({ goal: { timezone: null } });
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
    const next = expectSet(today.next);
    const first = pick(next.set.stops, 0);

    await expect(
      startStop({ goalId, setId: next.set.id, stopKey: first.key, timeZone: AWAY }),
    ).resolves.toMatchObject({ status: "started" });

    await expect(
      decidePathChange({
        changeId: edit.change.id,
        decision: { status: "undone", timeZone: AWAY },
        goalId,
      }),
    ).resolves.toMatchObject({ change: { status: "undone" }, status: "updated" });

    await expect(
      prisma.plan.findUniqueOrThrow({ where: { id: plan.id } }),
    ).resolves.not.toMatchObject({ settings: { practice: { amount: "more" } } });

    await expect(prisma.goal.findUniqueOrThrow({ where: { id: goalId } })).resolves.toMatchObject({
      timezone: AWAY,
    });
  });

  it("credits a Sunday lesson once on Monday at local midnight, even on replay", async () => {
    freezeClock();
    vi.setSystemTime(new Date("2026-11-09T02:45:00Z"));
    const timeZone = "America/Sao_Paulo";
    const { goal, chapters } = await setGoalFixture({ goal: { timezone: timeZone } });
    const { lesson, steps } = pick(pick(chapters, 0).rows, 0);
    const sunday = await readDay(goal.id, timeZone);

    expect(sunday.week.today).toBe("2026-11-08");
    expect(sunday.dayEndsAt).toBe(Date.parse("2026-11-09T03:00:00Z"));

    const setId = expectSet(sunday.next).set.id;

    const started = await startStop({
      goalId: goal.id,
      setId,
      stopKey: `lesson:${lesson.id}`,
      timeZone,
    });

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
      prisma.dailyProgress.findMany({
        where: { lessonsCompleted: { gt: 0 }, userId: goal.userId },
      }),
    ).resolves.toMatchObject([{ date: new Date("2026-11-09T00:00:00Z"), lessonsCompleted: 1 }]);
  });
});
