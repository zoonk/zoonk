"use server";

import { CLAIM_METHODS } from "@/lib/claim-methods";
import { beginWebsiteProof, finishWebsiteProof } from "@zoonk/core/brands/websites/prove-website";
import { showChange } from "@zoonk/core/cache/show-change";
import { logRefusedInput } from "@zoonk/learner-web/lib/refused-input";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";

const MAX_FIELD = 320;

const proofSchema = z.object({
  documentId: uuidSchema(),
  email: z.string().max(MAX_FIELD).optional(),
  method: z.enum(CLAIM_METHODS),
});

const LEFT_OUT = ["forbidden", "notFound", "unauthorized"] as const;
type LeftOut = (typeof LEFT_OUT)[number];

const finishedSchema = proofSchema.extend({
  id: uuidSchema(),
  token: z.string().min(1).max(MAX_FIELD),
});

/** Signed out, off the team or already settled reads as something that went wrong. */
function isLeftOut<Answer extends { status: string }>(
  answer: Answer,
): answer is Extract<Answer, { status: LeftOut }> {
  return LEFT_OUT.some((status) => status === answer.status);
}

/** The company comes from the page's own address, never from the browser. */
export async function beginWebsiteProofAction(input: unknown) {
  const parsed = proofSchema.safeParse(input);

  if (!parsed.success) {
    await logRefusedInput("beginWebsiteProofAction", parsed.error);
    return { status: "address" as const };
  }

  const result = await beginWebsiteProof(parsed.data);
  return isLeftOut(result) ? { status: "failed" as const } : result;
}

export async function finishWebsiteProofAction(input: unknown) {
  const parsed = finishedSchema.safeParse(input);

  if (!parsed.success) {
    await logRefusedInput("finishWebsiteProofAction", parsed.error);
    return { status: "refused" as const };
  }

  const result = await finishWebsiteProof(parsed.data);

  if (result.status === "proved") {
    showChange();
  }

  return isLeftOut(result) ? { status: "failed" as const } : result;
}
