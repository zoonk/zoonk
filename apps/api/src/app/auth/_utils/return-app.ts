import "server-only";
import { getSafeAppRelativePath } from "@zoonk/core/auth/ott-redirect";
import { isCorsAllowedOrigin } from "@zoonk/utils/origin";
import { MAIN_URL } from "@zoonk/utils/url";

export function getReturnAppUrl(redirectTo: string | null): string {
  const origin = redirectTo && URL.canParse(redirectTo) ? new URL(redirectTo).origin : null;
  return origin && isCorsAllowedOrigin(origin) ? origin : MAIN_URL;
}

/** Where the app starts the same login over, with the page it goes back to kept. */
export function getNewLoginUrl(redirectTo: string): string {
  const url = new URL("/login", getReturnAppUrl(redirectTo));
  const next = getSafeAppRelativePath(new URL(redirectTo).searchParams.get("next"));

  if (next) {
    url.searchParams.set("next", next);
  }

  return url.toString();
}
