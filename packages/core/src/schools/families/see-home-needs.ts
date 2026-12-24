import "server-only";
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
  notOnPhone: "step",
  output: z
    .object({
      age: z.number(),
      language: z.string(),
      skillIds: z.array(z.string()),
      taughtIn: z.string(),
    })
    .nullable(),
  run: async ({ actor, db, now, school }, { personId }) => {
    const enrollment = await db.enrollment.findFirst({
      include: { schoolClass: { select: { yearId: true } } },
      orderBy: { startsOn: "desc" },
      where: { AND: openOn({ now, schools: [school] }), kind: "main", personId },
    });

    const reader = await db.schoolPerson.findUnique({
      include: { contacts: { orderBy: { createdAt: "asc" } } },
      where: { id: actor.personId },
    });

    if (!enrollment || !reader) {
      return null;
    }

    const { rules } = await readYear(db, enrollment.schoolClass.yearId);
    const grades = rules.stages.flatMap((stage) => stage.grades);
    const age = grades.find(({ key }) => key === enrollment.gradeKey)?.age;

    const shaky = await db.mastery.findMany({
      orderBy: [{ stability: "asc" }, { skillId: "asc" }],
      select: { skillId: true },
      take: MOST_SKILLS,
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
