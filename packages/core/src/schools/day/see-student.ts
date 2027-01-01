import { sql } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { getSkillNameRows, toIdKey } from "../../library/_utils/shared-rows";
import { defineSchoolRead } from "../access/define-school-capability";
import { nameCourses } from "../classes/name-courses";
import { readPlaceNow } from "../people/place-now";
import { localizedSchema } from "../places/place-schema";
import { yearRulesSchema } from "../places/year-schema";
import { listKeptSkills } from "../tests/kept-skills";
import { shownNameSchema } from "./see-class";
import { nameClassmates } from "./shown-name";

const ofPerson = z.strictObject({ personId: uuidSchema() });

const skillSchema = z.object({ id: z.string(), name: z.string() });

/** As many as somebody works on with one student in a week. */
const MOST_TO_LEARN = 5;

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
        /** The skills they met last and don't know yet, a few at most. */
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

    const kept = await listKeptSkills({ db, now, personIds: [personId], school, teaches });

    const rows = (
      await db.execute<{ key: string; known: number; met: number; toLearn: string[] | null }>(sql`
      SELECT subject.subject_key AS key, count(*)::int AS met,
        count(*) FILTER (WHERE known.state IN ('solid', 'mastered'))::int AS known,
        (array_agg(met.skill_id ORDER BY met.last_at DESC, met.skill_id)
          FILTER (WHERE known.state NOT IN ('solid', 'mastered')))[1:${sql.raw(String(MOST_TO_LEARN))}] AS "toLearn"
      FROM (
        SELECT given.class_subject_id, answer.skill_id, max(answer.answered_at) AS last_at
        FROM work_answers answer
        JOIN assignments given ON given.id = answer.assignment_id
        WHERE answer.person_id = ${personId}::uuid AND given.class_id = ${enrollment.classId}::uuid
          AND answer.skill_id IS NOT NULL AND answer.verdict IN ('right', 'wrong')
          AND answer.skill_id <> ALL (${sql.param(kept.map(({ skillId }) => skillId))}::uuid[])
        GROUP BY given.class_subject_id, answer.skill_id
      ) met
      JOIN class_subjects subject ON subject.id = met.class_subject_id
      JOIN masteries known ON known.person_id = ${personId}::uuid AND known.skill_id = met.skill_id
      GROUP BY subject.subject_key`)
    ).rows;

    const order = new Map(subjects.map(({ key }, index) => [key, index]));
    const names = new Map(subjects.map(({ key, name }) => [key, name]));

    return {
      languages,
      subjects: rows
        .toSorted((a, b) => (order.get(a.key) ?? 0) - (order.get(b.key) ?? 0))
        .map(({ toLearn, ...row }) => ({
          ...row,
          name: names.get(row.key) ?? { en: row.key },
          // Its name comes after, since a skill is everyone's.
          toLearn: (toLearn ?? []).map((id) => ({ id, name: "" })),
        })),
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
