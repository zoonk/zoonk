import { describe, expect, it } from "vitest";
import { planWorks } from "./plan-works";
import { type PlannedAssignment, type PlannedPerson } from "./planned";

type PlannedWork = PlannedPerson["works"][number];

const day = (iso: string) => new Date(`${iso}T00:00:00.000Z`);
const JOINED = day("2026-01-05");
const GIVEN = day("2026-03-02");

function given(
  id: string,
  {
    givenOn = GIVEN,
    groups = [],
    people = [],
    ...attrs
  }: Partial<PlannedAssignment> & { groups?: string[]; people?: string[] } = {},
): PlannedAssignment {
  return {
    apart: false,
    cameOn: null,
    createdAt: givenOn,
    datedOn: givenOn,
    dueInDays: null,
    dueInMonths: null,
    dueOn: null,
    everyMonths: null,
    forEveryone: groups.length === 0 && people.length === 0,
    givenOn,
    groupIds: new Set(groups),
    id,
    kind: "training",
    language: null,
    law: null,
    lawGroup: null,
    month: null,
    newsVersion: null,
    personIds: new Set(people),
    situationId: null,
    trainingId: "refunds",
    whoeverJoins: true,
    ...attrs,
  };
}

function work(assignmentId: string, attrs: Partial<PlannedWork> = {}): PlannedWork {
  return {
    assignmentId,
    createdAt: GIVEN,
    doneOn: null,
    dueOn: null,
    id: `work-${assignmentId}`,
    isDayPicked: false,
    kind: "training",
    language: null,
    lawGroup: null,
    round: 1,
    row: null,
    situationId: null,
    startedOn: null,
    toldAt: GIVEN,
    trainingId: "refunds",
    trainingVersion: null,
    validUntil: null,
    ...attrs,
  };
}

function person(attrs: Partial<PlannedPerson> = {}): PlannedPerson {
  return {
    back: null,
    firstDay: JOINED,
    groups: [],
    id: "nina",
    proofs: [],
    records: [],
    since: JOINED,
    stay: { fromDay: JOINED, openedAt: JOINED },
    stays: [{ fromDay: JOINED, toDay: null }],
    toldOn: GIVEN,
    workingDays: [1, 2, 3, 4, 5],
    works: [],
    ...attrs,
  };
}

const NOTHING = { create: [], drop: [], move: [] };

function plan(
  assignments: PlannedAssignment[],
  {
    redatedId,
    rescheduledId,
    today = GIVEN,
    ...attrs
  }: Partial<PlannedPerson> & { redatedId?: string; rescheduledId?: string; today?: Date } = {},
) {
  return planWorks({
    assignments,
    person: person({ toldOn: today, ...attrs }),
    redatedId,
    rescheduledId,
    today,
  });
}

function gets(...asked: Parameters<typeof plan>) {
  return plan(...asked).create.map(({ assignmentId, dueOn, round }) => [
    assignmentId,
    dueOn?.toISOString().slice(0, 10) ?? null,
    round,
  ]);
}

const SUPPORT = { groups: [{ addedAt: JOINED, groupId: "support", joinedOn: JOINED }] };

function took(trainingVersion: number): PlannedWork {
  return work("everyone", { doneOn: GIVEN, startedOn: GIVEN, trainingVersion });
}

function practice(id: string, givenOn: Date): PlannedAssignment {
  return given(id, { givenOn, kind: "situation", situationId: "sofa", trainingId: null });
}

function spanish(id: string): PlannedAssignment {
  return given(id, { kind: "language", language: "es", trainingId: null });
}

function every(everyMonths: number | null, season: string | null = null): PlannedAssignment[] {
  return [given("yearly", { everyMonths, law: { everyMonths, monthsAtFirst: null, season } })];
}

function joins(on: Date) {
  return { since: on, stays: [{ fromDay: on, toDay: null }], today: on };
}

function moveTo(dueOn: Date, isDayPicked = false) {
  return {
    ...NOTHING,
    move: [{ assignmentId: "yearly", dueOn, id: "open", isDayPicked, round: 2 }],
  };
}

