"use client";

import {
  type LearnerSite,
  LearnerSiteProvider,
} from "@zoonk/learner-web/components/learn/learner-site";

const nothingToPreload = () => null;

const SITE: LearnerSite = {
  preloadLessonPlayer: nothingToPreload,
  preloadToday: nothingToPreload,
  upgradeHref: "https://www.zoonk.com/subscription",
};

export function SiteProvider({ children }: { children: React.ReactNode }) {
  return <LearnerSiteProvider site={SITE}>{children}</LearnerSiteProvider>;
}
