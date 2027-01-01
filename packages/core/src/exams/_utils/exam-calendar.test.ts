import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { blueprintStructure } from "../../library/exams/_test-utils/exam-structure";
import { EMPTY_BLUEPRINT_CONTENT } from "../../library/exams/empty-blueprint-content";
import { type ExamReading } from "../../library/exams/exam-reading";
import { getExamFormat } from "../view/_utils/exam-format";
import { getExamCalendar, getGoalDateKind } from "./exam-calendar";

const citation = { passage: "", sourceId: "notice" };

function examBlueprint({
  days,
  ownerId = null,
  year,
}: {
  days: string[];
  ownerId?: string | null;
  year: number;
}): ExamReading {
  const generatedAt = new Date("2026-09-01T00:00:00Z");

  return {
    board: null,
    country: "BR",
    createdAt: generatedAt,
    edition: {
      ...EMPTY_BLUEPRINT_CONTENT.edition,
      dates: days.map((date, index) => ({
        citation,
        date,
        kind: "exam",
        label: `Day ${index + 1}`,
        startTime: "13:30",
      })),
      questionCount: 120,
      timeZone: "America/Sao_Paulo",
      year,
    },
    examDate: null,
    examId: randomUUID(),
    generatedAt,
    id: randomUUID(),
    identityKey: `test-exam-${randomUUID()}`,
    language: "pt",
    model: "test",
    name: "Test Exam",
    nextCheckAt: null,
    ownerId,
    promptVersion: "test",
    registrationEndsAt: null,
    role: null,
    roleKey: "",
    runId: "test",
    sourceId: null,
    structure: {},
    topicFrequency: null,
    updatedAt: generatedAt,
    validUntil: null,
    visibility: ownerId ? "private" : "public",
  };
}

function toBasisDays(days: string[]) {
  return days.map((date) => ({ citation, date, kind: "exam", label: "Physics", startTime: null }));
}

function withBasis(blueprint: ExamReading, days: string[], earlier: string[] = []): ExamReading {
  const edition = blueprint.edition as Record<string, unknown>;

  return {
    ...blueprint,
    edition: {
      ...edition,
      expectedFrom: {
        checkedAt: "2026-09-01T00:00:00.000Z",
        dates: toBasisDays(days),
        earlier: toBasisDays(earlier),
      },
    },
  };
}

const STARTED = new Date("2026-09-27T15:00:00Z");
const GOAL = { createdAt: STARTED, details: {}, targetDate: null, timezone: "America/Sao_Paulo" };

