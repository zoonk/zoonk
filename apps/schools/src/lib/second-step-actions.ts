"use server";

import { passkeyAssertionSchema } from "@zoonk/auth/passkeys/passkey-approval-contract";
import { askSecondStep, passSecondStep } from "@zoonk/core/schools/access/pass-second-step";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { z } from "zod";

export async function askSecondStepAction(byEmail: Unchecked<boolean>) {
  return askSecondStep({ byEmail: byEmail === true });
}

const proofSchema = z.union([
  z.strictObject({ approval: passkeyAssertionSchema }),
  z.strictObject({ code: z.string().regex(/^\d{6}$/u) }),
]);

export async function passSecondStepAction(proof: Unchecked<z.input<typeof proofSchema>>) {
  const parsed = proofSchema.safeParse(proof);
  return parsed.success ? passSecondStep(parsed.data) : { status: "wrong" as const };
}
