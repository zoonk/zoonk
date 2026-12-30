import { withApiErrorBoundary } from "@/lib/api-handler";
import { brandPathParamsSchema } from "@/lib/openapi/schemas/paths";
import { answerReport } from "@/lib/people/report-response";
import { readPathParams } from "@/lib/request-input";

async function reportBrand(
  request: Request,
  context: RouteContext<"/v1/brands/[brandSlug]/reports">,
) {
  const { brandSlug } = await readPathParams(context, brandPathParamsSchema);
  return answerReport({ request, target: { kind: "brand", slug: brandSlug } });
}

export const POST = withApiErrorBoundary("/v1/brands/[brandSlug]/reports", reportBrand);
