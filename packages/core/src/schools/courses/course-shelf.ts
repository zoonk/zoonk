import "server-only";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { readsWholeCatalog } from "../../courses/school-courses";
import { defineSchoolList } from "../access/define-school-capability";
import { getSchoolDay } from "../access/school-day";
import { subjectGradesSchema } from "../classes/class-shape";
import { localizedSchema } from "../places/place-schema";
import { yearRulesSchema } from "../places/year-schema";
import { pickCurrentYear } from "../years/current-year";

const shelfClassSchema = z.object({
  gradeKeys: z.array(z.string()),
  id: z.string(),
  name: z.string(),
  /** Those this person teaches or looks after, with the courses somebody added. */
  subjects: z.array(z.object({ grades: subjectGradesSchema, key: z.string() })),
});

export type ShelfClass = z.infer<typeof shelfClassSchema>;

/** The grades someone teaches or looks after that are old enough for our own courses, and their classes. */
export const listCourseGrades = defineSchoolList({
  area: "teaching",
  from: ({ schoolId }) => ({ school: schoolId }),
  input: z.strictObject({ schoolId: uuidSchema() }),
  name: "listCourseGrades",
  needsLessons: true,
  output: z.object({
    classes: z.array(shelfClassSchema),
    grades: z.array(z.object({ key: z.string(), name: localizedSchema })),
    languages: z.array(z.string()),
  }),
  run: async ({ now, reach, schools }) => {
    const [school] = schools;
    const nothing = { classes: [], grades: [], languages: [] };

    if (!school) {
      return nothing;
    }

    const reachable = await reach.schoolClasses.findMany({
      columns: { yearId: true },
      where: { year: { state: { ne: "closed" } } },
      with: { year: true },
    });

    const day = getSchoolDay({ now, timeZone: school.timeZone });
    const years = [...new Map(reachable.map((one) => [one.yearId, one.year])).values()];
    const year = pickCurrentYear({ day, years });

    if (!year) {
      return nothing;
    }

    const rules = yearRulesSchema.parse(year.rules);

    const classes = await reach.schoolClasses.findMany({
      columns: { gradeKeys: true, id: true, name: true },
      orderBy: { name: "asc" },
      where: { yearId: year.id },
    });

    const subjects = await reach.classSubjects.findMany({
      columns: { classId: true, grades: true, subjectKey: true },
      where: { schoolClass: { yearId: year.id } },
    });

    const taken = new Set(classes.flatMap(({ gradeKeys }) => gradeKeys));

    return {
      classes: classes.map((row) => ({
        ...row,
        subjects: subjects
          .filter(({ classId }) => classId === row.id)
          .map(({ grades, subjectKey }) => ({
            grades: subjectGradesSchema.parse(grades),
            key: subjectKey,
          })),
      })),
      grades: rules.stages
        .flatMap(({ grades }) => grades)
        .filter(({ age, key }) => taken.has(key) && readsWholeCatalog(age)),
      languages: rules.languages,
    };
  },
});
