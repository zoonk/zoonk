import { db, eq, foundRow, tables } from "@zoonk/db";
import { mistakeFixture } from "@zoonk/testing/fixtures/learner";
import { MS_PER_DAY, MS_PER_HOUR } from "@zoonk/utils/date";
import { describe, expect, it, vi } from "vitest";
import { freezeClock } from "../_test-utils/frozen-clock";
import { mistakeShowing, pickInMistake } from "../_test-utils/shown-choice";
import { createLessonQuestion } from "../lesson-questions/create-lesson-question";
import { answerMistakePractice } from "../mistakes/answer-mistake-practice";
import { finishMistakePractice } from "../mistakes/finish-mistake-practice";
import { claimStudyReminder, readStudyReminderDelivery } from "../reminders/send-study-reminders";
import { loadGoalMissions } from "../sessions/missions/goal-missions";
import { PATH_NOW, PATH_TODAY, PATH_ZONE, pathGoalFixture, pick } from "./_test-utils/path-goal";
import { playLesson, startedStop } from "./_test-utils/play-stop";
import { loadGoalNext } from "./_utils/goal-agenda";

const REMINDER_ENDS = new Date(PATH_NOW.getTime() + 3 * MS_PER_HOUR);

function setClock() {
  freezeClock();
  vi.setSystemTime(PATH_NOW);
}

async function readMissions(goalId: string) {
  const goal = foundRow(await db.query.goals.findFirst({ where: { id: goalId } }));
  const next = await loadGoalNext({ goal, now: new Date() });

  if (!next) {
    throw new Error("Expected the goal to have something next");
  }

  const missions = await loadGoalMissions({ goal, next, now: new Date() });
  return missions.map(({ kind, status }) => `${kind}: ${status}`);
}

describe("the day's missions of a goal on a path", () => {
  it("are picked from the goal's real block, saved by its first start, and done by the lesson it finishes", async () => {
    setClock();
    const { chapters, goal, lessons } = await pathGoalFixture();
    const before = await readMissions(goal.id);

    expect(before).toContain("somethingNew: todo");

    await expect(
      db.$count(tables.studySessions, eq(tables.studySessions.goalId, goal.id)),
    ).resolves.toBe(0);

    const first = pick(lessons, 0);

    await startedStop({ goalId: goal.id, stopKey: `lesson:${first.id}` });

    await expect(readMissions(goal.id)).resolves.toStrictEqual(before);

    const finished = await playLesson({
      lessonId: first.id,
      steps: pick(pick(chapters, 0).rows, 0).steps,
    });

    expect(finished).toMatchObject({ status: "completed" });
    await expect(readMissions(goal.id)).resolves.toContain("somethingNew: done");
  });

  it("save the day when its first activity is a question to the buddy", async () => {
    // The database's own clock dates a question.
    const { goal, lessons } = await pathGoalFixture();

    const asked = await createLessonQuestion({
      input: {
        context: { kind: "lesson" },
        question: "Why does this work?",
        requestId: crypto.randomUUID(),
      },
      target: { kind: "lesson", lessonId: pick(lessons, 0).id },
    });

    expect(asked).toMatchObject({ missionMoment: { completed: ["askBuddy"] }, status: "created" });
    await expect(readMissions(goal.id)).resolves.toContain("askBuddy: done");

    await expect(
      db.query.studySessions.findMany({ where: { goalId: goal.id } }),
    ).resolves.toMatchObject([{ missions: { source: "path" } }]);
  });
});

describe("a study reminder for a goal on a path", () => {
  it("names the goal's real next stop, says to go on once it's started, and stays quiet after a lesson", async () => {
    setClock();
    const { chapters, goal, lessons, user } = await pathGoalFixture();
    const first = pick(lessons, 0);
    const claim = { endsAt: REMINDER_ENDS, localDate: PATH_TODAY };

    await db
      .insert(tables.studyReminders)
      .values({
        emailOn: true,
        enabledAt: new Date(PATH_NOW.getTime() - MS_PER_DAY),
        locale: "en",
        time: "13:00",
        userId: user.id,
      });

    const read = () =>
      readStudyReminderDelivery({ channel: "email", claim, now: new Date(), userId: user.id });

    await expect(read()).resolves.toMatchObject({
      message: { goalId: goal.id, next: { kind: "lesson", title: first.title }, situation: "next" },
    });

    await startedStop({ goalId: goal.id, stopKey: `lesson:${first.id}` });

    // A learner who started a moment ago is studying, so the reminder waits; later it says to go on.
    await expect(read()).resolves.toBeNull();

    vi.setSystemTime(new Date(PATH_NOW.getTime() + MS_PER_HOUR));

    await expect(read()).resolves.toMatchObject({
      message: { next: { kind: "lesson", title: first.title }, situation: "continue" },
    });

    await playLesson({ lessonId: first.id, steps: pick(pick(chapters, 0).rows, 0).steps });

    await expect(claimStudyReminder({ now: new Date(), userId: user.id })).resolves.toMatchObject({
      status: "skipped",
    });
  });
});

describe("a notebook run's Up next", () => {
  it("is what comes next in the run's goal, or the learner's open goal, once the run has ended", async () => {
    setClock();
    const { goal, lessons, skills, user } = await pathGoalFixture();

    const item = foundRow(
      await db.query.items.findFirst({ where: { skillId: pick(skills, 0).id } }),
    );

    const mistake = await mistakeFixture({
      createdAt: new Date(PATH_NOW.getTime() - MS_PER_DAY),
      itemId: item.id,
      skillId: item.skillId,
      userId: user.id,
    });

    const answered = await answerMistakePractice({
      input: {
        answer: await pickInMistake({ mistakeId: mistake.id }),
        attemptId: crypto.randomUUID(),
        durationMs: 4000,
        itemId: item.id,
        run: { answerIds: [], goalId: goal.id },
        showing: await mistakeShowing(mistake.id),
        timeZone: PATH_ZONE,
      },
      mistakeId: mistake.id,
    });

    if (answered.status !== "ready") {
      throw new Error(`Expected an answer, got ${answered.status}`);
    }

    const run = { answerIds: [answered.feedback.answerId], timeZone: PATH_ZONE };
    const next = { nextKey: `lesson:${pick(lessons, 0).id}`, status: "study" };

    const going = await finishMistakePractice({ ...run, goalId: goal.id });

    expect(going).toMatchObject({ status: "ready" });
    expect(going).not.toHaveProperty("result.goalNext");

    await expect(
      finishMistakePractice({ ...run, ended: true, goalId: goal.id }),
    ).resolves.toMatchObject({ result: { goalNext: next } });

    await expect(finishMistakePractice({ ...run, ended: true })).resolves.toMatchObject({
      result: { goalNext: next },
    });

    await db.update(tables.goals).set({ status: "paused" }).where(eq(tables.goals.id, goal.id));

    await expect(
      finishMistakePractice({ ...run, ended: true, goalId: goal.id }),
    ).resolves.not.toHaveProperty("result.goalNext");
  });
});
