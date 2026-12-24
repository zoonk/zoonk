import "server-only";
import { isCorsAllowedOrigin } from "@zoonk/utils/origin";
import { MAIN_URL } from "@zoonk/utils/url";

export function getReturnAppUrl(redirectTo: string | null): string {
  const origin = redirectTo && URL.canParse(redirectTo) ? new URL(redirectTo).origin : null;
  return origin && isCorsAllowedOrigin(origin) ? origin : MAIN_URL;
}

/** The schools app on its own domain, a preview or a checkout. `getReturnAppUrl` said the address is ours. */
export function isSchoolsApp(appUrl: string): boolean {
  const { hostname } = new URL(appUrl);
  return hostname.startsWith("zoonk-schools-") || hostname.split(".").includes("schools");
}
