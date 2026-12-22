"use client";

import {
  type LearnerSite,
  LearnerSiteProvider,
} from "@zoonk/learner-web/components/learn/learner-site";
import { ZoonkLogo } from "@zoonk/ui/components/zoonk-logo";
import { BRAND_NAME } from "@zoonk/utils/brand";

const nothingToPreload = () => null;

const SITE: LearnerSite = {
  homeHref: "/",
  logo: ZoonkLogo,
  name: BRAND_NAME,
  places: {},
  preloadLessonPlayer: nothingToPreload,
  preloadToday: nothingToPreload,
  upgradeHref: "https://www.zoonk.com/subscription",
};

export function SiteProvider({ children }: { children: React.ReactNode }) {
  return <LearnerSiteProvider site={SITE}>{children}</LearnerSiteProvider>;
}
