import {
  getLoginReturnPath,
  getUsageDataSharing,
  readLoginError,
  startOneTimeTokenLogin,
} from "@zoonk/core/auth/ott-login-route";
import { getPathname } from "@zoonk/learner-web/i18n/navigation";
import { getSupportedLocaleFromLanguage } from "@zoonk/utils/locale";
import { type NextRequest } from "next/server";

export async function GET(request: NextRequest, { params }: RouteContext<"/[lang]/login">) {
  const { lang } = await params;
  const locale = getSupportedLocaleFromLanguage(lang);
  const nextPath = getLoginReturnPath(request) ?? getPathname({ href: "/today", locale });

  return startOneTimeTokenLogin({
    callbackPath: `/auth/callback?next=${encodeURIComponent(nextPath)}`,
    error: readLoginError(request.nextUrl.searchParams),
    locale,
    request,
    shareUsageData: getUsageDataSharing(request),
  });
}
