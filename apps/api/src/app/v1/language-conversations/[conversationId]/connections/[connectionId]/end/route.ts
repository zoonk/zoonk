import { withApiErrorBoundary } from "@/lib/api-handler";
import { conversationRefusalError } from "@/lib/language-errors";
import { languageConversationConnectionPathParamsSchema } from "@/lib/openapi/schemas/language";
import { readPathParams } from "@/lib/request-input";
import { endLanguageConversationConnection } from "@zoonk/core/language/conversations/end-language-conversation-connection";

const HTTP_NO_CONTENT = 204;

async function endConnection(
  _request: Request,
  context: RouteContext<"/v1/language-conversations/[conversationId]/connections/[connectionId]/end">,
) {
  const path = await readPathParams(context, languageConversationConnectionPathParamsSchema);

  const result = await endLanguageConversationConnection(path);

  if (result.status !== "ended") {
    return conversationRefusalError({ status: result.status });
  }

  return new Response(null, { headers: { "Cache-Control": "no-store" }, status: HTTP_NO_CONTENT });
}

export const POST = withApiErrorBoundary(
  "/v1/language-conversations/[conversationId]/connections/[connectionId]/end",
  endConnection,
);
