"use client";

import { CompanyMark } from "@zoonk/learn/company/company-mark";
import {
  type LearnerSite,
  LearnerSiteProvider,
  type SiteCompany,
} from "@zoonk/learner-web/components/learn/learner-site";
import { preloadLessonPlayer } from "@zoonk/learner-web/explain/lesson-player-code";
import { preloadToday } from "@zoonk/learner-web/today/today-client-code";
import { useMemo } from "react";

const ACCOUNT_SITE = "https://www.zoonk.com";

function toLearnerSite(company: SiteCompany): LearnerSite {
  const { color, logo, name } = company;

  function CompanyLogo({ className }: { className?: string }) {
    return <CompanyMark className={className} color={color} logo={logo} name={name} />;
  }

  return {
    company,
    homeHref: "/",
    logo: CompanyLogo,
    name,
    // The account covers every site, so its own pages stay on zoonk.com.
    places: {
      certificates: `${ACCOUNT_SITE}/certificates`,
      profile: `${ACCOUNT_SITE}/profile`,
      stats: `${ACCOUNT_SITE}/stats`,
      support: `${ACCOUNT_SITE}/support`,
    },
    preloadLessonPlayer,
    preloadToday,
    privacyHref: `${ACCOUNT_SITE}/privacy`,
  };
}

export function SiteProvider({
  children,
  company,
}: {
  children: React.ReactNode;
  company: SiteCompany;
}) {
  const site = useMemo(() => toLearnerSite(company), [company]);
  return <LearnerSiteProvider site={site}>{children}</LearnerSiteProvider>;
}
