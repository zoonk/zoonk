import { httpStatus } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { usernameAvailabilityPathSchema } from "@/lib/openapi/schemas/usernames";
import { readPathParams } from "@/lib/request-input";
import { getAuthError } from "@zoonk/auth/errors";
import { getUsernameAvailability } from "@zoonk/core/users/current-user";
import { safeAsync } from "@zoonk/utils/error";
import { NextResponse } from "next/server";

async function getUsernameAvailabilityRoute(
  _request: Request,
  context: RouteContext<"/v1/usernames/[username]/availability">,
) {
  const parsed = await readPathParams(context, usernameAvailabilityPathSchema);

  const { data, error } = await safeAsync(() => getUsernameAvailability(parsed.username));

  if (!error && data) {
    return NextResponse.json(data);
  }

  const authError = getAuthError(error);

  if (authError?.statusCode === httpStatus.unprocessableEntity) {
    return NextResponse.json({ isAvailable: false, username: parsed.username });
  }

  throw error ?? new Error("Username availability returned no result");
}

export const GET = withApiErrorBoundary(
  "/v1/usernames/[username]/availability",
  getUsernameAvailabilityRoute,
);
