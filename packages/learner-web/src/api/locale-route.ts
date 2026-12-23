import { LOCALE_COOKIE, isValidLocale } from "@zoonk/utils/locale";
import { type NextRequest, NextResponse } from "next/server";
import { LOCALE_COOKIE_MAX_AGE } from "../i18n/routing";
import { isSameOriginRequest } from "../lib/http/is-same-origin-request";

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
