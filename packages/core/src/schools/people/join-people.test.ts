import { randomUUID } from "node:crypto";
import { eq, foundRow, sql, tables } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { beforeEach, describe, expect, it } from "vitest";
import { freezeClock } from "../../_test-utils/frozen-clock";
import { addAnswers } from "../_test-utils/add-answers";
import { makeOneSchool } from "../_test-utils/one-school";
import { type Account, signInToSchool } from "../_test-utils/sign-in";
import { type OneSchool, writeColumns } from "../_test-utils/term-marks";
import { ready } from "../_test-utils/test-school";
import { seeAbsences } from "../absences/list-absences";
import { askSchool, changeSchool } from "../access/run-school-capability";
import { forgetOldRecords } from "../data/forget-old-records";
import { takeRecords } from "../data/take-records";
import { listChildren } from "../families/list-children";
import { seeGrades } from "../marks/see-grades";
import { isStillHere } from "../messages/may-answer";
import { saveNote, seeNotes } from "../notes/person-notes";
import { seeStudentWork } from "../paths/see-student-work";
import { readSkillLevels } from "../skills/read-skill-levels";
import { joinPeople, splitPeople } from "./join-people";
import { ABOUT_STUDENT } from "./move-records";

const AVA = ["Ava", "Moss"] as const;
/** The same child, typed in twice. */
const AVA_M = ["Ava M.", "Moss"] as const;
const BEN = ["Ben", "Ito"] as const;
const MAYA = ["Maya", "Moss"] as const;
const PAULA = ["Paula", "Nadar"] as const;
const PHONE = "+15125550176";
const WORDS = "Helped a friend read";

/** Every place that says something about a student, about this one. */
const everywhere = (id: string) => ({
  absences: [id],
  adults: [id],
  concerns: [id],
  copies: [id],
  helpers: [id],
  languages: [id],
  meetings: [id],
  messages: [id],
  notes: [id],
  words: [id],
});

/** What names a person and stays where it is when two records of a student are joined. */
const STAYS = [
  // How they log in. A read of it asks for every record of theirs.
  "contacts.person_id",
  "school_keys.person_id",
  "school_logins.person_id",
  "school_receipts.person_id",
  "school_sessions.person_id",
  "student_emails.person_id",
  // What was asked of the school about that record. So does a read of this.
  "record_holds.person_id",
  "school_consents.person_id",
  // An adult's own.
  "guardians.adult_id",
  "meeting_slots.teacher_id",
  "message_deliveries.person_id",
  "school_messages.sender_id",
  "school_roles.person_id",
  "training_lessons.person_id",
  // The join itself, and the classes it moves one by one.
  "enrollments.person_id",
  "school_people.merged_into_id",
];

