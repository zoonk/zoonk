import "server-only";
import { asc } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolRead } from "../access/define-school-capability";
import { readLanguageOf } from "../messages/read-message";
import { readPlaceNow } from "../people/place-now";
import { yearRulesSchema } from "../places/year-schema";
import { getTeachingLanguage } from "../teaching/teaching-days";
import { listRunningTries } from "../tests/list-running-tries";

const MOST_SKILLS = 12;

/** What a child tried and doesn't hold yet, the shakiest first, to find something to do at home about it. */
export const seeHomeNeeds = defineSchoolRead({
  area: "marks",
  audiences: ["family"],
  input: z.strictObject({ personId: uuidSchema() }),
  name: "seeHomeNeeds",
  output: z
    .object({
      age: z.number(),
      language: z.string(),
      skillIds: z.array(z.string()),
      taughtIn: z.string(),
    })
    .nullable(),
  run: async ({ actor, db, now, school }, { personId }) => {
    const enrollment = await readPlaceNow(db, { now, personId, school });

    if (!enrollment) {
      return null;
    }

    const rules = yearRulesSchema.parse(enrollment.schoolClass.year.rules);
    const grades = rules.stages.flatMap((stage) => stage.grades);
    const age = grades.find(({ key }) => key === enrollment.gradeKey)?.age;

    // What a test still open asks would say how they did in it.
    const running = await listRunningTries({
      db,
      now,
      school,
      teaches: false,
      where: { works: { personId } },
    });

    const asked = await db.query.workAnswers.findMany({
      columns: { skillId: true },
      where: { personId, skillId: { isNotNull: true }, workId: { in: running } },
    });

    const shaky = await db.query.masteries.findMany({
      columns: { skillId: true },
      limit: MOST_SKILLS,
      orderBy: (row) => [asc(row.stability), asc(row.skillId)],
      where: {
        NOT: { skillId: { in: asked.flatMap(({ skillId }) => skillId ?? []) } },
        personId,
        state: "learning",
      },
    });

    return age === undefined
      ? null
      : {
          age,
          language: await readLanguageOf(db, { personId: actor.personId, school }),
          skillIds: shaky.map(({ skillId }) => skillId),
          taughtIn: getTeachingLanguage(rules.languages),
        };
  },
  target: ({ personId }) => ({ person: personId }),
});
