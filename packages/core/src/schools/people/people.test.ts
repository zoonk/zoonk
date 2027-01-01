import { eq, foundRow, matching, sameAs, tables } from "@zoonk/db";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { freezeClock } from "../../_test-utils/frozen-clock";
import { makeOneSchool } from "../_test-utils/one-school";
import { type SchoolWorld, makeSchoolWorld } from "../_test-utils/school-world";
import { ready } from "../_test-utils/test-school";
import { inSchools } from "../access/in-schools";
import { askSchool, changeSchool, openSchoolRecord } from "../access/run-school-capability";
import { workInSchool } from "../access/work-in-school";
import { inClassOn } from "../attendance/expected-students";
import { changeClass } from "../classes/change-class";
import { seeFamily } from "../families/family-people";
import { makeNextYear } from "../years/next-year";
import { closeSchoolYear } from "../years/open-and-close";
import { changeStudentGrade } from "./change-grade";
import { addStudent, changePerson } from "./change-person";
import { addGuardian, changeCustody, seeCustody } from "./custody";
import { leaveSchool, moveStudent, undoEnrollmentChange } from "./enrollments";
import { addContact, seeContacts } from "./family";
import { saveHomeAddress } from "./home-address";
import { joinPeople, splitPeople } from "./join-people";
import { listPeople } from "./list-people";
import { seePerson } from "./see-person";

const OCTOBER_FIRST = new Date("2026-10-01T15:00:00Z");
const READY = expect.objectContaining({ status: "ready" });

function readEnrollments(world: SchoolWorld, personId: string) {
  return inSchools({ read: [world.home.schoolId] }, (db) =>
    db.query.enrollments.findMany({
      columns: { endsOn: true, id: true, number: true, startsOn: true, whyEnded: true },
      orderBy: { startsOn: "asc" },
      where: { personId },
      with: { schoolClass: { columns: { name: true } } },
    }),
  );
}

function day(date: Date | null): string {
  return date?.toISOString().slice(0, 10) ?? "now";
}

async function showEnrollments(world: SchoolWorld, personId: string) {
  const rows = await readEnrollments(world, personId);

  return rows.map(({ endsOn, schoolClass, startsOn, whyEnded }) =>
    [schoolClass.name, day(startsOn), day(endsOn), whyEnded].filter(Boolean).join(" "),
  );
}

type Change = { status: string } & { data?: { changeId: string } };

function undo(world: SchoolWorld, { change, personId }: { change: Change; personId: string }) {
  const changeId = change.data?.changeId ?? "";
  return world.as("office", () => changeSchool(undoEnrollmentChange, { changeId, personId }));
}

/** A second record of the child everything is about, in the same class. */
const ALL_RIGHTS = { getsMessages: true, mayPickUp: true, maySee: true };
const NO_RIGHTS = { getsMessages: false, mayPickUp: false, maySee: false };

async function addTwin(world: SchoolWorld): Promise<string> {
  const { classId, schoolId } = world.home;

  const { personId } = await ready(
    world.as("office", () =>
      changeSchool(addStudent, {
        classId,
        facts: { familyName: "Moss", givenName: "Ava J." },
        schoolId,
        startsOn: "2026-09-20",
      }),
    ),
  );

  return personId;
}

