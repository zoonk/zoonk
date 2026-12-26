import { MY_COMPANY_PATH } from "@/lib/company-paths";
import { readLoginError, startOneTimeTokenLogin } from "@zoonk/core/auth/ott-login-route";
import { getSafeAppRelativePath } from "@zoonk/core/auth/ott-redirect";
import { getPathname } from "@zoonk/learner-web/i18n/navigation";
import { getSupportedLocaleFromLanguage } from "@zoonk/utils/locale";
import { type NextRequest } from "next/server";

export async function GET(request: NextRequest, { params }: RouteContext<"/[lang]/login">) {
  const { lang } = await params;
  const locale = getSupportedLocaleFromLanguage(lang);
  const { searchParams } = request.nextUrl;

  const next =
    getSafeAppRelativePath(searchParams.get("next")) ??
    getPathname({ href: MY_COMPANY_PATH, locale });

  return startOneTimeTokenLogin({
    callbackPath: `/auth/callback?next=${encodeURIComponent(next)}`,
    error: readLoginError(searchParams),
    locale,
    request,
  });
}
