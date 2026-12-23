"use server";

import { type EmailCodeAnswer, type EmailCodeSent } from "@zoonk/core/auth/hooks/use-email-code";
import { enterClaimCode, resendClaimCode } from "@zoonk/core/brands/pages/claim-sign-in";
import { safeAsync } from "@zoonk/utils/error";
import { reportFailure } from "@zoonk/utils/logger";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";

const LONGEST_CODE = 20;
const entrySchema = z.object({ code: z.string().max(LONGEST_CODE), id: uuidSchema() });

/** A code is tried once, so a wrong one is as gone as an old one. */
const ANSWERS = {
  expired: "expired",
  refused: "tooManyAttempts",
  signedIn: "signedIn",
} as const satisfies Record<string, EmailCodeAnswer>;

export async function enterClaimCodeAction(
  input: Unchecked<{ code: string; id: string }>,
): Promise<EmailCodeAnswer> {
  const parsed = entrySchema.safeParse(input);

  if (!parsed.success) {
    return "error";
  }

  const { data: answer, error } = await safeAsync(() => enterClaimCode(parsed.data));

  if (error) {
    reportFailure("Signing in with a claim's code failed", { error });
    return "error";
  }

  return ANSWERS[answer];
}

const SENT = { gone: "failed", limited: "rateLimited", sent: "sent" } as const satisfies Record<
  string,
  EmailCodeSent
>;

export async function resendClaimCodeAction(id: Unchecked<string>): Promise<EmailCodeSent> {
  const parsed = uuidSchema().safeParse(id);

  if (!parsed.success) {
    return "failed";
  }

  const { data: sent, error } = await safeAsync(() => resendClaimCode(parsed.data));

  if (error) {
    reportFailure("Sending a claim's code again failed", { error });
    return "failed";
  }

  return SENT[sent];
}
