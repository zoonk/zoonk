import { LOCALE_COOKIE_MAX_AGE } from "@zoonk/learner-web/i18n/routing";
import { isSameOriginRequest } from "@zoonk/learner-web/lib/http/is-same-origin-request";
import { LOCALE_COOKIE, isValidLocale } from "@zoonk/utils/locale";
import { type NextRequest, NextResponse } from "next/server";

export function POST(request: NextRequest) {
  if (!isSameOriginRequest(request.headers)) {
    return new NextResponse(null, { status: 403 });
  }

  const locale = request.headers.get("X-Zoonk-Locale");

  if (!locale || !isValidLocale(locale)) {
    return new NextResponse(null, { status: 400 });
  }

  const response = new NextResponse(null, { status: 204 });

  response.cookies.set(LOCALE_COOKIE, locale, {
    httpOnly: true,
    maxAge: LOCALE_COOKIE_MAX_AGE,
    path: "/",
    sameSite: "lax",
    secure: request.nextUrl.protocol === "https:",
  });

  return response;
}
