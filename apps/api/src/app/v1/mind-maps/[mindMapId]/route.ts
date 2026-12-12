import { errors } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { withApiImageUrls } from "@/lib/file-urls";
import { mindMapPathParamsSchema } from "@/lib/openapi/schemas/own-mind-maps";
import { readPathParams } from "@/lib/request-input";
import { deleteOwnMindMap } from "@zoonk/core/mind-maps/change-own-mind-maps";
import { getOwnMindMap } from "@zoonk/core/mind-maps/own-mind-maps";
import { NextResponse } from "next/server";

type Context = RouteContext<"/v1/mind-maps/[mindMapId]">;

async function getMindMap(_request: Request, context: Context) {
  const { mindMapId } = await readPathParams(context, mindMapPathParamsSchema);
  const result = await getOwnMindMap(mindMapId);

  if (result.status === "unauthorized") {
    return errors.unauthorized();
  }

  if (result.status !== "ready") {
    return errors.notFound("Mind map not found");
  }

  return NextResponse.json(withApiImageUrls(result.mindMap));
}

async function deleteMindMap(_request: Request, context: Context) {
  const { mindMapId } = await readPathParams(context, mindMapPathParamsSchema);
  const result = await deleteOwnMindMap(mindMapId);

  if (result.status === "unauthorized") {
    return errors.unauthorized();
  }

  if (result.status === "notFound") {
    return errors.notFound("Mind map not found");
  }

  return new NextResponse(null, { status: 204 });
}

export const GET = withApiErrorBoundary("/v1/mind-maps/[mindMapId]", getMindMap);
export const DELETE = withApiErrorBoundary("/v1/mind-maps/[mindMapId]", deleteMindMap);
