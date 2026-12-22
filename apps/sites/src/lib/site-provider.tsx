"use client";

import {
  type LearnerSite,
  LearnerSiteProvider,
  type SiteCompany,
} from "@zoonk/learner-web/components/learn/learner-site";
import { CompanyMark } from "@zoonk/ui/components/company-mark";
import { openCommandPalette } from "@zoonk/ui/lib/command-palette-event";
import { SITE_URL } from "@zoonk/utils/url";
import { useMemo } from "react";

function toLearnerSite({
  company,
  searchable,
}: {
  company: SiteCompany;
  searchable: boolean;
}): LearnerSite {
  const { color, logo, name } = company;

  function CompanyLogo({ className }: { className?: string }) {
    return <CompanyMark className={className} color={color} logo={logo} name={name} />;
  }

  return {
    allGoalsHref: `${SITE_URL}/plan`,
    company,
    homeHref: "/",
    logo: CompanyLogo,
    name,
    openSearch: searchable ? openCommandPalette : undefined,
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
  searchable,
}: {
  children: React.ReactNode;
  company: SiteCompany;
  /** Whether the page has its search, which opens on its products and lessons. */
  searchable: boolean;
}) {
  const site = useMemo(() => toLearnerSite({ company, searchable }), [company, searchable]);
  return <LearnerSiteProvider site={site}>{children}</LearnerSiteProvider>;
}
