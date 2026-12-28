import { withApiErrorBoundary } from "@/lib/api-handler";
import { personProjectPathParamsSchema } from "@/lib/openapi/schemas/people";
import { answerReport } from "@/lib/people/report-response";
import { readPathParams } from "@/lib/request-input";

async function reportProject(
  request: Request,
  context: RouteContext<"/v1/people/[username]/projects/[projectId]/reports">,
) {
  const path = await readPathParams(context, personProjectPathParamsSchema);
  return answerReport({ request, target: { ...path, kind: "project" } });
}

export const POST = withApiErrorBoundary(
  "/v1/people/[username]/projects/[projectId]/reports",
  reportProject,
);
