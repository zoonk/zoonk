import { describe, expect, it } from "vitest";
import { planWorks } from "../work/_utils/plan-works";
import { type PlannedAssignment, type PlannedPerson } from "../work/_utils/planned";
import { moveByAway, toDate } from "./_utils/month-days";
import { type PathThing } from "./path-contract";
import { partOfDay, sortRows } from "./path-parts";

const day = (iso: string) => new Date(`${iso}T00:00:00.000Z`);
const toIso = (date: Date | null | undefined) => date?.toISOString().slice(0, 10) ?? null;

const OFFICE = [1, 2, 3, 4, 5];
const SHOP = [2, 3, 4, 5, 6, 7];

const GIVEN = day("2026-05-04");
const WEDNESDAY = day("2026-06-03");
const ROWS = [0, 1, 2, 3, 4, 10];

const held = (number: number) => ({
  day: number,
  kind: "do" as const,
  pathId: "month",
  rowId: `row-${number}`,
});

function row(number: number, attrs: Partial<PlannedAssignment> = {}): PlannedAssignment {
  return {
    apart: false,
    cameOn: null,
    createdAt: GIVEN,
    datedOn: GIVEN,
    dueInDays: null,
    dueInMonths: null,
    dueOn: null,
    everyMonths: null,
    forEveryone: false,
    givenOn: GIVEN,
    groupIds: new Set(["support"]),
    id: `support-${number}`,
    kind: "task",
    language: null,
    law: null,
    lawGroup: null,
    month: { ...held(number), from: null },
    newsVersion: null,
    personIds: new Set(),
    situationId: null,
    trainingId: null,
    whoeverJoins: true,
    ...attrs,
  };
}

function noah(attrs: Partial<PlannedPerson> = {}): PlannedPerson {
  return {
    back: null,
    firstDay: WEDNESDAY,
    groups: [{ addedAt: day("2026-05-20"), groupId: "support", joinedOn: day("2026-05-20") }],
    id: "noah",
    proofs: [],
    records: [],
    since: WEDNESDAY,
    stay: { fromDay: WEDNESDAY, openedAt: WEDNESDAY },
    stays: [{ fromDay: WEDNESDAY, toDay: null }],
    toldOn: WEDNESDAY,
    workingDays: OFFICE,
    works: [],
    ...attrs,
  };
}

const month = (attrs?: Partial<PlannedAssignment>) => ROWS.map((number) => row(number, attrs));

function gets(person: PlannedPerson, today = WEDNESDAY, assignments = month()) {
  return planWorks({ assignments, person, today }).create.map(({ assignmentId, dueOn }) => [
    assignmentId,
    toIso(dueOn),
  ]);
}

const dates = (days: number[], start: Date) =>
  ROWS.map((number) => toIso(toDate(number, { days, start })));

const thing = (number: number, at: string | null): { thing: PathThing } => ({
  thing: { at, day: number, kind: "do", who: null, words: `${number} ${at}` },
});

const heldOn = (number: number, id: string, dueOn: string, kind: PathThing["kind"] = "do") => ({
  assignmentId: id,
  createdAt: WEDNESDAY,
  doneOn: null,
  dueOn: day(dueOn),
  id,
  isDayPicked: false,
  kind: "task" as const,
  language: null,
  lawGroup: null,
  round: 1,
  row: { ...held(number), kind, rowId: id },
  situationId: null,
  startedOn: null,
  toldAt: GIVEN,
  trainingId: null,
  trainingVersion: null,
  validUntil: null,
});

