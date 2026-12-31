import { respondOrThrow } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { passkeySessionRequestSchema } from "@/lib/openapi/schemas/passkeys";
import { readBody } from "@/lib/request-input";
import { createPasskeySession } from "@zoonk/auth/native-sessions";
import { safeAsync } from "@zoonk/utils/error";
import { type NextRequest, NextResponse } from "next/server";
import { getPasskeySessionErrorResponse } from "../_utils/session-errors";

async function createPasskeySessionRoute(request: NextRequest) {
  const parsed = await readBody(request, passkeySessionRequestSchema);

  const { data: session, error } = await safeAsync(() =>
    createPasskeySession({ ...parsed, headers: request.headers, requestURL: request.url }),
  );

  if (error) {
    return respondOrThrow(error, getPasskeySessionErrorResponse(error));
  }

  return NextResponse.json(session);
}

export const POST = withApiErrorBoundary("/v1/sessions/passkey", createPasskeySessionRoute);
