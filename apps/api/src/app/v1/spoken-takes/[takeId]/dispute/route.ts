import { errors } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { spokenTakePathParamsSchema } from "@/lib/openapi/schemas/spoken-takes";
import { readPathParams } from "@/lib/request-input";
import { disputeSpokenTake } from "@zoonk/core/spoken-takes/dispute-spoken-take";
import { spokenTakeDisputeSchema } from "@zoonk/core/spoken-takes/spoken-take-contract";
import { NextResponse } from "next/server";

async function createDispute(
  _request: Request,
  context: RouteContext<"/v1/spoken-takes/[takeId]/dispute">,
) {
  const { takeId } = await readPathParams(context, spokenTakePathParamsSchema);
  const result = await disputeSpokenTake({ takeId });

  if (result.status === "unauthorized") {
    return errors.unauthorized();
  }

  if (result.status === "notFound") {
    return errors.notFound("Spoken take not found");
  }

  return NextResponse.json(spokenTakeDisputeSchema.parse(result));
}

export const POST = withApiErrorBoundary("/v1/spoken-takes/[takeId]/dispute", createDispute);
