import { type SchoolPerson } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolChange, refuse } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { getFullName } from "../day/shown-name";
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

function toDay(iso: string | null): Date | null {
  return iso ? new Date(`${iso}T00:00:00Z`) : null;
}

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
    birthDate: toDay(birthDate),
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
    birthDate: row.birthDate?.toISOString().slice(0, 10) ?? null,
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
      const same = await db.schoolPerson.findFirst({
        where: { officialNumberDigest: row.officialNumberDigest },
      });

      if (same) {
        return refuse("sameNumber");
      }
    }

    const person = await db.schoolPerson.create({ data: row });

    await enroll({
      classId,
      db,
      gradeKey,
      personId: person.id,
      startsOn: new Date(`${startsOn}T00:00:00Z`),
    });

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
  const mine = { holderId: person.id, publicName: { not: null } };
  const students = { details: { equals: true, path: ["isStudents"] }, ...mine };

  await db.certificate.updateMany({ data: { publicName: getFullName(person) }, where: mine });

  await db.certificate.updateMany({
    data: { publicName: toPublicInitials(person) },
    where: students,
  });
}

export const changePerson = defineSchoolChange({
  alsoChanges: ["classes", "contacts"],
  area: "people",
  input: z.strictObject({ facts: factsSchema, personId: uuidSchema() }),
  name: "changePerson",
  output: z.object({}),
  run: async ({ db, school }, { facts, personId }) => {
    const jobs = await db.schoolRole.count({ where: { endsAt: null, personId } });
    const row = toRow(facts, { isStaff: jobs > 0, keepsRecords: school.keepsRecords });
    const before = await db.schoolPerson.findUniqueOrThrow({ where: { id: personId } });

    if (row.officialNumberDigest) {
      const same = await db.schoolPerson.findFirst({
        where: { id: { not: personId }, officialNumberDigest: row.officialNumberDigest },
      });

      if (same) {
        return refuse("sameNumber");
      }
    }

    const after = await db.schoolPerson.update({ data: row, where: { id: personId } });

    await renameCertificates(db, after);

    return { after: toFields(after), before: toFields(before), output: {} };
  },
  target: ({ personId }) => ({ person: personId }),
});
