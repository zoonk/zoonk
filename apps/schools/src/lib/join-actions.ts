"use server";

import {
  type InvitationProof,
  joinSchool,
  seeInvitation,
} from "@zoonk/core/schools/invitations/join-school";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { z } from "zod";
import { rememberSchool } from "./open-school";

const MAX_SENT = 100;

const proofSchema = z.union([
  z.strictObject({ code: z.string().max(MAX_SENT) }),
  z.strictObject({ link: z.string().max(MAX_SENT) }),
]);

export async function seeInvitationAction(sent: Unchecked<InvitationProof>) {
  const proof = proofSchema.safeParse(sent);
  return proof.success ? seeInvitation(proof.data) : { status: "notFound" as const };
}

export async function joinSchoolAction(sent: Unchecked<InvitationProof>) {
  const proof = proofSchema.safeParse(sent);
  const joined = proof.success ? await joinSchool(proof.data) : { status: "notFound" as const };

  if (joined.status === "ready") {
    await rememberSchool(joined.schoolId);
  }

  return { status: joined.status };
}