describe("what somebody is given", () => {
  it("is one course when everybody and their team both give it, by the sooner of the two days", () => {
    const both = [
      given("everyone", { dueOn: day("2026-04-30") }),
      given("support", { dueOn: day("2026-04-10"), groups: ["support"] }),
      given("undated"),
    ];

    expect(gets(both, SUPPORT)).toStrictEqual([["support", "2026-04-10", 1]]);
  });

  it("goes to the other one when the one behind it stops, and leaves the list when none is left", () => {
    const everyone = given("everyone", { dueOn: day("2026-04-30") });
    const works = [work("support", { dueOn: day("2026-04-10") })];

    expect(plan([everyone], { ...SUPPORT, works })).toStrictEqual({
      ...NOTHING,
      move: [
        {
          assignmentId: "everyone",
          dueOn: day("2026-04-30"),
          id: "work-support",
          isDayPicked: false,
          round: 1,
        },
      ],
    });

    expect(plan([], { works })).toStrictEqual({ ...NOTHING, drop: ["work-support"] });
  });

  it("stays when they started it, whatever stops", () => {
    expect(plan([], { works: [work("support", { startedOn: GIVEN })] })).toStrictEqual(NOTHING);
  });

  it("comes closer when somebody gives it again with a sooner day, and never moves back by itself", () => {
    const works = [work("everyone", { dueOn: day("2026-04-30") })];
    const everyone = given("everyone", { dueOn: day("2026-04-30") });
    const again = { dueOn: day("2026-03-20"), groups: ["support"] };

    expect(
      plan([everyone, given("urgent", { ...again, givenOn: day("2026-03-10") })], {
        ...SUPPORT,
        today: day("2026-03-10"),
        works,
      }).move,
    ).toMatchObject([{ assignmentId: "urgent", dueOn: day("2026-03-20") }]);

    const both = [everyone, given("older", again)];

    expect(plan(both, { ...SUPPORT, works })).toStrictEqual(NOTHING);

    expect(plan(both, { ...SUPPORT, redatedId: "older", works }).move).toMatchObject([
      { assignmentId: "older", dueOn: day("2026-03-20") },
    ]);
  });

  it("asked twice changes nothing", () => {
    const assignments = [given("everyone", { dueOn: day("2026-04-30") })];
    const [made] = plan(assignments).create;

    expect(plan(assignments, { works: [work("everyone", made)] })).toStrictEqual(NOTHING);
  });
});

