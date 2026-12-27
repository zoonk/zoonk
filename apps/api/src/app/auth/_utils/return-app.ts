import "server-only";
import { isCorsAllowedOrigin } from "@zoonk/utils/origin";
import { MAIN_URL } from "@zoonk/utils/url";

export function getReturnAppUrl(redirectTo: string | null): string {
  const origin = redirectTo && URL.canParse(redirectTo) ? new URL(redirectTo).origin : null;
  return origin && isCorsAllowedOrigin(origin) ? origin : MAIN_URL;
}

/** Whoever is on their way to open a school came to log in, and is no student, parent or guest of one. */
export function isOpeningSchool(redirectTo: string | null): boolean {
  const next =
    redirectTo && URL.canParse(redirectTo) ? new URL(redirectTo).searchParams.get("next") : null;

  return /^(?:\/[a-z]{2})?\/new(?:\?|$)/u.test(next ?? "");
}

/** The schools app on its own domain, a preview or a checkout. `getReturnAppUrl` said the address is ours. */
export function isSchoolsApp(appUrl: string): boolean {
  const { hostname } = new URL(appUrl);
  return hostname.startsWith("zoonk-schools-") || hostname.split(".").includes("schools");
}
