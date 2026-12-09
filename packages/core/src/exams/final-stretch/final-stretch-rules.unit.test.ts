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

  it.each([
    ["2026-08-31", "preparing"],
    ["2026-09-01", "finalStretch"],
    ["2026-09-29", "finalStretch"],
    ["2026-09-30", "dayBefore"],
    ["2026-10-01", "examDay"],
    ["2026-10-02", "afterExam"],
  ] as const)("reads the last 30 days from the date alone: %s is %s", (today, stage) => {
    expect(getExamStage({ examDays: [day("2026-10-01")], today: day(today) })).toBe(stage);
  });

  it("counts the stretch to the next day of an exam held on several", () => {
    expect(getExamStage({ examDays: ENEM_DAYS, today: day("2026-11-10") })).toBe("finalStretch");
    expect(getExamStage({ examDays: ENEM_DAYS, today: day("2026-10-08") })).toBe("preparing");
    expect(getExamStage({ examDays: ENEM_DAYS, today: day("2026-10-09") })).toBe("finalStretch");
  });

  it("never reaches the exam's eve, day or aftermath without a confirmed day", () => {
    const examDate = day("2026-11-08");
    const likely = (today: string) => getExamStage({ examDate, examDays: [], today: day(today) });

    expect(getExamStage({ examDays: [], today: day("2026-11-16") })).toBe("preparing");

    expect([likely("2026-10-08"), likely("2026-10-09")]).toStrictEqual([
      "preparing",
      "finalStretch",
    ]);

    expect([likely("2026-11-07"), likely("2026-11-08")]).toStrictEqual([
      "finalStretch",
      "finalStretch",
    ]);

    expect(likely("2026-11-09")).toBe("preparing");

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