describe("the people of a school", () => {
  let world: SchoolWorld;

  beforeEach(async () => {
    world = await makeSchoolWorld();
  });

  it("finds anyone by their name, their family's or their number, and a teacher only their own", async () => {
    const { schoolId } = world.home;

    const find = (query: string, kind: "families" | "staff" | "students" = "students") =>
      world.as("office", () => askSchool(listPeople, { kind, query, schoolId }));

    await expect(find("")).resolves.toMatchObject({
      data: {
        counts: { families: 2, students: 3 },
        people: [
          // By last name, as this school's classes are.
          { about: ["6A"], name: "Ben Ito" },
          { about: ["6A"], name: "Ava Moss", number: 1 },
          { about: ["7B"], name: "Noah Reyes" },
        ],
      },
    });

    // Frank and Maya are Ava's parents.
    await expect(find("frank")).resolves.toMatchObject({
      data: { people: [{ name: "Ava Moss" }] },
    });

    await expect(find("moss", "families")).resolves.toMatchObject({
      data: { people: [{ about: ["Ava Moss"], name: "Frank Moss" }, { name: "Maya Moss" }] },
    });

    await world.as("office", () =>
      changeSchool(changePerson, {
        facts: {
          familyName: "Ito",
          givenName: "Ben",
          numbers: [{ label: "ID", value: "12-345 X" }],
        },
        personId: world.home.personId,
      }),
    );

    await expect(find("12345x")).resolves.toMatchObject({
      data: { people: [{ name: "Ben Ito" }] },
    });

    const seen = await world.as("mathTeacher", () =>
      askSchool(listPeople, { kind: "students", schoolId }),
    );

    expect(JSON.stringify(seen)).not.toContain("Noah");
    expect(seen).toMatchObject({ data: { counts: { students: 2 } } });
  });

  it("lists one class at a time, with the adults of its students and nobody else's", async () => {
    const { classId, schoolId } = world.home;

    const ofClass = (kind: "families" | "students", inClass = classId) =>
      world.as("office", () => askSchool(listPeople, { classId: inClass, kind, schoolId }));

    await expect(ofClass("students")).resolves.toMatchObject({
      data: {
        counts: { families: 2, students: 2 },
        people: [{ name: "Ben Ito" }, { name: "Ava Moss" }],
      },
    });

    await expect(ofClass("families")).resolves.toMatchObject({
      data: { people: [{ name: "Frank Moss" }, { name: "Maya Moss" }] },
    });

    const { classId: other } = world.homeElsewhere;

    await expect(ofClass("students", other)).resolves.toMatchObject({
      data: { counts: { families: 0 }, people: [{ name: "Noah Reyes" }] },
    });
  });

  it("lets one child leave on a Wednesday and another arrive, and loses nothing", async () => {
    const { classId, personId, schoolId } = world.home;
    const [first] = await readEnrollments(world, personId);

    await workInSchool(schoolId, async ({ db }) => {
      const roll = foundRow(
        await db
          .insert(tables.attendanceRolls)
          .values({
            classId,
            day: new Date("2026-09-15"),
            expected: [first?.id ?? ""],
            takenAt: new Date("2026-09-15T13:00:00Z"),
          })
          .returning(),
      );

      await db
        .insert(tables.attendanceMarks)
        .values({
          classId,
          code: "absent",
          enrollmentId: first?.id ?? "",
          meaning: "unexcused",
          rollId: roll.id,
        });
    });

    const left = await world.as("office", () =>
      changeSchool(leaveSchool, { lastDay: "2026-09-16", personId }),
    );

    expect(left).toStrictEqual(READY);

    const arrived = await world.as("office", () =>
      changeSchool(addStudent, {
        classId,
        facts: { birthDate: "2015-02-01", familyName: "Park", givenName: "Jun" },
        schoolId,
        startsOn: "2026-09-16",
      }),
    );

    const jun = arrived.status === "ready" ? arrived.data.personId : "";

    await expect(showEnrollments(world, personId)).resolves.toStrictEqual([
      expect.stringMatching(/^6A \S+ 2026-09-16 left$/u),
    ]);

    await expect(showEnrollments(world, jun)).resolves.toStrictEqual(["6A 2026-09-16 now"]);

    await expect(
      inSchools({ read: [schoolId] }, (db) =>
        db.$count(tables.attendanceMarks, eq(tables.attendanceMarks.classId, classId)),
      ),
    ).resolves.toBe(1);

    // Both were there that Wednesday, so Ava's number is still hers.
    await expect(
      inSchools({ read: [schoolId] }, (db) =>
        db.$count(
          tables.enrollments,
          matching.enrollments({ classId, number: sameAs(first?.number ?? null) }),
        ),
      ),
    ).resolves.toBe(1);

    await undo(world, { change: left, personId });

    await expect(showEnrollments(world, personId)).resolves.toStrictEqual([
      expect.stringMatching(/^6A \S+ now$/u),
    ]);
  });

  it("lets a child leave before their first day, so no class waits for them, and takes it back", async () => {
    const { classId, schoolId } = world.home;

    const added = await world.as("office", () =>
      changeSchool(addStudent, {
        classId,
        facts: { familyName: "Park", givenName: "Jun" },
        schoolId,
        startsOn: "2026-10-05",
      }),
    );

    const personId = added.status === "ready" ? added.data.personId : "";
    const see = () => world.as("office", () => askSchool(seePerson, { personId }));

    const left = await world.as("office", () =>
      changeSchool(leaveSchool, { lastDay: "2026-09-16", personId }),
    );

    expect(left).toStrictEqual(READY);

    await expect(see()).resolves.toMatchObject({ data: { enrollments: [] } });

    const list = await world.as("office", () =>
      askSchool(listPeople, { kind: "students", schoolId }),
    );

    expect(JSON.stringify(list)).not.toContain("Jun");

    await undo(world, { change: left, personId });

    await expect(see()).resolves.toMatchObject({
      data: { enrollments: [{ className: "6A", endsOn: null, startsOn: "2026-10-05" }] },
    });
  });

  it("moves a child to another class from a day on, and takes it back", async () => {
    const { personId } = world.home;
    const { classId } = world.homeElsewhere;
    const move = () => changeSchool(moveStudent, { classId, from: "2026-10-05", personId });

    const moved = await world.as("office", move);

    expect(moved).toStrictEqual(READY);

    await expect(world.as("office", move)).resolves.toStrictEqual({
      reason: "sameClass",
      status: "refused",
    });

    await expect(showEnrollments(world, personId)).resolves.toStrictEqual([
      expect.stringMatching(/^6A \S+ 2026-10-04 moved$/u),
      "7B 2026-10-05 now",
    ]);

    await undo(world, { change: moved, personId });

    await expect(showEnrollments(world, personId)).resolves.toStrictEqual([
      expect.stringMatching(/^6A \S+ now$/u),
    ]);
  });

  it("tells an adult nobody can write to from no adult at all, so the office adds nobody twice", async () => {
    const { classId, schoolId } = world.home;
    const asOffice = <T>(act: () => Promise<T>) => world.as("office", act);

    const { personId } = await ready(
      asOffice(() =>
        changeSchool(addStudent, {
          classId,
          facts: { familyName: "Park", givenName: "Jun" },
          schoolId,
          startsOn: "2026-09-16",
        }),
      ),
    );

    const see = () => asOffice(() => askSchool(seePerson, { personId }));

    await expect(see()).resolves.toMatchObject({
      data: { student: { hasAdults: false, hears: [] } },
    });

    await ready(
      asOffice(() =>
        changeSchool(addGuardian, {
          ...ALL_RIGHTS,
          adult: { familyName: "Park", givenName: "Min" },
          personId,
          relation: "grandfather",
        }),
      ),
    );

    await expect(see()).resolves.toMatchObject({
      data: { student: { hasAdults: true, hears: [] } },
    });
  });

  it("stops an adult at once when custody changes, whatever they had open", async () => {
    const { personId, schoolId } = world.home;

    await workInSchool(schoolId, ({ db }) =>
      db
        .insert(tables.personNotes)
        .values({
          area: "health",
          happenedOn: new Date("2026-09-01"),
          isAlert: true,
          kind: "allergy",
          personId,
        })
        .returning()
        .then(foundRow),
    );

    const adultId = await inSchools({ read: [world.home.schoolId] }, async (db) => {
      const mother = foundRow(
        await db.query.guardians.findFirst({ where: { childId: personId, maySee: true } }),
      );

      return mother.adultId;
    });

    const openAs = (persona: "mother" | "motherByPhone") =>
      world.as(persona, () => askSchool(seeFamily, { personId }));

    // Signed in on her computer and on her phone.
    await expect(openAs("mother")).resolves.toStrictEqual(READY);
    await expect(openAs("motherByPhone")).resolves.toStrictEqual(READY);

    const before = await world.as("office", () => openSchoolRecord(seeCustody, { personId }));

    expect(before).toMatchObject({ data: [{ maySee: false }, { maySee: true }] });

    await world.as("office", () =>
      changeSchool(changeCustody, { adultId, change: { maySee: false }, personId }),
    );

    // Somebody else had the same child open from before, and presses another switch of it.
    await expect(
      world.as("principal", () =>
        changeSchool(changeCustody, {
          adultId,
          change: { getsMessages: true, mayPickUp: false },
          personId,
        }),
      ),
    ).resolves.toMatchObject({
      data: { getsMessages: false, mayPickUp: false, maySee: false },
      status: "ready",
    });

    await expect(openAs("mother")).resolves.toStrictEqual({ status: "notFound" });
    await expect(openAs("motherByPhone")).resolves.toStrictEqual({ status: "notFound" });

    const [custody, history] = await inSchools({ read: [world.home.schoolId] }, async (db) => [
      foundRow(await db.query.guardians.findFirst({ where: { adultId, childId: personId } })),
      foundRow(
        await db.query.schoolHistories.findFirst({
          orderBy: { createdAt: "asc" },
          where: { capability: "changeCustody", personId },
        }),
      ),
    ]);

    expect(custody).toMatchObject({ getsMessages: false, mayPickUp: false, maySee: false });
    expect(history).toMatchObject({ after: { maySee: false }, before: { maySee: true } });
  });

  it("gives a child two homes, each with its own phone and its own language", async () => {
    const { personId } = world.homeElsewhere;

    const add = (givenName: string, address: string, language: string) =>
      world.as("office", async () => {
        const added = await changeSchool(addGuardian, {
          adult: { familyName: "Reyes", givenName },
          getsMessages: true,
          mayPickUp: true,
          maySee: true,
          personId,
          relation: "guardian",
        });

        const adultId = added.status === "ready" ? added.data.adultId : "";
        return changeSchool(addContact, { address, language, personId: adultId });
      });

    await expect(add("Elena", "(512) 555-0123", "es")).resolves.toStrictEqual(READY);
    await expect(add("Omar", "omar@example.com", "en")).resolves.toStrictEqual(READY);

    await expect(add("Zed", "call the bakery", "en")).resolves.toStrictEqual({
      reason: "unreadable",
      status: "refused",
    });

    await expect(
      world.as("office", () => askSchool(seeContacts, { personId })),
    ).resolves.toMatchObject({
      data: {
        adults: [
          {
            contacts: [{ address: "+15125550123", channel: "text", language: "es" }],
            name: "Elena Reyes",
          },
          { contacts: [{ address: "omar@example.com", language: "en" }], name: "Omar Reyes" },
          { contacts: [], name: "Zed Reyes" },
        ],
      },
    });
  });

  it("joins a second record of someone, shows both histories and takes them apart again", async () => {
    const { personId, schoolId } = world.home;
    const otherId = await addTwin(world);

    await expect(
      world.as("office", () => changeSchool(joinPeople, { otherId, personId })),
    ).resolves.toStrictEqual(READY);

    const joined = await world.as("office", () => askSchool(seePerson, { personId }));

    expect(joined).toMatchObject({
      data: { enrollments: [{}, {}], joined: [{ id: otherId, name: "Ava J. Moss" }] },
    });

    await expect(
      world.as("office", () => askSchool(listPeople, { kind: "students", query: "ava", schoolId })),
    ).resolves.toMatchObject({ data: { counts: { students: 1 } } });

    await world.as("office", () => changeSchool(splitPeople, { otherId, personId }));

    await expect(showEnrollments(world, otherId)).resolves.toStrictEqual(["6A 2026-09-20 now"]);
    await expect(showEnrollments(world, personId)).resolves.toHaveLength(1);
  });

  it("joins two records only once an adult may do the same for both, and a change then holds for both", async () => {
    const { personId, schoolId } = world.home;
    const otherId = await addTwin(world);
    const asOffice = <T>(run: () => Promise<T>) => world.as("office", run);

    const readLinks = () =>
      inSchools({ read: [schoolId] }, (db) =>
        db.query.guardians.findMany({
          orderBy: { createdAt: "asc" },
          where: { childId: { in: [personId, otherId] }, maySee: true },
        }),
      );

    const [mother] = await readLinks();
    const adultId = mother?.adultId ?? "";

    await asOffice(() =>
      changeSchool(addGuardian, {
        ...NO_RIGHTS,
        adult: { id: adultId },
        personId: otherId,
        relation: "mother",
      }),
    );

    const join = () => asOffice(() => changeSchool(joinPeople, { otherId, personId }));

    const set = (change: Partial<typeof ALL_RIGHTS>, id: string) =>
      asOffice(() => changeSchool(changeCustody, { adultId, change, personId: id }));

    await expect(join()).resolves.toStrictEqual({ reason: "rightsApart", status: "refused" });

    await set(ALL_RIGHTS, otherId);
    await set(ALL_RIGHTS, personId);

    await expect(join()).resolves.toStrictEqual(READY);
    await expect(readLinks()).resolves.toHaveLength(2);

    await set({ maySee: false }, personId);

    await expect(readLinks()).resolves.toStrictEqual([]);

    // A third record where the adult may still do it is refused too, whichever of the two it was compared with.
    const thirdId = await addTwin(world);

    await asOffice(() =>
      changeSchool(addGuardian, {
        ...ALL_RIGHTS,
        adult: { id: adultId },
        personId: thirdId,
        relation: "mother",
      }),
    );

    await expect(
      asOffice(() => changeSchool(joinPeople, { otherId: thirdId, personId })),
    ).resolves.toStrictEqual({ reason: "rightsApart", status: "refused" });
  });

  it("gives an adult no second link to a child, whichever joined record has the first", async () => {
    const { personId } = world.homeElsewhere;
    const otherId = await addTwin(world);
    const asOffice = <T>(run: () => Promise<T>) => world.as("office", run);

    const add = (adult: { familyName: string; givenName: string } | { id: string }, id: string) =>
      asOffice(() =>
        changeSchool(addGuardian, { ...NO_RIGHTS, adult, personId: id, relation: "father" }),
      );

    const added = await ready(add({ familyName: "Moss", givenName: "Paul" }, otherId));
    await asOffice(() => changeSchool(joinPeople, { otherId, personId }));

    await expect(add({ id: added.adultId }, personId)).resolves.toStrictEqual({
      reason: "alreadyThere",
      status: "refused",
    });
  });

  it("lends the class of a second record, and gives it back with its number", async () => {
    const { personId, schoolId } = world.home;
    const otherId = await addTwin(world);

    const readNumbers = () =>
      inSchools({ read: [schoolId] }, async (db) => {
        const rows = await db.query.enrollments.findMany({
          where: { endsOn: { isNull: true }, personId: { in: [personId, otherId] } },
        });

        return rows.map((row) => [row.personId, row.number]);
      });

    await world.as("office", () => changeSchool(leaveSchool, { lastDay: "2026-09-18", personId }));
    await world.as("office", () => changeSchool(joinPeople, { otherId, personId }));

    await expect(readNumbers()).resolves.toStrictEqual([[personId, 3]]);

    await world.as("office", () => changeSchool(splitPeople, { otherId, personId }));

    await expect(readNumbers()).resolves.toStrictEqual([[otherId, 3]]);
  });

  it("keeps a practice space to first names, by hand too", async () => {
    const { classId, schoolId } = world.practice;

    await expect(
      workInSchool(schoolId, ({ db }) =>
        db
          .insert(tables.contacts)
          .values({ address: "a@example.com", channel: "email", personId: world.practice.personId })
          .returning()
          .then(foundRow),
      ),
    ).rejects.toMatchObject({ cause: { message: expect.stringContaining("row-level security") } });

    const refused = { reason: "practiceSpace", status: "refused" };

    await world.asPracticePrincipal(async () => {
      const { personId } = world.practice;
      const home = changeSchool(saveHomeAddress, { address: "12 Elm St", personId });

      await expect(home).resolves.toStrictEqual(refused);

      const add = (facts: { birthDate?: string; familyName?: string }) =>
        changeSchool(addStudent, {
          classId,
          facts: { ...facts, givenName: "Lia" },
          schoolId,
          startsOn: "2026-09-16",
        });

      await expect(add({ birthDate: "2015-02-01" })).resolves.toStrictEqual(refused);
      await expect(add({ familyName: "Moss" })).resolves.toStrictEqual(refused);

      await expect(
        changeSchool(addGuardian, {
          adult: { givenName: "Frank" },
          getsMessages: true,
          mayPickUp: false,
          maySee: true,
          personId: world.practice.personId,
          relation: "Father",
        }),
      ).resolves.not.toMatchObject({ status: "ready" });

      const facts = { familyName: "Moss", givenName: "Ada" };

      await expect(
        changeSchool(changePerson, { facts, personId: world.practice.personId }),
      ).resolves.toStrictEqual(refused);

      // Who works there isn't a child, and signs with their whole name.
      const principal = await inSchools({ read: [schoolId] }, (db) =>
        db.query.schoolPeople.findFirst({ where: { roles: true } }).then(foundRow),
      );

      await expect(
        changeSchool(changePerson, { facts, personId: principal.id }),
      ).resolves.toStrictEqual(READY);
    });
  });
});

