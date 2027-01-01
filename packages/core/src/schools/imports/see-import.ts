import { MS_PER_DAY } from "@zoonk/utils/date";
import { isUuid } from "@zoonk/utils/uuid";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolRead } from "../access/define-school-capability";
import { byClassName } from "../classes/class-order";
import { localizedSchema } from "../places/place-schema";
import { type Comparable } from "./compare-people";
import { importedLanguage } from "./duolingo";
import { openContent } from "./import-content";
import { understandImport } from "./understand-import";

export const UNDO_DAYS = 30;

const count = z.number();

const countsSchema = z.object({
  classes: count,
  families: count,
  known: count,
  staff: count,
  students: count,
});

const rowSchema = z.object({
  id: z.string(),
  name: z.string(),
  problem: z.enum(["birthDate", "letter", "name", "short"]),
  row: count,
  sheet: z.string().nullable(),
  value: z.string(),
});

const personSchema = z.object({
  birthDate: z.string().nullable(),
  classes: z.array(z.string()),
  isHere: z.boolean(),
  name: z.string(),
});

const classSchema = z.object({ key: z.string(), name: z.string(), students: count });
const pairSchema = z.object({ id: z.string(), people: z.array(personSchema) });

const gradeDoubtSchema = z.object({
  gradeKeys: z.array(z.string()),
  key: z.string(),
  name: z.string(),
  students: z.array(z.object({ name: z.string(), row: z.string() })),
});

const nameDoubtSchema = z.object({ gradeKeys: z.array(z.string()), name: z.string() });

const doubtsSchema = z.object({
  classes: z.array(classSchema),
  /** One of the emails nobody said whose they are: the students' own or their family's. */
  emails: z.string().nullable(),
  /** Classes of several grades, with the children nobody said the grade of. */
  grades: z.array(gradeDoubtSchema),
  language: z.boolean(),
  noClass: count,
  /** What its two numbers are, for every class named that way. */
  pair: nameDoubtSchema.nullable(),
  rows: z.array(rowSchema),
  samePerson: z.array(pairSchema),
  /** Whether a name beside several grades is one class, for every name like it. */
  sharedName: nameDoubtSchema.nullable(),
});

/** Enough names of each class for whoever sent the list to know it was read right. */
const NAMES_A_CLASS = 8;

const readClassSchema = z.object({
  key: z.string(),
  name: z.string(),
  /** The first of them, by first name. */
  names: z.array(z.string()),
  students: count,
});

const importSchema = z.object({
  classes: z.array(readClassSchema),
  counts: countsSchema,
  doubts: doubtsSchema,
  duolingo: z.array(importedLanguage).optional(),
  grades: z.array(z.object({ key: z.string(), name: localizedSchema })),
  keepsRecords: z.boolean(),
  /** People the old system still listed after they left. */
  left: count,
  leftOut: z.array(z.string()),
  savedClasses: z.array(z.object({ id: uuidSchema(), name: z.string() })).optional(),
  state: z.enum(["asking", "reading", "saved", "undone"]),
  undoUntil: z.string().nullable(),
  unreadPhones: z.array(z.string()),
});

export type SeenImport = z.output<typeof importSchema>;

function toSeenPerson({
  classNames,
  person,
}: {
  classNames: ReadonlyMap<string, string>;
  person: Comparable;
}) {
  return {
    birthDate: person.birthDate,
    classes: person.classKeys.map((key) => classNames.get(key) ?? key),
    isHere: isUuid(person.id),
    name: [person.givenName, person.familyName].filter(Boolean).join(" "),
  };
}

