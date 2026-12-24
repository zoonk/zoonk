import { z } from "zod";
import { defineOwnRead } from "../access/define-teams-capability";
import { toKeptCertificates } from "./list-kept";

/** When somebody's last day is, once it's set, and what goes with them. */
export const seeLeaving = defineOwnRead({
  input: z.strictObject({}),
  name: "seeLeaving",
  output: z.object({
    certificates: z.array(z.object({ code: z.string(), doneOn: z.iso.date(), title: z.string() })),
    leavesOn: z.date().nullable(),
  }),
  run: async ({ db }) => {
    const [person, proofs] = await Promise.all([
      db.teamsPerson.findFirst(),
      db.teamsProof.findMany(),
    ]);

    return { certificates: toKeptCertificates(proofs), leavesOn: person?.leavesOn ?? null };
  },
});
