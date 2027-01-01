import "server-only";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolRead } from "../access/define-school-capability";
import { readLanguageOf } from "../messages/read-message";
import { readPlaceNow } from "../people/place-now";
import { yearRulesSchema } from "../places/year-schema";
import { listToLearn, readSkillLevels } from "../skills/read-skill-levels";
import { getTeachingLanguage } from "../teaching/teaching-days";

const MOST_SKILLS = 12;

/** What a child doesn't know yet, what needs a hand first, to find something to do at home about it. */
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

    const levels = await readSkillLevels({
      db,
      now,
      personIds: [personId],
      school,
      teaches: false,
    });

    return age === undefined
      ? null
      : {
          age,
          language: await readLanguageOf(db, { personId: actor.personId, school }),
          skillIds: listToLearn(levels)
            .slice(0, MOST_SKILLS)
            .map(({ skillId }) => skillId),
          taughtIn: getTeachingLanguage(rules.languages),
        };
  },
  target: ({ personId }) => ({ person: personId }),
});
