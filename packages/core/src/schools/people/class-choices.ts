import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolRead } from "../access/define-school-capability";

/** The classes someone can be put in: those of the open year, by name. */
export const seeClassChoices = defineSchoolRead({
  area: "people",
  forChangers: true,
  input: z.strictObject({ schoolId: uuidSchema() }),
  name: "seeClassChoices",
  notOnPhone: "setup",
  output: z.array(z.object({ id: z.string(), name: z.string() })),
  run: async ({ db }) => {
    const classes = await db.schoolClass.findMany({
      select: { id: true, name: true },
      where: { year: { state: "open" } },
    });

    return classes.toSorted((first, second) =>
      first.name.localeCompare(second.name, undefined, { numeric: true }),
    );
  },
  target: ({ schoolId }) => ({ school: schoolId }),
});
