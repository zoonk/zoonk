import { withApiErrorBoundary } from "@/lib/api-handler";
import { skillTestPathSchema } from "@/lib/openapi/paths/skill-tests";
import { readBody, readPathParams } from "@/lib/request-input";
import { skillTestResponse } from "@/lib/skill-test-response";
import { itemAnswerInputSchema } from "@zoonk/core/learner/contract";
import { answerSkillTest } from "@zoonk/core/skill-tests/sitting";

async function handle(
  request: Request,
  context: RouteContext<"/v1/skill-tests/[skillTestId]/answers">,
) {
  const [{ skillTestId }, input] = await Promise.all([
    readPathParams(context, skillTestPathSchema),
    readBody(request, itemAnswerInputSchema),
  ]);

  return skillTestResponse(skillTestId, await answerSkillTest(skillTestId, input));
}
export const POST = withApiErrorBoundary("/v1/skill-tests/[skillTestId]/answers", handle);
