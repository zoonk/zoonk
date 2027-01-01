import { accessError, httpStatus, slowDownError } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { brandPathParamsSchema } from "@/lib/openapi/schemas/paths";
import { readBody, readPathParams } from "@/lib/request-input";
import { askCompany } from "@zoonk/core/brands/lessons/ask-company";
import { companyAskInputSchema } from "@zoonk/core/brands/lessons/contract";

const SECONDS_PER_HOUR = 3600;

async function createAsk(request: Request, context: RouteContext<"/v1/brands/[brandSlug]/asks">) {
  const [input, { brandSlug }] = await Promise.all([
    readBody(request, companyAskInputSchema),
    readPathParams(context, brandPathParamsSchema),
  ]);

  const { status } = await askCompany({ brandSlug, input });

  if (status === "full") {
    return slowDownError({
      details: undefined,
      message: "The company has a day's worth of new questions",
      retryAfterSeconds: SECONDS_PER_HOUR,
    });
  }

  return status === "notFound"
    ? accessError(status)
    : new Response(null, { status: httpStatus.noContent });
}

export const POST = withApiErrorBoundary("/v1/brands/[brandSlug]/asks", createAsk);
