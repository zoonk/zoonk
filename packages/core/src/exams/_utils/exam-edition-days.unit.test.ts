import { describe, expect, it } from "vitest";
import { type ExamEdition } from "../../library/exams/blueprint-contract";
import { EMPTY_BLUEPRINT_CONTENT } from "../../library/exams/empty-blueprint-content";
import { getExamEditionDays } from "./exam-edition-days";

const citation = { passage: "", sourceId: "notice" };

function edition({
  days,
  year,
}: {
  days: { date: string; label?: string; startTime?: string }[];
  year: number | null;
}): ExamEdition {
  return {
    ...EMPTY_BLUEPRINT_CONTENT.edition,
    dates: [
      {
        citation,
        date: "2026-05-20",
        kind: "registrationEnd",
        label: "Registration closes",
        startTime: null,
      },
      ...days.map((day) => ({
        citation,
        date: day.date,
        kind: "exam" as const,
        label: day.label ?? "Exam",
        startTime: day.startTime ?? null,
      })),
    ],
    timeZone: "America/Sao_Paulo",
    year,
  };
}

function deadline(date: string) {
  return { citation, date, kind: "registrationEnd" as const, label: "Closes", startTime: null };
}

function exam(date: string) {
  return { citation, date, kind: "exam" as const, label: "Exam", startTime: null };
}

const ENEM_2026 = edition({
  days: [
    { date: "2026-11-15", label: "Enem 2026, day 2", startTime: "13:30" },
    { date: "2026-11-08", label: "Enem 2026, day 1", startTime: "13:30" },
  ],
  year: 2026,
});

function undatedEdition({
  basis,
  year,
}: {
  basis: { date: string; label?: string }[];
  year: number | null;
}): ExamEdition {
  return {
    ...edition({ days: [], year }),
    dates: [],
    expectedFrom: {
      checkedAt: "2026-12-01T00:00:00.000Z",
      dates: basis.map((day) => ({ ...exam(day.date), label: day.label ?? "Exam" })),
    },
  };
}

/** A notice whose sitting was on `date`, beside the later sittings its organizer announced. */
function withCalendar({ date, sittings }: { date: string; sittings: string[] }): ExamEdition {
  return {
    ...edition({ days: [{ date }], year: Number(date.slice(0, "YYYY".length)) }),
    expectedFrom: { dates: sittings.map((day) => exam(day)) },
  };
}

function datesOf(result: ReturnType<typeof getExamEditionDays>) {
  return result.days.map((day) => day.date);
}

