import { withApiErrorBoundary } from "@/lib/api-handler";
import { conversationRefusalError } from "@/lib/language-errors";
import { scheduleLiveCallDeadline } from "@/lib/live-call-deadline";
import { languageConversationPathParamsSchema } from "@/lib/openapi/schemas/language";
import { readPathParams } from "@/lib/request-input";
import { connectLanguageConversation } from "@zoonk/core/language/conversations/connect-language-conversation";
import { NextResponse } from "next/server";

const CREATED = 201;

async function connectConversation(
  _request: Request,
  context: RouteContext<"/v1/language-conversations/[conversationId]/connections">,
) {
  const path = await readPathParams(context, languageConversationPathParamsSchema);

  const result = await connectLanguageConversation({
    conversationId: path.conversationId,
    scheduleDeadline: scheduleLiveCallDeadline,
  });

  if (result.status !== "ready") {
    return conversationRefusalError(result);
  }

  return NextResponse.json(result.setup, {
    headers: { "Cache-Control": "no-store" },
    status: CREATED,
  });
}

export const POST = withApiErrorBoundary(
  "/v1/language-conversations/[conversationId]/connections",
  connectConversation,
);
