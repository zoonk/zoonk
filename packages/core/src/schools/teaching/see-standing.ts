import "server-only";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolRead } from "../access/define-school-capability";
import { getSchoolDay } from "../access/school-day";
import { listExpectedStudents } from "../attendance/expected-students";
import { shownNameSchema } from "../day/see-class";

const MOST_SKILLS = 24;
/** Fewer than this many students says nothing about a class. */
const ENOUGH = 3;

const studentSchema = z.object({ name: shownNameSchema, personId: z.string() });

/**
 * How a class stands on some skills, from its own work, and who reads another language at home. A skill
 * hardly anybody tried is left out: silence isn't a result.
 */
export const seeStanding = defineSchoolRead({
  area: "learning",
  input: z.strictObject({
    classSubjectId: uuidSchema(),
    skillIds: z.array(uuidSchema()).max(MOST_SKILLS),
  }),
  name: "seeStanding",
  output: z.object({
    /** Who tried one of them and doesn't have it yet. */
    behind: z.array(studentSchema),
    languages: z.array(z.object({ language: z.string(), students: z.array(studentSchema) })),
    skills: z.array(z.object({ id: z.string(), knows: z.int(), tried: z.int() })),
  }),
  run: async ({ db, now, school, target }, { skillIds }) => {
    const students = await listExpectedStudents({
      classId: target.classId ?? "",
      day: getSchoolDay({ now, timeZone: school.timeZone }),
      db,
      expected: null,
      school,
    });

    const personIds = students.map(({ personId }) => personId);

    const rows =
      skillIds.length === 0
        ? []
        : await db.mastery.findMany({
            select: { personId: true, skillId: true, state: true },
            where: {
              personId: { in: personIds },
              skillId: { in: skillIds },
              state: { not: "new" },
            },
          });

    const people = await db.schoolPerson.findMany({
      select: { id: true, languages: true },
      where: { id: { in: personIds } },
    });

    const learning = new Set(
      rows.filter(({ state }) => state === "learning").map(({ personId }) => personId),
    );

    const byLanguage = Map.groupBy(
      people.flatMap(({ id, languages: [language] }) => (language ? [{ id, language }] : [])),
      ({ language }) => language,
    );

    return {
      behind: students.filter(({ personId }) => learning.has(personId)),
      languages: [...byLanguage].map(([language, own]) => ({
        language,
        students: students.filter(({ personId }) => own.some(({ id }) => id === personId)),
      })),
      skills: skillIds.flatMap((id) => {
        const tried = rows.filter(({ skillId }) => skillId === id);
        const knows = tried.filter(({ state }) => state === "mastered" || state === "solid");
        return tried.length < ENOUGH ? [] : [{ id, knows: knows.length, tried: tried.length }];
      }),
    };
  },
  target: ({ classSubjectId }) => ({ classSubject: classSubjectId }),
});
