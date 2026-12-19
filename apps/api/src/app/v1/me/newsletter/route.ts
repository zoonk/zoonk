import { accessErrorCodes } from "@/lib/access-error-codes";
import { createErrorResponse, errors, httpStatus } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { readBody } from "@/lib/request-input";
import { type NewsletterResult, getNewsletter } from "@zoonk/core/newsletter/get-newsletter";
import { newsletterUpdateSchema } from "@zoonk/core/newsletter/newsletter-contract";
import { setNewsletter } from "@zoonk/core/newsletter/set-newsletter";
import { type NextRequest, NextResponse } from "next/server";

function toResponse(result: NewsletterResult) {
  if (result.status === "unauthorized") {
    return errors.unauthorized();
  }

  if (result.status === "accountRequired") {
    return createErrorResponse({
      code: accessErrorCodes.accountRequired,
      message: "The newsletter needs an account with a verified email",
      status: httpStatus.unprocessableEntity,
    });
  }

  return NextResponse.json(result.newsletter);
}

async function readNewsletter() {
  return toResponse(await getNewsletter());
}

async function updateNewsletter(request: NextRequest) {
  const input = await readBody(request, newsletterUpdateSchema);
  return toResponse(await setNewsletter(input));
}

export const GET = withApiErrorBoundary("/v1/me/newsletter", readNewsletter);
export const PATCH = withApiErrorBoundary("/v1/me/newsletter", updateNewsletter);
