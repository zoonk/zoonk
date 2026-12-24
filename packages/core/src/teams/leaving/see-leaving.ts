import { z } from "zod";
import { defineOwnRead } from "../access/define-teams-capability";
import { listKeptCodes } from "./list-kept";

/** When somebody's last day is, once it's set, and what goes with them. */
export const seeLeaving = defineOwnRead({
  input: z.strictObject({}),
  name: "seeLeaving",
  output: z.object({
    /** The codes of what they can show from here, newest first. Each opens while its record is kept. */
    certificates: z.array(z.string()),
    leavesOn: z.date().nullable(),
  }),
  run: async ({ db }) => {
    const [person, proofs] = await Promise.all([
      db.teamsPerson.findFirst(),
      db.teamsProof.findMany(),
    ]);

    return { certificates: listKeptCodes(proofs), leavesOn: person?.leavesOn ?? null };
  },
});
