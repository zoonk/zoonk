import { z } from "zod";
import { defineOwnRead } from "../access/define-teams-capability";
import { notThere } from "../access/teams-answer";
import { toKeptCertificates } from "./list-kept";

/** Somebody whose last day is set: when it is, and what goes with them. */
export const seeLeaving = defineOwnRead({
  input: z.strictObject({}),
  name: "seeLeaving",
  output: z.object({
    certificates: z.array(z.object({ code: z.string(), doneOn: z.iso.date(), title: z.string() })),
    leavesOn: z.date(),
  }),
  run: async ({ db }) => {
    const [person, proofs] = await Promise.all([
      db.teamsPerson.findFirst(),
      db.teamsProof.findMany(),
    ]);

    return person?.leavesOn
      ? { certificates: toKeptCertificates(proofs), leavesOn: person.leavesOn }
      : notThere();
  },
});
