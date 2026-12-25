import { httpStatus } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { conversationRefusalError } from "@/lib/language-errors";
import { scheduleLiveCallDeadline } from "@/lib/live-call-deadline";
import { languageConversationPathParamsSchema } from "@/lib/openapi/schemas/language";
import { readPathParams } from "@/lib/request-input";
import { connectLanguageConversation } from "@zoonk/core/language/conversations/connect-language-conversation";
import { NextResponse } from "next/server";

async function connectConversation(
  _request: Request,
  context: RouteContext<"/v1/language-conversations/[conversationId]/calls">,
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
    status: httpStatus.created,
  });
}

export const POST = withApiErrorBoundary(
  "/v1/language-conversations/[conversationId]/calls",
  connectConversation,
);
