import "server-only";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineTeamsRead } from "../access/define-teams-capability";
import { notThere } from "../access/teams-answer";
import { getProofFile } from "./_utils/proof-file";
import { readSentFile } from "./sent-certificates";

const inputSchema = z.strictObject({ id: uuidSchema() });
const outputSchema = z.object({ url: z.string() });

/** Where a record's photo is, for whoever leads that person. Only our server ever opens it. */
export const seeProofFile = defineTeamsRead({
  input: inputSchema,
  name: "seeProofFile",
  needs: "leads",
  output: outputSchema,
  reach: "people",
  run: async ({ db }, { id }) => {
    const proof = await db.teamsProof.findFirst({ where: { id } });
    const url = proof && getProofFile(proof);
    return url ? { url } : notThere();
  },
  tool: false,
});

/** Where the photo of a certificate somebody sent is, while it waits for a yes. */
export const seeSentFile = defineTeamsRead({
  input: inputSchema,
  name: "seeSentFile",
  needs: "runs",
  output: outputSchema,
  reach: "people",
  run: async ({ db }, { id }) => {
    const sent = await db.teamsImport.findFirst({
      where: { appliedAt: null, id, kind: "proofs", undoneAt: null },
    });

    const url = sent && readSentFile(sent.rows);
    return url ? { url } : notThere();
  },
  tool: false,
});
