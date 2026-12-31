import { respondOrThrow } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { readBody } from "@/lib/request-input";
import { startAddingPasskey } from "@zoonk/core/users/passkey-changes";
import { passkeyProofSchema } from "@zoonk/core/users/passkey-proof-contract";
import { safeAsync } from "@zoonk/utils/error";
import { type NextRequest, NextResponse } from "next/server";
import { getPasskeyErrorResponse, getPasskeyRefusal } from "../_utils/passkey-errors";

async function createPasskeyAttempt(request: NextRequest) {
  const proof = await readBody(request, passkeyProofSchema, { emptyBody: {} });
  const { data: result, error } = await safeAsync(() => startAddingPasskey(proof));

  if (error) {
    return respondOrThrow(error, getPasskeyErrorResponse(error));
  }

  if (result.status === "started") {
    return NextResponse.json({ attempt: result.attempt, confirmation: null });
  }

  return result.status === "proofNeeded"
    ? NextResponse.json({ attempt: null, confirmation: result.confirmation })
    : getPasskeyRefusal(result.status);
}

export const POST = withApiErrorBoundary("/v1/me/passkeys/attempts", createPasskeyAttempt);
