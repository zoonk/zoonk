import { liveCallSdpInputSchema } from "@zoonk/core/live-calls/live-call-setup-contract";
import { httpStatus } from "@zoonk/utils/http-status";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { postAsLearner } from "../lib/api/learner-api";
import { isSameOriginRequest } from "../lib/http/is-same-origin-request";
import { readPostedBody } from "../lib/http/read-posted-body";

const pathSchema = z.object({ connectionId: uuidSchema(), conversationId: uuidSchema() });

type LiveSessionContext = { params: Promise<{ connectionId: string; conversationId: string }> };

export async function POST(request: Request, context: LiveSessionContext) {
  const [path, body] = await Promise.all([
    context.params.then((params) => pathSchema.safeParse(params)),
    readPostedBody(request, liveCallSdpInputSchema),
  ]);

  if (body instanceof Response) {
    return body;
  }

  if (!path.success) {
    return new Response(null, { status: 400 });
  }

  const { conversationId, connectionId } = path.data;

  const result = await postAsLearner({
    body,
    path: `/v1/language-conversations/${conversationId}/calls/${connectionId}/sdp`,
  });

  return Response.json(result.json, {
    headers: { "Cache-Control": "no-store" },
    status: result.ok ? httpStatus.ok : (result.status ?? httpStatus.serviceUnavailable),
  });
}

export async function DELETE(request: Request, context: LiveSessionContext) {
  if (!isSameOriginRequest(request.headers)) {
    return new Response(null, { status: 403 });
  }

  const path = pathSchema.safeParse(await context.params);

  if (!path.success) {
    return new Response(null, { status: 400 });
  }

  const { conversationId, connectionId } = path.data;

  const result = await postAsLearner({
    path: `/v1/language-conversations/${conversationId}/calls/${connectionId}/end`,
  });

  return new Response(null, {
    headers: { "Cache-Control": "no-store" },
    status: result.ok ? httpStatus.noContent : (result.status ?? httpStatus.serviceUnavailable),
  });
}
