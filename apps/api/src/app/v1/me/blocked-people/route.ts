import { accessError } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { listBlockedPeople } from "@zoonk/core/people/safety/block";
import { NextResponse } from "next/server";

async function listBlocked() {
  const result = await listBlockedPeople();

  return result.status === "ready"
    ? NextResponse.json({ people: result.people })
    : accessError(result.status);
}

export const GET = withApiErrorBoundary("/v1/me/blocked-people", listBlocked);