describe("a student in two records", () => {
  let mother: Account;
  let school: OneSchool;

  beforeEach(async () => {
    freezeClock(new Date("2026-10-01T15:00:00Z"));
    mother = await userFixture();

    school = await makeOneSchool({
      classes: [{ grade: "6", name: "6A", students: [AVA, AVA_M, BEN], subjects: ["math"] }],
      // Only the second record says who the mother is.
      families: [
        {
          children: [{ maySee: true, name: AVA_M }],
          email: mother.email,
          name: MAYA,
          phone: PHONE,
          relation: "mother",
        },
      ],
    });
  });

  const both = () => ({ otherId: school.personId(AVA_M), personId: school.personId(AVA) });
  const classSubjectId = () => school.subjectId("6A", "math");

  /** Under the second record: a mark, work with three right answers and a note. Under the first, another mark. */
  async function writeOnBoth() {
    const asked = { className: "6A", subject: "math", termKey: "1" };
    const personId = school.personId(AVA_M);

    await writeColumns(school, [
      { ...asked, marks: [[AVA_M, 80]], title: "Quiz" },
      { ...asked, marks: [[AVA, 100]], title: "Test" },
    ]);

    await school.within((db) =>
      addAnswers(db, {
        answers: "RRR",
        classId: school.classId("6A"),
        classSubjectId: classSubjectId(),
        enrollmentId: school.enrollmentId(AVA_M),
        personId,
        skillId: randomUUID(),
      }),
    );

    await ready(
      changeSchool(saveNote, { familySees: true, kind: "helped", personId, words: WORDS }),
    );
  }

  const readRows = async () => {
    const { students } = await ready(askSchool(seeGrades, { classSubjectId: classSubjectId() }));

    return students.map(({ hasLeft, personId, terms }) => [personId, hasLeft, terms["1"]?.value]);
  };

  const readPage = async () => {
    const { personId } = both();
    const { done } = await ready(askSchool(seeStudentWork, { personId }));
    const { notes } = await ready(askSchool(seeNotes, { personId }));

    const levels = await school.within((db) =>
      readSkillLevels({
        db,
        now: new Date(),
        personIds: [personId],
        school: { timeZone: "America/Chicago" },
        teaches: true,
      }),
    );

    return {
      done: done.length,
      levels: levels.map(({ level }) => level),
      notes: notes.map(({ words }) => words),
    };
  };

  const seeAsMother = async () => {
    await signInToSchool(mother);
    const children = await ready(askSchool(listChildren, {}));
    await school.signIn();
    return children.map(({ className, id }) => [id, className]);
  };

  it("has everything of both on one page and one row, and each gets its own back", async () => {
    await writeOnBoth();
    const { otherId, personId } = both();
    const ben = [school.personId(BEN), false, null];

    await ready(changeSchool(joinPeople, both()));

    await expect(readRows()).resolves.toStrictEqual([ben, [personId, false, 90]]);

    await expect(readPage()).resolves.toStrictEqual({ done: 1, levels: ["knows"], notes: [WORDS] });

    // The family's copy has the note too.
    await school.signInAgain();
    const { students } = await ready(takeRecords({ language: "en", whose: { personId } }));

    await expect(Array.fromAsync(students)).resolves.toMatchObject([{ notes: [{ words: WORDS }] }]);

    await ready(changeSchool(splitPeople, both()));

    await expect(readRows()).resolves.toStrictEqual(
      expect.arrayContaining([ben, [personId, false, 100], [otherId, false, 80]]),
    );

    await expect(readPage()).resolves.toStrictEqual({ done: 0, levels: [], notes: [] });
  });

  /** One row in each of them. */
  const writeAbout = (studentId: string) =>
    school.within(async (db) => {
      const at = new Date("2026-09-30T15:00:00Z");
      const adultId = school.personId(MAYA);
      const teacherId = school.personId(PAULA);

      await db.insert(tables.absences).values({ day: at, personId: studentId, state: "explained" });
      await db.insert(tables.concerns).values({ personId: studentId, seen: [], why: "awayOften" });

      await db
        .insert(tables.meetingSlots)
        .values({
          childId: studentId,
          endsAt: new Date("2026-10-05T15:20:00Z"),
          how: "inPerson",
          startsAt: new Date("2026-10-05T15:00:00Z"),
          takenById: adultId,
          teacherId,
        });

      await db
        .insert(tables.personNotes)
        .values({ area: "notes", happenedOn: at, kind: "helped", personId: studentId });

      await db
        .insert(tables.schoolRoles)
        .values({ personId: teacherId, reach: "student", role: "helper", studentId });

      await db
        .insert(tables.studentCourses)
        .values({ courseId: randomUUID(), personId: studentId });

      await db
        .insert(tables.studentWords)
        .values({
          language: "es",
          learnedAt: at,
          personId: studentId,
          stage: 1,
          text: "hola",
          wordId: randomUUID(),
        });

      const message = await db
        .insert(tables.schoolMessages)
        .values({ aboutId: studentId, language: "en", words: "See you on Monday" })
        .returning()
        .then(foundRow);

      await db
        .insert(tables.messageDeliveries)
        .values({ childIds: [studentId], messageId: message.id, personId: adultId });
    });

  const readAbout = () =>
    school.within(async ({ query }) => ({
      absences: (await query.absences.findMany()).map(({ personId }) => personId),
      adults: (await query.guardians.findMany()).map(({ childId }) => childId),
      concerns: (await query.concerns.findMany()).map(({ personId }) => personId),
      copies: (await query.messageDeliveries.findMany()).flatMap(({ childIds }) => childIds),
      helpers: (await query.schoolRoles.findMany()).flatMap(({ studentId }) => studentId ?? []),
      languages: (await query.studentCourses.findMany()).map(({ personId }) => personId),
      meetings: (await query.meetingSlots.findMany()).map(({ childId }) => childId),
      messages: (await query.schoolMessages.findMany()).map(({ aboutId }) => aboutId),
      notes: (await query.personNotes.findMany()).map(({ personId }) => personId),
      words: (await query.studentWords.findMany()).map(({ personId }) => personId),
    }));

  it("brings all there is about them, and each gets its own back", async () => {
    const { otherId, personId } = both();
    await writeAbout(otherId);

    await ready(changeSchool(joinPeople, both()));

    await expect(readAbout()).resolves.toStrictEqual(everywhere(personId));

    await ready(changeSchool(splitPeople, both()));

    await expect(readAbout()).resolves.toStrictEqual(everywhere(otherId));
  });

  it("leaves nothing behind that no list here says stays", async () => {
    const { rows } = await school.within((db) =>
      db.execute<{ place: string }>(sql`
        SELECT link.conrelid::regclass || '.' || named.attname AS place FROM pg_constraint AS link
        JOIN pg_attribute AS named ON named.attrelid = link.conrelid AND named.attnum = ANY(link.conkey)
        WHERE link.contype = 'f' AND link.confrelid = 'school_people'::regclass AND named.attname <> 'school_id'`),
    );

    const moves = ABOUT_STUDENT.map(({ table, who }) => `${table}.${who}`);

    expect(rows.map(({ place }) => place).toSorted()).toStrictEqual(
      [...moves, ...STAYS].toSorted(),
    );
  });

  it("is still seen by an adult who was only on the second one", async () => {
    const { otherId, personId } = both();

    await expect(seeAsMother()).resolves.toStrictEqual([[otherId, "6A"]]);

    await ready(changeSchool(joinPeople, both()));
    freezeClock(new Date("2026-10-02T15:00:00Z"));

    await expect(seeAsMother()).resolves.toStrictEqual([[personId, "6A"]]);

    await ready(changeSchool(splitPeople, both()));

    await expect(seeAsMother()).resolves.toStrictEqual([[otherId, "6A"]]);
  });

  it("is still heard from, whichever record came to the class last", async () => {
    await school.within((db) =>
      db
        .update(tables.enrollments)
        .set({ startsOn: new Date("2026-09-08") })
        .where(eq(tables.enrollments.id, school.enrollmentId(AVA_M))),
    );

    await ready(changeSchool(joinPeople, both()));
    const now = new Date("2026-10-02T15:00:00Z");

    await expect(
      school.within((db) =>
        isStillHere({
          childIds: [school.personId(AVA)],
          db,
          now,
          school: { timeZone: "America/Chicago" },
        }),
      ),
    ).resolves.toBe(true);
  });

  it("is found, with whom to call, when both records were away on one day", async () => {
    const { otherId, personId } = both();

    await school.within((db) =>
      db
        .insert(tables.absences)
        .values(
          [personId, otherId].map((id) => ({
            day: new Date("2026-10-01"),
            personId: id,
            state: "alarm" as const,
            story: [{ at: new Date().toISOString(), personId: null, step: "away" }],
          })),
        ),
    );

    await ready(changeSchool(joinPeople, both()));

    const found = { className: "6A", personId, phones: [{ number: PHONE }] };

    await expect(
      ready(askSchool(seeAbsences, { schoolId: school.schoolId })),
    ).resolves.toMatchObject({ absences: [found, found] });
  });

  it("is forgotten in both long after they left", async () => {
    await writeOnBoth();
    await ready(changeSchool(joinPeople, both()));

    await forgetOldRecords({ now: new Date("2040-01-15"), schoolId: school.schoolId });

    await expect(school.within((db) => db.query.personNotes.findMany())).resolves.toStrictEqual([]);
  });
});
