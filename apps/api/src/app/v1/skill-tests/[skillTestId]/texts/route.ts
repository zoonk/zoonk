import { withApiErrorBoundary } from "@/lib/api-handler";
import { skillTestPathSchema } from "@/lib/openapi/paths/skill-tests";
import { readBody, readPathParams } from "@/lib/request-input";
import { skillTestResponse } from "@/lib/skill-test-response";
import { skillTestTextSchema } from "@zoonk/core/skill-tests/skill-test-contract";
import { submitSkillTestText } from "@zoonk/core/skill-tests/submissions";

async function handle(
  request: Request,
  context: RouteContext<"/v1/skill-tests/[skillTestId]/texts">,
) {
  const [{ skillTestId }, input] = await Promise.all([
    readPathParams(context, skillTestPathSchema),
    readBody(request, skillTestTextSchema),
  ]);

  return skillTestResponse(skillTestId, await submitSkillTestText(skillTestId, input));
}
export const POST = withApiErrorBoundary("/v1/skill-tests/[skillTestId]/texts", handle);
