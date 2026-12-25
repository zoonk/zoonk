import { withApiErrorBoundary } from "@/lib/api-handler";
import { conversationRefusalError } from "@/lib/language-errors";
import { languageConversationConnectionPathParamsSchema } from "@/lib/openapi/schemas/language";
import { readPathParams } from "@/lib/request-input";
import { endLanguageConversationConnection } from "@zoonk/core/language/conversations/end-language-conversation-connection";

async function endConnection(
  _request: Request,
  context: RouteContext<"/v1/language-conversations/[conversationId]/calls/[connectionId]/end">,
) {
  const path = await readPathParams(context, languageConversationConnectionPathParamsSchema);

  const result = await endLanguageConversationConnection(path);

  if (result.status !== "ended") {
    return conversationRefusalError({ status: result.status });
  }

  return new Response(null, { headers: { "Cache-Control": "no-store" }, status: 204 });
}

export const POST = withApiErrorBoundary(
  "/v1/language-conversations/[conversationId]/calls/[connectionId]/end",
  endConnection,
);
