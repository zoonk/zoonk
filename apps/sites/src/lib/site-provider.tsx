"use client";

import {
  type LearnerSite,
  LearnerSiteProvider,
  type SiteCompany,
} from "@zoonk/learner-web/components/learn/learner-site";
import { CompanyMark } from "@zoonk/ui/components/company-mark";
import { SITE_URL } from "@zoonk/utils/url";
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
      certificates: `${SITE_URL}/certificates`,
      profile: `${SITE_URL}/profile`,
      stats: `${SITE_URL}/stats`,
      support: `${SITE_URL}/support`,
    },
    privacyHref: `${SITE_URL}/privacy`,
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
