import { z } from "zod";
import { defineOwnRead } from "../access/define-teams-capability";
import { getLastKeptDay } from "../proof/forget-proofs";
import { listKept } from "./list-kept";

export const seeLeaving = defineOwnRead({
  input: z.strictObject({}),
  name: "seeLeaving",
  output: z.object({
    certificates: z.array(z.object({ code: z.string(), opensUntil: z.date().nullable() })),
    leavesOn: z.date().nullable(),
  }),
  run: async ({ db }) => {
    const [person, proofs] = await Promise.all([
      db.query.teamsPeople.findFirst(),
      db.query.teamsProofs.findMany(),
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
