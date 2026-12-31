import { describe, expect, it } from "vitest";
import { addDays } from "../../plans/path/plan-date";
import { type LongTaskRecord, getDueLongTask, getWritingStart } from "./due-long-task";

/** A Wednesday: the calendar week began two days before. */
const TODAY = new Date("2026-10-07T00:00:00Z");

function due(input: Partial<Parameters<typeof getDueLongTask>[0]>) {
  return getDueLongTask({
    daysToExam: null,
    essayCadence: null,
    mockCadence: "usual",
    mocksAllowed: true,
    records: [],
    studied: 0,
    today: TODAY,
    writingFrom: null,
    ...input,
  });
}

function record(
  kind: LongTaskRecord["kind"],
  lessons: number,
  { daysAgo = 14 } = {},
): LongTaskRecord {
  return { kind, lessons, localDate: addDays(TODAY, -daysAgo) };
}

describe(getDueLongTask, () => {
  it.each([
    [14, null, null],
    [15, null, "mock"],
    [16, 15, null],
    [20, null, "mock"],
    [44, 15, null],
    [45, 15, "mock"],
    [47, 45, null],
    [75, 45, "mock"],
  ])("after %i studied lessons with the last mock at %s: %s", (studied, last, task) => {
    const records = last === null ? [] : [record("mock", last)];

    expect(due({ records, studied })).toBe(task);
    expect(due({ daysToExam: 31, records, studied })).toBe(task);
  });

  it("follows the mock pace the learner chose", () => {
    const thisWeek = [record("mock", 2, { daysAgo: 2 })];

    expect(due({ mockCadence: "weekly", studied: 3 })).toBe("mock");
    expect(due({ mockCadence: "weekly", records: thisWeek, studied: 3 })).toBeNull();
    expect(due({ mockCadence: "off", studied: 15 })).toBeNull();
    expect(due({ mockCadence: "off", mocksAllowed: false, studied: 15 })).toBeNull();
  });

  it("offers one mock a calendar week in the exam's last 30 days, once 15 lessons are studied", () => {
    const final = { daysToExam: 30, studied: 18 };

    expect(due({ daysToExam: 12, studied: 14 })).toBeNull();
    expect(due({ daysToExam: 12, studied: 15 })).toBe("mock");
    expect(due({ ...final, records: [record("mock", 15, { daysAgo: 2 })] })).toBeNull();
    expect(due({ ...final, records: [record("mock", 15, { daysAgo: 3 })] })).toBe("mock");
  });

  it("never comes first, in the exam's last 3 days, or after it", () => {
    expect(due({ daysToExam: 20, studied: 0 })).toBeNull();
    expect(due({ daysToExam: 3, studied: 15 })).toBeNull();
    expect(due({ daysToExam: 0, studied: 15 })).toBeNull();
    expect(due({ daysToExam: -2, essayCadence: "weekly", studied: 15 })).toBeNull();
  });

  it("gives a learner without mock exams the all-topic test in the same places", () => {
    expect(due({ mocksAllowed: false, studied: 15 })).toBe("test");
    expect(due({ daysToExam: 10, mocksAllowed: false, studied: 6 })).toBeNull();
    expect(due({ mocksAllowed: false, records: [record("test", 15)], studied: 18 })).toBeNull();
  });

  it("brings an essay as often as the learner asked, all along", () => {
    const essay = ({ records = [], ...input }: Parameters<typeof due>[0]) =>
      due({ ...input, records: [record("mock", 44), ...records] });

    expect(essay({ essayCadence: "weekly", studied: 12 })).toBeNull();
    expect(essay({ essayCadence: "weekly", studied: 30 })).toBe("essay");
    expect(essay({ essayCadence: "biweekly", studied: 15 })).toBeNull();
    expect(essay({ essayCadence: "biweekly", studied: 30 })).toBe("essay");

    expect(
      essay({ essayCadence: "weekly", records: [record("essay", 30)], studied: 36 }),
    ).toBeNull();
  });

  it("brings an essay on its own only close to the exam, once enough is studied, a week apart", () => {
    const essay = ({ records = [], ...input }: Parameters<typeof due>[0]) =>
      due({
        daysToExam: 20,
        essayCadence: "finalWeeks",
        records: [record("mock", 15, { daysAgo: 1 }), ...records],
        studied: 18,
        writingFrom: TODAY,
        ...input,
      });

    expect(essay({})).toBe("essay");
    expect(essay({ writingFrom: addDays(TODAY, 1) })).toBeNull();
    expect(essay({ writingFrom: null })).toBeNull();
    expect(essay({ records: [], studied: 14 })).toBeNull();
    expect(essay({ daysToExam: 3 })).toBeNull();

    // The week turned since, but it's still fresh.
    expect(essay({ records: [record("essay", 16, { daysAgo: 6 })] })).toBeNull();
    expect(essay({ records: [record("essay", 16, { daysAgo: 7 })] })).toBe("essay");
  });

  it("lets a mock win a tie, never brings two in a row, and brings the essay after the next block", () => {
    const records = [record("mock", 15)];

    expect(due({ essayCadence: "weekly", studied: 15 })).toBe("mock");
    expect(due({ essayCadence: "weekly", records, studied: 15 })).toBeNull();
    expect(due({ essayCadence: "weekly", records, studied: 18 })).toBe("essay");
  });
});

describe(getWritingStart, () => {
  const createdAt = new Date("2026-10-07T21:00:00Z");
  const start = (days: number) => getWritingStart({ createdAt, targetDate: addDays(TODAY, days) });

  it("is the exam's last 30 days, or the second half of a shorter wait", () => {
    expect(start(200)).toStrictEqual(addDays(TODAY, 170));
    expect(start(60)).toStrictEqual(addDays(TODAY, 30));
    expect(start(14)).toStrictEqual(addDays(TODAY, 7));
  });

  it("is unknown while the exam has no date", () => {
    expect(getWritingStart({ createdAt, targetDate: null })).toBeNull();
  });
});
