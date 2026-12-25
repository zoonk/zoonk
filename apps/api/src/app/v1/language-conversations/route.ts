import { acceptedGeneration } from "@/lib/accepted-generation";
import { httpStatus } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { startCallWriting } from "@/lib/call-writing";
import { conversationRefusalError } from "@/lib/language-errors";
import { readBody } from "@/lib/request-input";
import { languageConversationStartInputSchema } from "@zoonk/core/language/conversations/conversation-contract";
import { startLanguageConversation } from "@zoonk/core/language/conversations/start-language-conversation";
import { type NextRequest, NextResponse } from "next/server";

async function createLanguageConversation(request: NextRequest) {
  const parsed = await readBody(request, languageConversationStartInputSchema);

  const result = await startLanguageConversation(parsed);

  if (result.status === "preparing") {
    return acceptedGeneration(await startCallWriting(result.writing));
  }

  if (result.status !== "ready") {
    return conversationRefusalError(result, "Unit or checkpoint not found");
  }

  return NextResponse.json(
    { conversationId: result.conversationId },
    {
      headers: { Location: `/v1/language-conversations/${result.conversationId}` },
      status: httpStatus.created,
    },
  );
}

export const POST = withApiErrorBoundary("/v1/language-conversations", createLanguageConversation);
