import { withApiErrorBoundary } from "@/lib/api-handler";
import { skillTestPathSchema } from "@/lib/openapi/paths/skill-tests";
import { readPathParams } from "@/lib/request-input";
import { skillTestResponse } from "@/lib/skill-test-response";

async function handle(_request: Request, context: RouteContext<"/v1/skill-tests/[skillTestId]">) {
  const { skillTestId } = await readPathParams(context, skillTestPathSchema);
  return skillTestResponse(skillTestId);
}
export const GET = withApiErrorBoundary("/v1/skill-tests/[skillTestId]", handle);
