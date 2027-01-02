import { LOCALE_HEADER } from "@zoonk/learner-web/i18n/routing";
import { proxyApiRequest } from "@zoonk/learner-web/lib/api/api-proxy";
import { DEFAULT_LOCALE, isValidLocale } from "@zoonk/utils/locale";
import { type NextRequest, NextResponse } from "next/server";
import { getPersonPathname } from "./lib/people/person-path";

/** A Server Action can't read its page's address, so it's told the language there. */
function nameActionLanguage({ headers, nextUrl }: NextRequest) {
  if (!headers.has("next-action")) {
    return;
  }

  const [, language = ""] = nextUrl.pathname.split("/");
  const named = new Headers(headers);
  named.set(LOCALE_HEADER, isValidLocale(language) ? language : DEFAULT_LOCALE);
  return { request: { headers: named } };
}

/**
 * Only what a rule can't decide: every run is billed, even in front of a stored page, so
 * `page-routes.ts` has the rest. It reads only the request, since Vercel runs it in every region, far
 * from the database.
 */
export default async function proxy(request: NextRequest) {
  if (request.nextUrl.pathname.startsWith("/v1")) {
    return proxyApiRequest(request);
  }

  const person = getPersonPathname(request);
  const action = nameActionLanguage(request);

  if (!person) {
    return NextResponse.next(action);
  }

  const url = request.nextUrl.clone();
  url.pathname = person;
  return NextResponse.rewrite(url, action);
}

/** Next.js reads this without running it, so the languages are written out. */
export const config = {
  matcher: [
    "/v1/:path*",
    "/(@.+)",
    "/:language(en|es|pt|fr|de|it|ja|ko|tr|pl)/(@.+)",
    { has: [{ key: "next-action", type: "header" }], source: "/:path*" },
  ],
};
