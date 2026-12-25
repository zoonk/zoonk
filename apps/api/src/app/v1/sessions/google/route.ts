import { respondOrThrow } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { googleSessionRequestSchema } from "@/lib/openapi/schemas/sessions";
import { readBody } from "@/lib/request-input";
import { createGoogleSession } from "@zoonk/auth/native-sessions";
import { safeAsync } from "@zoonk/utils/error";
import { type NextRequest, NextResponse } from "next/server";
import { getGoogleSessionErrorResponse } from "../_utils/session-errors";

async function createGoogleSessionRoute(request: NextRequest) {
  const parsed = await readBody(request, googleSessionRequestSchema);

  const { data: session, error } = await safeAsync(() =>
    createGoogleSession({ ...parsed, headers: request.headers, requestURL: request.url }),
  );

  if (error) {
    return respondOrThrow(error, getGoogleSessionErrorResponse(error));
  }

  return NextResponse.json(session);
}

export const POST = withApiErrorBoundary("/v1/sessions/google", createGoogleSessionRoute);
