import { withApiErrorBoundary } from "@/lib/api-handler";
import { hearCall } from "@/lib/hear-call";
import { conversationRefusalError } from "@/lib/language-errors";
import { languageConversationConnectionPathParamsSchema } from "@/lib/openapi/schemas/language";
import { readBody, readPathParams } from "@/lib/request-input";
import {
  type LiveCallSdpResponse,
  liveCallSdpInputSchema,
} from "@zoonk/core/language/conversations/conversation-contract";
import { redeemLiveCallSdp } from "@zoonk/core/language/conversations/redeem-live-call-sdp";
import { type NextRequest, NextResponse } from "next/server";

async function redeemSdp(
  request: NextRequest,
  context: RouteContext<"/v1/language-conversations/[conversationId]/calls/[connectionId]/sdp">,
) {
  const [body, path] = await Promise.all([
    readBody(request, liveCallSdpInputSchema),
    readPathParams(context, languageConversationConnectionPathParamsSchema),
  ]);

  const result = await redeemLiveCallSdp({ ...path, hearCall, input: body });

  if (result.status !== "ready") {
    return conversationRefusalError(result);
  }

  return NextResponse.json(
    { protocol: result.protocol, sdp: result.sdp } satisfies LiveCallSdpResponse,
    { headers: { "Cache-Control": "no-store" }, status: 201 },
  );
}

export const POST = withApiErrorBoundary(
  "/v1/language-conversations/[conversationId]/calls/[connectionId]/sdp",
  redeemSdp,
);
