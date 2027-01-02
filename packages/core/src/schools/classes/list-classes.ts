import "server-only";
import { and, eq, matching, sql, tables } from "@zoonk/db";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolList } from "../access/define-school-capability";
import { getSchoolDay } from "../access/school-day";
import { inAnyClassNow } from "../attendance/expected-students";
import { findNextMeeting } from "../day/next-meeting";
import { getMainGrade, makeCalendars } from "../day/read-class";
import { NAME_PARTS } from "../day/shown-name";
import { isTaughtBy } from "../day/taught-subjects";
import { localizedSchema } from "../places/place-schema";
import { orderSubjects } from "../places/subject-order";
import { yearRulesSchema } from "../places/year-schema";
import { liveRole } from "../roles/role-rules";
import { pickCurrentYear } from "../years/current-year";
import { byClassName } from "./class-order";
import { readCourseTitles } from "./name-courses";
import { listTeacherNames } from "./name-teachers";

const listedClassSchema = z.object({
  gradeKeys: z.array(z.string()),
  id: z.string(),
  name: z.string(),
  /** When this person has it next, by the school's clock. Null when nobody gave it a time, or they don't teach it. */
  next: z.object({ day: z.iso.date(), starts: z.string() }).nullable(),
  students: z.number(),
  subjects: z.array(
    z.object({
      id: z.string(),
      /** Whether the person asking teaches it. */
      isMine: z.boolean(),
      key: z.string(),
    }),
  ),
  /** Everyone who teaches it, whoever has the whole class first. */
  teachers: z.array(z.string()),
});

const listedClassesSchema = z.object({
  classes: z.array(listedClassSchema),
  grades: z.array(z.object({ key: z.string(), name: localizedSchema })),
  languages: z.array(z.string()),
  subjects: z.array(z.object({ key: z.string(), name: localizedSchema })),
  /** The courses some subjects are, by their ids. */
  titles: z.record(z.string(), z.string()),
  /** The school's day. */
  today: z.iso.date().nullable(),
  year: z
    .object({ id: z.string(), name: z.string(), state: z.enum(["draft", "open", "closed"]) })
    .nullable(),
});

/** The classes someone may see this year: a teacher's own, or every one for whoever has the school. */
export const listClasses = defineSchoolList({
  area: "classes",
  complete: async (listed) => ({
    ...listed,
    titles: await readCourseTitles({
      languages: listed.languages,
      subjectKeys: listed.classes.flatMap(({ subjects }) => subjects.map(({ key }) => key)),
    }),
  }),
  from: ({ schoolId }) => ({ school: schoolId }),
  input: z.strictObject({ schoolId: uuidSchema(), yearId: uuidSchema().optional() }),
  isOnPhone: true,
  name: "listClasses",
  output: listedClassesSchema,
  run: async ({ now, personIds, reach, schools }, { yearId }) => {
    const [school] = schools;

    const nothing = {
      classes: [],
      grades: [],
      languages: [],
      subjects: [],
      titles: {},
      today: null,
      year: null,
    };

    if (!school) {
      return nothing;
    }

    const { timeZone } = school;
    const day = getSchoolDay({ now, timeZone });

    const { enrollments, schoolClasses, schoolYears } = tables;

    const reachable = await reach.schoolClasses
      .select({
        endsOn: schoolYears.endsOn,
        id: schoolYears.id,
        name: schoolYears.name,
        startsOn: schoolYears.startsOn,
        state: schoolYears.state,
      })
      .innerJoin(schoolYears, eq(schoolYears.id, schoolClasses.yearId))
      .groupBy(schoolYears.id);

    const year = yearId
      ? reachable.find(({ id }) => id === yearId)
      : pickCurrentYear({ day, years: reachable });

    if (!year) {
      return nothing;
    }

    const roles = {
      columns: { personId: true, role: true },
      where: liveRole(now),
      with: { person: NAME_PARTS },
    } as const;

    const isMe = ({ personId }: { personId: string }) => personIds.includes(personId);

    const isInNow = matching.enrollments(inAnyClassNow({ now, timeZone, year }));

    const rows = await reach.schoolClasses.findMany({
      columns: { gradeKeys: true, id: true, name: true },
      extras: {
        students: (row) =>
          sql<number>`(SELECT count(*)::int FROM ${enrollments} WHERE ${and(eq(enrollments.classId, row.id), isInNow)})`,
      },
      where: { yearId: year.id },
      with: {
        roles: { ...roles, where: { ...roles.where, reach: "schoolClass" } },
        subjects: { columns: { id: true, meets: true, subjectKey: true }, with: { roles } },
      },
    });

    // Once for the year, since every class of it would carry the same rules.
    const ofYear = await reach.schoolClasses.findFirst({
      columns: {},
      where: { yearId: year.id },
      with: { year: { columns: { rules: true } } },
    });

    // Its classes can go meanwhile, as when the office takes a list back.
    if (!ofYear) {
      return nothing;
    }

    const rules = yearRulesSchema.parse(ofYear.year.rules);
    const calendarOf = makeCalendars();

    return {
      classes: rows
        .toSorted((a, b) => byClassName(a.name, b.name))
        .map(({ gradeKeys, id, name, roles: ofClass, students, subjects }) => {
          const inOrder = orderSubjects(subjects, rules).map((subject) => ({
            ...subject,
            isMine: isTaughtBy({
              classRoles: ofClass,
              isMe,
              isSolo: school.kind === "solo",
              subjectRoles: subject.roles,
            }),
          }));

          return {
            gradeKeys,
            id,
            name,
            next: findNextMeeting({
              calendar: calendarOf({ grade: getMainGrade({ gradeKeys }), rules, yearId: year.id }),
              now,
              rules,
              subjects: inOrder.filter(({ isMine }) => isMine),
              timeZone,
            }),
            students,
            subjects: inOrder.map(({ id: subjectId, isMine, subjectKey }) => ({
              id: subjectId,
              isMine,
              key: subjectKey,
            })),
            teachers: [
              ...new Set([
                ...listTeacherNames({ ofClass, ofSubject: [] }),
                ...inOrder.flatMap((subject) =>
                  listTeacherNames({ ofClass, ofSubject: subject.roles }),
                ),
              ]),
            ],
          };
        }),
      grades: rules.stages.flatMap(({ grades }) => grades),
      languages: rules.languages,
      subjects: rules.subjects,
      titles: {},
      today: toIsoDay(day),
      year,
    };
  },
});