describe("whoever joins later", () => {
  const LATER = day("2026-05-04");
  const newcomer = joins(LATER);

  it("has as many days as everybody had, or counts them from their own first day", () => {
    expect(gets([given("dated", { dueOn: day("2026-03-12") })], newcomer)).toStrictEqual([
      ["dated", "2026-05-14", 1],
    ]);

    expect(gets([given("week-one", { dueInDays: 7 })], newcomer)).toStrictEqual([
      ["week-one", "2026-05-11", 1],
    ]);
  });

  it("counts months by the calendar, as a law says them", () => {
    const newcomerIn = joins(day("2026-03-10"));

    expect(gets([given("law", { dueInMonths: 3 })], newcomerIn)).toStrictEqual([
      ["law", "2026-06-10", 1],
    ]);
  });

  it("has as many days as somebody new from their first one, and whoever was there a week from being told", () => {
    const toldOn = day("2026-03-04");

    const due = (dueInDays: number, attrs: Partial<PlannedPerson> = {}) =>
      gets([given("law", { dueInDays })], { toldOn, ...attrs }).map(([, dueOn]) => dueOn);

    expect(due(0)).toStrictEqual(["2026-03-11"]);
    expect(due(30)).toStrictEqual(["2026-04-03"]);

    const today = { since: GIVEN, stay: { fromDay: GIVEN, openedAt: GIVEN }, toldOn: GIVEN };

    expect(due(0, today)).toStrictEqual(["2026-03-02"]);
    expect(due(30, today)).toStrictEqual(["2026-04-01"]);
  });

  it("is never due before the day the message about it leaves", () => {
    const toldOn = day("2026-03-04");

    expect(gets([given("soon", { dueOn: day("2026-03-03") })], { toldOn })).toStrictEqual([
      ["soon", "2026-03-04", 1],
    ]);

    expect(gets([given("later", { dueOn: day("2026-03-06") })], { toldOn })).toStrictEqual([
      ["later", "2026-03-06", 1],
    ]);
  });

  it("isn't given what was only for whoever was there", () => {
    expect(gets([given("then", { whoeverJoins: false })], newcomer)).toStrictEqual([]);

    expect(
      gets([given("team", { groups: ["support"], whoeverJoins: false })], {
        groups: [{ addedAt: LATER, groupId: "support", joinedOn: LATER }],
        today: LATER,
      }),
    ).toStrictEqual([]);
  });

  it("starts again from the day somebody who left is back, in their old team too, and keeps what was theirs", () => {
    const returned = {
      ...SUPPORT,
      since: LATER,
      stays: [
        { fromDay: JOINED, toDay: day("2026-04-01") },
        { fromDay: LATER, toDay: null },
      ],
      today: LATER,
    };

    const dated = { dueOn: day("2026-03-12") };

    const all = [
      given("everyone", dated),
      given("team", { ...dated, groups: ["support"], trainingId: "lifting" }),
      given("named", { ...dated, people: ["nina"], trainingId: "scams", whoeverJoins: false }),
      given("then", { ...dated, trainingId: "tills", whoeverJoins: false }),
    ];

    expect(gets(all, returned)).toStrictEqual(
      ["everyone", "named", "team", "then"].map((id) => [id, "2026-05-14", 1]),
    );

    expect(
      gets([given("between", { givenOn: day("2026-04-20"), whoeverJoins: false })], returned),
    ).toStrictEqual([]);
  });

  it("counts from joining a team, not from years at the company", () => {
    expect(
      gets([given("team", { dueInDays: 30, groups: ["support"] })], {
        groups: [{ addedAt: LATER, groupId: "support", joinedOn: LATER }],
        today: LATER,
      }),
    ).toStrictEqual([["team", "2026-06-03", 1]]);
  });

  it("gets what was given while they were away from the day they came back", () => {
    const back = { awayFrom: day("2026-02-20"), on: day("2026-03-20") };

    expect(
      gets([given("while-away", { dueOn: day("2026-03-12") })], { back, today: back.on }),
    ).toStrictEqual([["while-away", "2026-03-30", 1]]);
  });
});

