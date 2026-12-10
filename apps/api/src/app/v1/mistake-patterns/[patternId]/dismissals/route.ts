import { withApiErrorBoundary } from "@/lib/api-handler";
import { languageError } from "@/lib/language-errors";
import { mistakePatternPathParamsSchema } from "@/lib/openapi/schemas/language";
import { readPathParams } from "@/lib/request-input";
import { dismissMistakePattern } from "@zoonk/core/language/patterns/dismiss-mistake-pattern";
import { NextResponse } from "next/server";

async function dismissPattern(
  _request: Request,
  context: RouteContext<"/v1/mistake-patterns/[patternId]/dismissals">,
) {
  const path = await readPathParams(context, mistakePatternPathParamsSchema);

  const result = await dismissMistakePattern(path.patternId);

  if (result.status !== "dismissed") {
    return languageError(result.status, "Pattern not found");
  }

  return new NextResponse(null, { status: 204 });
}

export const POST = withApiErrorBoundary(
  "/v1/mistake-patterns/[patternId]/dismissals",
  dismissPattern,
);
