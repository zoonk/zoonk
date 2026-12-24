import { parseJsonOrNull } from "@zoonk/utils/json";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { contractTermsSchema } from "./contract-terms";

const MAX_ORDER = 200;

/** What was agreed, written away from Admin. It gives nothing: the form opens with it, for a person to sign. */
export const contractProposalSchema = z.strictObject({
  coveredIds: z.array(uuidSchema()).default([]),
  orderNumber: z.string().trim().min(1).max(MAX_ORDER).nullable().default(null),
  terms: contractTermsSchema,
});

export type ContractProposal = z.output<typeof contractProposalSchema>;

export function writeProposal(proposal: ContractProposal): string {
  return Buffer.from(JSON.stringify(proposal)).toString("base64url");
}

/** Null for a link somebody cut or changed into something that isn't one. */
export function readProposal(written: string): ContractProposal | null {
  const parsed = contractProposalSchema.safeParse(
    parseJsonOrNull(Buffer.from(written, "base64url").toString()),
  );

  return parsed.success ? parsed.data : null;
}
