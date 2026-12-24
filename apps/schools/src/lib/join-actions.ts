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

const codeSchema = z
  .string()
  .regex(/^\d{6}$/u)
  .nullable();

const proofSchema = z.union([
  z.strictObject({ code: z.string().max(MAX_SENT) }),
  z.strictObject({ link: z.string().max(MAX_SENT) }),
]);

export async function seeInvitationAction(sent: Unchecked<InvitationProof>) {
  const proof = proofSchema.safeParse(sent);
  return proof.success ? seeInvitation(proof.data) : { status: "notFound" as const };
}

/** `code` is what the school sent to the invited person's own phone or address, once it asked for one. */
export async function joinSchoolAction(
  sent: Unchecked<InvitationProof>,
  code: Unchecked<string> | null = null,
) {
  const proof = proofSchema.safeParse(sent);
  const typed = codeSchema.safeParse(code);

  if (!proof.success || !typed.success) {
    return { status: "notFound" as const };
  }

  const joined = await joinSchool(proof.data, typed.data);

  if (joined.status === "ready") {
    await rememberSchool(joined.schoolId);
    return { status: "ready" as const };
  }

  return joined;
}
