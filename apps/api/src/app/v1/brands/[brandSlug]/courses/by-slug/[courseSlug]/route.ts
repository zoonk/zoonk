import { accessError } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";

/** Apps in the stores open a company's page when one of its courses isn't found. */
export const GET = withApiErrorBoundary("/v1/brands/[brandSlug]/courses/by-slug/[courseSlug]", () =>
  Promise.resolve(accessError("notFound")),
);