describe("next year", () => {
  const yearly = given("yearly", { dueOn: day("2026-04-10"), everyMonths: 12 });

  const done = work("yearly", {
    doneOn: day("2026-04-08"),
    startedOn: day("2026-04-08"),
    trainingVersion: 1,
  });

  it("is there 30 days before a year from their own finish, as another round", () => {
    expect(gets([yearly], { today: day("2027-03-08"), works: [done] })).toStrictEqual([]);

    expect(gets([yearly], { today: day("2027-03-09"), works: [done] })).toStrictEqual([
      ["yearly", "2027-04-08", 2],
    ]);
  });

  it.each([
    [24, "2027-03-09", "2027-04-08"],
    [null, "2027-03-09", "2027-04-08"],
    [6, "2026-09-10", "2026-10-08"],
  ])(
    "comes at the sooner of its certificate's end and every %s months",
    (everyMonths, today, dueOn) => {
      const doneOn = day("2026-04-08");
      const validUntil = day("2027-04-08");
      const asks = [given("yearly", { everyMonths })];
      const works = [{ ...done, validUntil }];
      // The same one, once they left and joined again.
      const proofs = [
        {
          doneOn,
          isEndGiven: false,
          isOurs: true,
          lawGroup: null,
          trainingId: "refunds",
          validUntil,
          version: 1,
        },
      ];

      expect(gets(asks, { today: day(today), works })).toStrictEqual([["yearly", dueOn, 2]]);
      expect(gets(asks, { proofs, today: day(today) })).toStrictEqual([["yearly", dueOn, 1]]);
    },
  );

  it("counts from last year's training somewhere else, by the day it's good until", () => {
    const proofs = [
      {
        doneOn: day("2025-06-01"),
        isEndGiven: true,
        isOurs: false,
        lawGroup: null,
        trainingId: "refunds",
        validUntil: day("2026-05-20"),
      },
    ];

    expect(gets([yearly], { proofs })).toStrictEqual([]);

    expect(gets([yearly], { proofs, today: day("2026-04-25") })).toStrictEqual([
      ["yearly", "2026-05-20", 1],
    ]);
  });

  it("counts one from before they left, unless everybody was asked again since", () => {
    const proofs = [
      {
        doneOn: GIVEN,
        isEndGiven: false,
        isOurs: true,
        lawGroup: null,
        trainingId: "refunds",
        validUntil: null,
        version: 1,
      },
    ];

    const back = day("2026-06-01");

    const again = {
      proofs,
      since: back,
      stay: { fromDay: back, openedAt: back },
      stays: [{ fromDay: back, toDay: null }],
      today: back,
    };

    const asked = given("asked", {
      givenOn: day("2026-04-01"),
      newsVersion: 2,
      whoeverJoins: false,
    });

    expect(gets([given("once")], again)).toStrictEqual([]);
    expect(gets([given("once"), asked], again)).toStrictEqual([["once", null, 1]]);
  });

  it("asks a nurse who also answers alarms for both, each by its own date", () => {
    const patients = given("patients", { apart: true, everyMonths: 12, lawGroup: "with-patients" });
    const alarms = given("alarms", { apart: true, everyMonths: 12, lawGroup: "responders" });
    const seen = work("patients", { doneOn: GIVEN, lawGroup: "with-patients" });

    expect(gets([patients, alarms], { works: [seen] })).toStrictEqual([["alarms", null, 1]]);

    const later = work("alarms", { doneOn: day("2026-06-01"), lawGroup: "responders" });

    expect(
      gets([patients, alarms], { today: day("2027-05-10"), works: [seen, later] }),
    ).toStrictEqual([
      ["alarms", "2027-06-01", 2],
      ["patients", "2027-06-09", 2],
    ]);
  });

  it("gives time to whoever's day passed long ago", () => {
    const proofs = [
      {
        doneOn: day("2024-01-10"),
        isEndGiven: true,
        isOurs: false,
        lawGroup: null,
        trainingId: "refunds",
        validUntil: null,
      },
    ];

    expect(gets([given("yearly", { everyMonths: 12 })], { proofs })).toStrictEqual([
      ["yearly", "2026-04-01", 1],
    ]);
  });

  it("never comes for a course given once and done, by any assignment", () => {
    expect(
      gets([given("once"), given("support", { groups: ["support"] })], {
        ...SUPPORT,
        today: day("2028-01-01"),
        works: [{ ...done, assignmentId: "once" }],
      }),
    ).toStrictEqual([]);
  });
});

describe("a day somebody picks for everybody who has it", () => {
  const PICKED = day("2027-03-20");

  const pick = (attrs: Partial<PlannedAssignment>) =>
    given("yearly", { datedOn: PICKED, everyMonths: 12, ...attrs });

  const open = work("yearly", { dueOn: day("2027-04-08"), id: "open", round: 2 });
  const last = work("yearly", { doneOn: day("2026-04-08"), startedOn: day("2026-04-08") });
  const again = { redatedId: "yearly", today: PICKED, works: [last, open] };

  it("is theirs when it came around again, and when they joined since it was given", () => {
    const dated = pick({ dueOn: day("2027-04-20") });

    expect(plan([dated], again)).toStrictEqual(moveTo(day("2027-04-20"), true));

    expect(
      plan([dated], { ...joins(day("2027-03-15")), redatedId: "yearly", works: [open] }),
    ).toStrictEqual(moveTo(day("2027-04-20"), true));
  });

  it("counts from when it was picked, for whoever has it and for whoever joins later", () => {
    const works = [open];

    expect(plan([pick({ dueInDays: 14 })], { ...again, works })).toStrictEqual(
      moveTo(day("2027-04-03")),
    );

    expect(gets([pick({ dueOn: day("2027-04-20") })], joins(day("2027-06-01")))).toStrictEqual([
      ["yearly", "2027-07-02", 1],
    ]);
  });

  it("leaves what came around again on its own day when it's a number of days, or none", () => {
    expect(plan([pick({ dueInDays: 14 })], again)).toStrictEqual(NOTHING);
    expect(plan([pick({})], again)).toStrictEqual(NOTHING);
  });
});

