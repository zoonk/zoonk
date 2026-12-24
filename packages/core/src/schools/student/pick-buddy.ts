import "server-only";
import { BuddyKind } from "@zoonk/db/enums";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { BUDDY_NAME_MAX_LENGTH } from "../../profile/buddy-name-limit";
import { defineSchoolChange } from "../access/define-school-capability";

const buddySchema = z.object({
  kind: z.enum(BuddyKind),
  /** Null for the buddy's own name. */
  name: z.string().trim().min(1).max(BUDDY_NAME_MAX_LENGTH).nullable(),
});

/** A student picks their buddy, or another one. No screen shows it to anybody else. */
export const pickBuddy = defineSchoolChange({
  area: "learning",
  audiences: ["student"],
  input: z.strictObject({ ...buddySchema.shape, personId: uuidSchema() }),
  isOwnWork: true,
  name: "pickBuddy",
  output: buddySchema,
  run: async ({ db }, { kind, name, personId }) => {
    await db.schoolPerson.update({
      data: { buddyKind: kind, buddyName: name },
      where: { id: personId },
    });

    return { after: {}, before: null, output: { kind, name } };
  },
  target: ({ personId }) => ({ person: personId }),
});
