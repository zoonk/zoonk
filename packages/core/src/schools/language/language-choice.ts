import "server-only";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolRead } from "../access/define-school-capability";
import { readClassRules } from "../classes/class-rules";
import { getTeachingLanguage } from "../teaching/teaching-days";
import { mayLearnLanguage } from "./class-language";
import { sortReaderLanguages } from "./reader-languages";

/** What picking a class's language still has to ask. */
export const seeLanguageChoice = defineSchoolRead({
  area: "teaching",
  forChangers: true,
  input: z.strictObject({ classId: uuidSchema() }),
  name: "seeLanguageChoice",
  needsLessons: true,
  output: z.object({
    mayLearn: z.boolean(),
    /** What its students may read at home, the commonest first. */
    readers: z.array(z.string()),
    /** The language their school teaches in. */
    teaches: z.string(),
  }),
  run: async ({ db }, { classId }) => {
    const { gradeKeys, rules } = await readClassRules(db, classId);

    const students = await db.query.schoolPeople.findMany({
      columns: { languages: true },
      where: { enrollments: { classId } },
    });

    return {
      mayLearn: mayLearnLanguage({ gradeKeys, stages: rules.stages }),
      readers: sortReaderLanguages(students),
      teaches: getTeachingLanguage(rules.languages),
    };
  },
  target: ({ classId }) => ({ class: classId }),
});