describe("another round, once its law's dates changed", () => {
  const doneOn = day("2026-04-08");
  const last = work("yearly", { doneOn, id: "last", startedOn: doneOn });
  const open = work("yearly", { dueOn: day("2027-04-08"), id: "open", round: 2 });
  const soon = { rescheduledId: "yearly", today: day("2027-03-20") };

  it("has the new day, or leaves the list until it has one", () => {
    const works = [last, open];
    const isGone = { ...NOTHING, drop: ["open"] };

    // The law's own year ends on March 31 for everybody.
    expect(plan(every(12, "04-01"), { ...soon, today: day("2028-03-10"), works })).toStrictEqual(
      moveTo(day("2028-03-31")),
    );

    expect(plan(every(24), { ...soon, works })).toStrictEqual(isGone);
    expect(plan(every(null), { ...soon, works })).toStrictEqual(isGone);
  });

  it.each([{ isDayPicked: true }, { startedOn: day("2027-03-18") }])(
    "stays on a day somebody picked, or once begun: %o",
    (attrs) => {
      const works = [last, { ...open, ...attrs }];

      expect(plan(every(24), { ...soon, works })).toStrictEqual(NOTHING);
    },
  );

  it("gives time when the new day passed, and is only of whoever took it before", () => {
    expect(plan(every(6), { ...soon, works: [last, open] })).toStrictEqual(
      moveTo(day("2027-04-19")),
    );

    expect(plan(every(24), { ...soon, works: [open] })).toStrictEqual(NOTHING);
  });
});

describe("what changed in a course", () => {
  const news = given("news", { kind: "news", newsVersion: 2 });

  it("goes only to whoever took the version before", () => {
    expect(gets([news], { works: [took(1)] })).toStrictEqual([["news", null, 1]]);
    expect(gets([news], { works: [took(2)] })).toStrictEqual([]);
    expect(gets([news], { works: [work("everyone", { startedOn: GIVEN })] })).toStrictEqual([]);
    expect(gets([news])).toStrictEqual([]);
  });

  it("isn't told twice", () => {
    const read = work("news", { doneOn: GIVEN, kind: "news", trainingVersion: 2 });

    expect(gets([news], { works: [took(1), read] })).toStrictEqual([]);
  });
});

describe("a practice and a language", () => {
  const practiced = work("first", {
    doneOn: day("2026-03-10"),
    kind: "situation",
    situationId: "sofa",
    trainingId: null,
  });

  it("can be given again, and once done answers everything that asked for it by then", () => {
    const first = practice("first", GIVEN);
    const works = [practiced];

    expect(
      gets([first, practice("support", GIVEN)], { today: day("2026-03-10"), works }),
    ).toStrictEqual([]);

    expect(
      gets([first, practice("again", day("2026-06-01"))], { today: day("2026-06-01"), works }),
    ).toStrictEqual([["again", null, 1]]);
  });

  it("is one language, however many give it", () => {
    const started = work("one", {
      kind: "language",
      language: "es",
      startedOn: GIVEN,
      trainingId: null,
    });

    expect(gets([spanish("one"), spanish("two")])).toStrictEqual([["one", null, 1]]);
    expect(plan([spanish("one"), spanish("two")], { works: [started] })).toStrictEqual(NOTHING);
  });
});
