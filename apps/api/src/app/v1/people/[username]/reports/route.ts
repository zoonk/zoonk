import { withApiErrorBoundary } from "@/lib/api-handler";
import { personPathParamsSchema } from "@/lib/openapi/schemas/people";
import { answerReport } from "@/lib/people/report-response";
import { readPathParams } from "@/lib/request-input";

async function reportPerson(
  request: Request,
  context: RouteContext<"/v1/people/[username]/reports">,
) {
  const { username } = await readPathParams(context, personPathParamsSchema);
  return answerReport({ request, target: { kind: "person", username } });
}

export const POST = withApiErrorBoundary("/v1/people/[username]/reports", reportPerson);
