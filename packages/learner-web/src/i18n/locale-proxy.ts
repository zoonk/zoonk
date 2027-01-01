import createMiddleware from "next-intl/middleware";
import { type NextRequest, type NextResponse } from "next/server";
import { routing } from "./routing";

const DEFAULT_PREFIX = `/${routing.defaultLocale}`;

/**
 * Opens each address in its own language, or, when it names none, in the one the reader picked and then their
 * browser's. `/en/…` stays as it's written, so a reader who picked English isn't sent to their browser's.
 */
export function createLocaleProxy() {
  // Each page names its own address in every language.
  const inReadersLanguage = createMiddleware({ ...routing, alternateLinks: false });

  const asWritten = createMiddleware({
    ...routing,
    alternateLinks: false,
    localeCookie: false,
    localePrefix: "always",
  });

  return (request: NextRequest): { isExplicit: boolean; response: NextResponse } => {
    const { pathname } = request.nextUrl;
    const isExplicit = pathname === DEFAULT_PREFIX || pathname.startsWith(`${DEFAULT_PREFIX}/`);
    const response = (isExplicit ? asWritten : inReadersLanguage)(request);

    // It would save the language whenever a page opens in another one, and only `rememberLocale` may. That's the one
    // cookie it sets.
    response.headers.delete("set-cookie");
    response.headers.delete("x-middleware-set-cookie");

    return { isExplicit, response };
  };
}