describe(getExamCalendar, () => {
  it("uses the notice's exam days for an edition still ahead", () => {
    const blueprint = examBlueprint({ days: ["2026-11-08", "2026-11-15"], year: 2026 });

    expect(getExamCalendar({ blueprint, goal: GOAL })).toStrictEqual({
      days: [
        { date: "2026-11-08", label: "Day 1", startTime: "13:30" },
        { date: "2026-11-15", label: "Day 2", startTime: "13:30" },
      ],
      estimated: false,
      namedMonth: false,
      stageDays: [
        { date: "2026-11-08", label: "Day 1", startTime: "13:30" },
        { date: "2026-11-15", label: "Day 2", startTime: "13:30" },
      ],
      timeZone: "America/Sao_Paulo",
    });

    const named = { ...GOAL, details: { examName: "ENEM", examYear: 2026 } };

    expect(getExamCalendar({ blueprint, goal: named })).toMatchObject({ estimated: false });
  });

  it("estimates the days of the year the learner named when the notice is another year's", () => {
    const blueprint = examBlueprint({ days: ["2026-11-08", "2026-11-15"], year: 2026 });
    const goal = { ...GOAL, details: { examName: "ENEM", examYear: 2028 } };

    expect(getExamCalendar({ blueprint, goal })).toStrictEqual({
      days: [
        { date: "2028-11-12", label: "Day 1", startTime: "13:30" },
        { date: "2028-11-19", label: "Day 2", startTime: "13:30" },
      ],
      estimated: true,
      namedMonth: false,
      stageDays: [],
      timeZone: "America/Sao_Paulo",
    });

    const planned = { ...goal, targetDate: new Date("2028-11-12T00:00:00Z") };

    expect(getExamCalendar({ blueprint, goal: planned })).toMatchObject({
      days: [{ date: "2028-11-12" }, { date: "2028-11-19" }],
      estimated: true,
    });
  });

  it("moves the estimated days to the learner's date near them, keeping every day and start time", () => {
    const blueprint = examBlueprint({ days: ["2026-11-08", "2026-11-15"], year: 2026 });
    const goal = { ...GOAL, details: { examName: "ENEM", examYear: 2028 } };
    const earlier = { ...goal, targetDate: new Date("2028-11-05T00:00:00Z") };

    const moved = [
      { date: "2028-11-05", label: "Day 1", startTime: "13:30" },
      { date: "2028-11-12", label: "Day 2", startTime: "13:30" },
    ];

    expect(getExamCalendar({ blueprint, goal: earlier })).toStrictEqual({
      days: moved,
      estimated: true,
      namedMonth: false,
      stageDays: moved,
      timeZone: "America/Sao_Paulo",
    });

    const far = { ...goal, targetDate: new Date("2028-06-04T00:00:00Z") };

    expect(getExamCalendar({ blueprint, goal: far })).toMatchObject({
      days: [{ date: "2028-06-04", label: null, startTime: null }],
      estimated: false,
    });
  });

  it("shows the date the plan counts down to when it isn't one of the notice's days", () => {
    const blueprint = examBlueprint({ days: ["2026-11-08", "2026-11-15"], year: 2026 });
    const goal = { ...GOAL, targetDate: new Date("2027-03-14T00:00:00Z") };

    expect(getExamCalendar({ blueprint, goal })).toStrictEqual({
      days: [{ date: "2027-03-14", label: null, startTime: null }],
      estimated: false,
      namedMonth: false,
      stageDays: [{ date: "2027-03-14", label: null, startTime: null }],
      timeZone: null,
    });
  });

  it("marks the start of the month the learner named as her month when the notice gives another month", () => {
    const blueprint = examBlueprint({ days: ["2027-01-10"], year: 2026 });

    const goal = {
      ...GOAL,
      details: { examMonth: 3, examYear: 2027 },
      targetDate: new Date("2027-03-01T00:00:00Z"),
    };

    expect(getExamCalendar({ blueprint, goal })).toStrictEqual({
      days: [{ date: "2027-03-01", label: null, startTime: null }],
      estimated: true,
      namedMonth: true,
      stageDays: [],
      timeZone: null,
    });
  });

  it("estimates the next edition once the notice's days all passed before the goal started", () => {
    const blueprint = examBlueprint({ days: ["2025-07-27"], year: 2025 });

    expect(getExamCalendar({ blueprint, goal: GOAL })).toMatchObject({
      days: [{ date: "2027-07-25", label: "Day 1", startTime: "13:30" }],
      estimated: true,
    });
  });

  it("never estimates a class test's day from the learner's old material: its own date counts", () => {
    const material = examBlueprint({ days: ["2025-10-09"], ownerId: randomUUID(), year: 2025 });

    const dated = { ...GOAL, targetDate: new Date("2026-10-09T00:00:00Z") };

    expect(getExamCalendar({ blueprint: material, goal: dated })).toStrictEqual({
      days: [{ date: "2026-10-09", label: null, startTime: null }],
      estimated: false,
      namedMonth: false,
      stageDays: [{ date: "2026-10-09", label: null, startTime: null }],
      timeZone: null,
    });

    expect(getExamCalendar({ blueprint: material, goal: GOAL })).toMatchObject({
      days: [],
      estimated: false,
    });
  });

  it("uses the goal's own date for an exam whose notice has no days", () => {
    const dated = { ...GOAL, targetDate: new Date("2027-03-14T00:00:00Z") };

    expect(getExamCalendar({ blueprint: null, goal: dated })).toStrictEqual({
      days: [{ date: "2027-03-14", label: null, startTime: null }],
      estimated: false,
      namedMonth: false,
      stageDays: [{ date: "2027-03-14", label: null, startTime: null }],
      timeZone: null,
    });

    expect(getExamCalendar({ blueprint: null, goal: GOAL }).days).toStrictEqual([]);
  });

  it("estimates an official exam's day from its last sitting, never making that day the exam's", () => {
    const ege = withBasis(examBlueprint({ days: [], year: 2027 }), ["2026-06-04"]);
    const goal = goalOn("2027-06-03", { examDay: "official", examYear: 2027 });

    expect(getExamCalendar({ blueprint: ege, goal })).toStrictEqual({
      days: [{ date: "2027-06-03", label: "Physics", startTime: null }],
      estimated: true,
      namedMonth: false,
      stageDays: [],
      timeZone: "America/Sao_Paulo",
    });
  });

  it("keeps the expected day estimated while the official one waits, and takes the official one for the exam's day", () => {
    const ege = withBasis(examBlueprint({ days: ["2027-05-14"], year: 2027 }), ["2026-06-04"]);
    const goal = goalOn("2027-06-03", { examDay: "official", examYear: 2027 });

    expect(getExamCalendar({ blueprint: ege, goal })).toStrictEqual({
      days: [{ date: "2027-06-03", label: null, startTime: null }],
      estimated: true,
      namedMonth: false,
      stageDays: [{ date: "2027-05-14", label: "Day 1", startTime: "13:30" }],
      timeZone: null,
    });

    expect(getExamCalendar({ blueprint: ege, goal: goalOn("2027-09-10") })).toMatchObject({
      estimated: false,
      stageDays: [{ date: "2027-09-10" }],
    });

    expect(getExamCalendar({ blueprint: ege, goal: goalOn("2027-06-04") })).toMatchObject({
      estimated: false,
      stageDays: [{ date: "2027-06-04" }],
    });
  });

  it("takes a day the learner typed near the expected one as the exam's, while the plan's own stays estimated", () => {
    const ege = withBasis(examBlueprint({ days: [], year: 2027 }), ["2026-06-04"]);

    expect(
      getExamCalendar({ blueprint: ege, goal: goalOn("2027-06-05", { examYear: 2027 }) }),
    ).toMatchObject({
      days: [{ date: "2027-06-05" }],
      estimated: true,
      stageDays: [{ date: "2027-06-05" }],
    });

    expect(
      getExamCalendar({ blueprint: ege, goal: goalOn("2027-06-03", { examYear: 2027 }) }),
    ).toMatchObject({ days: [{ date: "2027-06-03" }], estimated: true, stageDays: [] });
  });

  it("keeps a day the plan took from a basis a later one replaced estimated, never the exam's", () => {
    const draft = withBasis(
      examBlueprint({ days: [], year: 2027 }),
      ["2027-07-10"],
      ["2026-06-04"],
    );

    const goal = goalOn("2027-06-03", { examDay: "official", examYear: 2027 });

    expect(getExamCalendar({ blueprint: draft, goal })).toMatchObject({
      days: [{ date: "2027-06-03" }],
      estimated: true,
      stageDays: [],
    });
  });

  it("keeps a day estimated from a passed notice an estimate once the next sittings are announced", () => {
    const blueprint = withBasis(examBlueprint({ days: ["2026-09-13"], year: 2026 }), [
      "2027-03-14",
    ]);

    const goal = goalOn("2027-09-12", { examDay: "official" });

    expect(getExamCalendar({ blueprint, goal })).toMatchObject({
      days: [{ date: "2027-09-12" }],
      estimated: true,
      stageDays: [],
    });
  });

  it("keeps the day a learner sat the exam once a later sitting's notice replaces its own", () => {
    const march = examBlueprint({ days: ["2027-03-14"], year: 2027 });

    const blueprint = {
      ...march,
      edition: {
        ...(march.edition as object),
        expectedFrom: { dates: [], notices: toBasisDays(["2026-12-13"]) },
      },
    };

    expect(getExamCalendar({ blueprint, goal: goalOn("2026-12-13") })).toMatchObject({
      days: [{ date: "2026-12-13" }],
      estimated: false,
      stageDays: [{ date: "2026-12-13" }],
    });
  });

  it("never ends an exam expected in December because March's sitting passed", () => {
    const march = withBasis(examBlueprint({ days: ["2027-03-14"], year: 2027 }), [
      "2027-03-14",
      "2027-07-04",
    ]);

    const edition = march.edition as { expectedFrom: object };

    const blueprint = {
      ...march,
      edition: {
        ...edition,
        expectedFrom: { ...edition.expectedFrom, notices: toBasisDays(["2026-12-13"]) },
      },
    };

    expect(getExamCalendar({ blueprint, goal: goalOn("2027-12-12") })).toMatchObject({
      days: [{ date: "2027-12-12" }],
      estimated: true,
      stageDays: [],
    });
  });

  it("never takes the notice's sitting for the exam's when the learner prepares for a later one", () => {
    const blueprint = withBasis(examBlueprint({ days: ["2027-03-14"], year: 2027 }), [
      "2027-03-14",
      "2027-07-04",
    ]);

    const july = goalOn("2027-07-04", { examMonth: 7, examYear: 2027 });
    const march = goalOn("2027-03-14", { examYear: 2027 });

    expect(getExamCalendar({ blueprint, goal: july })).toMatchObject({
      days: [{ date: "2027-07-04" }],
      estimated: true,
      stageDays: [],
    });

    expect(getExamCalendar({ blueprint, goal: march })).toMatchObject({
      days: [{ date: "2027-03-14" }],
      estimated: false,
      stageDays: [{ date: "2027-03-14" }],
    });
  });

  it("keeps a day moved into the month the learner named estimated once the official days are out", () => {
    const official = withBasis(examBlueprint({ days: ["2027-07-15"], year: 2027 }), ["2026-06-11"]);
    const goal = goalOn("2027-07-08", { examDay: "official", examMonth: 7, examYear: 2027 });

    expect(getExamCalendar({ blueprint: official, goal })).toMatchObject({
      days: [{ date: "2027-07-08" }],
      estimated: true,
      stageDays: [{ date: "2027-07-15" }],
    });
  });

  it("takes a booked day as the exam's, even where an older timetable projects the same day", () => {
    const blueprint = examBlueprint({ days: ["2026-11-08"], year: 2026 });
    const goal = goalOn("2027-11-14", { examDay: "booked", examYear: 2027 });

    expect(getExamCalendar({ blueprint, goal })).toMatchObject({
      days: [{ date: "2027-11-14" }],
      estimated: false,
      stageDays: [{ date: "2027-11-14" }],
    });
  });

  it("keeps a booked test date the exam's alone when candidates sit one of dates days apart", () => {
    const notice = examBlueprint({
      days: ["2026-11-06", "2026-11-07", "2026-11-12", "2026-11-20"],
      year: 2026,
    });

    const blueprint = {
      ...notice,
      edition: { ...(notice.edition as object), oneDatePerCandidate: true },
    };

    const goal = goalOn("2026-11-12", { examDay: "booked" });

    expect(getExamCalendar({ blueprint, goal })).toMatchObject({
      days: [{ date: "2026-11-12" }],
      estimated: false,
      stageDays: [{ date: "2026-11-12" }],
    });
  });

  it("falls back to the goal's own date when the year the learner named has passed", () => {
    const blueprint = examBlueprint({ days: ["2026-11-08"], year: 2026 });

    const goal = {
      ...GOAL,
      details: { examYear: 2025 },
      targetDate: new Date("2027-03-14T00:00:00Z"),
    };

    expect(getExamCalendar({ blueprint, goal }).days.map((day) => day.date)).toStrictEqual([
      "2027-03-14",
    ]);
  });

  it("dates every numbered day of a phased exam, whichever phase the learner's date is in", () => {
    const papers = [
      ["2026-03-29", "Prova objetiva", 1],
      ["2026-04-25", "Língua Portuguesa", 2],
      ["2026-04-25", "História do Brasil", 2],
      ["2026-04-26", "Língua Inglesa", 3],
      ["2026-05-02", "Política Internacional", 4],
      ["2026-05-03", "Direito", 5],
    ] as const;

    const cacd = examBlueprint({ days: [], year: 2026 });
    const edition = cacd.edition as Record<string, unknown>;

    const blueprint = {
      ...cacd,
      edition: {
        ...edition,
        dates: papers.map(([date, label]) => ({
          citation,
          date,
          kind: "exam",
          label,
          startTime: null,
        })),
      },
      structure: blueprintStructure({
        mock: {
          scoring: { description: "", method: "raw" as const },
          sections: papers.map(([, name, day]) => ({
            day,
            kind: "written" as const,
            minutes: 240,
            name,
            questions: null,
          })),
        },
      }),
    };

    const goal = { ...GOAL, createdAt: new Date("2026-02-01T15:00:00Z") };

    const scheduleFor = (date: string) =>
      getExamFormat({
        days: getExamCalendar({
          blueprint,
          goal: { ...goal, targetDate: new Date(`${date}T00:00:00Z`) },
        }).days,
        structure: blueprint.structure,
      }).map((day) => [day.day, day.date]);

    const schedule = [
      [1, "2026-03-29"],
      [2, "2026-04-25"],
      [3, "2026-04-26"],
      [4, "2026-05-02"],
      [5, "2026-05-03"],
    ];

    expect([scheduleFor("2026-03-29"), scheduleFor("2026-04-25")]).toStrictEqual([
      schedule,
      schedule,
    ]);
  });
});

