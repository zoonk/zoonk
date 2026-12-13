import { errors } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { memoryFactPathParamsSchema } from "@/lib/openapi/schemas/paths";
import { readBody, readPathParams } from "@/lib/request-input";
import { deleteMemoryFact } from "@zoonk/core/memory/delete-memory-fact";
import { memoryFactUpdateSchema } from "@zoonk/core/memory/memory-contract";
import { updateMemoryFact } from "@zoonk/core/memory/update-memory-fact";
import { type NextRequest, NextResponse } from "next/server";

type FactContext = RouteContext<"/v1/me/memory/facts/[factId]">;

async function updateFact(request: NextRequest, context: FactContext) {
  const [body, path] = await Promise.all([
    readBody(request, memoryFactUpdateSchema),
    readPathParams(context, memoryFactPathParamsSchema),
  ]);

  const result = await updateMemoryFact({ factId: path.factId, input: body });

  if (result.status !== "updated") {
    return result.status === "unauthorized" ? errors.unauthorized() : errors.notFound();
  }

  return NextResponse.json({ fact: result.fact });
}

async function deleteFact(_request: NextRequest, context: FactContext) {
  const path = await readPathParams(context, memoryFactPathParamsSchema);

  const result = await deleteMemoryFact(path.factId);

  if (result.status !== "deleted") {
    return result.status === "unauthorized" ? errors.unauthorized() : errors.notFound();
  }

  return NextResponse.json({ change: result.change });
}

export const POST = withApiErrorBoundary("/v1/me/memory/facts/[factId]", updateFact);
export const DELETE = withApiErrorBoundary("/v1/me/memory/facts/[factId]", deleteFact);
