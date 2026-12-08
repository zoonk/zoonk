import { describe, expect, it } from "vitest";
import { getExamStage, isInFinalStretch } from "./final-stretch-rules";

function day(iso: string): Date {
  return new Date(`${iso}T00:00:00.000Z`);
}

const ENEM_DAYS = [day("2026-11-15"), day("2026-11-08")];

describe(getExamStage, () => {
  const finalStretchStart = day("2026-10-25");

  it.each([
    ["2026-10-24", "preparing"],
    ["2026-10-25", "finalStretch"],
    ["2026-11-07", "dayBefore"],
    ["2026-11-08", "examDay"],
    ["2026-11-10", "finalStretch"],
    ["2026-11-15", "examDay"],
    ["2026-11-16", "afterExam"],
  ] as const)("on %s is %s", (today, stage) => {
    expect(getExamStage({ examDays: ENEM_DAYS, finalStretchStart, today: day(today) })).toBe(stage);
  });

  it("keeps a plan without a final stretch learning until the day before", () => {
    const classTest = [day("2026-10-01")];

    expect(getExamStage({ examDays: classTest, today: day("2026-09-28") })).toBe("preparing");
    expect(getExamStage({ examDays: classTest, today: day("2026-09-30") })).toBe("dayBefore");
  });

  it("never reaches the exam's eve, day or aftermath without a confirmed day", () => {
    expect(getExamStage({ examDays: [], today: day("2026-11-16") })).toBe("preparing");

    expect(getExamStage({ examDays: [], finalStretchStart, today: day("2026-11-16") })).toBe(
      "finalStretch",
    );
  });
});

describe(isInFinalStretch, () => {
  it("covers the plan's final stretch up to the exam day", () => {
    const finalStretchStart = day("2026-10-25");
    const targetDate = day("2026-11-08");

    const inStretch = (today: string) =>
      isInFinalStretch({ finalStretchStart, targetDate, today: day(today) });

    expect([
      inStretch("2026-10-24"),
      inStretch("2026-10-25"),
      inStretch("2026-11-08"),
    ]).toStrictEqual([false, true, true]);

    expect(inStretch("2026-11-09")).toBe(false);

    expect(
      isInFinalStretch({ finalStretchStart: null, targetDate, today: day("2026-11-01") }),
    ).toBe(false);
  });
});
