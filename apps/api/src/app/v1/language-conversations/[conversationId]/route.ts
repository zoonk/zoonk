import { withApiErrorBoundary } from "@/lib/api-handler";
import { languageError } from "@/lib/language-errors";
import { languageConversationPathParamsSchema } from "@/lib/openapi/schemas/language";
import { readPathParams } from "@/lib/request-input";
import { getLanguageConversation } from "@zoonk/core/language/conversations/get-language-conversation";
import { NextResponse } from "next/server";

async function getConversation(
  _request: Request,
  context: RouteContext<"/v1/language-conversations/[conversationId]">,
) {
  const path = await readPathParams(context, languageConversationPathParamsSchema);

  const result = await getLanguageConversation(path.conversationId);

  if (result.status !== "ready") {
    return languageError(result.status, "Conversation not found");
  }

  return NextResponse.json(result.conversation, { headers: { "Cache-Control": "no-store" } });
}

export const GET = withApiErrorBoundary(
  "/v1/language-conversations/[conversationId]",
  getConversation,
);
