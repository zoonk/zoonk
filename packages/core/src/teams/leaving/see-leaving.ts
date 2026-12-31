import { z } from "zod";
import { defineOwnRead } from "../access/define-teams-capability";
import { hasPasskey } from "./_utils/has-passkey";
import { listKept } from "./list-kept";

/** Their certificates open here for as long as the company keeps them, which nobody can say for how long. */
export const seeLeaving = defineOwnRead({
  input: z.strictObject({}),
  name: "seeLeaving",
  output: z.object({
    codes: z.array(z.string()),
    hasPasskey: z.boolean(),
    leavesOn: z.date().nullable(),
  }),
  run: async ({ actor, db }) => {
    const [person, proofs, isKept] = await Promise.all([
      db.query.teamsPeople.findFirst(),
      db.query.teamsProofs.findMany(),
      hasPasskey(actor.userId),
    ]);

    return {
      codes: listKept(proofs).map(({ code }) => code),
      hasPasskey: isKept,
      leavesOn: person?.leavesOn ?? null,
    };
  },
});
