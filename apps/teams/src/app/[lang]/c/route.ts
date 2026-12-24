import {
  LAST_COMPANY_COOKIE,
  MY_COMPANY_PATH,
  NEW_COMPANY_PATH,
  WAITING_PATH,
  getCompanyPath,
} from "@/lib/company-paths";
import { getBrowserOrigin } from "@zoonk/core/auth/ott-login-route";
import { getMyCompanies } from "@zoonk/core/teams/company/my-companies";
import { getPathname } from "@zoonk/learner-web/i18n/navigation";
import { getLoginPath } from "@zoonk/learner-web/lib/auth/login-href";
import { getSupportedLocaleFromLanguage } from "@zoonk/utils/locale";
import { type NextRequest } from "next/server";

/** Opens the company somebody had last, or their first one by name. */
export async function GET(request: NextRequest, { params }: RouteContext<"/[lang]/c">) {
  const [{ lang }, mine] = await Promise.all([params, getMyCompanies()]);
  const locale = getSupportedLocaleFromLanguage(lang);
  const last = request.cookies.get(LAST_COMPANY_COOKIE)?.value;

  const company =
    mine?.companies.find(({ address }) => address === last) ?? mine?.companies.at(0) ?? null;

  const fallback = mine && mine.waiting.length > 0 ? WAITING_PATH : NEW_COMPANY_PATH;

  const signedIn = getPathname({
    href: company ? getCompanyPath(company.address) : fallback,
    locale,
  });

  const path = mine ? signedIn : getLoginPath({ locale, next: MY_COMPANY_PATH });

  return new Response(null, {
    headers: {
      "Cache-Control": "no-store",
      Location: new URL(path, getBrowserOrigin(request)).href,
    },
    status: 307,
  });
}
