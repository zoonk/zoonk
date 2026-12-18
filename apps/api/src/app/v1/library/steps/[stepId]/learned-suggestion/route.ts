import { withApiErrorBoundary } from "@/lib/api-handler";
import { libraryStepPathParamsSchema } from "@/lib/openapi/schemas/paths";
import { readPathParams } from "@/lib/request-input";
import { getLearnedSuggestion } from "@zoonk/core/lesson-questions/learned-suggestion";
import { wordLearnedSuggestion } from "@zoonk/player/questions/tutor-suggestion-words";
import { type NextRequest, NextResponse } from "next/server";

async function readSuggestion(
  _request: NextRequest,
  context: RouteContext<"/v1/library/steps/[stepId]/learned-suggestion">,
) {
  const { stepId } = await readPathParams(context, libraryStepPathParamsSchema);
  const learned = await getLearnedSuggestion({ stepId });

  if (!learned) {
    return NextResponse.json(null, { headers: { "Cache-Control": "private, no-store" } });
  }

  const question = await wordLearnedSuggestion(learned);

  return NextResponse.json(
    { kind: learned.kind, question },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}

export const GET = withApiErrorBoundary(
  "/v1/library/steps/[stepId]/learned-suggestion",
  readSuggestion,
);
