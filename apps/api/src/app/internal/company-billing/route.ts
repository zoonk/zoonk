import { errors } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { isFromOurApps } from "@/lib/own-apps";
import { readBody } from "@/lib/request-input";
import { answerBilling } from "@zoonk/core/brands/billing/answer-billing";
import { billingAskSchema } from "@zoonk/core/brands/billing/billing-ask";
import { NextResponse } from "next/server";

/** The app that asks checked the person's role in the company first. */
async function answer(request: Request) {
  if (!isFromOurApps(request)) {
    return errors.unauthorized();
  }

  return NextResponse.json(await answerBilling(await readBody(request, billingAskSchema)));
}

export const POST = withApiErrorBoundary("/internal/company-billing", answer);
