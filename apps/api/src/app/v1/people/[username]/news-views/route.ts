import { accessError } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { personPathParamsSchema } from "@/lib/openapi/schemas/people";
import { readPathParams } from "@/lib/request-input";
import { markPersonNewsSeen } from "@zoonk/core/people/following/follow-person";

async function createView(
  _request: Request,
  context: RouteContext<"/v1/people/[username]/news-views">,
) {
  const { username } = await readPathParams(context, personPathParamsSchema);
  const { status } = await markPersonNewsSeen(username);

  return status === "ready" ? new Response(null, { status: 204 }) : accessError(status);
}

export const POST = withApiErrorBoundary("/v1/people/[username]/news-views", createView);
