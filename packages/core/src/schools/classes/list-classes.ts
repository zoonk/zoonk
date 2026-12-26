import "server-only";
import { and, eq, matching, sql, tables } from "@zoonk/db";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolList } from "../access/define-school-capability";
import { type SchoolReach } from "../access/reach";
import { getSchoolDay } from "../access/school-day";
import { inAnyClassNow } from "../attendance/expected-students";
import { curriculumCountSchema } from "../curricula/curriculum-count";
import { type ListedFramework, getSharedCurricula } from "../curricula/shared-curricula";
import { isTaughtBy } from "../day/taught-subjects";
import { findCurriculum } from "../places/curricula-for";
import { localizedSchema } from "../places/place-schema";
import { yearRulesSchema } from "../places/year-schema";
import { liveRole } from "../roles/role-rules";
import { pickCurrentYear } from "../years/current-year";
import { subjectGradesSchema } from "./class-shape";
import { readCourseTitles } from "./name-courses";

const subjectSchema = z.object({
  /** What each of its grades follows, for how far through it the class is. */
  follows: z.array(z.object({ curriculum: z.string(), grade: z.string() })),
  id: z.string(),
  /** Whether the person asking teaches it. */
  isMine: z.boolean(),
  /** How many items it has this year. Counted only for whoever teaches it. */
  items: z.number(),
  key: z.string(),
  /** Items taught so far. Counted only for whoever teaches it. */
  taught: z.number(),
});

type ListedSubject = z.infer<typeof subjectSchema>;

const listedClassSchema = z.object({
  gradeKeys: z.array(z.string()),
  id: z.string(),
  name: z.string(),
  students: z.number(),
  subjects: z.array(subjectSchema),
});

const ownCurriculumSchema = z.object({
  counts: z.array(curriculumCountSchema),
  publisherId: z.string(),
});

async function countOwnCurricula(
  reach: Pick<SchoolReach, "curriculumFrameworks" | "curriculumItems">,
) {
  const frameworks = await reach.curriculumFrameworks.findMany({
    columns: { id: true, publisherId: true },
  });

  const items =
    frameworks.length > 0
      ? await reach.curriculumItems.findMany({
          columns: { frameworkId: true, gradeKeys: true, subjectKeys: true },
          where: { isTeachable: true },
        })
      : [];

  return frameworks.map(({ id, publisherId }) => {
    const pairs = items
      .filter(({ frameworkId }) => frameworkId === id)
      .flatMap(({ gradeKeys, subjectKeys }) =>
        gradeKeys.flatMap((grade) => subjectKeys.map((subject) => ({ grade, subject }))),
      );

    const alike = Map.groupBy(pairs, ({ grade, subject }) => `${grade} ${subject}`);

    return {
      counts: [...alike.values()].flatMap((group) => {
        const [first] = group;
        return first ? [{ ...first, items: group.length }] : [];
      }),
      publisherId,
    };
  });
}

const listedClassesSchema = z.object({
  classes: z.array(listedClassSchema),
  grades: z.array(z.object({ key: z.string(), name: localizedSchema })),
  languages: z.array(z.string()),
  /** The school's own curricula, with how many items each has. */
  own: z.array(ownCurriculumSchema),
  subjects: z.array(z.object({ key: z.string(), name: localizedSchema })),
  /** The courses some subjects are, by their ids. */
  titles: z.record(z.string(), z.string()),
  year: z
    .object({ id: z.string(), name: z.string(), state: z.enum(["draft", "open", "closed"]) })
    .nullable(),
});

type ListedClasses = z.output<typeof listedClassesSchema>;

/** How many items a subject has in the grades of its class, from what each grade follows. */
function countItems({
  curricula,
  subject: { follows, key },
}: {
  curricula: readonly Pick<ListedFramework, "counts" | "publisherId">[];
  subject: Pick<ListedSubject, "follows" | "key">;
}): number {
  return follows.reduce((sum, { curriculum, grade }) => {
    const counts = curricula.find(({ publisherId }) => publisherId === curriculum)?.counts ?? [];
    return sum + (counts.find((one) => one.grade === grade && one.subject === key)?.items ?? 0);
  }, 0);
}

