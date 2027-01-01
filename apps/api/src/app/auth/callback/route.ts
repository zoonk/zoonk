import { getBrowserLocale } from "@/i18n/locale";
import { CONNECT_PATH } from "@zoonk/auth/brand-access-contract";
import { getRouterPayloadFallback } from "@zoonk/core/navigation/document-route";
import { getSession } from "@zoonk/core/users/get-session";
import { API_URL, MAIN_URL } from "@zoonk/utils/url";
import { type NextRequest } from "next/server";
import {
  getLoginHref,
  getSetupHref,
  getUntrustedOriginHref,
  isTeamReturn,
  readRedirectTo,
} from "../_utils/auth-redirect";
import { isInvited, isSchoolReturn } from "../_utils/return-app";
import { createOneTimeTokenUrl, isTrustedRedirect } from "./handoff";

const MAIN_APP_LOGIN_URL = new URL("/login", MAIN_URL).toString();

function isConnectPage(address: string): boolean {
  return address.startsWith(`${new URL(CONNECT_PATH, API_URL).toString()}?`);
}

function redirectTo(location: string): Response {
  return new Response(null, {
    headers: { "Cache-Control": "no-store", Location: location },
    status: 307,
  });
}

/**
 * Answers with redirects before anything renders, so the screen the learner pressed Continue on
 * stays until the app it goes back to opens.
 */
export async function GET(request: NextRequest) {
  const routerFallback = getRouterPayloadFallback(request);

  if (routerFallback) {
    return routerFallback;
  }

  const redirectTarget = readRedirectTo(
    request.nextUrl.searchParams.get("redirectTo") ?? undefined,
  );

  const [session, locale] = await Promise.all([getSession(), getBrowserLocale()]);

  if (!session) {
    return redirectTo(getLoginHref({ locale, redirectTo: redirectTarget }));
  }

  if (redirectTarget && !(await isTrustedRedirect(redirectTarget))) {
    return redirectTo(getUntrustedOriginHref(locale));
  }

  // What someone is called matters where they learn. Setting up or running their company, a sign-in is
  // one of its steps, such as going live at a new address, and nothing stops them there. A school that
  // invited them has their name already.
  const isSchool = isSchoolReturn(redirectTarget);
  const isNew = !session.user.name || (!isSchool && !session.user.username);

  if (isNew && !isTeamReturn(redirectTarget) && !isInvited(redirectTarget)) {
    return redirectTo(getSetupHref({ isSchool, locale, redirectTo: redirectTarget }));
  }

  if (!redirectTarget) {
    return redirectTo(MAIN_APP_LOGIN_URL);
  }

  // It's on this host, where the person just signed in, so it needs no token to know them.
  if (isConnectPage(redirectTarget)) {
    return redirectTo(redirectTarget);
  }

  const handoff = await createOneTimeTokenUrl(redirectTarget);

  if (!handoff.success) {
    return redirectTo(getUntrustedOriginHref(locale));
  }

  return redirectTo(handoff.url);
}
