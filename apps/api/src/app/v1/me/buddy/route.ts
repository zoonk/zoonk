import { withApiErrorBoundary } from "@/lib/api-handler";
import { buddyStatusResponseSchema } from "@/lib/openapi/schemas/milestones";
import { readQueryParams } from "@/lib/request-input";
import { studySessionError } from "@/lib/study-session-errors";
import { buddyStatusInputSchema } from "@zoonk/core/milestones/contract";
import { getBuddyStatus } from "@zoonk/core/milestones/get-buddy-status";
import { NextResponse } from "next/server";

async function getBuddy(request: Request) {
  const query = readQueryParams(request, buddyStatusInputSchema);

  const result = await getBuddyStatus(query);

  if (result.status !== "ready") {
    return studySessionError(result);
  }

  return NextResponse.json(buddyStatusResponseSchema.parse(result.buddy));
}

export const GET = withApiErrorBoundary("/v1/me/buddy", getBuddy);
