import { errors } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { meDeletionSchema, meUpdateSchema } from "@/lib/openapi/schemas/me";
import { readBody } from "@/lib/request-input";
import { getActiveSubscription } from "@zoonk/core/auth/subscription";
import { updateCurrentUser } from "@zoonk/core/users/current-user";
import { deleteCurrentUser } from "@zoonk/core/users/delete-current-user";
import { getCurrentUserHasAppleAccount } from "@zoonk/core/users/get-current-user-has-apple-account";
import { safeAsync } from "@zoonk/utils/error";
import { type NextRequest, NextResponse } from "next/server";
import { getMeResponse } from "./_utils/get-me-response";
import { getAccountDeletionErrorResponse } from "./_utils/me-account-deletion";
import { getProfileUpdateErrorResponse } from "./_utils/me-profile-update";
import { createMeResponse } from "./_utils/me-response";

async function updateCurrentUserAccount(request: NextRequest) {
  const parsed = await readBody(request, meUpdateSchema);

  const { data: result, error } = await safeAsync(() => updateCurrentUser({ input: parsed }));

  if (error) {
    const response = getProfileUpdateErrorResponse(error);

    if (response) {
      return response;
    }

    throw error;
  }

  if (!result) {
    return errors.unauthorized();
  }

  const [hasAppleAccount, subscription] = await Promise.all([
    getCurrentUserHasAppleAccount(),
    getActiveSubscription(),
  ]);

  if (hasAppleAccount === null) {
    return errors.unauthorized();
  }

  return NextResponse.json(createMeResponse({ hasAppleAccount, subscription, user: result }));
}

async function deleteCurrentUserAccount(request: NextRequest) {
  const parsed = await readBody(request, meDeletionSchema);

  const { data: result, error } = await safeAsync(() => deleteCurrentUser(parsed));

  if (error) {
    const response = getAccountDeletionErrorResponse(error);

    if (response) {
      return response;
    }

    throw error;
  }

  return NextResponse.json(result);
}

export const DELETE = withApiErrorBoundary("/v1/me", deleteCurrentUserAccount);
export const GET = withApiErrorBoundary("/v1/me", getMeResponse);
export const PATCH = withApiErrorBoundary("/v1/me", updateCurrentUserAccount);
