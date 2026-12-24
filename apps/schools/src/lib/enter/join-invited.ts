import "server-only";
import { joinSchool } from "@zoonk/core/schools/invitations/join-school";
import { z } from "zod";
import { rememberSchool } from "../open-school";
import { invitationProofSchema } from "./invitation-proof";

const joinSchema = z.strictObject({
  /** What the school sent to the invited person's own phone or address, once it asked for one. */
  code: z
    .string()
    .regex(/^\d{6}$/u)
    .nullable(),
  proof: invitationProofSchema,
});
export type SentInvitation = z.input<typeof joinSchema>;

export async function joinInvited(sent: unknown) {
  const parsed = joinSchema.safeParse(sent);

  if (!parsed.success) {
    return { status: "notFound" as const };
  }

  const joined = await joinSchool(parsed.data.proof, parsed.data.code);

  if (joined.status === "ready") {
    await rememberSchool(joined.schoolId);
    return { status: "ready" as const };
  }

  return joined;
}
