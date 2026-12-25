import "server-only";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineTeamsRead } from "../access/define-teams-capability";
import { notThere } from "../access/teams-answer";
import { getProofFile } from "./_utils/proof-file";
import { readSentFile } from "./sent-certificates";

const inputSchema = z.strictObject({ id: uuidSchema() });
const outputSchema = z.object({ url: z.string() });

/** For whoever leads that person. Only our server ever opens the address. */
export const seeProofFile = defineTeamsRead({
  input: inputSchema,
  name: "seeProofFile",
  needs: "leads",
  output: outputSchema,
  reach: "people",
  run: async ({ db }, { id }) => {
    const proof = await db.query.teamsProofs.findFirst({ where: { id } });
    const url = proof && getProofFile(proof);
    return url ? { url } : notThere();
  },
  tool: false,
});

export const seeSentFile = defineTeamsRead({
  input: inputSchema,
  name: "seeSentFile",
  needs: "runs",
  output: outputSchema,
  reach: "people",
  run: async ({ db }, { id }) => {
    const sent = await db.query.teamsImports.findFirst({
      where: { appliedAt: { isNull: true }, id, kind: "proofs", undoneAt: { isNull: true } },
    });

    const url = sent && readSentFile(sent.rows);
    return url ? { url } : notThere();
  },
  tool: false,
});
