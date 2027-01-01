import { sql } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { getSkillNameRows, toIdKey } from "../../library/_utils/shared-rows";
import { defineSchoolRead } from "../access/define-school-capability";
import { nameCourses } from "../classes/name-courses";
import { readPlaceNow } from "../people/place-now";
import { localizedSchema } from "../places/place-schema";
import { yearRulesSchema } from "../places/year-schema";
import { listToLearn, readSkillLevels } from "../skills/read-skill-levels";
import { shownNameSchema } from "./see-class";
import { nameClassmates } from "./shown-name";

const ofPerson = z.strictObject({ personId: uuidSchema() });

const skillSchema = z.object({ id: z.string(), name: z.string() });

/** What a student doesn't know yet of what they met in each subject, in the class they're in, and how much they do. */
export const seeStudentLearning = defineSchoolRead({
  area: "learning",
  complete: async (seen) => {
    const [subjects, names] = await Promise.all([
      nameCourses(seen.subjects),
      getSkillNameRows(
        toIdKey(seen.subjects.flatMap(({ toLearn }) => toLearn.map(({ id }) => id))),
      ),
    ]);

    const nameOf = new Map(names.map(({ id, name }) => [id, name]));

    return {
      ...seen,
      subjects: subjects.map((subject) => ({
        ...subject,
        toLearn: subject.toLearn.flatMap(({ id }) => {
          const name = nameOf.get(id);
          return name ? [{ id, name }] : [];
        }),
      })),
    };
  },
  input: ofPerson,
  isOnPhone: true,
  name: "seeStudentLearning",
  needsLessons: true,
  output: z.object({
    languages: z.array(z.string()),
    subjects: z.array(
      z.object({
        key: z.string(),
        known: z.int(),
        met: z.int(),
        name: localizedSchema,
        /** The skills they don't know yet, the ones that need a hand first. */
        toLearn: z.array(skillSchema),
      }),
    ),
  }),
  run: async ({ db, now, school, teaches }, { personId }) => {
    const enrollment = await readPlaceNow(db, { now, personId, school });

    if (!enrollment) {
      return { languages: [], subjects: [] };
    }

    const { languages, subjects } = yearRulesSchema.parse(enrollment.schoolClass.year.rules);

    const { rows: asked } = await db.execute<{ key: string; skillId: string }>(sql`
      SELECT DISTINCT subject.subject_key AS key, answer.skill_id AS "skillId"
      FROM work_answers answer
        JOIN assignments given ON given.id = answer.assignment_id
        JOIN class_subjects subject ON subject.id = given.class_subject_id
      WHERE answer.person_id = ${personId}::uuid AND given.class_id = ${enrollment.classId}::uuid
        AND answer.skill_id IS NOT NULL`);

    const levels = await readSkillLevels({ db, now, personIds: [personId], school, teaches });

    const order = new Map(subjects.map(({ key }, index) => [key, index]));
    const names = new Map(subjects.map(({ key, name }) => [key, name]));

    return {
      languages,
      subjects: [...Map.groupBy(asked, ({ key }) => key)]
        .toSorted(([a], [b]) => (order.get(a) ?? 0) - (order.get(b) ?? 0))
        .flatMap(([key, met]) => {
          const ids = new Set(met.map(({ skillId }) => skillId));
          const own = levels.filter(({ level, skillId }) => level && ids.has(skillId));
          const toLearn = listToLearn(own);

          return own.length === 0
            ? []
            : [
                {
                  key,
                  known: own.length - toLearn.length,
                  met: own.length,
                  name: names.get(key) ?? { en: key },
                  // Its name comes after, since a skill is everyone's.
                  toLearn: toLearn.map(({ skillId }) => ({ id: skillId, name: "" })),
                },
              ];
        }),
    };
  },
  target: ({ personId }) => ({ person: personId }),
});

/** The adults who take care of a student, and who may pick them up. */
export const seeStudentFamily = defineSchoolRead({
  area: "contacts",
  input: ofPerson,
  isOnPhone: true,
  name: "seeStudentFamily",
  output: z.array(
    z.object({
      /** The adult's own id, which a talk with them has too. */
      adultId: z.string(),
      id: z.string(),
      mayPickUp: z.boolean(),
      name: shownNameSchema,
      relation: z.string(),
    }),
  ),
  run: async ({ db }, { personId }) => {
    const guardians = await db.query.guardians.findMany({
      orderBy: { createdAt: "asc" },
      where: { childId: personId },
      with: { adult: true },
    });

    return guardians.map(({ adult, id, mayPickUp, relation }) => ({
      adultId: adult.id,
      id,
      mayPickUp,
      name: nameClassmates([adult])(adult),
      relation,
    }));
  },
  target: ({ personId }) => ({ person: personId }),
});
