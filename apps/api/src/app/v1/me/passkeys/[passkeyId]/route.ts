import { respondOrThrow } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { passkeyUpdateSchema } from "@/lib/openapi/schemas/passkeys";
import { passkeyPathParamsSchema } from "@/lib/openapi/schemas/paths";
import { readBody, readPathParams } from "@/lib/request-input";
import { removePasskey, renamePasskey } from "@zoonk/core/users/passkey-changes";
import { passkeyProofSchema } from "@zoonk/core/users/passkey-proof-contract";
import { safeAsync } from "@zoonk/utils/error";
import { type NextRequest, NextResponse } from "next/server";
import { getPasskeyErrorResponse, getPasskeyRefusal } from "../_utils/passkey-errors";

type PasskeyContext = RouteContext<"/v1/me/passkeys/[passkeyId]">;

async function updatePasskey(request: NextRequest, context: PasskeyContext) {
  const [{ name }, { passkeyId }] = await Promise.all([
    readBody(request, passkeyUpdateSchema),
    readPathParams(context, passkeyPathParamsSchema),
  ]);

  const result = await renamePasskey({ id: passkeyId, name });

  return result.status === "renamed"
    ? NextResponse.json(result.passkey)
    : getPasskeyRefusal(result.status);
}

async function deletePasskey(request: NextRequest, context: PasskeyContext) {
  const [proof, { passkeyId }] = await Promise.all([
    readBody(request, passkeyProofSchema, { emptyBody: {} }),
    readPathParams(context, passkeyPathParamsSchema),
  ]);

  const { data: result, error } = await safeAsync(() => removePasskey({ id: passkeyId, proof }));

  if (error) {
    return respondOrThrow(error, getPasskeyErrorResponse(error));
  }

  if (result.status === "deleted") {
    return NextResponse.json({ confirmation: null, deletedPasskey: result.deletedPasskey });
  }

  return result.status === "proofNeeded"
    ? NextResponse.json({ confirmation: result.confirmation, deletedPasskey: null })
    : getPasskeyRefusal(result.status);
}

export const PATCH = withApiErrorBoundary("/v1/me/passkeys/[passkeyId]", updatePasskey);
export const DELETE = withApiErrorBoundary("/v1/me/passkeys/[passkeyId]", deletePasskey);
