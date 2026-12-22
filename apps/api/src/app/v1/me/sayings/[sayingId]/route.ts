import { errors } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { sayingPathParamsSchema } from "@/lib/openapi/schemas/paths";
import { readBody, readPathParams } from "@/lib/request-input";
import { editSaying, removeSaying } from "@zoonk/core/profile/sayings/change-saying";
import { sayingEditSchema } from "@zoonk/core/profile/sayings/saying-contract";
import { type NextRequest, NextResponse } from "next/server";

type SayingContext = RouteContext<"/v1/me/sayings/[sayingId]">;

async function updateSaying(request: NextRequest, context: SayingContext) {
  const [body, path] = await Promise.all([
    readBody(request, sayingEditSchema),
    readPathParams(context, sayingPathParamsSchema),
  ]);

  const result = await editSaying({ id: path.sayingId, input: body });

  if (result.status !== "saved") {
    return result.status === "unauthorized" ? errors.unauthorized() : errors.notFound();
  }

  return NextResponse.json({ saying: result.saying });
}

async function deleteSaying(_request: NextRequest, context: SayingContext) {
  const path = await readPathParams(context, sayingPathParamsSchema);
  const result = await removeSaying({ id: path.sayingId });

  if (result.status !== "saved") {
    return result.status === "unauthorized" ? errors.unauthorized() : errors.notFound();
  }

  return new Response(null, { status: 204 });
}

export const PATCH = withApiErrorBoundary("/v1/me/sayings/[sayingId]", updateSaying);
export const DELETE = withApiErrorBoundary("/v1/me/sayings/[sayingId]", deleteSaying);
