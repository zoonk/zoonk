import { z } from "zod";
import { defineSchoolChange, refuse } from "../access/define-school-capability";
import { readName } from "../places/read-name";
import { askedResultsSchema, readResults } from "./see-results";

const PERCENT = 1000;

const toPercent = (share: number | null) =>
  share === null ? "" : String(Math.round(share * PERCENT) / 10);

/** The picture as a table, class by class, with nobody's name in it. Taking it is in the history. */
export const exportResults = defineSchoolChange({
  area: "exports",
  input: askedResultsSchema.extend({ language: z.string().min(2) }),
  name: "exportResults",
  notOnPhone: "records",
  output: z.object({ rows: z.array(z.array(z.string())) }),
  run: async ({ db, may, now, school }, { language, ...asked }) => {
    const results = may("see", "results") ? await readResults({ asked, db, now, school }) : null;

    if (!results) {
      return refuse("nothing");
    }

    const { classes, grades, languages, measure, subjects, termKey } = results;

    const nameOf = (list: typeof subjects, key: string) => {
      const found = list.find((one) => one.key === key);
      return found ? readName({ language, languages, name: found.name }) : key;
    };

    return {
      after: { measure, rows: classes.length, termKey },
      before: null,
      output: {
        rows: classes.map(({ before, gradeKey, name, share, students, subjectKey }) => [
          nameOf(grades, gradeKey),
          name,
          nameOf(subjects, subjectKey),
          toPercent(share),
          toPercent(before),
          String(students),
        ]),
      },
    };
  },
  target: ({ schoolId }) => ({ school: schoolId }),
});
