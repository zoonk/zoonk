import { withApiErrorBoundary } from "@/lib/api-handler";
import { learnerAccessError } from "@/lib/learner-errors";
import { readBody } from "@/lib/request-input";
import { mistakePlaceInputSchema } from "@zoonk/core/mistakes/contract";
import { updateMistakePracticePlace } from "@zoonk/core/mistakes/update-mistake-practice-place";
import { type NextRequest } from "next/server";

async function recordPlace(request: NextRequest) {
  const result = await updateMistakePracticePlace(await readBody(request, mistakePlaceInputSchema));

  return result.status === "ready"
    ? new Response(null, { status: 204 })
    : learnerAccessError(result.status);
}

export const POST = withApiErrorBoundary("/v1/me/mistake-practice/place", recordPlace);