function goalOn(date: string, details: object = {}) {
  return { ...GOAL, details, targetDate: new Date(`${date}T00:00:00Z`) };
}

describe(getGoalDateKind, () => {
  it("tells an estimated day, the month the learner named and a day of their own apart", () => {
    const notice = examBlueprint({ days: ["2026-11-08", "2026-11-15"], year: 2026 });
    const january = examBlueprint({ days: ["2027-01-10"], year: 2026 });

    expect(
      getGoalDateKind({ blueprint: notice, goal: goalOn("2028-11-12", { examYear: 2028 }) }),
    ).toStrictEqual({ earlierNotice: true, estimated: true, namedMonth: false });

    expect(
      getGoalDateKind({
        blueprint: january,
        goal: goalOn("2027-03-01", { examMonth: 3, examYear: 2027 }),
      }),
    ).toStrictEqual({ earlierNotice: false, estimated: true, namedMonth: true });

    expect(
      getGoalDateKind({ blueprint: january, goal: goalOn("2027-01-10", { examYear: 2027 }) }),
    ).toStrictEqual({ earlierNotice: false, estimated: false, namedMonth: false });

    expect(getGoalDateKind({ blueprint: notice, goal: goalOn("2026-11-08") })).toStrictEqual({
      earlierNotice: false,
      estimated: false,
      namedMonth: false,
    });

    expect(getGoalDateKind({ blueprint: notice, goal: goalOn("2026-12-20") })).toStrictEqual({
      earlierNotice: false,
      estimated: false,
      namedMonth: false,
    });
  });
});