const ANA = ["Ana", "Silva"] as const;

async function openSchoolWithAna() {
  const school = await makeOneSchool({
    classes: [
      { grade: "6", name: "6A", students: [ANA], subjects: ["math"] },
      { grade: "6", name: "6B", students: [], subjects: ["math"] },
    ],
    place: "BR",
    timeZone: "UTC",
  });

  const personId = school.personId(ANA);

  /** Who a teacher would call on a day, by name and number. */
  const callRoll = (name: string, on: string) =>
    school.within(async (db) => {
      const rows = await db.query.enrollments.findMany({
        orderBy: { number: "asc" },
        where: inClassOn({ classId: school.classId(name), day: new Date(on) }),
        with: { person: true },
      });

      return rows.map(({ number, person }) => `${number} ${person.givenName}`);
    });

  return {
    ...school,
    callRoll,
    leave: (lastDay: string) => changeSchool(leaveSchool, { lastDay, personId }),
    move: (name: string, from: string, gradeKey?: string) =>
      changeSchool(moveStudent, { classId: school.classId(name), from, gradeKey, personId }),
    undo: (change: Change) =>
      changeSchool(undoEnrollmentChange, { changeId: change.data?.changeId ?? "", personId }),
  };
}

describe("a child's place in a class", () => {
  beforeEach(() => freezeClock(OCTOBER_FIRST));

  it("ends with a departure, a move planned after it too, and comes back whole", async () => {
    const { callRoll, leave, move, undo: takeBack } = await openSchoolWithAna();
    await move("6B", "2026-10-12");
    const left = await leave("2026-10-02");

    await expect(callRoll("6A", "2026-10-02")).resolves.toStrictEqual(["1 Ana"]);
    await expect(callRoll("6A", "2026-10-05")).resolves.toStrictEqual([]);
    await expect(callRoll("6B", "2026-10-12")).resolves.toStrictEqual([]);

    await expect(takeBack(left)).resolves.toStrictEqual(READY);

    await expect(callRoll("6A", "2026-10-05")).resolves.toStrictEqual(["1 Ana"]);
    await expect(callRoll("6B", "2026-10-12")).resolves.toStrictEqual(["1 Ana"]);
  });

  it("keeps its number until its last day", async () => {
    const { callRoll, classId, leave, schoolId } = await openSchoolWithAna();
    await leave("2026-10-09");

    const add = (givenName: string, startsOn: string) =>
      changeSchool(addStudent, {
        classId: classId("6A"),
        facts: { givenName },
        schoolId,
        startsOn,
      });

    await add("Bob", "2026-10-01");
    await add("Cid", "2026-10-12");

    await expect(callRoll("6A", "2026-10-09")).resolves.toStrictEqual(["1 Ana", "2 Bob"]);
    await expect(callRoll("6A", "2026-10-12")).resolves.toStrictEqual(["1 Cid", "2 Bob"]);
  });

  it("keeps the child's grade in a class of several, and asks when it isn't there", async () => {
    const { classId, move, undo: takeBack, within } = await openSchoolWithAna();

    const setGrades = (gradeKeys: string[]) =>
      changeSchool(changeClass, { classId: classId("6B"), gradeKeys });

    const readGrade = async () => {
      const row = await within((db) =>
        db.query.enrollments.findFirst({ where: { classId: classId("6B") } }).then(foundRow),
      );

      return row.gradeKey;
    };

    await setGrades(["5", "6"]);
    const moved = await move("6B", "2026-10-02");

    await expect(readGrade()).resolves.toBe("6");

    await takeBack(moved);
    await setGrades(["7", "8"]);

    await expect(move("6B", "2026-10-02")).resolves.toStrictEqual({
      reason: "whichGrade",
      status: "refused",
    });

    await move("6B", "2026-10-02", "8");

    await expect(readGrade()).resolves.toBe("8");
  });

  it("takes back the very change that was made, and nothing before or after it", async () => {
    const { callRoll, leave, move, undo: takeBack } = await openSchoolWithAna();
    const left = await leave("2026-09-30");
    const returned = await move("6B", "2026-10-01");

    await expect(takeBack(left)).resolves.toStrictEqual({
      reason: "changedSince",
      status: "refused",
    });

    await expect(takeBack(returned)).resolves.toStrictEqual(READY);

    await expect(callRoll("6B", "2026-10-01")).resolves.toStrictEqual([]);
    await expect(callRoll("6A", "2026-10-01")).resolves.toStrictEqual([]);

    await expect(takeBack(returned)).resolves.not.toMatchObject({ status: "ready" });
    await expect(takeBack(left)).resolves.toStrictEqual(READY);
    await expect(callRoll("6A", "2026-10-01")).resolves.toStrictEqual(["1 Ana"]);
  });

  it("keeps the last day of a second record that's joined and taken apart", async () => {
    const { classId, personId, schoolId, within } = await openSchoolWithAna();

    const twin = await changeSchool(addStudent, {
      classId: classId("6A"),
      facts: { familyName: "Silva", givenName: "Ana J." },
      schoolId,
      startsOn: "2026-09-20",
    });

    const otherId = twin.status === "ready" ? twin.data.personId : "";
    await changeSchool(leaveSchool, { lastDay: "2026-10-30", personId: otherId });
    await changeSchool(joinPeople, { otherId, personId: personId(ANA) });
    await changeSchool(splitPeople, { otherId, personId: personId(ANA) });

    const [place] = await within((db) =>
      db.query.enrollments.findMany({ where: { personId: otherId } }),
    );

    expect([day(place?.endsOn ?? null), place?.whyEnded]).toStrictEqual(["2026-10-30", "left"]);
  });

  it("goes on when somebody who was leaving stays", async () => {
    const { callRoll, leave, move } = await openSchoolWithAna();
    await leave("2026-10-30");

    await expect(move("6A", "2026-10-01")).resolves.toStrictEqual(READY);
    await expect(callRoll("6A", "2026-11-03")).resolves.toStrictEqual(["1 Ana"]);
  });

  it("is never opened again in a year that closed", async () => {
    const { leave, signInAgain, undo: takeBack, within, yearId } = await openSchoolWithAna();

    const { endsOn } = await within((db) =>
      db.query.schoolYears.findFirst({ where: { id: yearId } }).then(foundRow),
    );

    vi.setSystemTime(new Date(endsOn.getTime() + 15 * 60 * 60 * 1000));
    await signInAgain();
    const left = await leave(day(endsOn));

    await expect(changeSchool(closeSchoolYear, { yearId })).resolves.toStrictEqual(READY);

    await expect(takeBack(left)).resolves.toStrictEqual({
      reason: "closedYear",
      status: "refused",
    });
  });
});

