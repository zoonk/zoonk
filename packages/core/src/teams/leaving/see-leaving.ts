import { z } from "zod";
import { defineOwnRead } from "../access/define-teams-capability";
import { getLastKeptDay } from "../proof/forget-proofs";
import { listKept } from "./list-kept";

/** When somebody's last day is, once it's set, and what goes with them. */
export const seeLeaving = defineOwnRead({
  input: z.strictObject({}),
  name: "seeLeaving",
  output: z.object({
    /** What they can show from here, newest first, and the last day its code opens it once their last day is set. */
    certificates: z.array(z.object({ code: z.string(), opensUntil: z.date().nullable() })),
    leavesOn: z.date().nullable(),
  }),
  run: async ({ db }) => {
    const [person, proofs] = await Promise.all([
      db.teamsPerson.findFirst(),
      db.teamsProof.findMany(),
    ]);

    const leavesOn = person?.leavesOn ?? null;

    return {
      certificates: listKept(proofs).map(({ code, keepUntil }) => ({
        code,
        opensUntil: leavesOn && getLastKeptDay({ keepUntil }, { leavesOn }),
      })),
      leavesOn,
    };
  },
});
