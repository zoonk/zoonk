import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolList } from "../access/define-school-capability";
import { getSchoolDay } from "../access/school-day";
import { nameCourses } from "../classes/name-courses";
import { localizedSchema } from "../places/place-schema";
import { orderSubjects } from "../places/subject-order";
import { yearRulesSchema } from "../places/year-schema";
import { pickCurrentYear } from "../years/current-year";

const subjectSchema = z.object({ id: z.string(), key: z.string(), name: localizedSchema });

const classSchema = z.object({
  id: z.string(),
  name: z.string(),
  subjects: z.array(subjectSchema),
});

/** This year's classes by name with their subjects, for the search box, which asks for them as it opens. */
export const listClassNames = defineSchoolList({
  area: "classes",
  complete: async ({ classes, languages }) => {
    const subjects = await nameCourses(classes.flatMap((one) => one.subjects));
    const named = new Map(subjects.map((subject) => [subject.id, subject]));

    return {
      classes: classes.map((one) => ({
        ...one,
        subjects: one.subjects.map((subject) => named.get(subject.id) ?? subject),
      })),
      languages,
    };
  },
  from: ({ schoolId }) => ({ school: schoolId }),
  input: z.strictObject({ schoolId: uuidSchema() }),
  name: "listClassNames",
  // `openSearch` has it, with what this person may do in each.
  notOnPhone: "step",
  output: z.object({ classes: z.array(classSchema), languages: z.array(z.string()) }),
  run: async ({ now, reach, schools }) => {
    const [school] = schools;

    const years = await reach.schoolClass.findMany({
      distinct: ["yearId"],
      select: { year: true },
      where: { year: { state: "open" } },
    });

    const year =
      school &&
      pickCurrentYear({
        day: getSchoolDay({ now, timeZone: school.timeZone }),
        years: years.map((row) => row.year),
      });

    if (!year) {
      return { classes: [], languages: [] };
    }

    const rules = yearRulesSchema.parse(year.rules);
    const names = new Map(rules.subjects.map(({ key, name }) => [key, name]));

    const classes = await reach.schoolClass.findMany({
      select: { id: true, name: true, subjects: { select: { id: true, subjectKey: true } } },
      where: { yearId: year.id },
    });

    return {
      classes: classes
        .toSorted((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }))
        .map(({ id, name, subjects }) => ({
          id,
          name,
          subjects: orderSubjects(subjects, rules).map((subject) => ({
            id: subject.id,
            key: subject.subjectKey,
            name: names.get(subject.subjectKey) ?? { en: subject.subjectKey },
          })),
        })),
      languages: rules.languages,
    };
  },
});