describe("the days of a first month", () => {
  it("counts from a Wednesday and skips the days they don't work", () => {
    expect(dates(OFFICE, WEDNESDAY)).toStrictEqual([
      "2026-06-02",
      "2026-06-03",
      "2026-06-04",
      "2026-06-05",
      "2026-06-08",
      "2026-06-16",
    ]);

    // Closed on Mondays, and hired from one: day one is Tuesday, and Sunday is a day of work.
    expect(dates(SHOP, day("2026-06-08"))).toStrictEqual([
      "2026-06-07",
      "2026-06-09",
      "2026-06-10",
      "2026-06-11",
      "2026-06-12",
      "2026-06-19",
    ]);
  });

  it("gives back the days of work somebody was away, and leaves what was for before", () => {
    const ill = { awayFrom: day("2026-06-05"), back: day("2026-06-08"), days: OFFICE };

    expect(
      ["2026-06-04", "2026-06-05", "2026-06-08", "2026-06-12"].map((iso) =>
        toIso(moveByAway(day(iso), ill)),
      ),
    ).toStrictEqual(["2026-06-04", "2026-06-08", "2026-06-09", "2026-06-15"]);
  });

  it("keeps a course that came after its day, or while they were away, for the day they're told", () => {
    const monday = day("2026-06-08");
    const late = (attrs: Partial<PlannedAssignment>) => [row(1, attrs)];
    const there = noah({ toldOn: monday });
    const wasOff = noah({ back: { awayFrom: day("2026-06-04"), on: monday }, toldOn: monday });

    expect(gets(there, monday, late({ cameOn: day("2026-06-05") }))).toStrictEqual([
      ["support-1", "2026-06-08"],
    ]);

    expect(
      gets(wasOff, monday, [row(2, { datedOn: GIVEN }), row(1)]).map(([id]) => id),
    ).toStrictEqual(["support-2"]);

    // It was there all along, or went into the month once its day was over.
    expect(gets(there, monday, late({ cameOn: day("2026-06-02") }))).toStrictEqual([]);

    expect(gets(there, monday, late({ cameOn: monday, datedOn: day("2026-06-05") }))).toStrictEqual(
      [],
    );
  });

  it("reads by day and by hour, with what has no hour last", () => {
    const rows = [thing(1, null), thing(1, "14:00"), thing(0, null), thing(1, "09:30")];

    expect(sortRows(rows).map(({ thing: { at, day: number } }) => [number, at])).toStrictEqual([
      [0, null],
      [1, "09:30"],
      [1, "14:00"],
      [1, null],
    ]);

    expect([0, 1, 2, 5, 6].map((number) => partOfDay(number))).toStrictEqual([
      "before",
      "dayOne",
      "weekOne",
      "weekOne",
      "monthOne",
    ]);
  });
});

