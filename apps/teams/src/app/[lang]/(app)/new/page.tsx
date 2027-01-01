import { FreshVisit } from "@/components/app/fresh-visit";
import { NewCompany } from "@/components/company/new-company";
import { StepPage } from "@/components/steps/step-page";
import { MY_COMPANY_PATH, NEW_COMPANY_PATH, isForAnother } from "@/lib/company-paths";
import { findGivingCompany } from "@/lib/giving-company";
import { getRequestPlace } from "@/lib/request-place";
import { NEED_PARAM, START_PATH, type SitePath } from "@/lib/site-paths";
import { getVisit } from "@/lib/visit";
import { getCompanyStart } from "@zoonk/core/teams/company/company-start";
import { getMyCompanies } from "@zoonk/core/teams/company/my-companies";
import { findPickedState } from "@zoonk/core/teams/try/match-need";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { redirect } from "@zoonk/learner-web/i18n/navigation";
import { loginHref } from "@zoonk/learner-web/lib/auth/login-href";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/new">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();

  return {
    title: t({ description: "Title of the page that opens a company.", message: "Your company" }),
  };
}

const NO_COMPANY_PATH = "/courses" satisfies SitePath;

/** The site's first page and `/c` send whoever is logged in with no company here, so neither is a way back for them. */
function getWayBack({ hasCompany, need }: { hasCompany: boolean; need: string | null }): string {
  if (need) {
    return `${START_PATH}?${NEED_PARAM}=${encodeURIComponent(need)}`;
  }

  return hasCompany ? MY_COMPANY_PATH : NO_COMPANY_PATH;
}

/** The state somebody picked with their course comes before the one their connection seems to be in. */
function toPickedPlace(here: Awaited<ReturnType<typeof getRequestPlace>>, need: string | null) {
  const picked = need ? findPickedState(need) : null;
  const isHere = picked?.country === here.country && picked.region === here.region;
  return picked && !isHere ? { ...picked, city: null } : here;
}

async function Start({ searchParams }: Pick<Props, "searchParams">) {
  const [query, start, place, locale, visit, mine, running] = await Promise.all([
    searchParams,
    getCompanyStart(),
    getRequestPlace(),
    getAppLocale(),
    getVisit(),
    getMyCompanies(),
    findGivingCompany(),
  ]);

  const typed = query[NEED_PARAM];
  const need = typeof typed === "string" ? typed : (visit?.need ?? null);

  if (!start) {
    const next = { pathname: NEW_COMPANY_PATH, query: need ? { [NEED_PARAM]: need } : {} };
    return redirect({ href: loginHref({ locale, next }), locale });
  }

  return (
    <FreshVisit>
      <NewCompany
        backHref={getWayBack({ hasCompany: Boolean(mine?.companies.length), need })}
        company={isForAnother(query) || start.listed.length > 0 ? null : (running?.address ?? null)}
        language={locale}
        need={need}
        place={toPickedPlace(place, need)}
        start={start}
      />
    </FreshVisit>
  );
}

export default function NewCompanyPage({ searchParams }: Props) {
  return (
    <Suspense fallback={<StepPage title="" />}>
      <Start searchParams={searchParams} />
    </Suspense>
  );
}
