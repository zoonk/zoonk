"use server";

import {
  type PasskeyAssertion,
  passkeyAssertionSchema,
} from "@zoonk/auth/passkeys/passkey-approval-contract";
import { makeProposedMedia } from "@zoonk/core/brands/changes/make-proposed-media";
import { showChange } from "@zoonk/core/cache/show-change";
import { hideNamesFromAi, letAiPropose, showNamesToAi } from "@zoonk/core/teams/ai/own-ai";
import { approveProposal, resumeProposal } from "@zoonk/core/teams/proposals/approve-proposal";
import { declineProposal, openProposalPart } from "@zoonk/core/teams/proposals/see-proposals";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { isUuid } from "@zoonk/utils/uuid";
import { z } from "zod";
import { type Input, NOT_FOUND, changeFor } from "./change-for";

export async function openPartAction(
  company: Unchecked<string>,
  input: Unchecked<Input<typeof openProposalPart>>,
) {
  return changeFor(openProposalPart, company, input);
}

export async function declineAction(
  company: Unchecked<string>,
  input: Unchecked<Input<typeof declineProposal>>,
) {
  return changeFor(declineProposal, company, input);
}

const approveSchema = z.object({
  approval: passkeyAssertionSchema.optional(),
  company: z.string(),
  proposalId: z.string(),
  reviewed: z.string(),
});

/** Without `approval` it answers what the person's passkey signs. */
export async function approveAction(sent: Unchecked<z.input<typeof approveSchema>>) {
  const { data } = approveSchema.safeParse(sent);

  if (!data) {
    return NOT_FOUND;
  }

  const answer = await approveProposal(data);

  if (answer.status === "applied" || answer.status === "stopped") {
    showChange();
  }

  return answer;
}

export async function resumeAction(company: Unchecked<string>, proposalId: Unchecked<string>) {
  if (typeof company !== "string" || typeof proposalId !== "string") {
    return NOT_FOUND;
  }

  const answer = await resumeProposal({ company, proposalId });
  showChange();
  return answer;
}

/** Its new pictures and recordings are made on this press, on the company's bill. */
export async function makeMediaAction(
  organizationId: Unchecked<string>,
  batchId: Unchecked<string>,
) {
  if (!isUuid(organizationId) || !isUuid(batchId)) {
    return NOT_FOUND;
  }

  const answer = await makeProposedMedia({ batchId, organizationId });
  showChange();
  return { status: answer.status };
}

export async function letAiProposeAction(
  company: Unchecked<string>,
  input: Unchecked<Input<typeof letAiPropose>>,
) {
  return changeFor(letAiPropose, company, input);
}

export async function hideNamesAction(company: Unchecked<string>) {
  return changeFor(hideNamesFromAi, company, {});
}

export async function showNamesAction(
  company: Unchecked<string>,
  approval?: Unchecked<PasskeyAssertion>,
) {
  const { data, success } = passkeyAssertionSchema.optional().safeParse(approval);

  if (typeof company !== "string" || !success) {
    return NOT_FOUND;
  }

  const answer = await showNamesToAi({ approval: data, company });

  if (answer.status === "shown") {
    showChange();
  }

  return answer;
}
