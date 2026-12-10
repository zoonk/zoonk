import { errors } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { contentFixPathParamsSchema } from "@/lib/openapi/schemas/content-fixes";
import { readPathParams } from "@/lib/request-input";
import { retryContentFixMedia } from "@zoonk/core/staff/content-fixes/retry-content-fix-media";
import { NextResponse } from "next/server";

async function createMediaRetry(
  _request: Request,
  context: RouteContext<"/v1/content-fixes/[fixId]/media-retries">,
) {
  const path = await readPathParams(context, contentFixPathParamsSchema);
  const result = await retryContentFixMedia(path.fixId);

  if (result.status === "unauthorized") {
    return errors.unauthorized();
  }

  if (result.status === "forbidden") {
    return errors.forbidden();
  }

  if (result.status === "notFound") {
    return errors.notFound("Content fix not found");
  }

  return NextResponse.json(result);
}

export const POST = withApiErrorBoundary(
  "/v1/content-fixes/[fixId]/media-retries",
  createMediaRetry,
);
