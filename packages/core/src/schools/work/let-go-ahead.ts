import "server-only";
import { eq, foundRow, tables } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolChange } from "../access/define-school-capability";

/** Whether students may open lessons their class hasn't reached. */
export const letGoAhead = defineSchoolChange({
  alsoChanges: ["learning", "work"],
  area: "teaching",
  input: z.strictObject({ classSubjectId: uuidSchema(), mayGoAhead: z.boolean() }),
  name: "letGoAhead",
  needsLessons: true,
  output: z.object({ mayGoAhead: z.boolean() }),
  run: async ({ db }, { classSubjectId: id, mayGoAhead }) => {
    const before = foundRow(
      await db.query.classSubjects.findFirst({ columns: { mayGoAhead: true }, where: { id } }),
    );

    foundRow(
      await db
        .update(tables.classSubjects)
        .set({ mayGoAhead })
        .where(eq(tables.classSubjects.id, id))
        .returning({ id: tables.classSubjects.id }),
    );

    return { after: { mayGoAhead }, before, output: { mayGoAhead } };
  },
  target: ({ classSubjectId }) => ({ classSubject: classSubjectId }),
});
