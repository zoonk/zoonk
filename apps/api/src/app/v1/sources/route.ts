import { errors } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { learnerSourcesQuerySchema } from "@/lib/openapi/schemas/research-sources";
import { readQueryParams } from "@/lib/request-input";
import { toSourceResource } from "@/lib/source-resources";
import { listLearnerSources } from "@zoonk/core/library/sources/list-learner-sources";
import { type NextRequest, NextResponse } from "next/server";

async function getLearnerSources(request: NextRequest) {
  const parsed = readQueryParams(request, learnerSourcesQuerySchema);

  const links = await listLearnerSources({ goalId: parsed.goalId });

  if (!links) {
    return errors.unauthorized();
  }

  return NextResponse.json({
    sources: links.map((link) => ({
      addedAt: link.createdAt.toISOString(),
      goalIds: link.goalIds,
      origin: link.origin,
      source: toSourceResource(link.source),
    })),
  });
}

export const GET = withApiErrorBoundary("/v1/sources", getLearnerSources);
