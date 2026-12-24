import { NEW_COMPANY_PATH } from "@/lib/company-paths";
import { NEED_PARAM } from "@/lib/site-paths";
import { getBrowserOrigin } from "@zoonk/core/auth/ott-login-route";
import { getPathname } from "@zoonk/learner-web/i18n/navigation";
import { getSupportedLocaleFromLanguage } from "@zoonk/utils/locale";
import { type NextRequest } from "next/server";

const TEMPORARY = 307;

/** Where every "Start" of the public pages leads, with what somebody typed in the box. */
export async function GET(request: NextRequest, { params }: RouteContext<"/[lang]/start">) {
  const { lang } = await params;
  const need = request.nextUrl.searchParams.get(NEED_PARAM);

  const path = getPathname({
    href: { pathname: NEW_COMPANY_PATH, query: need ? { [NEED_PARAM]: need } : {} },
    locale: getSupportedLocaleFromLanguage(lang),
  });

  return Response.redirect(new URL(path, getBrowserOrigin(request)), TEMPORARY);
}
