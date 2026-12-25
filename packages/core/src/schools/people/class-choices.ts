import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolRead } from "../access/define-school-capability";
import { byClassName } from "../classes/class-order";
import { localizedSchema } from "../places/place-schema";
import { readYear } from "../years/saved-year";

const gradeSchema = z.object({ key: z.string(), name: localizedSchema });

const choiceSchema = z.object({
  /** The ones it teaches, for whoever comes from a grade it doesn't. */
  grades: z.array(gradeSchema),
  id: z.string(),
  name: z.string(),
});

export type ClassChoice = z.output<typeof choiceSchema>;

/** The classes someone can be put in: those of the open year, by name. */
export const seeClassChoices = defineSchoolRead({
  area: "people",
  forChangers: true,
  input: z.strictObject({ schoolId: uuidSchema() }),
  name: "seeClassChoices",
  output: z.array(choiceSchema),
  run: async ({ db }) => {
    const years = await db.query.schoolYears.findMany({
      columns: { id: true },
      where: { state: "open" },
      with: { classes: { columns: { gradeKeys: true, id: true, name: true } } },
    });

    const choices = [];

    for (const { classes, id: yearId } of years) {
      // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
      const { rules } = await readYear(db, yearId);
      const grades = rules.stages.flatMap((stage) => stage.grades);

      choices.push(
        ...classes.map(({ gradeKeys, id, name }) => ({
          grades: grades.filter(({ key }) => gradeKeys.includes(key)),
          id,
          name,
        })),
      );
    }

    return choices.toSorted((first, second) => byClassName(first.name, second.name));
  },
  target: ({ schoolId }) => ({ school: schoolId }),
});