/** How far through its year each subject is, and the titles of those that are courses. */
async function completeClasses(listed: ListedClasses): Promise<ListedClasses> {
  const { classes, own } = listed;
  const subjects = classes.flatMap((one) => one.subjects);
  const followed = subjects.filter(({ isMine }) => isMine).flatMap(({ follows }) => follows);

  const [shared, titles] = await Promise.all([
    getSharedCurricula([...new Set(followed.map(({ curriculum }) => curriculum))].toSorted()),
    readCourseTitles(subjects.map(({ key }) => key)),
  ]);

  const curricula = [...shared, ...own];

  return {
    ...listed,
    classes: classes.map((one) => ({
      ...one,
      subjects: one.subjects.map((subject) => ({
        ...subject,
        items: subject.isMine ? countItems({ curricula, subject }) : 0,
      })),
    })),
    titles,
  };
}

/** The classes someone may see this year: a teacher's own, or every one for whoever has the school. */
export const listClasses = defineSchoolList({
  area: "classes",
  complete: completeClasses,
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
      own: [],
      subjects: [],
      titles: {},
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

    const mine = { ...liveRole(now), personId: { in: [...personIds] } };
    const isMe = ({ personId }: { personId: string }) => personIds.includes(personId);

    const isInNow = matching.enrollments(inAnyClassNow({ now, timeZone, year }));

    const rows = await reach.schoolClasses.findMany({
      columns: { gradeKeys: true, id: true, name: true },
      extras: {
        students: (row) =>
          sql<number>`(SELECT count(*)::int FROM ${enrollments} WHERE ${and(eq(enrollments.classId, row.id), isInNow)})`,
      },
      orderBy: { name: "asc" },
      where: { yearId: year.id },
      with: {
        roles: {
          columns: { personId: true, role: true },
          where: { ...mine, reach: "schoolClass" },
        },
        subjects: {
          columns: { grades: true, id: true, subjectKey: true },
          with: { roles: { columns: { personId: true, role: true }, where: liveRole(now) } },
        },
      },
    });

    // Once for the year, since every class of it would carry the same rules.
    const ofYear = await reach.schoolClasses.findFirst({
      columns: {},
      where: { yearId: year.id },
      with: { year: { columns: { rules: true } } },
    });

    const rules = yearRulesSchema.parse(ofYear?.year.rules);
    const today = toIsoDay(day);
    const order = rules.subjects.map(({ key }) => key);

    const subjects = rows.flatMap(({ gradeKeys, id: classId, roles, subjects: inClass }) =>
      inClass.map((subject) => {
        const own = subjectGradesSchema.parse(subject.grades);

        return {
          classId,
          follows: gradeKeys.flatMap((grade) => {
            const curriculum =
              own.find((one) => one.grade === grade)?.curriculum ??
              findCurriculum({ day: today, grade, place: rules, subject: subject.subjectKey });

            return curriculum ? [{ curriculum, grade }] : [];
          }),
          id: subject.id,
          isMine: isTaughtBy({
            classRoles: roles,
            isMe,
            isSolo: school.kind === "solo",
            subjectRoles: subject.roles,
          }),
          items: 0,
          key: subject.subjectKey,
        };
      }),
    );

    const sessions = await reach.classSessions.findMany({
      columns: { classSubjectId: true, taughtItemIds: true },
      where: {
        classSubjectId: { in: subjects.filter(({ isMine }) => isMine).map(({ id }) => id) },
        state: "taught",
      },
    });

    const taught = Map.groupBy(sessions, ({ classSubjectId }) => classSubjectId);

    const countTaught = (id: string) =>
      new Set((taught.get(id) ?? []).flatMap(({ taughtItemIds }) => taughtItemIds)).size;

    return {
      classes: rows.map(({ gradeKeys, id, name, students }) => ({
        gradeKeys,
        id,
        name,
        students,
        subjects: subjects
          .filter(({ classId }) => classId === id)
          .toSorted((a, b) => order.indexOf(a.key) - order.indexOf(b.key))
          .map(({ classId: _classId, ...subject }) => ({
            ...subject,
            taught: countTaught(subject.id),
          })),
      })),
      grades: rules.stages.flatMap(({ grades }) => grades),
      languages: rules.languages,
      own: await countOwnCurricula(reach),
      subjects: rules.subjects,
      titles: {},
      year,
    };
  },
});
