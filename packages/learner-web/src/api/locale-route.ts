import { setMessageLanguage } from "@zoonk/core/users/set-message-language";
import { safeAsync } from "@zoonk/utils/error";
import { LOCALE_COOKIE, isValidLocale } from "@zoonk/utils/locale";
import { reportFailure } from "@zoonk/utils/logger";
import { type NextRequest, NextResponse } from "next/server";
import { LOCALE_COOKIE_MAX_AGE } from "../i18n/routing";
import { isSameOriginRequest } from "../lib/http/is-same-origin-request";

/** Every web language switch saves here. The choice itself is kept even when the messages' language isn't. */
export async function POST(request: NextRequest) {
  if (!isSameOriginRequest(request.headers)) {
    return new NextResponse(null, { status: 403 });
  }

  const locale = request.headers.get("X-Zoonk-Locale");

  if (!locale || !isValidLocale(locale)) {
    return new NextResponse(null, { status: 400 });
  }

  const { error } = await safeAsync(() => setMessageLanguage({ locale }));

  if (error) {
    reportFailure("Message language not saved", { error });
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
