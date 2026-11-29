import { describe, expect, it } from "vitest";
import { withDayState } from "./day-state";

type Day = Parameters<typeof withDayState>[0];

function day(overrides: Partial<Day> = {}): Day {
  return {
    blocks: [
      { position: 0, status: "completed" },
      { position: 1, status: "pending" },
    ],
    emptyDay: null,
    minutes: { dailyGoal: 45, done: 5, left: 0, planned: 45 },
    nextPosition: 1,
    ...overrides,
  };
}

function dayState(input: Day) {
  return withDayState(input).state;
}

describe(withDayState, () => {
  it("is underway while a block is left to go on with", () => {
    expect(dayState(day())).toBe("underway");
  });

  it("is underway on a day not opened yet, by the next step's place in the day", () => {
    expect(
      dayState(
        day({
          blocks: [
            { position: 0, status: "pending" },
            { position: 1, status: "pending" },
          ],
          nextPosition: 0,
        }),
      ),
    ).toBe("underway");
  });

  it("is done once every block is behind the learner", () => {
    expect(
      dayState(
        day({
          blocks: [
            { position: 0, status: "completed" },
            { position: 1, status: "skipped" },
          ],
          nextPosition: null,
        }),
      ),
    ).toBe("done");
  });

  it("keeps an unstudied learner-skipped day open with nothing left", () => {
    expect(
      withDayState(
        day({
          blocks: [{ position: 0, status: "skipped" }],
          minutes: { dailyGoal: 45, done: 0, left: 0, planned: 0 },
          nextPosition: null,
        }),
        null,
        true,
      ).state,
    ).toBe("ahead");
  });

  it("waits on the mock after the regular review is done", () => {
    const blocks = [
      { position: 0, preparing: true, status: "pending" as const },
      { position: 1, preparing: false, status: "completed" as const },
    ];

    expect(withDayState(day({ blocks, nextPosition: null }))).toMatchObject({ state: "waiting" });
    expect(withDayState(day())).toMatchObject({ state: "underway" });
  });

  it("waits while a study day is being outlined", () => {
    expect(
      withDayState(day({ blocks: [], emptyDay: "lessonsComing", nextPosition: null })),
    ).toMatchObject({ state: "waiting" });
  });

  it("waits while a study day's lessons are still being outlined", () => {
    expect(dayState(day({ blocks: [], emptyDay: "lessonsComing", nextPosition: null }))).toBe(
      "waiting",
    );
  });

  it("asks the learner for a study day's lessons nobody is outlining yet", () => {
    expect(dayState(day({ blocks: [], emptyDay: "lessonsToPrepare", nextPosition: null }))).toBe(
      "prepare",
    );
  });

  it("asks for the rest of a started day's lessons nobody is outlining, instead of waiting on nobody", () => {
    const finished = {
      blocks: [{ position: 0, status: "completed" as const }],
      nextPosition: null,
    };

    expect(dayState(day({ ...finished, lessonsToPrepare: true }))).toBe("prepare");
    expect(dayState(day({ ...finished, lessonsComing: true }))).toBe("waiting");
  });

  it("has nothing new on a study day without blocks", () => {
    expect(dayState(day({ blocks: [], emptyDay: "nothingNew", nextPosition: null }))).toBe("ahead");
  });

  it("rests on a day the plan gives no time, the same before and after it's opened", () => {
    const rest = {
      blocks: [],
      minutes: { dailyGoal: 0, done: 0, left: 0, planned: 0 },
      nextPosition: null,
    };

    expect(dayState(day({ ...rest, emptyDay: "lessonsComing" }))).toBe("rest");
    expect(dayState(day({ ...rest, emptyDay: null }))).toBe("rest");
  });

  it("rests on a day the plan gives no time", () => {
    expect(
      dayState(
        day({
          blocks: [],
          minutes: { dailyGoal: 0, done: 0, left: 0, planned: 0 },
          nextPosition: null,
        }),
      ),
    ).toBe("rest");
  });

  it("is not underway when the next block isn't in the day", () => {
    expect(dayState(day({ blocks: [{ position: 0, status: "completed" }] }))).toBe("done");
  });
});
