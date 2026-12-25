import { httpStatus } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { conversationRefusalError } from "@/lib/language-errors";
import { scheduleLiveCallDeadline } from "@/lib/live-call-deadline";
import { languageConversationPathParamsSchema } from "@/lib/openapi/schemas/language";
import { readBody, readPathParams } from "@/lib/request-input";
import { connectGptLiveCall } from "@zoonk/core/language/conversations/gpt-live/gpt-live-calls";
import { gptLiveConnectInputSchema } from "@zoonk/core/language/conversations/gpt-live/gpt-live-contract";
import { type NextRequest, NextResponse } from "next/server";

async function connectConversation(
  request: NextRequest,
  context: RouteContext<"/v1/language-conversations/[conversationId]/connections">,
) {
  const [body, path] = await Promise.all([
    readBody(request, gptLiveConnectInputSchema, { emptyBody: {} }),
    readPathParams(context, languageConversationPathParamsSchema),
  ]);

  const result = await connectGptLiveCall({
    ...body,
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
  "/v1/language-conversations/[conversationId]/connections",
  connectConversation,
);
