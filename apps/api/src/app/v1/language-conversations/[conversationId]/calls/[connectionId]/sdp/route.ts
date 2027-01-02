import { withApiErrorBoundary } from "@/lib/api-handler";
import { hearCall } from "@/lib/hear-call";
import { conversationRefusalError } from "@/lib/language-errors";
import { languageConversationConnectionPathParamsSchema } from "@/lib/openapi/schemas/language";
import { readBody, readPathParams } from "@/lib/request-input";
import { redeemLanguageCallSdp } from "@zoonk/core/language/conversations/redeem-language-call-sdp";
import {
  liveCallSdpInputSchema,
  liveCallSdpResponseSchema,
} from "@zoonk/core/live-calls/live-call-setup-contract";
import { type NextRequest, NextResponse } from "next/server";

async function redeemSdp(
  request: NextRequest,
  context: RouteContext<"/v1/language-conversations/[conversationId]/calls/[connectionId]/sdp">,
) {
  const [body, path] = await Promise.all([
    readBody(request, liveCallSdpInputSchema),
    readPathParams(context, languageConversationConnectionPathParamsSchema),
  ]);

  const result = await redeemLanguageCallSdp({ ...path, hearCall, input: body });

  if (result.status !== "ready") {
    return conversationRefusalError(result);
  }

  return NextResponse.json(
    liveCallSdpResponseSchema.parse({ protocol: result.protocol, sdp: result.sdp }),
    { headers: { "Cache-Control": "no-store" }, status: 201 },
  );
}

export const POST = withApiErrorBoundary(
  "/v1/language-conversations/[conversationId]/calls/[connectionId]/sdp",
  redeemSdp,
);
