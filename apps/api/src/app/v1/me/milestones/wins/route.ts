import { errors } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { readQueryParams } from "@/lib/request-input";
import { milestoneWinsQuerySchema } from "@zoonk/core/milestones/collection-contract";
import { listCurrentUserMilestoneWins } from "@zoonk/core/milestones/list-milestone-wins";
import { NextResponse } from "next/server";

async function listWins(request: Request) {
  const result = await listCurrentUserMilestoneWins(
    readQueryParams(request, milestoneWinsQuerySchema),
  );

  if (result.status === "unauthorized") {
    return errors.unauthorized();
  }

  if (result.status === "invalidCursor") {
    return errors.badRequest("Invalid challenge win cursor");
  }

  return NextResponse.json(result.page);
}

export const GET = withApiErrorBoundary("/v1/me/milestones/wins", listWins);
