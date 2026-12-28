import { setTimeout as delay } from "node:timers/promises";
import { foundRow, matching, tables } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { addIsoDays } from "@zoonk/utils/calendar-day";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { makeOneSchool } from "../_test-utils/one-school";
import { signInToSchool } from "../_test-utils/sign-in";
import { ready } from "../_test-utils/test-school";
import { refuseClosedYear } from "../access/closed-year";
import { defineSchoolList } from "../access/define-school-capability";
import { askSchool, changeSchool } from "../access/run-school-capability";
import { openOn } from "../access/school-day";
import { makeClass } from "../classes/make-class";
import { setClassHours } from "../classes/set-class-hours";
import { listMeetings } from "../day/class-meets";
import { leaveSchool, moveStudent } from "../people/enrollments";
import { buildCalendar } from "../places/calendar";
import { VELDORA_RULES } from "../seed/invented-rules";
import { addSchoolDays, removeSchoolDays, setHolidayDate } from "./change-days";
import { setDayLength, setSchoolCycle, setYearDates, splitYear } from "./change-year";
import { makeNextYear, seeNextYear } from "./next-year";
import { closeSchoolYear, dropDraftYear, openSchoolYear } from "./open-and-close";
import { readYear } from "./saved-year";
import { listSchoolYears, seeSchoolYear } from "./see-school-year";

const listStudents = defineSchoolList({
  area: "people",
  from: ({ schoolId }) => ({ school: schoolId }),
  input: z.strictObject({ schoolId: uuidSchema() }),
  name: "listStudents",
  output: z.array(z.object({ id: z.string() })),
  run: ({ reach }) =>
    reach.schoolPeople.findMany({ columns: { id: true }, where: { enrollments: true } }),
});

function setToday(day: string) {
  vi.setSystemTime(new Date(`${day}T12:00:00Z`));
}

async function makeOneClass() {
  const school = await makeOneSchool({
    classes: [{ grade: "6", name: "6A", students: [["Ava", "Moss"]], subjects: ["math"] }],
  });

  return { classId: school.classId("6A"), school };
}

async function readDayLengths(yearId: string) {
  const { calendars } = await ready(askSchool(seeSchoolYear, { yearId }));
  return calendars.map(({ minutesADay }) => minutesADay);
}

