import { withApiErrorBoundary } from "@/lib/api-handler";
import { skillTestPathSchema } from "@/lib/openapi/paths/skill-tests";
import { readBody, readPathParams } from "@/lib/request-input";
import { skillTestResponse } from "@/lib/skill-test-response";
import { languageConversationCompletionInputSchema } from "@zoonk/core/language/conversations/conversation-contract";
import { submitSkillTestTalk } from "@zoonk/core/skill-tests/submissions";

async function handle(
  request: Request,
  context: RouteContext<"/v1/skill-tests/[skillTestId]/talks">,
) {
  const [{ skillTestId }, input] = await Promise.all([
    readPathParams(context, skillTestPathSchema),
    readBody(request, languageConversationCompletionInputSchema),
  ]);

  return skillTestResponse(skillTestId, await submitSkillTestTalk(skillTestId, input));
}
export const POST = withApiErrorBoundary("/v1/skill-tests/[skillTestId]/talks", handle);
