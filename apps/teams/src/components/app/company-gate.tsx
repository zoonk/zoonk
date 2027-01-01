import { openCompany } from "@/lib/open-company";
import { getOwnNotice } from "@/lib/reads";
import { type MyCompany } from "@zoonk/core/teams/company/my-companies";
import { LearnerClock } from "@zoonk/learner-web/components/learner/learner-clock";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";
import { NoticeRead } from "../settings/notice-gate";
import { WhatTheySee } from "../settings/what-they-see";
import { CompanyName } from "../steps/company-name";
import { StepPage } from "../steps/step-page";
import { CompanyProvider } from "./company-context";
import { LeadIn } from "./lead-in";
import { OpenInTheirs } from "./my-language";
import { RememberCompany } from "./remember-company";
import { SignInGate } from "./sign-in-gate";

async function NoticeFirst({ company }: { company: MyCompany }) {
  const [t, { askedByLaw, line, version }] = await Promise.all([
    getExtracted(),
    getOwnNotice(company.address),
  ]);

  return (
    <StepPage
      bar={<NoticeRead company={company.address} version={version} />}
      mark={<CompanyName {...company} />}
      title={t("Who sees what")}
      wide
    >
      <WhatTheySee askedByLaw={askedByLaw} company={company} isInTheWay line={line} />
    </StepPage>
  );
}

/**
 * Around a company's full screens: whoever works there gets it, and anybody else the answer of a company that
 * doesn't exist. Each page's own read checks again. In front of what somebody learns (a lesson, a practice), it shows
 * once what the company sees, and again when that changes. A paper to print is nobody's to learn.
 */
export async function CompanyGate({
  children,
  isTask = true,
  params,
}: {
  children: React.ReactNode;
  isTask?: boolean;
  params: Promise<{ company: string }>;
}) {
  const opening = openCompany(params);
  const opened = await opening;

  if (opened.status === "signedOut") {
    return <SignInGate />;
  }

  if (opened.status === "outside") {
    return <LeadIn />;
  }

  if (opened.status !== "open") {
    notFound();
  }

  const { current } = opened.company;

  if (current.language && current.language !== (await getAppLocale())) {
    return <OpenInTheirs language={current.language} />;
  }

  if (isTask && !current.hasReadNotice) {
    return <NoticeFirst company={current} />;
  }

  return (
    <CompanyProvider opening={opening}>
      <LearnerClock>{children}</LearnerClock>
      <RememberCompany address={current.address} />
    </CompanyProvider>
  );
}
