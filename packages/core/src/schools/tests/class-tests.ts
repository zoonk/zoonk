import "server-only";
import { type Filter } from "@zoonk/db";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { z } from "zod";
import { defineSchoolList } from "../access/define-school-capability";
import { getSchoolDay, openOn } from "../access/school-day";
import { nameCoursesOf } from "../classes/name-courses";
import { listTaughtSubjects } from "../day/taught-subjects";
import { localizedSchema } from "../places/place-schema";
import { yearRulesSchema } from "../places/year-schema";
import { WORK_STATE_FIELDS, findWorkState, toSchoolDay } from "../work/given-rows";
import { findOpensOn } from "./opens-on";
import { readTestRules } from "./test-rules";

/** More than a teacher's classes take in a year. */
const MOST_TESTS = 120;

/** `toFinish`: nobody gave it yet. `toGrade`: it's over, or on paper, and waits for its teacher. */
const TEST_NEEDS = ["toFinish", "toGrade", "coming", "over"] as const;

const classTestSchema = z
  .object({
    className: z.string(),
    /** The day it's for, or the last one it's open. Null before anybody said. */
    day: z.iso.date().nullable(),
    /** How many of the class have it in. */
    done: z.int(),
    id: z.string(),
    needs: z.enum(TEST_NEEDS),
    of: z.int(),
    /** The day it opens, for one that stays open until `day`. */
    opensOn: z.iso.date().nullable(),
    /** Only for somebody who works at more than one. */
    school: z
      .object({ color: z.string().nullable(), crestUrl: z.string().nullable(), name: z.string() })
      .nullable(),
    subjectKey: z.string(),
    subjectName: localizedSchema,
    title: z.string(),
    today: z.iso.date(),
  })
  .meta({ id: "ClassTest" });
export type ClassTest = z.output<typeof classTestSchema>;

function findNeeds({
  day,
  done,
  isGiven,
  isPaper,
  today,
  toCheck,
}: {
  day: string | null;
  done: number;
  isGiven: boolean;
  isPaper: boolean;
  toCheck: number;
  today: string;
}): ClassTest["needs"] {
  if (!isGiven) {
    return "toFinish";
  }

  // Paper nobody read says nothing by itself. Once some of it is in, whoever is missing was away.
  if (toCheck > 0 || (isPaper && done === 0 && day !== null && day <= today)) {
    return "toGrade";
  }

  return day !== null && day >= today && !(day === today && done > 0) ? "coming" : "over";
}

const byDay = (a: ClassTest, b: ClassTest) => (a.day ?? "").localeCompare(b.day ?? "");

/** What waits the longest first, then what's soonest, and what's over from the latest. */
function inOrder(tests: readonly ClassTest[]): ClassTest[] {
  return TEST_NEEDS.flatMap((needs) => {
    const own = tests.filter((test) => test.needs === needs);
    return needs === "over" ? own.toSorted((a, b) => byDay(b, a)) : own.toSorted(byDay);
  });
}

/**
 * Every test of the classes somebody teaches, whoever made it and wherever, by what it needs from them now. For
 * whoever teaches none, those of the classes they look after.
 */
export const listClassTests = defineSchoolList({
  area: "work",
  complete: async ({ tests }) => ({ tests: await nameCoursesOf(tests) }),
  from: () => "everySchool",
  input: z.strictObject({}),
  name: "listClassTests",
  output: z.object({ tests: z.array(classTestSchema) }),
  run: async ({ now, personIds, reach, schools }) => {
    const taught = await listTaughtSubjects({ now, personIds, reach, schools });
    const zoneOf = new Map(schools.map(({ id, timeZone }) => [id, timeZone]));

    const crestOf = new Map(
      schools.length > 1
        ? schools.map(({ color, crestUrl, id, name }) => [id, { color, crestUrl, name }])
        : [],
    );

    const where = {
      ...(taught.length > 0 && { classSubjectId: { in: taught.map(({ subject }) => subject.id) } }),
      classSubject: { schoolClass: { year: { state: "open" } } },
      kind: "test",
    } satisfies Filter<"assignments">;

    const rows = await reach.assignments.findMany({
      columns: { content: false },
      limit: MOST_TESTS,
      orderBy: { createdAt: "desc" },
      where,
      with: {
        classSubject: {
          columns: { subjectKey: true },
          with: { schoolClass: { columns: { name: true }, with: { year: true } } },
        },
        works: WORK_STATE_FIELDS,
      },
    });

    const places = await reach.enrollments.findMany({
      columns: { classId: true, id: true },
      where: {
        AND: [openOn({ now, schools })],
        classId: { in: [...new Set(rows.map(({ classId }) => classId))] },
      },
    });

    const inClass = Map.groupBy(places, ({ classId }) => classId);

    const tests = rows.flatMap((row): ClassTest[] => {
      const { classSubject, dueAt, enrollmentIds, givenById, id, opensAt, works } = row;
      const { subjectKey } = classSubject;
      const { name: className, year } = classSubject.schoolClass;
      const rules = yearRulesSchema.parse(year.rules);
      const timeZone = zoneOf.get(row.schoolId) ?? "UTC";
      const today = toIsoDay(getSchoolDay({ now, timeZone }));
      const { way, window } = readTestRules(row.rules);

      // An office's test whose days went by can't be given anymore.
      if (givenById === null && window !== null && window.lastDay < today) {
        return [];
      }

      const here = (inClass.get(row.classId) ?? []).map((place) => place.id);
      const takers = enrollmentIds.length > 0 ? enrollmentIds : here;

      const states = takers.map((enrollmentId) =>
        findWorkState({
          asked: row,
          now,
          tries: works.filter((work) => work.enrollmentId === enrollmentId),
        }),
      );

      const toCheck = states.filter((state) => state === "toCheck").length;
      const done = toCheck + states.filter((state) => state === "done").length;
      const given = dueAt ?? opensAt;
      const day = (given && toSchoolDay(given, timeZone)) ?? window?.lastDay ?? null;

      return [
        {
          className,
          day,
          done,
          id,
          needs: findNeeds({
            day,
            done,
            isGiven: givenById !== null,
            isPaper: way === "paper",
            toCheck,
            today,
          }),
          of: takers.length,
          opensOn: findOpensOn(row, timeZone) ?? (givenById ? null : (window?.firstDay ?? null)),
          school: crestOf.get(row.schoolId) ?? null,
          subjectKey,
          subjectName: rules.subjects.find(({ key }) => key === subjectKey)?.name ?? {
            en: subjectKey,
          },
          title: row.title ?? "",
          today,
        },
      ];
    });

    return { tests: inOrder(tests) };
  },
});
