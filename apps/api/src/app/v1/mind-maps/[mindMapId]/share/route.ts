import { errors } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { mindMapPathParamsSchema } from "@/lib/openapi/schemas/own-mind-maps";
import { readPathParams } from "@/lib/request-input";
import { shareOwnMindMap, stopSharingOwnMindMap } from "@zoonk/core/mind-maps/change-own-mind-maps";
import { NextResponse } from "next/server";

type Context = RouteContext<"/v1/mind-maps/[mindMapId]/share">;

async function shareMindMap(_request: Request, context: Context) {
  const { mindMapId } = await readPathParams(context, mindMapPathParamsSchema);
  const result = await shareOwnMindMap(mindMapId);

  if (result.status === "unauthorized") {
    return errors.unauthorized();
  }

  if (result.status !== "ready") {
    return errors.notFound("Mind map not found");
  }

  return NextResponse.json({ shareCode: result.shareCode, slug: result.slug });
}

async function stopSharingMindMap(_request: Request, context: Context) {
  const { mindMapId } = await readPathParams(context, mindMapPathParamsSchema);
  const result = await stopSharingOwnMindMap(mindMapId);

  if (result.status === "unauthorized") {
    return errors.unauthorized();
  }

  if (result.status === "notFound") {
    return errors.notFound("Mind map not found");
  }

  return new NextResponse(null, { status: 204 });
}

export const POST = withApiErrorBoundary("/v1/mind-maps/[mindMapId]/share", shareMindMap);
export const DELETE = withApiErrorBoundary("/v1/mind-maps/[mindMapId]/share", stopSharingMindMap);
