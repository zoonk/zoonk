import "server-only";
import { eq, foundRow, tables } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolChange } from "../access/define-school-capability";
import { isInMath } from "./read-signing";

/** A student turns the translator on or off for themselves. No screen says so to anybody else. */
export const switchSigning = defineSchoolChange({
  area: "learning",
  audiences: ["student"],
  input: z.strictObject({
    /** Of the page it's turned on from. */
    classSubjectId: uuidSchema(),
    isOn: z.boolean(),
    personId: uuidSchema(),
  }),
  isOnPhone: true,
  isOwnWork: true,
  name: "switchSigning",
  needsLessons: true,
  output: z.object({ isMath: z.boolean(), isOn: z.boolean() }),
  run: async ({ db }, { classSubjectId, isOn, personId }) => {
    foundRow(
      await db
        .update(tables.schoolPeople)
        .set({ wantsSigning: isOn })
        .where(eq(tables.schoolPeople.id, personId))
        .returning({ id: tables.schoolPeople.id }),
    );

    const isMath = isOn && (await isInMath({ classSubjectId, db }));
    return { after: {}, before: null, output: { isMath, isOn } };
  },
  target: ({ personId }) => ({ person: personId }),
});