describe(getExamEditionDays, () => {
  it("uses the notice's own days for the year it was published for", () => {
    const result = getExamEditionDays({
      edition: ENEM_2026,
      examYear: 2026,
      from: "2026-09-28",
      sittingDays: 1,
    });

    expect(result).toMatchObject({ estimated: false });

    expect(result.days.map((day) => [day.date, day.label])).toStrictEqual([
      ["2026-11-08", "Enem 2026, day 1"],
      ["2026-11-15", "Enem 2026, day 2"],
    ]);
  });

  it("estimates another year from the same week and weekday, keeping labels and start times", () => {
    const result = getExamEditionDays({
      edition: ENEM_2026,
      examYear: 2028,
      from: "2026-09-28",
      sittingDays: 1,
    });

    expect(result.estimated).toBe(true);

    expect(result.days.map((day) => [day.date, day.label, day.startTime])).toStrictEqual([
      ["2028-11-12", "Enem 2028, day 1", "13:30"],
      ["2028-11-19", "Enem 2028, day 2", "13:30"],
    ]);
  });

  it("takes a year the learner named as the exam's own year, when the notice came out the year before", () => {
    const camara = edition({ days: [{ date: "2027-01-17", label: "Provas" }], year: 2026 });

    expect(
      getExamEditionDays({ edition: camara, examYear: 2027, from: "2026-10-05", sittingDays: 1 }),
    ).toMatchObject({ days: [{ date: "2027-01-17", label: "Provas" }], estimated: false });

    expect(
      getExamEditionDays({ edition: camara, examYear: 2026, from: "2026-10-05", sittingDays: 1 }),
    ).toMatchObject({ days: [{ date: "2027-01-17" }], estimated: false });

    expect(
      datesOf(
        getExamEditionDays({ edition: camara, examYear: 2028, from: "2026-10-05", sittingDays: 1 }),
      ),
    ).toStrictEqual(["2028-01-16"]);
  });

  it("reads the edition's year from its days when the notice doesn't state it", () => {
    const undated = edition({ days: [{ date: "2026-11-08" }], year: null });

    expect(
      getExamEditionDays({ edition: undated, examYear: 2026, from: "2026-09-28", sittingDays: 1 }),
    ).toMatchObject({ estimated: false });

    expect(
      datesOf(
        getExamEditionDays({
          edition: undated,
          examYear: 2027,
          from: "2026-09-28",
          sittingDays: 1,
        }),
      ),
    ).toStrictEqual(["2027-11-14"]);
  });

  it("starts a date with several papers at its first known time, naming every paper", () => {
    const bac = edition({
      days: [
        { date: "2027-06-21", label: "Grand oral" },
        { date: "2027-06-21", label: "Mathématiques", startTime: "14:00" },
        { date: "2027-06-21", label: "Philosophie", startTime: "08:00" },
      ],
      year: 2027,
    });

    const { days } = getExamEditionDays({
      edition: bac,
      examYear: 2027,
      from: "2027-01-01",
      sittingDays: 1,
    });

    expect(days.map(({ label, startTime }) => ({ label, startTime }))).toStrictEqual([
      { label: "Philosophie; Mathématiques; Grand oral", startTime: "08:00" },
    ]);
  });

  it("keeps the days of one sitting together, even across a month's weeks", () => {
    const weekend = edition({ days: [{ date: "2026-02-28" }, { date: "2026-03-01" }], year: 2026 });

    expect(
      datesOf(
        getExamEditionDays({
          edition: weekend,
          examYear: 2027,
          from: "2026-01-01",
          sittingDays: 1,
        }),
      ),
    ).toStrictEqual(["2027-02-27", "2027-02-28"]);
  });

  it("moves each sitting of a multi-sitting exam on its own", () => {
    const sat = edition({ days: [{ date: "2026-08-22" }, { date: "2026-10-03" }], year: 2026 });

    expect(
      datesOf(
        getExamEditionDays({ edition: sat, examYear: 2027, from: "2026-01-01", sittingDays: 1 }),
      ),
    ).toStrictEqual(["2027-08-28", "2027-10-02"]);
  });

  it("estimates two test dates that land on one day as that day once", () => {
    const mcat: ExamEdition = {
      ...edition({ days: [{ date: "2027-07-23" }, { date: "2027-07-30" }], year: 2027 }),
      oneDatePerCandidate: true,
    };

    expect(
      datesOf(
        getExamEditionDays({ edition: mcat, examYear: 2028, from: "2027-01-01", sittingDays: 1 }),
      ),
    ).toStrictEqual(["2028-07-28"]);
  });

  it("falls back to the month's last weekday when it has no fifth one", () => {
    const lastMonday = edition({ days: [{ date: "2026-08-31" }], year: 2026 });

    expect(
      datesOf(
        getExamEditionDays({
          edition: lastMonday,
          examYear: 2028,
          from: "2026-01-01",
          sittingDays: 1,
        }),
      ),
    ).toStrictEqual(["2028-08-28"]);
  });

  it("keeps the notice's edition without a year while any of its days is still ahead", () => {
    const sat = edition({ days: [{ date: "2026-03-14" }, { date: "2026-10-03" }], year: 2026 });

    expect(
      getExamEditionDays({ edition: sat, examYear: null, from: "2026-09-28", sittingDays: 1 }),
    ).toMatchObject({ estimated: false });

    expect(
      datesOf(
        getExamEditionDays({ edition: sat, examYear: null, from: "2026-09-28", sittingDays: 1 }),
      ),
    ).toStrictEqual(["2026-03-14", "2026-10-03"]);
  });

  it("estimates the next edition without a year once every day has passed", () => {
    const afterExam = getExamEditionDays({
      edition: ENEM_2026,
      examYear: null,
      from: "2026-12-01",
      sittingDays: 1,
    });

    expect(afterExam.estimated).toBe(true);
    expect(datesOf(afterExam)).toStrictEqual(["2027-11-14", "2027-11-21"]);

    const enem2024 = edition({
      days: [{ date: "2024-11-03" }, { date: "2024-11-10" }],
      year: 2024,
    });

    expect(
      datesOf(
        getExamEditionDays({
          edition: enem2024,
          examYear: null,
          from: "2026-09-28",
          sittingDays: 1,
        }),
      ),
    ).toStrictEqual(["2026-11-01", "2026-11-08"]);
  });

  it("puts an estimate in the month the learner named, on the same week and weekday", () => {
    const pf = edition({ days: [{ date: "2025-07-27", label: "Prova objetiva" }], year: 2025 });

    const result = getExamEditionDays({
      edition: pf,
      examMonth: 3,
      examYear: 2027,
      from: "2026-10-06",
      sittingDays: 1,
    });

    expect(result).toStrictEqual({
      days: [expect.objectContaining({ date: "2027-03-28", label: "Prova objetiva" })],
      estimated: true,
    });

    expect(
      datesOf(
        getExamEditionDays({
          edition: ENEM_2026,
          examMonth: 10,
          examYear: 2028,
          from: "2026-09-28",
          sittingDays: 1,
        }),
      ),
    ).toStrictEqual(["2028-10-08", "2028-10-15"]);
  });

  it("keeps the notice's official days over the month the learner named", () => {
    const result = getExamEditionDays({
      edition: ENEM_2026,
      examMonth: 12,
      examYear: 2026,
      from: "2026-09-28",
      sittingDays: 1,
    });

    expect(result).toMatchObject({ estimated: false });
    expect(datesOf(result)).toStrictEqual(["2026-11-08", "2026-11-15"]);
  });

  it("marks the sittings whose registration closed, when the notice gives their deadline", () => {
    const dele: ExamEdition = {
      ...edition({ days: [], year: 2026 }),
      dates: [
        exam("2026-05-23"),
        deadline("2026-09-02"),
        deadline("2026-09-30"),
        exam("2026-10-16"),
        exam("2026-11-14"),
        deadline("2027-02-10"),
        exam("2027-04-02"),
        deadline("2027-04-07"),
        deadline("2027-05-12"),
        exam("2027-05-22"),
        exam("2027-07-09"),
      ],
    };

    const result = getExamEditionDays({
      edition: dele,
      examYear: null,
      from: "2026-10-10",
      sittingDays: 1,
    });

    expect(result.days.map((day) => [day.date, day.registrationClosed])).toStrictEqual([
      ["2026-05-23", false],
      ["2026-10-16", true],
      ["2026-11-14", true],
      ["2027-04-02", false],
      ["2027-05-22", false],
      ["2027-07-09", false],
    ]);

    const estimated = getExamEditionDays({
      edition: dele,
      examYear: 2029,
      from: "2026-10-10",
      sittingDays: 1,
    });

    expect(estimated.estimated).toBe(true);
    expect(estimated.days.every((day) => !day.registrationClosed)).toBe(true);
  });

  it("closes only the test dates whose own deadline passed when a candidate sits one of them", () => {
    const mcat: ExamEdition = {
      ...edition({ days: [], year: 2027 }),
      dates: [
        deadline("2027-01-05"),
        exam("2027-01-15"),
        deadline("2027-01-06"),
        exam("2027-01-16"),
        deadline("2027-01-11"),
        exam("2027-01-21"),
        deadline("2027-01-19"),
        exam("2027-01-29"),
        deadline("2027-02-02"),
        exam("2027-02-12"),
      ],
      oneDatePerCandidate: true,
    };

    const result = getExamEditionDays({
      edition: mcat,
      examYear: null,
      from: "2027-01-06",
      sittingDays: 1,
    });

    expect(result.days.map((day) => [day.date, day.sitting, day.registrationClosed])).toStrictEqual(
      [
        ["2027-01-15", 0, true],
        ["2027-01-16", 1, false],
        ["2027-01-21", 2, false],
        ["2027-01-29", 3, false],
        ["2027-02-12", 4, false],
      ],
    );
  });

  it("estimates the named year from the last sitting when the notice has no exam days", () => {
    const ege = undatedEdition({
      basis: [{ date: "2026-06-04", label: "Физика 2026" }],
      year: 2027,
    });

    const result = getExamEditionDays({
      edition: ege,
      examYear: 2027,
      from: "2026-12-08",
      sittingDays: 1,
    });

    expect(result).toStrictEqual({
      days: [expect.objectContaining({ date: "2027-06-03", label: "Физика 2027" })],
      estimated: true,
    });
  });

  it("never returns an earlier sitting's days as the named edition's own", () => {
    const ege = undatedEdition({ basis: [{ date: "2026-06-04" }], year: 2027 });

    expect(
      getExamEditionDays({ edition: ege, examYear: 2026, from: "2026-01-10", sittingDays: 1 }),
    ).toStrictEqual({ days: [expect.objectContaining({ date: "2026-06-04" })], estimated: true });
  });

  it("keeps a draft of the named year's timetable as it is, still estimated", () => {
    const draft = undatedEdition({ basis: [{ date: "2027-06-08" }], year: 2027 });

    expect(
      getExamEditionDays({ edition: draft, examYear: 2027, from: "2026-12-08", sittingDays: 1 }),
    ).toStrictEqual({ days: [expect.objectContaining({ date: "2027-06-08" })], estimated: true });
  });

  it("estimates the next sitting ahead when the learner named no year", () => {
    const exani = undatedEdition({
      basis: [{ date: "2026-03-07" }, { date: "2026-06-13" }, { date: "2026-10-17" }],
      year: null,
    });

    const result = getExamEditionDays({
      edition: exani,
      examYear: null,
      from: "2026-11-09",
      sittingDays: 1,
    });

    expect(result.estimated).toBe(true);
    expect(datesOf(result)).toStrictEqual(["2027-03-06", "2027-06-12", "2027-10-16"]);

    const draftAhead = undatedEdition({ basis: [{ date: "2027-03-06" }], year: 2027 });

    expect(
      getExamEditionDays({
        edition: draftAhead,
        examYear: null,
        from: "2026-11-09",
        sittingDays: 1,
      }),
    ).toStrictEqual({ days: [expect.objectContaining({ date: "2027-03-06" })], estimated: true });
  });

  it("takes the organizer's next sittings over a year after the notice's own, once those passed", () => {
    const announced = withCalendar({
      date: "2026-12-13",
      sittings: ["2027-03-14", "2027-07-04", "2027-10-03"],
    });

    const read = (input: { examYear: number | null; from: string }) => {
      const { days, estimated } = getExamEditionDays({
        edition: announced,
        sittingDays: 1,
        ...input,
      });

      return { days: days.map((day) => day.date), estimated };
    };

    const next = { days: ["2027-03-14", "2027-07-04", "2027-10-03"], estimated: true };

    expect(read({ examYear: null, from: "2027-01-02" })).toStrictEqual(next);
    expect(read({ examYear: 2027, from: "2026-12-01" })).toStrictEqual(next);

    expect(read({ examYear: null, from: "2026-12-01" })).toStrictEqual({
      days: ["2026-12-13"],
      estimated: false,
    });
  });

  it("gives the year's next announced sitting once the one the notice is for passed", () => {
    const { days, estimated } = getExamEditionDays({
      edition: withCalendar({ date: "2027-03-14", sittings: ["2027-03-14", "2027-07-04"] }),
      examYear: 2027,
      from: "2027-04-01",
      sittingDays: 1,
    });

    expect(days.map((day) => day.date)).toContain("2027-07-04");
    expect(estimated).toBe(true);
  });

  it("moves past the learner's own day once it's behind, even in a later year", () => {
    const { days } = getExamEditionDays({
      edition: withCalendar({ date: "2026-12-13", sittings: ["2027-03-14", "2027-07-04"] }),
      examYear: null,
      from: "2028-01-02",
      goalDate: "2027-03-14",
      sittingDays: 1,
    });

    expect(days.map((day) => day.date)).toStrictEqual(["2028-03-12", "2028-07-02"]);
  });

  it("keeps test dates days apart as sittings of their own, as their calendar says", () => {
    const notice = edition({ days: [{ date: "2026-12-13" }], year: 2026 });

    const { days } = getExamEditionDays({
      edition: {
        ...notice,
        expectedFrom: {
          dates: [exam("2027-03-14"), exam("2027-03-21")],
          oneDatePerCandidate: true,
        },
        oneDatePerCandidate: false,
      },
      examYear: null,
      from: "2027-01-02",
      sittingDays: 1,
    });

    expect(days.map((day) => day.sitting)).toStrictEqual([0, 1]);
  });

  it("estimates from the notice's own days when the other timetable found is older", () => {
    const { days } = getExamEditionDays({
      edition: withCalendar({ date: "2026-12-13", sittings: ["2025-06-08"] }),
      examYear: null,
      from: "2027-01-02",
      sittingDays: 1,
    });

    expect(days.map((day) => day.date)).toStrictEqual(["2027-12-12"]);
  });

  it("finds no days when nothing official about the exam's days was found", () => {
    const empty = undatedEdition({ basis: [], year: 2027 });

    expect(
      getExamEditionDays({ edition: empty, examYear: 2027, from: "2026-12-08", sittingDays: 1 }),
    ).toStrictEqual({ days: [], estimated: false });
  });

  it("keeps a sitting already in the named month instead of moving another one into it", () => {
    const exani = undatedEdition({
      basis: [{ date: "2026-03-07" }, { date: "2026-06-13" }],
      year: null,
    });

    expect(
      datesOf(
        getExamEditionDays({
          edition: exani,
          examMonth: 6,
          examYear: 2027,
          from: "2026-11-09",
          sittingDays: 1,
        }),
      ),
    ).toStrictEqual(["2027-03-06", "2027-06-12"]);
  });
});
