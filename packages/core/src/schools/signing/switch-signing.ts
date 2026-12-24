import "server-only";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolChange } from "../access/define-school-capability";

/** A student turns the translator on or off for themselves. No screen says so to anybody else. */
export const switchSigning = defineSchoolChange({
  area: "learning",
  audiences: ["student"],
  input: z.strictObject({ isOn: z.boolean(), personId: uuidSchema() }),
  isOwnWork: true,
  name: "switchSigning",
  output: z.object({ isOn: z.boolean() }),
  run: async ({ db }, { isOn, personId }) => {
    await db.schoolPerson.update({ data: { wantsSigning: isOn }, where: { id: personId } });
    return { after: {}, before: null, output: { isOn } };
  },
  target: ({ personId }) => ({ person: personId }),
});
