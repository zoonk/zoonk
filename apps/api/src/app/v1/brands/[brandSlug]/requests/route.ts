import { accessError, httpStatus, materialUnavailableError } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { brandRequestInputSchema } from "@/lib/openapi/schemas/brand-requests";
import { brandPathParamsSchema } from "@/lib/openapi/schemas/paths";
import { readBody, readPathParams } from "@/lib/request-input";
import { toStoreRequest } from "@/lib/store-brand-requests";
import { askCompany } from "@zoonk/core/brands/lessons/ask-company";
import { MAX_ASK_WORDS } from "@zoonk/core/brands/lessons/ask-limits";
import { getCompanyAsk } from "@zoonk/core/brands/lessons/get-company-ask";
import { getLearnerSession } from "@zoonk/core/users/get-session";
import { type NextRequest, NextResponse } from "next/server";

async function createBrandRequest(
  request: NextRequest,
  context: RouteContext<"/v1/brands/[brandSlug]/requests">,
) {
  const [{ language, sourceIds, words }, { brandSlug }, session] = await Promise.all([
    readBody(request, brandRequestInputSchema),
    readPathParams(context, brandPathParamsSchema),
    getLearnerSession(),
  ]);

  if (!session) {
    return accessError("unauthorized");
  }

  if (!words) {
    return materialUnavailableError(sourceIds ?? []);
  }

  const sent = await askCompany({
    brandSlug,
    input: { language, words: words.slice(0, MAX_ASK_WORDS) },
  });

  if (sent.status === "empty") {
    return materialUnavailableError(sourceIds ?? []);
  }

  if (sent.status !== "sent") {
    return accessError(sent.status);
  }

  const read = await getCompanyAsk({ askId: sent.askId });

  return read.status === "ready"
    ? NextResponse.json(toStoreRequest(read.ask), { status: httpStatus.created })
    : accessError(read.status);
}

export const POST = withApiErrorBoundary("/v1/brands/[brandSlug]/requests", createBrandRequest);
