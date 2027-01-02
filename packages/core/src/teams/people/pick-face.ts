import { tables } from "@zoonk/db";
import { z } from "zod";
import { defineOwnChange } from "../access/define-teams-capability";
import { DRAWN_FACES } from "./person-look-contract";

/** A drawn face in place of their account's photo, at this company. Null goes back to the photo. */
export const pickFace = defineOwnChange({
  input: z.strictObject({ face: z.enum(DRAWN_FACES).nullable() }),
  name: "pickFace",
  output: z.object({ face: z.enum(DRAWN_FACES).nullable() }),
  run: async ({ db }, { face }) => {
    await db.update(tables.teamsPeople).set({ drawnFace: face });
    return { face };
  },
});
