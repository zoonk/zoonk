import { errors } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { readBody } from "@/lib/request-input";
import { answerBilling } from "@zoonk/core/brands/billing/answer-billing";
import { billingAskSchema } from "@zoonk/core/brands/billing/billing-ask";
import { FOLLOW_UP_SECRET_HEADER } from "@zoonk/core/follow-ups/follow-up-contract";
import { matchesSharedSecret } from "@zoonk/utils/shared-secret";
import { NextResponse } from "next/server";

/** The app that asks checked the person's role in the company first. */
async function answer(request: Request) {
  if (
    !matchesSharedSecret(
      process.env.APP_FOLLOW_UP_SECRET,
      request.headers.get(FOLLOW_UP_SECRET_HEADER),
    )
  ) {
    return errors.unauthorized();
  }

  return NextResponse.json(await answerBilling(await readBody(request, billingAskSchema)));
}

export const POST = withApiErrorBoundary("/internal/company-billing", answer);