/** What we understood, and only the doubts nobody answered yet. */
export const seeImport = defineSchoolRead({
  area: "people",
  forChangers: true,
  input: z.strictObject({ importId: uuidSchema(), schoolId: uuidSchema() }),
  name: "seeImport",
  output: importSchema.nullable(),
  run: async ({ db, now, school }, { importId: id }) => {
    const row = await db.query.schoolImports.findFirst({ where: { id } });

    if (!row?.content) {
      return null;
    }

    const content = openContent(row.content);
    const { existing, list, place } = await understandImport({ content, db, now, school });

    const staff = list.staff.map(({ teaches, ...person }) => ({
      ...person,
      classKeys: [...new Set(teaches.flatMap(({ classKeys }) => classKeys))],
    }));

    const everyone = new Map(
      [...existing.students, ...existing.staff, ...list.students, ...staff].map((person) => [
        person.id,
        person,
      ]),
    );

    const classNames = new Map(list.classes.map(({ key, name }) => [key, name]));
    const { savedAt, state } = row;

    const made =
      content.duolingo && state === "saved"
        ? z.object({ classes: z.array(uuidSchema()) }).parse(row.made)
        : null;

    const savedClasses = made
      ? await db.query.schoolClasses.findMany({
          columns: { id: true, name: true },
          orderBy: { name: "asc" },
          where: { id: { in: made.classes } },
        })
      : undefined;

    return {
      classes: list.classes
        .map(({ key, name }) => {
          const students = list.students.filter(({ classKeys }) => classKeys.includes(key));
          const names = students.slice(0, NAMES_A_CLASS).map(({ givenName }) => givenName);
          return { key, name, names, students: students.length };
        })
        .toSorted((a, b) => byClassName(a.name, b.name)),
      counts: {
        classes: list.classes.length,
        families: list.adults.length,
        known: list.students.filter((student) => isUuid(student.id)).length,
        staff: list.staff.length,
        students: list.students.length,
      },
      doubts: {
        classes: list.doubts.classes,
        emails: list.doubts.emails,
        grades: list.doubts.grades,
        language: list.doubts.language,
        noClass: list.doubts.noClass,
        pair: list.doubts.pair,
        rows: list.doubts.rows,
        samePerson: list.doubts.samePerson.map((doubt) => ({
          id: doubt.id,
          people: doubt.people.flatMap((personId) => {
            const person = everyone.get(personId);
            return person ? [toSeenPerson({ classNames, person })] : [];
          }),
        })),
        sharedName: list.doubts.sharedName,
      },
      duolingo: content.duolingo,
      grades: place.stages.flatMap(({ grades }) => grades.map(({ key, name }) => ({ key, name }))),
      keepsRecords: school.keepsRecords,
      left: list.left,
      leftOut: content.leftOut,
      savedClasses,
      state,
      undoUntil: savedAt
        ? new Date(savedAt.getTime() + UNDO_DAYS * MS_PER_DAY).toISOString()
        : null,
      unreadPhones: list.unreadPhones,
    };
  },
  target: ({ schoolId }) => ({ school: schoolId }),
});

const lastSchema = z.object({ importId: z.string(), people: z.number(), undoUntil: z.string() });
export type LastImport = z.output<typeof lastSchema>;

/** The last list that was saved, while it can still be taken back. */
export const seeLastImport = defineSchoolRead({
  area: "people",
  forChangers: true,
  input: z.strictObject({ schoolId: uuidSchema() }),
  name: "seeLastImport",
  output: lastSchema.nullable(),
  run: async ({ db, now }) => {
    const row = await db.query.schoolImports.findFirst({
      orderBy: { savedAt: "desc" },
      where: { savedAt: { gt: new Date(now.getTime() - UNDO_DAYS * MS_PER_DAY) }, state: "saved" },
    });

    const made = z.object({ people: z.array(z.string()) }).safeParse(row?.made);

    return row?.savedAt && made.data && made.data.people.length > 0
      ? {
          importId: row.id,
          people: made.data.people.length,
          undoUntil: new Date(row.savedAt.getTime() + UNDO_DAYS * MS_PER_DAY).toISOString(),
        }
      : null;
  },
  target: ({ schoolId }) => ({ school: schoolId }),
});
