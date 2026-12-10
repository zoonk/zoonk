import { errors } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { withApiImageUrls } from "@/lib/file-urls";
import { mindMapRequestResponse } from "@/lib/own-mind-map-errors";
import { readBody } from "@/lib/request-input";
import { mindMapRequestInputSchema } from "@zoonk/core/mind-maps/own-map-contract";
import { listOwnMindMaps } from "@zoonk/core/mind-maps/own-mind-maps";
import { requestMindMap } from "@zoonk/core/mind-maps/request-mind-map";
import { type NextRequest, NextResponse } from "next/server";

async function listMindMaps() {
  const result = await listOwnMindMaps();

  if (result.status === "unauthorized") {
    return errors.unauthorized();
  }

  return NextResponse.json(withApiImageUrls({ mindMaps: result.mindMaps }));
}

async function createMindMap(request: NextRequest) {
  const input = await readBody(request, mindMapRequestInputSchema);
  return mindMapRequestResponse(await requestMindMap(input));
}

export const GET = withApiErrorBoundary("/v1/mind-maps", listMindMaps);
export const POST = withApiErrorBoundary("/v1/mind-maps", createMindMap);
