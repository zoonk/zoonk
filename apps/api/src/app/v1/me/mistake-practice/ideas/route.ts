import { withApiErrorBoundary } from "@/lib/api-handler";
import { learnerAccessError } from "@/lib/learner-errors";
import { readBody } from "@/lib/request-input";
import { acknowledgeMistakeIdeas } from "@zoonk/core/mistakes/acknowledge-mistake-ideas";
import { mistakeIdeasInputSchema } from "@zoonk/core/mistakes/contract";
import { type NextRequest } from "next/server";

async function recordIdeas(request: NextRequest) {
  const result = await acknowledgeMistakeIdeas(await readBody(request, mistakeIdeasInputSchema));

  return result.status === "ready"
    ? new Response(null, { status: 204 })
    : learnerAccessError(result.status);
}

export const POST = withApiErrorBoundary("/v1/me/mistake-practice/ideas", recordIdeas);
