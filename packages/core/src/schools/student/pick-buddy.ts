import "server-only";
import { eq, foundRow, tables } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolChange } from "../access/define-school-capability";
import { studentBuddySchema } from "./buddy-schema";

/** A student picks their buddy, or another one. No screen shows it to anybody else. */
export const pickBuddy = defineSchoolChange({
  area: "learning",
  audiences: ["student"],
  input: z.strictObject({ buddy: studentBuddySchema, personId: uuidSchema() }),
  isOnPhone: true,
  isOwnWork: true,
  name: "pickBuddy",
  needsLessons: true,
  output: z.object({ buddy: studentBuddySchema }),
  run: async ({ db }, { buddy, personId }) => {
    foundRow(
      await db
        .update(tables.schoolPeople)
        .set({ buddyKind: buddy.kind, buddyName: buddy.name })
        .where(eq(tables.schoolPeople.id, personId))
        .returning({ id: tables.schoolPeople.id }),
    );

    return { after: {}, before: null, output: { buddy } };
  },
  target: ({ personId }) => ({ person: personId }),
});
