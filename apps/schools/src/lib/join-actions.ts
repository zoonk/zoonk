"use server";

import { type InvitationProof, seeInvitation } from "@zoonk/core/schools/invitations/join-school";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { invitationProofSchema } from "./enter/invitation-proof";

export async function seeInvitationAction(sent: Unchecked<InvitationProof>) {
  const proof = invitationProofSchema.safeParse(sent);
  return proof.success ? seeInvitation(proof.data) : { status: "notFound" as const };
}
