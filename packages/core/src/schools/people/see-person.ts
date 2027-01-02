import { desc, foundRow } from "@zoonk/db";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolRead } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { getSchoolDay, keepYearNow, openOn } from "../access/school-day";
import { unseal } from "../access/seal";
import { whyNotForget } from "../data/may-forget";
import { readAlerts } from "../day/read-alerts";
import { shownNameSchema } from "../day/see-class";
import { NAME_PARTS, getFullName, nameClassmates } from "../day/shown-name";
import { listReached } from "../messages/list-reached";
import { localizedSchema } from "../places/place-schema";
import { yearRulesSchema } from "../places/year-schema";
import { JOB_COLUMNS, jobSchema, nameJobs } from "../roles/jobs";
import { liveRole } from "../roles/role-rules";
import { hasFamilies } from "../schools/has-families";
import { BEGAN } from "./enroll";
import { toShownName } from "./list-people";
import { numbersSchema } from "./person-fields";
import { listPersonIds } from "./person-ids";

const NAMES = { columns: { ...NAME_PARTS.columns, id: true } } as const;

const enrollmentSchema = z.object({
  classId: z.string(),
  className: z.string(),
  endsOn: z.iso.date().nullable(),
  gradeKey: z.string(),
  /** Every one its class teaches. */
  grades: z.array(z.object({ key: z.string(), name: localizedSchema })),
  id: z.string(),
  kind: z.enum(["extra", "main"]),
  number: z.number().nullable(),
  startsOn: z.iso.date(),
  /** `moved` to another class, `left` the school, or joined to their other record. */
  whyEnded: z.string().nullable(),
});

const linkedSchema = z.object({ id: z.string(), name: z.string(), relation: z.string() });

const personSchema = z.object({
  birthDate: z.iso.date().nullable(),
  calledName: z.string().nullable(),
  children: z.array(linkedSchema),
  enrollments: z.array(enrollmentSchema),
  familyName: z.string().nullable(),
  givenName: z.string(),
  /** False at a university, whose students are grown-ups and have nobody answer for them. */
  hasFamilies: z.boolean(),
  /** They studied here and don't anymore, today or in a year to come, so a family may ask to forget them. */
  hasLeft: z.boolean(),
  id: z.string(),
  isJoinedTo: z.string().nullable(),
  /** What they do here. A teacher has one for each class and subject. */
  jobs: z.array(jobSchema),
  joined: z.array(z.object({ id: z.string(), name: z.string() })),
  /** False in a practice space, which has first names and no family. */
  keepsRecords: z.boolean(),
  languages: z.array(z.string()),
  name: z.string(),
  /** Only for whoever may change them. */
  numbers: numbersSchema,
  schoolId: z.string(),
});

const studentSchema = z.object({
  alerts: z.array(z.string()),
  classes: z.array(z.object({ id: z.string(), name: z.string() })),
  /** Whether the school has any adult of theirs on file, even one it can't write to. Null where `hears` is. */
  hasAdults: z.boolean().nullable(),
  /** The adults a message about them gets to, for whoever may write one. Null for anybody else. */
  hears: z.array(z.string()).nullable(),
  may: z.object({
    seeAttendance: z.boolean(),
    seeFamily: z.boolean(),
    seeLearning: z.boolean(),
    seeNotes: z.boolean(),
    writeNotes: z.boolean(),
  }),
  name: shownNameSchema,
});
export type SeenStudent = z.output<typeof studentSchema>;

export type SeenPerson = z.output<typeof personSchema>;

/** The grades of each year somebody was here, by the year's own names. */
async function readGradeNames(db: SchoolsDb, yearIds: readonly string[]) {
  const years = await db.query.schoolYears.findMany({
    columns: { id: true, rules: true },
    where: { id: { in: [...new Set(yearIds)] } },
  });

  return new Map(
    years.map(({ id, rules }) => [
      id,
      yearRulesSchema.parse(rules).stages.flatMap(({ grades }) => grades),
    ]),
  );
}

