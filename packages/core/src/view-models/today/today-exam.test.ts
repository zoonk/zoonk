import {
  examBlueprintFixture,
  sourceChangeNoticeFixture,
  sourceFixture,
} from "@zoonk/testing/fixtures/sources";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { freezeClock } from "../../_test-utils/frozen-clock";
import { reportExamResult } from "../../exams/results/report-exam-result";
import { EMPTY_BLUEPRINT_CONTENT } from "../../library/exams/empty-blueprint-content";
import { pathGoalFixture, pick, settleItems } from "../../stops/_test-utils/path-goal";
import { expectStudy, playLesson, startedStop } from "../../stops/_test-utils/play-stop";
import { getToday } from "./get-today";

const citation = { passage: "", sourceId: "notice" };

async function examGoal() {
  const source = await sourceFixture();

  const blueprint = await examBlueprintFixture({
    edition: {
      ...EMPTY_BLUEPRINT_CONTENT.edition,
      dates: [{ citation, date: "2026-11-08", kind: "exam", label: "Day 1", startTime: "13:30" }],
      questionCount: 180,
      timeZone: "UTC",
      year: 2026,
    },
    name: "ENEM",
    sourceId: source.id,
  });

  const fixture = await pathGoalFixture({
    goal: {
      examBlueprintId: blueprint.id,
      kind: "exam",
      targetDate: new Date("2026-11-08T00:00:00Z"),
    },
  });

  const changeSource = () =>
    sourceChangeNoticeFixture({
      createdAt: new Date(),
      examBlueprintId: blueprint.id,
      sourceId: source.id,
    });

  return { ...fixture, changeSource };
}

async function readToday(goalId: string) {
  const result = await getToday({ goalId, timeZone: "UTC" });

  if (result.status !== "ready") {
    throw new Error(`Expected Today, got ${result.status}`);
  }

  return result.today;
}

describe("Today around the exam", () => {
  beforeEach(() => {
    freezeClock();
  });

  it("shows what else needs the learner on the days the exam has no card", async () => {
    vi.setSystemTime(new Date("2026-10-28T12:00:00Z"));
    const { changeSource, goal, items } = await examGoal();
    await changeSource();

    await expect(readToday(goal.id)).resolves.toMatchObject({
      exam: null,
      examOver: false,
      notice: "sourceChange",
    });

    vi.setSystemTime(new Date("2026-11-07T12:00:00Z"));

    await expect(readToday(goal.id)).resolves.toMatchObject({
      exam: { stage: "dayBefore" },
      examOver: false,
      notice: "exam",
    });

    vi.setSystemTime(new Date("2026-11-20T12:00:00Z"));
    await changeSource();

    await expect(readToday(goal.id)).resolves.toMatchObject({
      exam: { stage: "afterExam" },
      examOver: true,
      notice: "exam",
    });

    await reportExamResult({
      goalId: goal.id,
      input: { maxScore: null, passed: true, scale: "percent", score: 70 },
    });

    await expect(readToday(goal.id)).resolves.toMatchObject({
      exam: { resultReported: true, stage: "afterExam" },
      examOver: true,
      notice: "sourceChange",
    });

    await settleItems({ ids: items.map((item) => item.id) });

    await expect(readToday(goal.id)).resolves.toMatchObject({ examOver: false });
  });

  it("counts each day something was finished for the goal, on the day it was finished", async () => {
    vi.setSystemTime(new Date("2026-11-04T10:00:00Z"));
    const { chapters, goal, lessons } = await examGoal();

    const start = (index: number) =>
      startedStop({ goalId: goal.id, stopKey: `lesson:${pick(lessons, index).id}` });

    const play = (index: number) =>
      playLesson({
        lessonId: pick(lessons, index).id,
        steps: pick(pick(chapters, 0).rows, index).steps,
      });

    await start(0);
    await play(0);
    await start(1);
    await play(1);

    vi.setSystemTime(new Date("2026-11-05T23:58:00Z"));
    await start(2);
    vi.setSystemTime(new Date("2026-11-06T00:03:00Z"));
    await play(2);

    vi.setSystemTime(new Date("2026-11-07T12:00:00Z"));
    const { next } = await readToday(goal.id);
    await startedStop({ goalId: goal.id, stopKey: expectStudy(next).nextKey ?? "" });

    await expect(readToday(goal.id)).resolves.toMatchObject({ exam: { sessionsDone: 2 } });
  });
});
