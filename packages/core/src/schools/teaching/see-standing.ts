import "server-only";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolRead } from "../access/define-school-capability";
import { listClassmates, readInClassNow } from "../attendance/expected-students";
import { shownNameSchema } from "../day/see-class";
import { readLevelsInSubjects } from "../skills/read-skill-subjects";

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
  needsLessons: true,
  output: z.object({
    /** Who tried one of them and doesn't have it yet. */
    behind: z.array(studentSchema),
    languages: z.array(z.object({ language: z.string(), students: z.array(studentSchema) })),
    skills: z.array(z.object({ id: z.string(), knows: z.int(), tried: z.int() })),
  }),
  run: async ({ db, now, school, target, teaches }, { classSubjectId, skillIds }) => {
    const students = await listClassmates({
      db,
      school,
      where: await readInClassNow({ classId: target.classId ?? "", db, now, school }),
    });

    const personIds = students.map(({ personId }) => personId);

    const standings = await readLevelsInSubjects({
      classSubjectIds: [classSubjectId],
      db,
      now,
      personIds,
      school,
      skillIds,
      teaches,
    });

    const levels = standings.filter(({ level }) => level !== null);

    const people = await db.query.schoolPeople.findMany({
      columns: { id: true, languages: true },
      where: { id: { in: [...personIds] } },
    });

    const learning = new Set(
      levels.flatMap(({ level, personId }) => (level === "knows" ? [] : [personId])),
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
        const tried = levels.filter(({ skillId }) => skillId === id);
        const right = tried.filter(({ level }) => level === "knows");
        return tried.length < ENOUGH ? [] : [{ id, knows: right.length, tried: tried.length }];
      }),
    };
  },
  target: ({ classSubjectId }) => ({ classSubject: classSubjectId }),
});
