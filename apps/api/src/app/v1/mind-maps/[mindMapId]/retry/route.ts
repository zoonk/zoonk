import { errors } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { mindMapPathParamsSchema } from "@/lib/openapi/schemas/own-mind-maps";
import { mindMapRequestResponse } from "@/lib/own-mind-map-errors";
import { readBody, readPathParams } from "@/lib/request-input";
import { mindMapRetryInputSchema } from "@zoonk/core/mind-maps/own-map-contract";
import { retryMindMap } from "@zoonk/core/mind-maps/request-mind-map";
import { type NextRequest } from "next/server";

type Context = RouteContext<"/v1/mind-maps/[mindMapId]/retry">;

async function retryOwnMindMap(request: NextRequest, context: Context) {
  const [{ mindMapId }, input] = await Promise.all([
    readPathParams(context, mindMapPathParamsSchema),
    readBody(request, mindMapRetryInputSchema),
  ]);

  const result = await retryMindMap({ ...input, id: mindMapId });

  return result.status === "notFound"
    ? errors.notFound("Mind map not found")
    : mindMapRequestResponse(result);
}

export const POST = withApiErrorBoundary("/v1/mind-maps/[mindMapId]/retry", retryOwnMindMap);
