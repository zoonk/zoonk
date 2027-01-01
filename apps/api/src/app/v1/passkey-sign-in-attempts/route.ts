import { respondOrThrow } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { authRateLimitError } from "@/lib/auth-rate-limit-error";
import { createPasskeySignInAttempt } from "@zoonk/auth/native-sessions";
import { safeAsync } from "@zoonk/utils/error";
import { type NextRequest, NextResponse } from "next/server";

async function createPasskeySignInAttemptRoute(request: NextRequest) {
  const { data: attempt, error } = await safeAsync(() =>
    createPasskeySignInAttempt({ headers: request.headers, requestURL: request.url }),
  );

  if (error) {
    return respondOrThrow(error, authRateLimitError(error));
  }

  return NextResponse.json(attempt, { status: 201 });
}

export const POST = withApiErrorBoundary(
  "/v1/passkey-sign-in-attempts",
  createPasskeySignInAttemptRoute,
);
