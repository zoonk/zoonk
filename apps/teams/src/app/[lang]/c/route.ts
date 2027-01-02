import {
  LAST_COMPANY_COOKIE,
  MY_COMPANY_PATH,
  NEW_COMPANY_PATH,
  WAITING_PATH,
  getCompanyPath,
  getLeftPath,
} from "@/lib/company-paths";
import { getBrowserOrigin } from "@zoonk/core/auth/ott-login-route";
import { type MyCompanies, getMyCompanies } from "@zoonk/core/teams/company/my-companies";
import { findLastLeft } from "@zoonk/core/teams/leaving/see-left";
import { getPathname } from "@zoonk/learner-web/i18n/navigation";
import { getLoginPath } from "@zoonk/learner-web/lib/auth/login-href";
import { getSupportedLocaleFromLanguage } from "@zoonk/utils/locale";
import { type NextRequest } from "next/server";

/** For whoever is in no company now. */
async function findElsewhere({ waiting }: MyCompanies): Promise<string> {
  if (waiting.length > 0) {
    return WAITING_PATH;
  }

  const left = await findLastLeft();
  return left ? getLeftPath(left) : NEW_COMPANY_PATH;
}

export async function GET(request: NextRequest, { params }: RouteContext<"/[lang]/c">) {
  const [{ lang }, mine] = await Promise.all([params, getMyCompanies()]);
  const locale = getSupportedLocaleFromLanguage(lang);
  const last = request.cookies.get(LAST_COMPANY_COOKIE)?.value;

  const company =
    mine?.companies.find(({ address }) => address === last) ?? mine?.companies.at(0) ?? null;

  const path = mine
    ? getPathname({
        href: company ? getCompanyPath(company.address) : await findElsewhere(mine),
        locale,
      })
    : getLoginPath({ locale, next: MY_COMPANY_PATH });

  return new Response(null, {
    headers: {
      "Cache-Control": "no-store",
      Location: new URL(path, getBrowserOrigin(request)).href,
    },
    status: 307,
  });
}
