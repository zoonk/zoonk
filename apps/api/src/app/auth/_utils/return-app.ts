import "server-only";
import { isCorsAllowedOrigin } from "@zoonk/utils/origin";
import { MAIN_URL } from "@zoonk/utils/url";
import { getReturnPageUrl } from "./auth-redirect";

/** The page a sign-in comes back to, with the language it starts with. */
function getNextPage(redirectTo: string | null): string {
  return redirectTo && URL.canParse(redirectTo)
    ? (new URL(redirectTo).searchParams.get("next") ?? "")
    : "";
}

/** The app that started the sign-in, in the language the person was reading it in. */
export function getReturnAppUrl(redirectTo: string | null): string {
  const origin = redirectTo && URL.canParse(redirectTo) ? new URL(redirectTo).origin : null;

  if (!origin || !isCorsAllowedOrigin(origin)) {
    return MAIN_URL;
  }

  const [language = ""] = /^\/[a-z]{2}(?=[/?]|$)/u.exec(getNextPage(redirectTo)) ?? [];
  return `${origin}${language}`;
}

const isNext = (redirectTo: string | null, page: "join" | "join|new") =>
  new RegExp(`^(?:/[a-z]{2})?/(?:${page})(?:\\?|$)`, "u").test(getNextPage(redirectTo));

/** Whoever is on their way to open a school, or was invited to one, only came to log in. */
export function isOnTheirWay(redirectTo: string | null): boolean {
  return isNext(redirectTo, "join|new");
}

/** The school that invited them wrote their name already. */
export function isInvited(redirectTo: string | null): boolean {
  return isNext(redirectTo, "join");
}

/** Before signing in: the page they were on, with what they typed there, or else the app. */
export function getWayBack(redirectTo: string | null): string {
  return (isOnTheirWay(redirectTo) && getReturnPageUrl(redirectTo)) || getReturnAppUrl(redirectTo);
}

/** The schools app on its own domain, a preview or a checkout. `getReturnAppUrl` said the address is ours. */
export function isSchoolsApp(appUrl: string): boolean {
  const { hostname } = new URL(appUrl);
  return hostname.startsWith("zoonk-schools-") || hostname.split(".").includes("schools");
}

/** A sign-in that goes back to the schools app. Nobody has a public page there, so nobody needs a username. */
export function isSchoolReturn(redirectTo: string | null): boolean {
  return isSchoolsApp(getReturnAppUrl(redirectTo));
}
