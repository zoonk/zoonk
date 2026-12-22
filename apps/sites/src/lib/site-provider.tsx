"use client";

import {
  type LearnerSite,
  LearnerSiteProvider,
} from "@zoonk/learner-web/components/learn/learner-site";
import { ZoonkLogo } from "@zoonk/ui/components/zoonk-logo";
import { BRAND_NAME } from "@zoonk/utils/brand";

const ACCOUNT_SITE = "https://www.zoonk.com";

const nothingToPreload = () => null;

const SITE: LearnerSite = {
  homeHref: "/",
  logo: ZoonkLogo,
  name: BRAND_NAME,
  // The account covers every site, so its own pages stay on zoonk.com.
  places: {
    certificates: `${ACCOUNT_SITE}/certificates`,
    profile: `${ACCOUNT_SITE}/profile`,
    stats: `${ACCOUNT_SITE}/stats`,
    support: `${ACCOUNT_SITE}/support`,
  },
  preloadLessonPlayer: nothingToPreload,
  preloadToday: nothingToPreload,
  privacyHref: `${ACCOUNT_SITE}/privacy`,
};

export function SiteProvider({ children }: { children: React.ReactNode }) {
  return <LearnerSiteProvider site={SITE}>{children}</LearnerSiteProvider>;
}
