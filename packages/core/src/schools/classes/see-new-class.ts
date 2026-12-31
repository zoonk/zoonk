import "server-only";
import { getIsoDay } from "@zoonk/utils/calendar-day";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolRead } from "../access/define-school-capability";
import { getSchoolDay } from "../access/school-day";
import { localizedSchema } from "../places/place-schema";
import { yearRulesSchema } from "../places/year-schema";
import { pickCurrentYear } from "../years/current-year";
import { findYearFor } from "../years/first-year";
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
    const years = await db.query.schoolYears.findMany({ where: { state: { ne: "closed" } } });
    const day = getSchoolDay({ now, timeZone: school.timeZone });
    const current = pickCurrentYear({ day, years });

    const rules = current
      ? yearRulesSchema.parse(current.rules)
      : findYearFor({ day: getIsoDay({ now, timeZone: school.timeZone }), ...school });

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
