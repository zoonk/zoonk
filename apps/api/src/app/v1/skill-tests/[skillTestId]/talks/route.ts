import { withApiErrorBoundary } from "@/lib/api-handler";
import { skillTestPathSchema } from "@/lib/openapi/paths/skill-tests";
import { readPathParams } from "@/lib/request-input";
import { skillTestResponse } from "@/lib/skill-test-response";
import { submitSkillTestTalk } from "@zoonk/core/skill-tests/submissions";

async function handle(
  _request: Request,
  context: RouteContext<"/v1/skill-tests/[skillTestId]/talks">,
) {
  const { skillTestId } = await readPathParams(context, skillTestPathSchema);
  return skillTestResponse(skillTestId, await submitSkillTestTalk(skillTestId));
}
export const POST = withApiErrorBoundary("/v1/skill-tests/[skillTestId]/talks", handle);
