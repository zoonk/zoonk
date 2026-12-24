import { getOwnNotice } from "@/lib/reads";
import { type MyCompany, getMyCompanies } from "@zoonk/core/teams/company/my-companies";
import { LearnerClock } from "@zoonk/learner-web/components/learner/learner-clock";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { MAIN_URL } from "@zoonk/utils/url";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";
import { NoticeRead } from "../settings/notice-gate";
import { WhatTheySee } from "../settings/what-they-see";
import { CompanyName } from "../steps/company-name";
import { StepPage } from "../steps/step-page";
import { CompanyProvider } from "./company-context";
import { OpenInTheirs } from "./my-language";
import { RememberCompany } from "./remember-company";
import { SignInGate } from "./sign-in-gate";

async function NoticeFirst({ company }: { company: MyCompany }) {
  const [t, { line, version }] = await Promise.all([getExtracted(), getOwnNotice(company.address)]);

  return (
    <StepPage
      bar={<NoticeRead company={company.address} version={version} />}
      mark={<CompanyName {...company} />}
      title={t("Who sees what")}
      wide
    >
      <WhatTheySee companyName={company.name} line={line} />
    </StepPage>
  );
}

/**
 * Around every page of a company: whoever works there gets it, and anybody else the answer of a company that
 * doesn't exist. Each page's own read checks again. In front of a task (a lesson, a practice), it shows once what
 * the company sees, and again when that changes.
 */
export async function CompanyGate({
  children,
  isTask = true,
  params,
}: {
  children: React.ReactNode;
  /** False for the pages with the sidebar and the ones that only set things up. */
  isTask?: boolean;
  params: Promise<{ company: string }>;
}) {
  const [{ company: address }, mine] = await Promise.all([params, getMyCompanies()]);

  if (!mine) {
    return <SignInGate />;
  }

  const current = mine.companies.find((company) => company.address === address);

  if (!current) {
    notFound();
  }

  if (current.language && current.language !== (await getAppLocale())) {
    return <OpenInTheirs language={current.language} />;
  }

  if (isTask && !current.hasReadNotice) {
    return <NoticeFirst company={current} />;
  }

  const ownZoonkUrl = new URL("/login?next=%2Ftoday", MAIN_URL).toString();

  return (
    <CompanyProvider value={{ ...mine, current, ownZoonkUrl }}>
      <LearnerClock>{children}</LearnerClock>
      <RememberCompany address={address} />
    </CompanyProvider>
  );
}
