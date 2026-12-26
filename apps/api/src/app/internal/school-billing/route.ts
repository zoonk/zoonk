import { errors } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { readBody } from "@/lib/request-input";
import { FOLLOW_UP_SECRET_HEADER } from "@zoonk/core/follow-ups/follow-up-contract";
import { answerBill } from "@zoonk/core/schools/billing/answer-bill";
import { billAskSchema } from "@zoonk/core/schools/billing/bill-ask";
import { matchesSharedSecret } from "@zoonk/utils/shared-secret";
import { NextResponse } from "next/server";

/** The app that asks checked that the person handles the school's money. */
async function answer(request: Request) {
  if (
    !matchesSharedSecret(
      process.env.APP_FOLLOW_UP_SECRET,
      request.headers.get(FOLLOW_UP_SECRET_HEADER),
    )
  ) {
    return errors.unauthorized();
  }

  return NextResponse.json(await answerBill(await readBody(request, billAskSchema)));
}

export const POST = withApiErrorBoundary("/internal/school-billing", answer);
