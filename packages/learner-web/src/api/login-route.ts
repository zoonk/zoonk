import "server-only";
import { readLoginError, startOneTimeTokenLogin } from "@zoonk/core/auth/ott-login-route";
import { getSafeAppRelativePath } from "@zoonk/core/auth/ott-redirect";
import { getSupportedLocaleFromLanguage } from "@zoonk/utils/locale";
import { type NextRequest } from "next/server";
import { getPathname } from "../i18n/navigation";

/** Sends somebody to sign in on Zoonk's own address, and then to the page the link names or to `home`. */
export async function startAppLogin({
  home,
  params,
  request,
}: {
  home: string;
  params: Promise<{ lang: string }>;
  request: NextRequest;
}): Promise<Response> {
  const { lang } = await params;
  const locale = getSupportedLocaleFromLanguage(lang);
  const { searchParams } = request.nextUrl;

  const next =
    getSafeAppRelativePath(searchParams.get("next")) ?? getPathname({ href: home, locale });

  return startOneTimeTokenLogin({
    callbackPath: `/auth/callback?next=${encodeURIComponent(next)}`,
    error: readLoginError(searchParams),
    locale,
    request,
  });
}
