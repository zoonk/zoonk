import { withApiErrorBoundary } from "@/lib/api-handler";
import { conversationRefusalError } from "@/lib/language-errors";
import { languageConversationConnectionPathParamsSchema } from "@/lib/openapi/schemas/language";
import { readBody, readPathParams } from "@/lib/request-input";
import { redeemGptLiveSdp } from "@zoonk/core/language/conversations/gpt-live/gpt-live-calls";
import { gptLiveSdpInputSchema } from "@zoonk/core/language/conversations/gpt-live/gpt-live-contract";
import { type NextRequest, NextResponse } from "next/server";

async function redeemSdp(
  request: NextRequest,
  context: RouteContext<"/v1/language-conversations/[conversationId]/connections/[connectionId]/sdp">,
) {
  const [body, path] = await Promise.all([
    readBody(request, gptLiveSdpInputSchema),
    readPathParams(context, languageConversationConnectionPathParamsSchema),
  ]);

  const result = await redeemGptLiveSdp({ ...path, input: body });

  if (result.status !== "ready") {
    return conversationRefusalError(result);
  }

  return NextResponse.json(
    { sdp: result.sdp, sessionId: result.sessionId },
    { headers: { "Cache-Control": "no-store" }, status: 201 },
  );
}

export const POST = withApiErrorBoundary(
  "/v1/language-conversations/[conversationId]/connections/[connectionId]/sdp",
  redeemSdp,
);
