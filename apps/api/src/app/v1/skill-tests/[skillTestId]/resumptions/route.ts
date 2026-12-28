import { withApiErrorBoundary } from "@/lib/api-handler";
import { skillTestPathSchema } from "@/lib/openapi/paths/skill-tests";
import { readPathParams } from "@/lib/request-input";
import { skillTestResponse } from "@/lib/skill-test-response";
import { resumeSkillTest } from "@zoonk/core/skill-tests/sitting";

async function handle(
  _request: Request,
  context: RouteContext<"/v1/skill-tests/[skillTestId]/resumptions">,
) {
  const { skillTestId } = await readPathParams(context, skillTestPathSchema);
  return skillTestResponse(skillTestId, await resumeSkillTest(skillTestId));
}
export const POST = withApiErrorBoundary("/v1/skill-tests/[skillTestId]/resumptions", handle);
