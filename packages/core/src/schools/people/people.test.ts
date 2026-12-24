import { beforeEach, describe, expect, it } from "vitest";
import { type SchoolWorld, makeSchoolWorld } from "../_test-utils/school-world";
import { inSchools } from "../access/in-schools";
import { askSchool, changeSchool, openSchoolRecord } from "../access/run-school-capability";
import { workInSchool } from "../access/work-in-school";
import { addStudent, changePerson } from "./change-person";
import { leaveSchool, moveStudent, undoEnrollmentChange } from "./enrollments";
import { addContact, addGuardian, changeCustody, seeContacts, seeCustody } from "./family";
import { listAlerts } from "./health-notes";
import { joinPeople, splitPeople } from "./join-people";
import { listPeople } from "./list-people";
import { seePerson } from "./see-person";

const READY = expect.objectContaining({ status: "ready" });

function readEnrollments(world: SchoolWorld, personId: string) {
  return inSchools({ read: [world.home.schoolId] }, (db) =>
    db.enrollment.findMany({
      orderBy: { startsOn: "asc" },
      select: {
        endsOn: true,
        id: true,
        schoolClass: { select: { name: true } },
        startsOn: true,
        whyEnded: true,
      },
      where: { personId },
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
          { about: ["6A"], name: "Ava Moss", number: 1 },
          { about: ["6A"], name: "Ben Ito" },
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

  it("lets one child leave on a Wednesday and another arrive, and loses nothing", async () => {
    const { classId, personId, schoolId } = world.home;
    const [first] = await readEnrollments(world, personId);

    await workInSchool(schoolId, async ({ db }) => {
      const roll = await db.attendanceRoll.create({
        data: {
          classId,
          day: new Date("2026-09-15"),
          expected: [first?.id ?? ""],
          takenAt: new Date("2026-09-15T13:00:00Z"),
        },
      });

      await db.attendanceMark.create({
        data: {
          classId,
          code: "absent",
          enrollmentId: first?.id ?? "",
          meaning: "unexcused",
          rollId: roll.id,
        },
      });
    });

    await expect(
      world.as("office", () => changeSchool(leaveSchool, { lastDay: "2026-09-16", personId })),
    ).resolves.toStrictEqual(READY);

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
      inSchools({ read: [schoolId] }, (db) => db.attendanceMark.count({ where: { classId } })),
    ).resolves.toBe(1);

    // Both were there that Wednesday, and Ava's number is free only once she's gone.
    await world.as("office", () => changeSchool(undoEnrollmentChange, { personId }));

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

    await expect(
      world.as("office", () => changeSchool(leaveSchool, { lastDay: "2026-09-16", personId })),
    ).resolves.toStrictEqual(READY);

    await expect(see()).resolves.toMatchObject({ data: { enrollments: [] } });

    const list = await world.as("office", () =>
      askSchool(listPeople, { kind: "students", schoolId }),
    );

    expect(JSON.stringify(list)).not.toContain("Jun");

    await world.as("office", () => changeSchool(undoEnrollmentChange, { personId }));

    await expect(see()).resolves.toMatchObject({
      data: { enrollments: [{ className: "6A", endsOn: null, startsOn: "2026-10-05" }] },
    });
  });

  it("moves a child to another class from a day on, and takes it back", async () => {
    const { personId } = world.home;
    const { classId } = world.homeElsewhere;
    const move = () => changeSchool(moveStudent, { classId, from: "2026-10-05", personId });

    await expect(world.as("office", move)).resolves.toStrictEqual(READY);

    await expect(world.as("office", move)).resolves.toStrictEqual({
      reason: "sameClass",
      status: "refused",
    });

    await expect(showEnrollments(world, personId)).resolves.toStrictEqual([
      expect.stringMatching(/^6A \S+ 2026-10-04 moved$/u),
      "7B 2026-10-05 now",
    ]);

    await world.as("office", () => changeSchool(undoEnrollmentChange, { personId }));

    await expect(showEnrollments(world, personId)).resolves.toStrictEqual([
      expect.stringMatching(/^6A \S+ now$/u),
    ]);
  });

  it("stops an adult at once when custody changes, whatever they had open", async () => {
    const { personId, schoolId } = world.home;

    await workInSchool(schoolId, ({ db }) =>
      db.personNote.create({
        data: {
          area: "health",
          happenedOn: new Date("2026-09-01"),
          isAlert: true,
          kind: "allergy",
          personId,
        },
      }),
    );

    const adultId = await inSchools({ read: [world.home.schoolId] }, async (db) => {
      const mother = await db.guardian.findFirstOrThrow({
        where: { childId: personId, maySee: true },
      });

      return mother.adultId;
    });

    const openAs = (persona: "mother" | "motherByPhone") =>
      world.as(persona, () => askSchool(listAlerts, { personId, schoolId }));

    // Signed in on her computer and on her phone.
    await expect(openAs("mother")).resolves.toMatchObject({ data: [{ personId }] });
    await expect(openAs("motherByPhone")).resolves.toMatchObject({ data: [{ personId }] });

    const before = await world.as("office", () => openSchoolRecord(seeCustody, { personId }));

    expect(before).toMatchObject({ data: [{ maySee: false }, { maySee: true }] });

    await world.as("office", () =>
      changeSchool(changeCustody, {
        adultId,
        getsMessages: false,
        mayPickUp: false,
        maySee: false,
        personId,
        relation: "mother",
      }),
    );

    await expect(openAs("mother")).resolves.toStrictEqual({ status: "notFound" });
    await expect(openAs("motherByPhone")).resolves.toStrictEqual({ status: "notFound" });

    const [custody, history] = await inSchools({ read: [world.home.schoolId] }, async (db) => [
      await db.guardian.findFirstOrThrow({ where: { adultId, childId: personId } }),
      await db.schoolHistory.findFirstOrThrow({ where: { capability: "changeCustody", personId } }),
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
    const { classId, personId, schoolId } = world.home;

    const twin = await world.as("office", () =>
      changeSchool(addStudent, {
        classId,
        facts: { familyName: "Moss", givenName: "Ava J." },
        schoolId,
        startsOn: "2026-09-20",
      }),
    );

    const otherId = twin.status === "ready" ? twin.data.personId : "";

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

  it("lends the class of a second record, and gives it back with its number", async () => {
    const { classId, personId, schoolId } = world.home;

    const twin = await world.as("office", () =>
      changeSchool(addStudent, {
        classId,
        facts: { familyName: "Moss", givenName: "Ava J." },
        schoolId,
        startsOn: "2026-09-20",
      }),
    );

    const otherId = twin.status === "ready" ? twin.data.personId : "";

    const readNumbers = () =>
      inSchools({ read: [schoolId] }, async (db) => {
        const rows = await db.enrollment.findMany({
          where: { endsOn: null, personId: { in: [personId, otherId] } },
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
        db.contact.create({
          data: { address: "a@example.com", channel: "email", personId: world.practice.personId },
        }),
      ),
    ).rejects.toThrow("row-level security");

    const refused = { reason: "practiceSpace", status: "refused" };

    await world.asPracticePrincipal(async () => {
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
        db.schoolPerson.findFirstOrThrow({ where: { roles: { some: {} } } }),
      );

      await expect(
        changeSchool(changePerson, { facts, personId: principal.id }),
      ).resolves.toStrictEqual(READY);
    });
  });
});