describe("who gets a first month", () => {
  it("gives somebody new every row on its day, whenever they were put on the list", () => {
    expect(gets(noah())).toStrictEqual([
      ["support-0", "2026-06-03"],
      ["support-1", "2026-06-03"],
      ["support-2", "2026-06-04"],
      ["support-3", "2026-06-05"],
      ["support-4", "2026-06-08"],
      ["support-10", "2026-06-16"],
    ]);
  });

  it("gives only what makes their place ready while their first day is ahead", () => {
    expect(gets(noah({ stay: null }), day("2026-05-26"))).toStrictEqual([
      ["support-0", "2026-06-02"],
    ]);
  });

  it("isn't for whoever worked there before, also when they're listed after it was given", () => {
    const today = day("2026-05-20");
    const listed = { fromDay: today, openedAt: today };
    const veteran = noah({ firstDay: day("2024-02-01"), stay: listed });

    const earlier = noah({
      firstDay: null,
      groups: [{ addedAt: day("2026-04-01"), groupId: "support", joinedOn: day("2026-04-01") }],
      stay: { fromDay: day("2026-04-01"), openedAt: day("2026-04-01") },
    });

    expect(gets(veteran, today)).toStrictEqual([]);
    expect(gets(earlier, GIVEN)).toStrictEqual([]);
  });

  it("starts the new team's month on the day somebody changes teams", () => {
    const moved = noah({
      groups: [{ addedAt: day("2026-06-10"), groupId: "support", joinedOn: day("2026-06-10") }],
    });

    expect(gets(moved, day("2026-06-10")).slice(1, 3)).toStrictEqual([
      ["support-1", "2026-06-10"],
      ["support-2", "2026-06-11"],
    ]);
  });

  it("goes on where it was when both teams give the same month", () => {
    const works = [1, 3].map((number) => ({
      assignmentId: `warehouse-${number}`,
      createdAt: WEDNESDAY,
      doneOn: number === 1 ? WEDNESDAY : null,
      dueOn: day("2026-06-08"),
      id: `work-${number}`,
      isDayPicked: false,
      kind: "task" as const,
      language: null,
      lawGroup: null,
      round: 1,
      row: held(number),
      situationId: null,
      startedOn: null,
      toldAt: GIVEN,
      trainingId: null,
      trainingVersion: null,
      validUntil: null,
    }));

    const today = day("2026-06-10");
    const groups = [{ addedAt: today, groupId: "support", joinedOn: today }];

    const plan = planWorks({
      assignments: [row(1), row(3)],
      person: noah({ groups, works }),
      today,
    });

    expect(plan).toStrictEqual({
      create: [],
      drop: [],
      move: [
        {
          assignmentId: "support-3",
          dueOn: day("2026-06-08"),
          id: "work-3",
          isDayPicked: false,
          round: 1,
        },
      ],
    });
  });

  it("doesn't bring somebody a row added for a day they already had", () => {
    expect(gets(noah(), day("2026-06-05"), [row(2), row(10)])).toStrictEqual([
      ["support-10", "2026-06-16"],
    ]);
  });

  it("adds a row after the days somebody was away", () => {
    const later = {
      assignmentId: "support-10",
      createdAt: WEDNESDAY,
      doneOn: null,
      dueOn: day("2026-06-18"),
      id: "work-10",
      isDayPicked: false,
      kind: "task" as const,
      language: null,
      lawGroup: null,
      round: 1,
      row: held(10),
      situationId: null,
      startedOn: null,
      toldAt: GIVEN,
      trainingId: null,
      trainingVersion: null,
      validUntil: null,
    };

    expect(gets(noah({ works: [later] }), day("2026-06-12"), [row(10), row(12)])).toStrictEqual([
      ["support-12", "2026-06-22"],
    ]);
  });

  it("adds a row on one day, whatever order the others come in and whichever was put off", () => {
    const moved = heldOn(10, "moved", "2026-06-25");
    const there = heldOn(10, "there", "2026-06-16");
    const askedAgain = heldOn(11, "asked", "2026-06-24", "say");

    const added = [
      [moved, there],
      [there, moved],
      [there, askedAgain],
    ].map((works) => gets(noah({ works }), day("2026-06-12"), [row(12)])[0]?.[1]);

    expect(added).toStrictEqual(["2026-06-18", "2026-06-18", "2026-06-18"]);
  });

  it("starts for one person on the day somebody picked", () => {
    const from = day("2026-06-11");

    const picked = ROWS.map((number) =>
      row(number, {
        groupIds: new Set(),
        month: { ...held(number), from },
        personIds: new Set(["noah"]),
      }),
    );

    const veteran = noah({ firstDay: day("2024-02-01") });

    expect(gets(veteran, day("2026-06-08"), picked).slice(0, 3)).toStrictEqual([
      ["support-0", "2026-06-10"],
      ["support-1", "2026-06-11"],
      ["support-2", "2026-06-12"],
    ]);

    expect(gets(noah({ id: "nina" }), day("2026-06-08"), picked)).toStrictEqual([]);
  });

  it("starts the day somebody is back when they were away on their first one", () => {
    const back = { awayFrom: WEDNESDAY, on: day("2026-06-08") };

    expect(gets(noah({ back }), day("2026-06-08")).slice(1, 3)).toStrictEqual([
      ["support-1", "2026-06-08"],
      ["support-2", "2026-06-09"],
    ]);
  });
});

describe("a law's course in a first month", () => {
  const course = { everyMonths: 12, kind: "training" as const, trainingId: "harassment" };
  const assignments = [...month(), row(3, { ...course, id: "course" })];
  const nextYear = day("2027-05-10");

  const took = {
    ...heldOn(3, "course", "2026-06-05", "learn"),
    doneOn: day("2026-06-05"),
    kind: "training" as const,
    startedOn: day("2026-06-05"),
    toldAt: GIVEN,
    trainingId: "harassment",
    trainingVersion: 1,
    validUntil: null,
  };

  const comes = (person: PlannedPerson, today = nextYear) =>
    planWorks({ assignments, person, today }).create.map(({ assignmentId, dueOn, round }) => [
      assignmentId,
      toIso(dueOn),
      round,
    ]);

  it("comes back a month before its year is over, and none of the month's other days do", () => {
    expect(comes(noah({ works: [took] }), day("2027-05-05"))).toStrictEqual([]);
    expect(comes(noah({ works: [took] }))).toStrictEqual([["course", "2027-06-05", 2]]);
  });

  it("comes as no part of the month for whoever took it somewhere else before", () => {
    const proofs = [
      {
        doneOn: day("2025-06-01"),
        isEndGiven: true,
        isOurs: false,
        lawGroup: null,
        trainingId: "harassment",
        validUntil: day("2027-06-01"),
      },
    ];

    expect(comes(noah({ proofs }))).toStrictEqual([["course", "2027-06-01", 2]]);
  });

  it("doesn't come for somebody who left that team", () => {
    expect(comes(noah({ groups: [], works: [took] }))).toStrictEqual([]);
  });
});
