import "server-only";
import { count, matching, tables } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolRead } from "../access/define-school-capability";
import { listClassmates, readInClassNow } from "../attendance/expected-students";
import { shownNameSchema } from "../day/see-class";
import { listKeptSkills } from "../tests/kept-skills";

/** One answer, right or wrong, says nothing about a student yet. */
const FEWEST_ANSWERS = 2;
const MOSTLY_RIGHT = 0.75;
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
  run: async ({ db, now, school, target, teaches }, { skillIds }) => {
    const students = await listClassmates({
      db,
      school,
      where: await readInClassNow({ classId: target.classId ?? "", db, now, school }),
    });

    const personIds = students.map(({ personId }) => personId);

    const rows =
      skillIds.length === 0
        ? []
        : await db.query.masteries.findMany({
            columns: { personId: true, skillId: true, state: true },
            where: {
              personId: { in: [...personIds] },
              skillId: { in: [...skillIds] },
              state: { ne: "new" },
            },
          });

    const { personId: ofPerson, skillId: ofSkill, verdict: said } = tables.workAnswers;

    const answers = await db
      .select({ personId: ofPerson, skillId: ofSkill, total: count(), verdict: said })
      .from(tables.workAnswers)
      .where(matching.workAnswers({ personId: { in: personIds }, skillId: { in: [...skillIds] } }))
      .groupBy(ofPerson, ofSkill, said);

    const kept = await listKeptSkills({ db, now, personIds, school, teaches });
    const isKept = new Set(kept.map(({ personId, skillId }) => `${personId}:${skillId}`));

    // What's remembered for good takes days, and a class that got it right last week can still build on it.
    const known = rows.flatMap(({ personId, skillId, state }) => {
      const own = answers.filter((one) => one.personId === personId && one.skillId === skillId);
      const all = own.reduce((sum, { total }) => sum + total, 0);
      const right = own.find(({ verdict }) => verdict === "right")?.total ?? 0;
      const isLearning = state === "learning";

      return isKept.has(`${personId}:${skillId}`) || (isLearning && all < FEWEST_ANSWERS)
        ? []
        : [{ knows: !isLearning || right >= all * MOSTLY_RIGHT, personId, skillId }];
    });

    const people = await db.query.schoolPeople.findMany({
      columns: { id: true, languages: true },
      where: { id: { in: [...personIds] } },
    });

    const learning = new Set(known.flatMap(({ knows, personId }) => (knows ? [] : [personId])));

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
        const tried = known.filter(({ skillId }) => skillId === id);
        const right = tried.filter(({ knows }) => knows);
        return tried.length < ENOUGH ? [] : [{ id, knows: right.length, tried: tried.length }];
      }),
    };
  },
  target: ({ classSubjectId }) => ({ classSubject: classSubjectId }),
});
