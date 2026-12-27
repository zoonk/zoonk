import "server-only";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolList } from "../access/define-school-capability";
import { getSchoolDay } from "../access/school-day";
import { subjectGradesSchema } from "../classes/class-shape";
import { findCurriculum } from "../places/curricula-for";
import { localizedSchema } from "../places/place-schema";
import { rulesFor } from "../places/rule-for";
import { yearRulesSchema } from "../places/year-schema";
import { hasLessons } from "../plans/school-plan";
import { pickCurrentYear } from "../years/current-year";

const named = z.object({ key: z.string(), name: localizedSchema });

const gradeSchema = named.extend({
  age: z.number(),
  subjects: z.array(named.extend({ curriculum: z.string().nullable() })),
});

const shelfClassSchema = z.object({
  gradeKeys: z.array(z.string()),
  id: z.string(),
  name: z.string(),
  subjects: z.array(z.object({ grades: subjectGradesSchema, id: z.string(), key: z.string() })),
});

export type ShelfClass = z.infer<typeof shelfClassSchema>;

/** The grades someone teaches or looks after, what each follows, and the courses its classes have. */
export const listCourseGrades = defineSchoolList({
  area: "teaching",
  from: ({ schoolId }) => ({ school: schoolId }),
  input: z.strictObject({ schoolId: uuidSchema() }),
  name: "listCourseGrades",
  needsLessons: true,
  output: z.object({
    classes: z.array(shelfClassSchema),
    grades: z.array(gradeSchema),
    languages: z.array(z.string()),
    /** Whether this plan has lessons written for a course that has none. */
    writesLessons: z.boolean(),
  }),
  run: async ({ now, reach, schools }) => {
    const [school] = schools;
    const nothing = { classes: [], grades: [], languages: [], writesLessons: false };

    if (!school) {
      return nothing;
    }

    const day = getSchoolDay({ now, timeZone: school.timeZone });

    const reachable = await reach.schoolClasses.findMany({
      columns: { yearId: true },
      where: { year: { state: { ne: "closed" } } },
      with: { year: true },
    });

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
      with: { subjects: { columns: { grades: true, id: true, subjectKey: true } } },
    });

    const taken = new Set(classes.flatMap(({ gradeKeys }) => gradeKeys));

    return {
      classes: classes.map(({ subjects, ...row }) => ({
        ...row,
        subjects: subjects.map(({ grades, id, subjectKey }) => ({
          grades: subjectGradesSchema.parse(grades),
          id,
          key: subjectKey,
        })),
      })),
      grades: rules.stages
        .flatMap(({ grades }) => grades)
        .filter(({ key }) => taken.has(key))
        .map((grade) => ({
          ...grade,
          subjects: rulesFor({ grade: grade.key, rules: rules.subjects, stages: rules.stages }).map(
            (subject) => ({
              ...subject,
              curriculum: findCurriculum({
                day: toIsoDay(day),
                grade: grade.key,
                place: rules,
                subject: subject.key,
              }),
            }),
          ),
        })),
      languages: rules.languages,
      writesLessons: hasLessons(school.plan),
    };
  },
});
