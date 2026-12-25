import { toIsoDay } from "@zoonk/utils/calendar-day";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolList } from "../access/define-school-capability";
import { getSchoolDay } from "../access/school-day";
import { isAiToolOn } from "../ai/ai-tools";
import { byClassName } from "../classes/class-order";
import { nameCourses } from "../classes/name-courses";
import { localizedSchema } from "../places/place-schema";
import { orderSubjects } from "../places/subject-order";
import { yearRulesSchema } from "../places/year-schema";
import { pickCurrentYear } from "../years/current-year";

const subjectSchema = z.object({ id: z.string(), key: z.string(), name: localizedSchema });

const classSchema = z.object({
  gradeKeys: z.array(z.string()),
  id: z.string(),
  name: z.string(),
  subjects: z.array(subjectSchema),
});

const namedSchema = z.object({ key: z.string(), name: localizedSchema });

const termSchema = namedSchema.extend({ ends: z.iso.date(), starts: z.iso.date() });

/** This year's classes by name with their subjects, for the search box and for a question about them. */
export const listClassNames = defineSchoolList({
  area: "classes",
  complete: async ({ classes, ...rest }) => {
    const subjects = await nameCourses(classes.flatMap((one) => one.subjects));
    const named = new Map(subjects.map((subject) => [subject.id, subject]));

    return {
      classes: classes.map((one) => ({
        ...one,
        subjects: one.subjects.map((subject) => named.get(subject.id) ?? subject),
      })),
      ...rest,
    };
  },
  from: ({ schoolId }) => ({ school: schoolId }),
  input: z.strictObject({ schoolId: uuidSchema() }),
  name: "listClassNames",
  // `openSearch` has it, with what this person may do in each.
  output: z.object({
    /** Whether the school lets a model read somebody's question. */
    asks: z.boolean(),
    classes: z.array(classSchema),
    grades: z.array(namedSchema),
    languages: z.array(z.string()),
    /** The ones that began, first to last. */
    terms: z.array(termSchema),
    today: z.iso.date(),
  }),
  run: async ({ now, reach, schools }) => {
    const [school] = schools;
    const day = getSchoolDay({ now, timeZone: school?.timeZone ?? "UTC" });
    const today = toIsoDay(day);

    const open = await reach.schoolClasses.findMany({
      columns: { gradeKeys: true, id: true, name: true, yearId: true },
      where: { year: { state: "open" } },
      with: { subjects: { columns: { id: true, subjectKey: true } } },
    });

    // One class of each year brings it, since every class of a year would carry the same rules.
    const years = await reach.schoolClasses.findMany({
      columns: {},
      where: { id: { in: [...new Map(open.map(({ id, yearId }) => [yearId, id])).values()] } },
      with: { year: true },
    });

    const year = pickCurrentYear({ day, years: years.map((row) => row.year) });

    if (!year) {
      return { asks: false, classes: [], grades: [], languages: [], terms: [], today };
    }

    const rules = yearRulesSchema.parse(year.rules);
    const names = new Map(rules.subjects.map(({ key, name }) => [key, name]));

    const classes = open.filter(({ yearId }) => yearId === year.id);

    return {
      asks: school !== undefined && isAiToolOn(school.settings, "questions"),
      classes: classes
        .toSorted((a, b) => byClassName(a.name, b.name))
        .map(({ gradeKeys, id, name, subjects }) => ({
          gradeKeys,
          id,
          name,
          subjects: orderSubjects(subjects, rules).map((subject) => ({
            id: subject.id,
            key: subject.subjectKey,
            name: names.get(subject.subjectKey) ?? { en: subject.subjectKey },
          })),
        })),
      grades: rules.stages
        .flatMap(({ grades }) => grades)
        .filter(({ key }) => classes.some(({ gradeKeys }) => gradeKeys.includes(key)))
        .map(({ key, name }) => ({ key, name })),
      languages: rules.languages,
      terms: rules.terms
        .filter(({ starts }) => starts <= today)
        .map(({ ends, key, name, starts }) => ({ ends, key, name, starts })),
      today,
    };
  },
});
