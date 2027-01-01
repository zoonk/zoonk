import "server-only";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolRead } from "../access/define-school-capability";
import { localizedSchema } from "../places/place-schema";
import { readCurrentRules } from "../years/current-rules";
import { takesTypedNames } from "./make-class";
import { listSubjectKeys } from "./subject-keys";

const named = z.object({ key: z.string(), name: localizedSchema });
const gradeSchema = named.extend({ short: z.string(), subjects: z.array(z.string()) });

/** What a new class can have: the grades of the year it would join, and each one's subjects. */
export const seeNewClass = defineSchoolRead({
  area: "classes",
  input: z.strictObject({ schoolId: uuidSchema() }),
  name: "seeNewClass",
  output: z.object({
    grades: z.array(gradeSchema),
    /** A teacher alone says which subjects are theirs. A school's class starts with every one. */
    isAlone: z.boolean(),
    languages: z.array(z.string()),
    subjects: z.array(named),
    takesNames: z.boolean(),
  }),
  run: async ({ db, now, school }) => {
    const rules = await readCurrentRules({ db, now, school });

    return {
      grades: (rules?.stages ?? [])
        .flatMap(({ grades }) => grades)
        .map(({ key, name, short }) => ({
          key,
          name,
          short,
          subjects: rules ? listSubjectKeys({ gradeKeys: [key], rules }) : [],
        })),
      isAlone: school.kind === "solo",
      languages: rules?.languages ?? [],
      subjects: rules?.subjects ?? [],
      takesNames: takesTypedNames(school),
    };
  },
  target: ({ schoolId }) => ({ school: schoolId }),
});
