import { describe, expect, it } from "vitest";
import { getDueLongTask } from "./due-long-task";
import { getLongTask } from "./planned-set";

const NONE = { lastAfterSets: null, openedThisWeek: false };

function due(input: Partial<Parameters<typeof getDueLongTask>[0]>) {
  return getDueLongTask({
    daysToExam: null,
    essayCadence: null,
    essays: NONE,
    finishedLessonSets: 0,
    mockCadence: "usual",
    mocks: NONE,
    mocksAllowed: true,
    ...input,
  });
}

describe(getDueLongTask, () => {
  it("brings a mock once a week, or never, when the learner chose so", () => {
    const thisWeek = { lastAfterSets: 1, openedThisWeek: true };

    expect(due({ finishedLessonSets: 2, mockCadence: "weekly" })).toBe("mock");
    expect(due({ finishedLessonSets: 2, mockCadence: "weekly", mocks: thisWeek })).toBeNull();
    expect(due({ finishedLessonSets: 5, mockCadence: "off" })).toBeNull();
    expect(due({ finishedLessonSets: 5, mockCadence: "off", mocksAllowed: false })).toBeNull();
  });

  it.each([
    [4, null, null],
    [5, null, "mock"],
    [5, 5, null],
    [6, null, "mock"],
    [14, 5, null],
    [15, 5, "mock"],
    [15, 15, null],
    [25, 15, "mock"],
  ])("after %i finished sets with the last mock after %s: %s", (sets, last, task) => {
    expect(due({ finishedLessonSets: sets, mocks: { ...NONE, lastAfterSets: last } })).toBe(task);

    expect(
      due({ daysToExam: 31, finishedLessonSets: sets, mocks: { ...NONE, lastAfterSets: last } }),
    ).toBe(task);
  });

  it("offers one mock a calendar week in the exam's last 30 days", () => {
    const thisWeek = { lastAfterSets: 2, openedThisWeek: true };

    expect(due({ daysToExam: 30, finishedLessonSets: 1 })).toBe("mock");
    expect(due({ daysToExam: 30, finishedLessonSets: 3, mocks: thisWeek })).toBeNull();

    expect(
      due({ daysToExam: 4, finishedLessonSets: 3, mocks: { ...thisWeek, openedThisWeek: false } }),
    ).toBe("mock");
  });

  it("never comes first, in the exam's last 3 days, or after it", () => {
    expect(due({ daysToExam: 20, finishedLessonSets: 0 })).toBeNull();
    expect(due({ daysToExam: 3, finishedLessonSets: 5 })).toBeNull();
    expect(due({ daysToExam: 0, finishedLessonSets: 5 })).toBeNull();
    expect(due({ daysToExam: -2, essayCadence: "weekly", finishedLessonSets: 5 })).toBeNull();
  });

  it("gives a learner without mock exams the all-topic test at the same stops", () => {
    expect(due({ finishedLessonSets: 5, mocksAllowed: false })).toBe("test");
    expect(due({ daysToExam: 10, finishedLessonSets: 2, mocksAllowed: false })).toBe("test");

    expect(
      due({ finishedLessonSets: 6, mocks: { ...NONE, lastAfterSets: 5 }, mocksAllowed: false }),
    ).toBeNull();
  });

  it("brings an essay on the cadence the learner chose", () => {
    const mocked = { lastAfterSets: 100, openedThisWeek: true };
    const essay = (input: Parameters<typeof due>[0]) => due({ mocks: mocked, ...input });

    expect(essay({ essayCadence: "weekly", finishedLessonSets: 4 })).toBeNull();
    expect(essay({ essayCadence: "weekly", finishedLessonSets: 10 })).toBe("essay");
    expect(essay({ essayCadence: "biweekly", finishedLessonSets: 5 })).toBeNull();
    expect(essay({ essayCadence: "biweekly", finishedLessonSets: 10 })).toBe("essay");

    expect(
      essay({
        essayCadence: "weekly",
        essays: { ...NONE, lastAfterSets: 10 },
        finishedLessonSets: 12,
      }),
    ).toBeNull();

    expect(
      essay({ daysToExam: 40, essayCadence: "finalWeeks", finishedLessonSets: 10 }),
    ).toBeNull();

    expect(essay({ daysToExam: 2, essayCadence: "finalWeeks", finishedLessonSets: 1 })).toBe(
      "essay",
    );

    expect(
      essay({
        daysToExam: 20,
        essayCadence: "finalWeeks",
        essays: { ...NONE, openedThisWeek: true },
        finishedLessonSets: 1,
      }),
    ).toBeNull();
  });

  it("lets a mock win a tie and brings the essay after the next set", () => {
    expect(due({ essayCadence: "weekly", finishedLessonSets: 5 })).toBe("mock");

    expect(
      due({ essayCadence: "weekly", finishedLessonSets: 6, mocks: { ...NONE, lastAfterSets: 5 } }),
    ).toBe("essay");
  });
});

describe(getLongTask, () => {
  it("brings back a mock the learner put off, unless they turned mock exams off since", () => {
    const sets = [
      { finishedAt: new Date(), kind: "lessons", number: 3, openedAt: new Date(), studied: true },
    ] as const;

    const facts = {
      daysToExam: null,
      deferredAfter: 3,
      essayCadence: null,
      heldForTurn: false,
      mockCadence: "usual",
      mocksAllowed: true,
      turnSittings: [],
      weekStart: new Date(0),
    } as const;

    expect(getLongTask({ facts, sets })).toBe("mock");
    expect(getLongTask({ facts: { ...facts, mockCadence: "off" }, sets })).toBeNull();
  });
});
