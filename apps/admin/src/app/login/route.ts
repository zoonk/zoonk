import { readLoginError, startOneTimeTokenLogin } from "@zoonk/core/auth/ott-login-route";
import { DEFAULT_LOCALE } from "@zoonk/utils/locale";
import { type NextRequest } from "next/server";

/**
 * Admin has no login form of its own: it sends staff to Zoonk's and takes them back. After a login
 * that didn't work, Zoonk's login says so and waits for them, so a failing login can't loop.
 */
export function GET(request: NextRequest) {
  return startOneTimeTokenLogin({
    callbackPath: "/auth/callback",
    error: readLoginError(request.nextUrl.searchParams),
    locale: DEFAULT_LOCALE,
    request,
  });
}