/** Ana in 6A, which teaches grade 6 and others. */
async function openMixed(gradeKeys: string[]) {
  const school = await openSchoolWithAna();
  const classId = school.classId("6A");
  const enrollmentId = school.enrollmentId(ANA);
  await changeSchool(changeClass, { classId, gradeKeys: ["6", ...gradeKeys] });

  return {
    ...school,
    change: (gradeKey: string, was = "6") =>
      changeSchool(changeStudentGrade, { enrollmentId, gradeKey, was }),
    closeTerm: (value: number) =>
      school.within((db) =>
        db
          .insert(tables.termResults)
          .values({
            calculated: { gradeKey: "6", parts: [], value },
            classId,
            classSubjectId: school.subjectId("6A", "math"),
            closedAt: new Date(),
            enrollmentId,
            termKey: "1",
          })
          .returning()
          .then(foundRow),
      ),
    readGrades: () =>
      school.within(async (db) => {
        const rows = await db.query.enrollments.findMany({ orderBy: { startsOn: "asc" } });
        return rows.map(({ gradeKey, id }) => [gradeKey, id === enrollmentId]);
      }),
  };
}

describe("a child's grade in a class of several", () => {
  beforeEach(() => freezeClock(OCTOBER_FIRST));

  it("changes in the same place, once, and a closed term keeps its mark", async () => {
    const { change, closeTerm, readGrades, within } = await openMixed(["5"]);
    await closeTerm(8);

    await expect(change("5")).resolves.toStrictEqual(READY);
    await expect(readGrades()).resolves.toStrictEqual([["5", true]]);

    // Pressed twice, or from a page that was open since before.
    await expect(change("5")).resolves.toStrictEqual({ reason: "changedSince", status: "refused" });

    await expect(change("9", "5")).resolves.not.toMatchObject({ status: "ready" });

    await expect(
      within((db) => db.query.termResults.findFirst().then(foundRow)),
    ).resolves.toMatchObject({ calculated: { value: 8 } });
  });

  it("goes on to the grade after it in next year's draft", async () => {
    const { change, classId, readGrades, yearId } = await openMixed(["7"]);
    await changeSchool(changeClass, { classId: classId("6B"), gradeKeys: ["7", "8"] });

    await changeSchool(makeNextYear, {
      groups: [{ classId: classId("6A"), gradeKey: "6", to: { classId: classId("6B") } }],
      yearId,
    });

    await expect(readGrades()).resolves.toStrictEqual([
      ["6", true],
      ["7", false],
    ]);

    await change("7");

    await expect(readGrades()).resolves.toStrictEqual([
      ["7", true],
      ["8", false],
    ]);
  });
});
