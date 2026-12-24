import { FreshVisit } from "@/components/app/fresh-visit";
import { NewCompany } from "@/components/company/new-company";
import { StepPage } from "@/components/steps/step-page";
import { NEW_COMPANY_PATH } from "@/lib/company-paths";
import { getRequestPlace } from "@/lib/request-place";
import { NEED_PARAM } from "@/lib/site-paths";
import { getVisit } from "@/lib/visit";
import { getCompanyStart } from "@zoonk/core/teams/company/company-start";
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

/** Whoever has no account makes one and comes back here: no page of ours stands in between. */
async function Start({ searchParams }: Pick<Props, "searchParams">) {
  const [query, start, place, locale, visit] = await Promise.all([
    searchParams,
    getCompanyStart(),
    getRequestPlace(),
    getAppLocale(),
    getVisit(),
  ]);

  const typed = query[NEED_PARAM];
  const need = typeof typed === "string" ? typed : (visit?.need ?? null);

  if (!start) {
    const next = { pathname: NEW_COMPANY_PATH, query: need ? { [NEED_PARAM]: need } : {} };
    return redirect({ href: loginHref({ locale, next }), locale });
  }

  return (
    <FreshVisit>
      <NewCompany language={locale} need={need} place={place} start={start} />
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
