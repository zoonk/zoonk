"use client";

import {
  type LearnerSite,
  LearnerSiteProvider,
} from "@zoonk/learner-web/components/learn/learner-site";
import { ZoonkLogo } from "@zoonk/ui/components/zoonk-logo";
import { BRAND_NAME } from "@zoonk/utils/brand";
import { MAIN_URL } from "@zoonk/utils/url";

const SITE: LearnerSite = {
  homeHref: "/",
  logo: ZoonkLogo,
  name: BRAND_NAME,
  // The account covers every site, so its own pages stay on zoonk.com.
  places: {
    certificates: `${MAIN_URL}/certificates`,
    profile: `${MAIN_URL}/profile`,
    stats: `${MAIN_URL}/stats`,
    support: `${MAIN_URL}/support`,
  },
  privacyHref: `${MAIN_URL}/privacy`,
};

export function SiteProvider({ children }: { children: React.ReactNode }) {
  return <LearnerSiteProvider site={SITE}>{children}</LearnerSiteProvider>;
}
