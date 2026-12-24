import { getHref } from "@/components/today/get-href";
import { FIRST_PATH, getCompanyPath } from "@/lib/company-paths";
import { getBrowserOrigin } from "@zoonk/core/auth/ott-login-route";
import { readOwn } from "@zoonk/core/teams/access/run-own-capability";
import { getMyCompanies } from "@zoonk/core/teams/company/my-companies";
import { seeToday } from "@zoonk/core/teams/today/see-today";
import { getPathname } from "@zoonk/learner-web/i18n/navigation";
import { getLoginPath } from "@zoonk/learner-web/lib/auth/login-href";
import { getSupportedLocaleFromLanguage } from "@zoonk/utils/locale";
import { type NextRequest } from "next/server";

/** The first lesson of what's already theirs, or their Today when there's none to open. */
async function findFirst(company: string): Promise<string> {
  const today = await readOwn(seeToday, { company, input: {} });

  const items =
    today.status === "ready" ? [...(today.data.month?.open ?? []), ...today.data.open] : [];

  const first = items.find(({ kind, nextLessonId }) => kind === "training" && nextLessonId);
  return (first && getHref(company, first)) ?? getCompanyPath(company);
}

/** Where somebody lands the moment they're in. */
export async function GET(
  request: NextRequest,
  { params }: RouteContext<"/[lang]/c/[company]/first">,
) {
  const [{ company, lang }, mine] = await Promise.all([params, getMyCompanies()]);
  const locale = getSupportedLocaleFromLanguage(lang);

  const path = mine
    ? getPathname({ href: await findFirst(company), locale })
    : getLoginPath({ locale, next: getCompanyPath(company, FIRST_PATH) });

  return new Response(null, {
    headers: {
      "Cache-Control": "no-store",
      Location: new URL(path, getBrowserOrigin(request)).href,
    },
    status: 307,
  });
}