describe("a school's year", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    setToday("2026-10-01");
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("runs a whole year of a country nobody prepared, from opening to the next one", async () => {
    setToday("2027-07-01");

    const school = await makeOneSchool({
      classes: [
        {
          grade: "5",
          name: "Ring 5 East",
          students: [
            ["Ode", ""],
            ["Tam", ""],
          ],
          subjects: ["sea"],
        },
        { grade: "6", name: "Ring 6 East", students: [["Bex", ""]], subjects: ["sea"] },
        { grade: "7", name: "Ring 7", students: [["Ivo", ""]], subjects: ["sea"] },
      ],
      confirmed: false,
      place: "ZZ",
      rules: VELDORA_RULES,
      timeZone: "Atlantic/Azores",
      year: 2027,
    });

    const { yearId } = school;
    const year = await ready(askSchool(seeSchoolYear, { yearId }));

    expect(year.name).toBe("2027–28");
    expect(year.terms).toHaveLength(5);
    expect(year.calendars[0]?.counts).toMatchObject([{ need: 380, unit: "sessions" }]);

    await ready(changeSchool(setHolidayDate, { date: "2027-11-09", key: "moon", yearId }));

    const early = await changeSchool(closeSchoolYear, { yearId });

    expect(early).toStrictEqual({ reason: "notOver", status: "refused" });

    const next = await ready(askSchool(seeNextYear, { yearId }));

    expect(next.next?.name).toBe("2028–29");

    expect(next.groups.map(({ className, to }) => [className, to])).toStrictEqual([
      ["Ring 5 East", { classId: school.classId("Ring 6 East") }],
      ["Ring 6 East", { classId: school.classId("Ring 7") }],
      ["Ring 7", "leaves"],
    ]);

    const { students, yearId: nextId } = await ready(
      changeSchool(makeNextYear, {
        exceptions: [{ enrollmentId: school.enrollmentId(["Tam", ""]), to: "stays" }],
        groups: next.groups.map(({ classId, gradeKey, to }) => ({
          classId,
          gradeKey,
          to: to === "unclear" ? "leaves" : to,
        })),
        yearId,
      }),
    );

    expect(students).toBe(3);

    const moved = await school.within((db) =>
      db.query.enrollments.findMany({
        columns: { gradeKey: true },
        orderBy: { person: { givenName: "asc" } },
        where: { schoolClass: { yearId: nextId } },
        with: {
          person: { columns: { givenName: true } },
          schoolClass: { columns: { name: true } },
        },
      }),
    );

    expect(
      moved.map(({ gradeKey, person, schoolClass }) => [
        person.givenName,
        gradeKey,
        schoolClass.name,
      ]),
    ).toStrictEqual([
      ["Bex", "7", "Ring 7"],
      ["Ode", "6", "Ring 6 East"],
      ["Tam", "5", "Ring 5 East"],
    ]);

    setToday("2028-06-01");
    await ready(changeSchool(closeSchoolYear, { yearId }));
    await ready(changeSchool(openSchoolYear, { yearId: nextId }));

    const days = { from: "2027-10-04", kind: "no-class" as const, to: "2027-10-04", yearId };

    await expect(changeSchool(addSchoolDays, days)).resolves.toStrictEqual({
      reason: "yearClosed",
      status: "refused",
    });

    // The runner refuses for every area, whoever wrote the change.

    await expect(
      changeSchool(setClassHours, {
        classId: school.classId("Ring 7"),
        hours: [{ classSubjectId: school.subjectId("Ring 7", "sea"), meets: [], was: [] }],
      }),
    ).resolves.toStrictEqual({ reason: "yearClosed", status: "refused" });

    const { currentId } = await ready(askSchool(listSchoolYears, { schoolId: school.schoolId }));

    expect(currentId).toBe(nextId);
  });

  it("counts two strike days, says what they cost, and takes them back", async () => {
    setToday("2027-05-10");

    const school = await makeOneSchool({
      classes: [{ grade: "6", name: "6º A", students: [], subjects: ["math"] }],
      place: "BR",
      timeZone: "America/Sao_Paulo",
      year: 2027,
    });

    const { yearId } = school;

    const read = async (grade = "Anos Finais") => {
      const { calendars } = await ready(askSchool(seeSchoolYear, { yearId }));

      const calendar =
        calendars.find(({ names }) => names.some(({ name }) => name.pt?.includes(grade))) ??
        calendars[0];

      return Object.fromEntries((calendar?.counts ?? []).map((count) => [count.unit, count]));
    };

    // 224 days, counted apart from this code against the law, at the four hours a day it asks for.

    await expect(read()).resolves.toMatchObject({
      days: { daysToMakeUp: 0, have: 224, need: 200 },
      hours: { have: 896, need: 800 },
    });

    const strike = { from: "2027-05-11", kind: "no-class" as const, title: "Greve", yearId };
    const { days } = await ready(changeSchool(addSchoolDays, { ...strike, to: "2027-05-12" }));

    await expect(read()).resolves.toMatchObject({ days: { have: 222 }, hours: { have: 888 } });

    await ready(changeSchool(removeSchoolDays, { days, yearId }));

    await expect(read()).resolves.toMatchObject({ days: { have: 224 } });

    // A strike of six weeks goes under the law, and says by how much.
    await ready(changeSchool(addSchoolDays, { ...strike, to: "2027-06-25" }));
    const after = await read();

    expect(after.days?.daysToMakeUp).toBe(200 - (after.days?.have ?? 0));
    expect(after.days?.daysToMakeUp).toBeGreaterThan(0);

    await ready(
      changeSchool(addSchoolDays, {
        from: "2027-07-03",
        kind: "make-up",
        to: "2027-07-03",
        yearId,
      }),
    );

    const madeUp = await read();

    expect(madeUp.days?.daysToMakeUp).toBe((after.days?.daysToMakeUp ?? 0) - 1);
  });

  it("changes how long a day is for the grades on the screen, this year and next", async () => {
    const school = await makeOneSchool({
      classes: [{ grade: "6", name: "6º A", students: [], subjects: ["math"] }],
      place: "BR",
    });

    const { yearId } = school;

    const { calendars } = await ready(askSchool(seeSchoolYear, { yearId }));
    const [first] = calendars;

    await expect(readDayLengths(yearId)).resolves.toStrictEqual([240, 300]);

    await ready(
      changeSchool(setDayLength, { for: first?.names.map(({ key }) => key), minutes: 260, yearId }),
    );

    await expect(readDayLengths(yearId)).resolves.toStrictEqual([260, 300]);

    const next = await ready(changeSchool(makeNextYear, { groups: [], yearId }));

    await expect(readDayLengths(next.yearId)).resolves.toStrictEqual([260, 300]);
  });

  it("counts Texas by its minutes", async () => {
    const { yearId } = await makeOneSchool({
      classes: [{ grade: "6", name: "6A", students: [], subjects: [] }],
    });

    const { calendars } = await ready(askSchool(seeSchoolYear, { yearId }));

    // 192 days, counted apart from this code, of seven hours each.

    expect(calendars[0]?.classDays).toBe(192);

    expect(calendars[0]?.counts).toMatchObject([
      { daysToMakeUp: 0, have: 192 * 420, need: 75_600, unit: "minutes" },
    ]);
  });

  it("keeps both changes when two people add days at once", async () => {
    const { within, yearId } = await makeOneSchool({
      classes: [{ grade: "6", name: "6A", students: [], subjects: [] }],
    });

    const add = (day: string) =>
      changeSchool(addSchoolDays, { from: day, kind: "no-class", to: day, yearId });

    await Promise.all(["2026-10-05", "2026-10-06", "2026-10-07"].map((day) => ready(add(day))));
    const { rules } = await within((db) => readYear(db, yearId));

    expect(rules.days.map(({ date }) => date).toSorted()).toStrictEqual([
      "2026-10-05",
      "2026-10-06",
      "2026-10-07",
    ]);
  });

  it("throws a draft away and puts everyone back where they were", async () => {
    const school = await makeOneSchool({
      classes: [
        { grade: "6", name: "6A", students: [["Ava", "Moss"]], subjects: ["math"] },
        { grade: "6", name: "6B", students: [["Ben", "Ito"]], subjects: ["math"] },
        { grade: "7", name: "7A", students: [], subjects: ["math"] },
        { grade: "7", name: "7C", students: [], subjects: ["math"] },
      ],
      staff: [
        { name: ["Grace", "Lin"], place: { inClass: "7A", subject: "math" }, role: "teacher" },
        {
          // A substitute's last day is this year's, and next year isn't theirs.
          endedAt: new Date("2026-11-01"),
          name: ["Sam", "Weiss"],
          place: { inClass: "7A", subject: "math" },
          role: "substitute",
        },
      ],
    });

    const { yearId } = school;
    const { groups } = await ready(askSchool(seeNextYear, { yearId }));

    // 6A goes to 7A by its letter. Nothing says where 6B goes, so the office does.

    expect(groups.map(({ to }) => to)).toStrictEqual([
      { classId: school.classId("7A") },
      "unclear",
    ]);

    const [first] = groups;

    await expect(
      changeSchool(makeNextYear, {
        groups: [
          { classId: first?.classId ?? "", gradeKey: "6", to: { classId: school.classId("7A") } },
        ],
        yearId,
      }),
    ).resolves.toStrictEqual({ reason: "placeEveryone", status: "refused" });

    const all = groups.map(({ classId, gradeKey }) => ({
      classId,
      gradeKey,
      to: { classId: school.classId("7A") },
    }));

    const made = await ready(changeSchool(makeNextYear, { groups: all, yearId }));

    const roles = await school.within((db) =>
      db.query.schoolRoles.findMany({
        columns: {},
        where: { classSubject: { schoolClass: { yearId: made.yearId } } },
        with: { person: { columns: { givenName: true } } },
      }),
    );

    expect(roles).toStrictEqual([{ person: { givenName: "Grace" } }]);

    await expect(changeSchool(makeNextYear, { groups: all, yearId })).resolves.toStrictEqual({
      reason: "alreadyThere",
      status: "refused",
    });

    await ready(changeSchool(dropDraftYear, { yearId: made.yearId }));

    const enrollments = await school.within((db) =>
      db.query.enrollments.findMany({
        columns: { endsOn: true },
        with: { schoolClass: { columns: { yearId: true } } },
      }),
    );

    expect(enrollments).toStrictEqual([
      { endsOn: null, schoolClass: { yearId } },
      { endsOn: null, schoolClass: { yearId } },
    ]);
  });

  it("asks where the last grade of a stage goes when the school has the next one, and counts who finishes", async () => {
    const school = await makeOneSchool({
      classes: [
        { grade: "EM3", name: "3ª série A", students: [["Aline", "Peixoto"]], subjects: ["math"] },
        { grade: "6", name: "6º A", students: [["Lia", "Fontes"]], subjects: ["math"] },
        { grade: "9", name: "9º A", students: [["Breno", "Cardim"]], subjects: ["math"] },
      ],
      place: "BR",
      timeZone: "America/Sao_Paulo",
    });

    const { groups } = await ready(askSchool(seeNextYear, { yearId: school.yearId }));

    expect(groups.map(({ className, newClass, to }) => [className, newClass, to])).toStrictEqual([
      ["6º A", "7º A", "new"],
      ["9º A", "1ª série A", "unclear"],
      ["3ª série A", null, "leaves"],
    ]);
  });

  it("makes the class a growing school doesn't have yet, and asks where a stage ends", async () => {
    const school = await makeOneSchool({
      classes: [
        { grade: "5", name: "5A", students: [["Ben", "Ito"]], subjects: ["math"] },
        { grade: "7", name: "7B", students: [["Pia", "Kowal"]], subjects: ["math"] },
      ],
    });

    const { yearId } = school;
    const { groups } = await ready(askSchool(seeNextYear, { yearId }));

    expect(groups.map(({ newClass, to }) => [newClass, to])).toStrictEqual([
      ["6A", "unclear"],
      ["8B", "new"],
    ]);

    const made = await ready(
      changeSchool(makeNextYear, {
        groups: groups.map(({ classId, gradeKey }) => ({ classId, gradeKey, to: "new" as const })),
        yearId,
      }),
    );

    const classes = await school.within((db) =>
      db.query.schoolClasses.findMany({
        columns: { name: true },
        orderBy: { name: "asc" },
        where: { yearId: made.yearId },
        with: {
          enrollments: {
            columns: { gradeKey: true },
            with: { person: { columns: { givenName: true } } },
          },
          subjects: { columns: { id: true } },
        },
      }),
    );

    expect(
      classes.map(({ enrollments, name }) => [
        name,
        enrollments.map(({ gradeKey, person }) => `${person.givenName} ${gradeKey}`),
      ]),
    ).toStrictEqual([
      ["5A", []],
      ["6A", ["Ben 6"]],
      ["7B", []],
      ["8B", ["Pia 8"]],
    ]);

    // A new class has every subject of its grade, not only those the old one kept.
    expect(classes[1]?.subjects.length).toBeGreaterThan(1);
  });

  it("keeps a class's students between two years, for whoever teaches them", async () => {
    const [principal, grace, theo] = await Promise.all([
      userFixture({ name: "Dana Cole" }),
      userFixture({ name: "Grace Lin" }),
      userFixture({ name: "Theo Park" }),
    ]);

    const school = await makeOneSchool({
      classes: [
        { grade: "6", name: "6A", students: [["Ava", "Moss"]], subjects: ["math"] },
        { grade: "7", name: "7A", students: [], subjects: ["math"] },
      ],
      staff: [
        { email: principal.email, name: ["Dana", "Cole"], role: "principal" },
        { email: grace.email, name: ["Grace", "Lin"], place: { inClass: "6A" }, role: "teacher" },
        { email: theo.email, name: ["Theo", "Park"], place: { inClass: "7A" }, role: "teacher" },
      ],
    });

    async function countStudents(account: { email: string; id: string; name: string }) {
      await signInToSchool(account);
      const { length } = await ready(askSchool(listStudents, { schoolId: school.schoolId }));
      await signInToSchool(principal);
      return length;
    }

    const { yearId } = school;
    await signInToSchool(principal);

    const made = await ready(
      changeSchool(makeNextYear, {
        groups: [
          { classId: school.classId("6A"), gradeKey: "6", to: { classId: school.classId("7A") } },
        ],
        yearId,
      }),
    );

    // The holidays: last year is over but not closed, and next year's first day hasn't come.
    setToday("2027-07-20");

    await expect(countStudents(grace)).resolves.toBe(1);
    await expect(countStudents(theo)).resolves.toBe(0);

    await ready(changeSchool(openSchoolYear, { yearId: made.yearId }));

    await expect(countStudents(theo)).resolves.toBe(1);

    // Nobody closed it, and it's long over.
    setToday("2027-10-01");

    await expect(countStudents(grace)).resolves.toBe(0);

    setToday("2027-07-20");
    await ready(changeSchool(closeSchoolYear, { yearId }));

    await expect(countStudents(grace)).resolves.toBe(0);
  });

  it("closes only once a change of one of its classes that began before is saved", async () => {
    const { classId, school } = await makeOneClass();
    const { yearId } = school;

    const change = {
      capability: { closesYear: false, inClosedYear: false },
      target: { classId, id: classId },
    };

    setToday("2027-07-20");

    const began = Promise.withResolvers<null>();
    const order: string[] = [];

    const changing = school.within(async (client) => {
      await refuseClosedYear({ ...change, db: client });
      began.resolve(null);
      await delay(300);
      order.push("changed");
    });

    await began.promise;
    await ready(changeSchool(closeSchoolYear, { yearId }));
    order.push("closed");
    await changing;

    expect(order).toStrictEqual(["changed", "closed"]);

    await expect(
      school.within((client) => refuseClosedYear({ ...change, db: client })),
    ).rejects.toMatchObject({ reason: "yearClosed" });
  });

  it("lets the office move a student and let one go after next year was planned", async () => {
    const school = await makeOneSchool({
      classes: [
        {
          grade: "6",
          name: "6A",
          students: [
            ["Ava", "Moss"],
            ["Ben", "Ito"],
          ],
          subjects: ["math"],
        },
        { grade: "6", name: "6B", students: [], subjects: ["math"] },
        { grade: "7", name: "7A", students: [], subjects: ["math"] },
      ],
    });

    const { yearId } = school;
    const to7A = { classId: school.classId("7A") };

    const made = await ready(
      changeSchool(makeNextYear, {
        groups: [{ classId: school.classId("6A"), gradeKey: "6", to: to7A }],
        yearId,
      }),
    );

    await ready(
      changeSchool(moveStudent, {
        classId: school.classId("6B"),
        from: "2026-11-09",
        personId: school.personId(["Ava", "Moss"]),
      }),
    );

    await ready(
      changeSchool(leaveSchool, {
        lastDay: "2026-11-20",
        personId: school.personId(["Ben", "Ito"]),
      }),
    );

    setToday("2027-07-20");
    await ready(changeSchool(openSchoolYear, { yearId: made.yearId }));

    const places = await school.within((db) =>
      db.query.enrollments.findMany({
        columns: { whyEnded: true },
        // oxlint-disable-next-line zoonk/ordered-sort -- A related table's column can't be in a list.
        orderBy: { person: { givenName: "asc" }, startsOn: "asc" },
        with: {
          person: { columns: { givenName: true } },
          schoolClass: { columns: { name: true } },
        },
      }),
    );

    expect(
      places.map(({ person, schoolClass, whyEnded }) => [
        person.givenName,
        schoolClass.name,
        whyEnded,
      ]),
    ).toStrictEqual([
      ["Ava", "6A", "moved"],
      ["Ava", "6B", "yearEnded"],
      ["Ava", "7A", null],
      ["Ben", "6A", "left"],
    ]);

    // Last year isn't closed, and its place lets her in no longer than this year's does.
    const personId = school.personId(["Ava", "Moss"]);
    await ready(changeSchool(leaveSchool, { lastDay: "2027-08-20", personId }));

    const isIn = (now: string) =>
      school.within((db) =>
        db.$count(
          tables.enrollments,
          matching.enrollments({
            AND: [
              openOn({
                now: new Date(`${now}T12:00:00Z`),
                schools: [{ id: school.schoolId, timeZone: "UTC" }],
              }),
            ],
            personId,
          }),
        ),
      );

    await expect(isIn("2027-08-20")).resolves.toBeGreaterThan(0);
    await expect(isIn("2027-08-21")).resolves.toBe(0);
  });

  it("has everyone in class on the first day, when next year starts earlier than it was planned", async () => {
    const { classId, school } = await makeOneClass();

    const { yearId } = await ready(
      changeSchool(makeNextYear, {
        groups: [{ classId, gradeKey: "6", to: "new" }],
        yearId: school.yearId,
      }),
    );

    const { rules } = await school.within((db) => readYear(db, yearId));
    const starts = addIsoDays({ day: rules.starts, days: -7 });

    await ready(
      changeSchool(setYearDates, {
        ends: rules.ends,
        starts,
        terms: rules.terms.map(({ ends, key, starts: first }, index) => ({
          ends,
          key,
          starts: index === 0 ? starts : first,
        })),
        yearId,
      }),
    );

    setToday(starts);
    await ready(changeSchool(openSchoolYear, { yearId }));

    const there = await school.within((db) =>
      db.$count(
        tables.enrollments,
        matching.enrollments({
          endsOn: { isNull: true },
          schoolClass: { yearId },
          startsOn: { lte: new Date(starts) },
        }),
      ),
    );

    expect(there).toBe(1);
  });

  it("moves a weekly class to a timetable of two weeks, and splits the year in quarters", async () => {
    const school = await makeOneSchool({
      classes: [{ grade: "6", name: "6A", students: [], subjects: ["math"] }],
    });

    const { yearId } = school;
    const classSubjectId = school.subjectId("6A", "math");
    const nine = { ends: "09:50", starts: "09:00" };

    const setHours = (day: number) =>
      changeSchool(setClassHours, {
        classId: school.classId("6A"),
        hours: [{ classSubjectId, meets: [{ day, ...nine }], was: [] }],
      });

    await ready(setHours(1));
    await ready(changeSchool(setSchoolCycle, { cycle: { by: "week", weeks: 2 }, yearId }));
    await ready(changeSchool(splitYear, { into: "quarter", yearId }));

    const { meets, rules } = await school.within(async (db) => {
      const subject = foundRow(
        await db.query.classSubjects.findFirst({ where: { id: classSubjectId } }),
      );

      const { rules: saved } = await readYear(db, yearId);

      return { meets: subject.meets, rules: saved };
    });

    expect(rules.terms.map(({ name }) => name.en)).toStrictEqual([
      "Quarter 1",
      "Quarter 2",
      "Quarter 3",
      "Quarter 4",
    ]);

    const calendar = buildCalendar({ grade: "6", rules });
    const on = (date: string) => listMeetings({ calendar, date, meets, rules });

    expect([on("2026-10-05"), on("2026-10-19")]).toStrictEqual([[nine], [nine]]);
    expect(on("2026-10-06")).toStrictEqual([]);

    await expect(setHours(15)).resolves.toStrictEqual({ reason: "notInCycle", status: "refused" });
  });

  it("opens a new school's first year with its first class, and gives the box's names a number", async () => {
    const school = await makeOneSchool({
      confirmed: false,
      kind: "solo",
      name: "Teresa",
      place: "ZZ",
    });

    const mixed = {
      gradeKeys: ["4", "5"],
      name: "Fourth and fifth",
      schoolId: school.schoolId,
      students: "Tam\nOde Varga\n12 Bex",
    };

    // Nobody said which grade Ode is in.
    await expect(
      changeSchool(makeClass, { ...mixed, grades: { 1: "4", 12: "4" } }),
    ).resolves.toStrictEqual({ reason: "whichGrade", status: "refused" });

    const made = await ready(
      changeSchool(makeClass, { ...mixed, grades: { 1: "4", 12: "4", 2: "5" } }),
    );

    const people = await school.within((db) =>
      db.query.enrollments.findMany({
        columns: { gradeKey: true, number: true },
        orderBy: { number: "asc" },
        where: { classId: made.classId },
        with: { person: { columns: { familyName: true, givenName: true } } },
      }),
    );

    expect(people).toStrictEqual([
      { gradeKey: "4", number: 1, person: { familyName: null, givenName: "Tam" } },
      { gradeKey: "5", number: 2, person: { familyName: null, givenName: "Ode V." } },
      { gradeKey: "4", number: 12, person: { familyName: null, givenName: "Bex" } },
    ]);

    const { years } = await ready(askSchool(listSchoolYears, { schoolId: school.schoolId }));

    expect(years).toMatchObject([{ name: "2026–27", state: "open" }]);
  });
});
