import { errors, respondOrThrow } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { passkeyCreationSchema } from "@/lib/openapi/schemas/passkeys";
import { readBody } from "@/lib/request-input";
import { getSession } from "@zoonk/core/users/get-session";
import { savePasskey } from "@zoonk/core/users/passkey-changes";
import { getPasskeys } from "@zoonk/core/users/passkeys";
import { safeAsync } from "@zoonk/utils/error";
import { type NextRequest, NextResponse } from "next/server";
import { getPasskeyErrorResponse, getPasskeyRefusal } from "./_utils/passkey-errors";

async function listPasskeys() {
  const [passkeys, session] = await Promise.all([getPasskeys(), getSession()]);

  if (!passkeys) {
    return session ? getPasskeyRefusal("accountRequired") : errors.unauthorized();
  }

  return NextResponse.json({ passkeys });
}

async function createPasskey(request: NextRequest) {
  const input = await readBody(request, passkeyCreationSchema);
  const { data: result, error } = await safeAsync(() => savePasskey(input));

  if (error) {
    return respondOrThrow(error, getPasskeyErrorResponse(error));
  }

  return result.status === "saved"
    ? NextResponse.json(result.passkey, { status: 201 })
    : getPasskeyRefusal(result.status);
}

export const GET = withApiErrorBoundary("/v1/me/passkeys", listPasskeys);
export const POST = withApiErrorBoundary("/v1/me/passkeys", createPasskey);
