import { type Filter, type SchoolPerson, eq, foundRow, jsonAt, matching, tables } from "@zoonk/db";
import { parseIsoDay, toIsoDay } from "@zoonk/utils/calendar-day";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolChange, refuse } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { getFullName } from "../day/shown-name";
import { liveRole } from "../roles/role-rules";
import { toPublicInitials } from "../student/own-certificates";
import { enroll } from "./enroll";
import { numbersSchema, toNameFields, toNumberFields } from "./person-fields";

const MAX_NAME = 120;
const MAX_LANGUAGES = 5;
/** A list says it in its own words, and so does whoever opens the form to change something else. */
const MAX_LANGUAGE = 80;
const name = z.string().trim().min(1).max(MAX_NAME);

const factsSchema = z
  .strictObject({
    birthDate: z.iso.date().nullable().default(null),
    calledName: name.nullable().default(null),
    familyName: name.nullable().default(null),
    givenName: name,
    languages: z.array(z.string().trim().min(1).max(MAX_LANGUAGE)).max(MAX_LANGUAGES).default([]),
    numbers: numbersSchema.default([]),
  })
  .meta({ id: "PersonFacts" });

type Facts = z.output<typeof factsSchema>;

/** A practice space keeps a child's first name, whoever writes it, and the full name of who works there. */
function toRow(
  { birthDate, numbers, ...facts }: Facts,
  { isStaff, keepsRecords }: { isStaff: boolean; keepsRecords: boolean },
) {
  if (!keepsRecords && (birthDate ?? numbers[0] ?? (isStaff ? null : facts.familyName))) {
    return refuse("practiceSpace");
  }

  return {
    ...toNameFields(facts),
    ...toNumberFields(numbers),
    birthDate: birthDate ? parseIsoDay(birthDate) : null,
    languages: facts.languages,
  };
}

/** What the history says of a person: their names and dates as they were, and that a number changed. */
function toFields(row: {
  birthDate: Date | null;
  calledName: string | null;
  familyName: string | null;
  givenName: string;
  languages: string[];
  officialNumbers: string | null;
}) {
  return {
    birthDate: row.birthDate ? toIsoDay(row.birthDate) : null,
    calledName: row.calledName,
    familyName: row.familyName,
    givenName: row.givenName,
    languages: row.languages,
    officialNumbers: row.officialNumbers,
  };
}

/** One more student, in their class from the day they came. */
export const addStudent = defineSchoolChange({
  alsoChanges: ["classes"],
  area: "people",
  input: z.strictObject({
    classId: uuidSchema(),
    facts: factsSchema,
    /** Asked for in a class of several grades. */
    gradeKey: z.string().optional(),
    schoolId: uuidSchema(),
    startsOn: z.iso.date(),
  }),
  name: "addStudent",
  output: z.object({ personId: z.string() }),
  run: async ({ db, school }, { classId, facts, gradeKey, startsOn }) => {
    const row = toRow(facts, { isStaff: false, keepsRecords: school.keepsRecords });

    if (row.officialNumberDigest) {
      const same = await db.query.schoolPeople.findFirst({
        where: { officialNumberDigest: row.officialNumberDigest },
      });

      if (same) {
        return refuse("sameNumber");
      }
    }

    const person = foundRow(await db.insert(tables.schoolPeople).values(row).returning());

    await enroll({ classId, db, gradeKey, personId: person.id, startsOn: parseIsoDay(startsOn) });

    return {
      after: { ...toFields(person), classId, personId: person.id, startsOn },
      before: null,
      output: { personId: person.id },
    };
  },
  target: ({ schoolId }) => ({ school: schoolId }),
});

/** A name put right is right on their certificates too: a teacher's whole, and a student's initials. */
async function renameCertificates(db: SchoolsDb, person: SchoolPerson): Promise<void> {
  // One with no name on it is of someone the school forgot.
  const mine = {
    holderId: person.id,
    publicName: { isNotNull: true },
  } satisfies Filter<"certificates">;

  const students = {
    ...mine,
    RAW: (row) => jsonAt(row.details, ["isStudents"]).eq(true),
  } satisfies Filter<"certificates">;

  await db
    .update(tables.certificates)
    .set({ publicName: getFullName(person) })
    .where(matching.certificates(mine));

  await db
    .update(tables.certificates)
    .set({ publicName: toPublicInitials(person) })
    .where(matching.certificates(students));
}

export const changePerson = defineSchoolChange({
  alsoChanges: ["classes", "contacts"],
  area: "people",
  input: z.strictObject({ facts: factsSchema, personId: uuidSchema() }),
  name: "changePerson",
  output: z.object({}),
  run: async ({ db, now, school }, { facts, personId }) => {
    const jobs = await db.$count(
      tables.schoolRoles,
      matching.schoolRoles({ ...liveRole(now), personId }),
    );

    const row = toRow(facts, { isStaff: jobs > 0, keepsRecords: school.keepsRecords });

    const before = foundRow(await db.query.schoolPeople.findFirst({ where: { id: personId } }));

    if (row.officialNumberDigest) {
      const same = await db.query.schoolPeople.findFirst({
        where: { id: { ne: personId }, officialNumberDigest: row.officialNumberDigest },
      });

      if (same) {
        return refuse("sameNumber");
      }
    }

    const after = foundRow(
      await db
        .update(tables.schoolPeople)
        .set(row)
        .where(eq(tables.schoolPeople.id, personId))
        .returning(),
    );

    await renameCertificates(db, after);

    return { after: toFields(after), before: toFields(before), output: {} };
  },
  target: ({ personId }) => ({ person: personId }),
});
