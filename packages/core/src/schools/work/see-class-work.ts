import "server-only";
import { foundRow } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolRead } from "../access/define-school-capability";
import { inClassNow, listClassmates } from "../attendance/expected-students";
import { nameCourses } from "../classes/name-courses";
import { readTheirSubjects } from "../day/their-subjects";
import { NOT_ON_A_PATH } from "../paths/path-shape";
import { isRunning, readPaths } from "../paths/read-paths";
import { orderSubjects } from "../places/subject-order";
import { yearRulesSchema } from "../places/year-schema";
import { hasLessons } from "../plans/school-plan";
import { countHands } from "../room/tally-room";
import { listRoundTakers } from "../rounds/round-takers";
import { findOpensOn } from "../tests/opens-on";
import { readTestRules } from "../tests/test-rules";
import { classWorkSchema } from "./class-work-schema";
import { WORK_STATE_FIELDS, findWorkState, toSchoolDay } from "./given-rows";
import { nameLessons } from "./name-lessons";

/** Newest first, more than a class gets in a month. */
const MOST_WORK = 60;

/** What a class was given, newest first, with how many did it. Never who's behind. */
export const seeClassWork = defineSchoolRead({
  area: "work",
  complete: async (seen) => {
    const [subjects, work] = await Promise.all([
      nameCourses(seen.subjects),
      nameLessons(seen.work),
    ]);

    return { ...seen, subjects, work };
  },
  input: z.strictObject({ classId: uuidSchema() }),
  isOnPhone: true,
  name: "seeClassWork",
  output: classWorkSchema,
  run: async ({ actor, db, may, now, school }, { classId }) => {
    const { name, subjects, year } = await db.query.schoolClasses
      .findFirst({
        where: { id: classId },
        with: { subjects: { orderBy: { id: "asc" } }, year: true },
      })
      .then(foundRow);

    const rules = yearRulesSchema.parse(year.rules);

    const isTheirs = await readTheirSubjects({
      area: "work",
      classId,
      db,
      now,
      personId: actor.personId,
      school,
    });

    const own = orderSubjects(subjects, rules).filter(({ id }) => isTheirs(id));

    const students = await listClassmates({
      db,
      school,
      where: inClassNow({ classId, now, timeZone: school.timeZone, year }),
    });

    const inClass = new Set(students.map(({ enrollmentId }) => enrollmentId));

    const rows = await db.query.assignments.findMany({
      columns: { content: false },
      limit: MOST_WORK,
      orderBy: { createdAt: "desc" },
      where: {
        ...NOT_ON_A_PATH,
        // The class's next lesson was given by nobody, and shows once a student wrote something in it.
        OR: [{ givenById: { isNotNull: true } }, { works: { answers: { verdict: "waiting" } } }],
        classSubjectId: { in: own.map(({ id }) => id) },
      },
      with: { works: WORK_STATE_FIELDS },
    });

    const takers = await listRoundTakers(
      db,
      rows.flatMap(({ id, roundTestId }) => (roundTestId ? [id] : [])),
    );

    const paths = await readPaths({ classId, db, enrollmentIds: [...inClass] });
    const open = paths.filter((path) => isRunning(path));

    return {
      className: name,
      hasLessons: hasLessons(school.plan),
      languages: rules.languages,
      mayGive: may("change", "work") && year.state === "open",
      paths: own.flatMap(({ id }) => {
        const going = new Set(
          open.flatMap((path) => (path.classSubjectId === id ? [path.enrollmentId] : [])),
        );

        const personIds = students.flatMap(({ enrollmentId, personId }) =>
          going.has(enrollmentId) ? [personId] : [],
        );

        return personIds.length > 0 ? [{ classSubjectId: id, personIds }] : [];
      }),
      subjects: own.map(({ id, subjectKey }) => ({
        id,
        key: subjectKey,
        name: rules.subjects.find(({ key }) => key === subjectKey)?.name ?? { en: subjectKey },
      })),
      today: toSchoolDay(now, school.timeZone),
      work: rows.map((row) => {
        const named = [...(takers.get(row.id) ?? row.enrollmentIds)];
        const receivers = named.length > 0 || row.roundTestId ? named : [...inClass];
        const present = receivers.filter((id) => inClass.has(id));

        const states = present.map((id) =>
          findWorkState({
            asked: row,
            now,
            tries: row.works.filter(({ enrollmentId }) => enrollmentId === id),
          }),
        );

        return {
          classSubjectId: row.classSubjectId,
          done: Math.max(
            states.filter((state) => state === "done" || state === "toCheck").length,
            countHands(row),
          ),
          dueOn: row.dueAt && toSchoolDay(row.dueAt, school.timeZone),
          givenOn: toSchoolDay(row.createdAt, school.timeZone),
          id: row.id,
          kind: row.kind,
          lessonId: row.lessonId,
          of: present.length,
          opensOn: findOpensOn(row, school.timeZone),
          picture: null,
          subjectKey: own.find(({ id }) => id === row.classSubjectId)?.subjectKey ?? "",
          title: row.title ?? "",
          toCheck: states.filter((state) => state === "toCheck").length,
          way: row.kind === "test" ? readTestRules(row.rules).way : null,
        };
      }),
    };
  },
  target: ({ classId }) => ({ class: classId }),
});
