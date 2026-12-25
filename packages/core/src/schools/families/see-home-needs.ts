import "server-only";
import { asc } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolRead } from "../access/define-school-capability";
import { openOn } from "../access/school-day";
import { pickLanguage } from "../messages/read-message";
import { getTeachingLanguage } from "../teaching/teaching-days";
import { readYear } from "../years/saved-year";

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
    const enrollment = await db.query.enrollments.findFirst({
      orderBy: { startsOn: "desc" },
      where: { AND: [openOn({ now, schools: [school] })], kind: "main", personId },
      with: { schoolClass: { columns: { yearId: true } } },
    });

    const reader = await db.query.schoolPeople.findFirst({
      where: { id: actor.personId },
      with: { contacts: { orderBy: { createdAt: "asc" } } },
    });

    if (!enrollment || !reader) {
      return null;
    }

    const { rules } = await readYear(db, enrollment.schoolClass.yearId);
    const grades = rules.stages.flatMap((stage) => stage.grades);
    const age = grades.find(({ key }) => key === enrollment.gradeKey)?.age;

    const shaky = await db.query.masteries.findMany({
      columns: { skillId: true },
      limit: MOST_SKILLS,
      orderBy: (row) => [asc(row.stability), asc(row.skillId)],
      where: { personId, state: "learning" },
    });

    return age === undefined
      ? null
      : {
          age,
          language: pickLanguage({ contacts: reader.contacts, person: reader, school }),
          skillIds: shaky.map(({ skillId }) => skillId),
          taughtIn: getTeachingLanguage(rules.languages),
        };
  },
  target: ({ personId }) => ({ person: personId }),
});
