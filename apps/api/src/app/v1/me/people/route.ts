import { accessError } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { withApiImageUrls } from "@/lib/file-urls";
import { listFollowedPeople } from "@zoonk/core/people/following/list-followed-people";
import { NextResponse } from "next/server";

async function listPeople() {
  const result = await listFollowedPeople();

  return result.status === "ready"
    ? NextResponse.json(withApiImageUrls({ people: result.people }))
    : accessError(result.status);
}

export const GET = withApiErrorBoundary("/v1/me/people", listPeople);
