"use client";

import {
  type LearnerSite,
  LearnerSiteProvider,
  type SiteCompany,
} from "@zoonk/learner-web/components/learn/learner-site";
import { CompanyMark } from "@zoonk/ui/components/company-mark";
import { MAIN_URL } from "@zoonk/utils/url";
import { useMemo } from "react";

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
      certificates: `${MAIN_URL}/certificates`,
      profile: `${MAIN_URL}/profile`,
      stats: `${MAIN_URL}/stats`,
      support: `${MAIN_URL}/support`,
    },
    privacyHref: `${MAIN_URL}/privacy`,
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