export const seePerson = defineSchoolRead({
  area: "people",
  input: z.strictObject({ personId: uuidSchema() }),
  isOnPhone: true,
  name: "seePerson",
  output: personSchema.extend({ student: studentSchema }),
  run: async ({ db, may, now, school }, { personId }) => {
    const ids = await listPersonIds(db, personId);
    const isWithFamilies = hasFamilies(school);

    const mayWrite = isWithFamilies && school.keepsRecords && may("change", "messages");

    // None needs another, so they share a trip.
    const [person, enrollments, alerts, why, reached, onFile] = await Promise.all([
      db.query.schoolPeople
        .findFirst({
          where: { id: personId },
          with: {
            children: { columns: { relation: true }, with: { child: NAMES } },
            enrollments: {
              columns: { endsOn: true, kind: true, startsOn: true },
              orderBy: { kind: "asc" },
              where: openOn({ now, schools: [school] }),
              with: { schoolClass: { columns: { id: true, name: true, yearId: true } } },
            },
            merged: NAMES,
            roles: { ...JOB_COLUMNS, where: liveRole(now) },
          },
        })
        .then(foundRow),
      db.query.enrollments.findMany({
        orderBy: (row) => [desc(row.startsOn), desc(row.createdAt)],
        // Not a class they left before its first day.
        where: { OR: [{ endsOn: { isNull: true } }, BEGAN], personId: { in: ids } },
        with: { schoolClass: { columns: { gradeKeys: true, name: true, yearId: true } } },
      }),
      readAlerts({ db, personIds: [personId] }),
      whyNotForget(db, { now, personId, school }),
      mayWrite ? listReached(db, [personId]) : null,
      mayWrite
        ? db.query.guardians.findFirst({
            columns: { adultId: true },
            where: { childId: { in: [...ids] } },
          })
        : null,
    ]);

    const gradesOf = await readGradeNames(
      db,
      enrollments.map(({ schoolClass }) => schoolClass.yearId),
    );

    return {
      birthDate: person.birthDate ? toIsoDay(person.birthDate) : null,
      calledName: person.calledName,
      children: person.children.map(({ child, relation }) => ({
        id: child.id,
        name: toShownName(child),
        relation,
      })),
      enrollments: enrollments.map((row) => ({
        classId: row.classId,
        className: row.schoolClass.name,
        endsOn: row.endsOn ? toIsoDay(row.endsOn) : null,
        gradeKey: row.gradeKey,
        grades: (gradesOf.get(row.schoolClass.yearId) ?? []).filter(({ key }) =>
          row.schoolClass.gradeKeys.includes(key),
        ),
        id: row.id,
        kind: row.kind,
        number: row.number,
        startsOn: toIsoDay(row.startsOn),
        whyEnded: row.whyEnded,
      })),
      familyName: person.familyName,
      givenName: person.givenName,
      hasFamilies: isWithFamilies,
      hasLeft: why === null || why === "held",
      id: person.id,
      isJoinedTo: person.mergedIntoId,
      jobs: nameJobs(person.roles, school).get(personId) ?? [],
      joined: person.merged.map((other) => ({ id: other.id, name: toShownName(other) })),
      keepsRecords: school.keepsRecords,
      languages: person.languages,
      name: toShownName(person),
      numbers:
        may("change", "people") && person.officialNumbers
          ? numbersSchema.parse(JSON.parse(unseal(person.officialNumbers)))
          : [],
      schoolId: school.id,
      student: {
        alerts: alerts.get(personId) ?? [],
        classes: keepYearNow(
          person.enrollments,
          getSchoolDay({ now, timeZone: school.timeZone }),
        ).map(({ schoolClass }) => schoolClass),
        hasAdults: mayWrite ? Boolean(onFile) : null,
        hears: reached && (reached.get(personId) ?? []).map((adult) => getFullName(adult)),
        may: {
          seeAttendance: may("see", "attendance"),
          seeFamily: isWithFamilies && may("see", "contacts"),
          seeLearning: may("see", "learning"),
          seeNotes: may("see", "notes"),
          writeNotes: may("change", "notes"),
        },
        name: nameClassmates([person])(person),
      },
    };
  },
  target: ({ personId }) => ({ person: personId }),
});
