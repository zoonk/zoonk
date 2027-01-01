import { errors } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { isFromOurApps } from "@/lib/own-apps";
import { readBody } from "@/lib/request-input";
import { lookQuestionSchema } from "@zoonk/core/brands/look/look-reading";
import { readCompanyLook } from "@zoonk/core/brands/look/read-company-look";
import { NextResponse } from "next/server";

/** The app that asks checked the person's role in the company, and counted it, first. */
async function answer(request: Request) {
  if (!isFromOurApps(request)) {
    return errors.unauthorized();
  }

  const { organizationId } = await readBody(request, lookQuestionSchema);
  return NextResponse.json(await readCompanyLook(organizationId));
}

export const POST = withApiErrorBoundary("/internal/company-look", answer);
