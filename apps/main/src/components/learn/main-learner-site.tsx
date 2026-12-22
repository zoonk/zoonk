"use client";

import { SiteLogo } from "@/components/public/site-logo";
import {
  type LearnerSite,
  LearnerSiteProvider,
} from "@zoonk/learner-web/components/learn/learner-site";
import { preloadLessonPlayer } from "@zoonk/learner-web/explain/lesson-player-code";
import { getMenu } from "@zoonk/learner-web/lib/menu";
import { preloadToday } from "@zoonk/learner-web/today/today-client-code";
import { BRAND_NAME } from "@zoonk/utils/brand";
import dynamic from "next/dynamic";

const NotFoundSearch = dynamic(() =>
  import("@/components/public/not-found-search").then((module) => module.NotFoundSearch),
);

const MAIN_SITE: LearnerSite = {
  homeHref: "/",
  logo: SiteLogo,
  name: BRAND_NAME,
  notFoundSearch: NotFoundSearch,
  places: {
    activity: getMenu("activity").url,
    certificates: getMenu("certificates").url,
    courses: getMenu("courses").url,
    energy: getMenu("energy").url,
    level: getMenu("level").url,
    patterns: getMenu("patterns").url,
    pricing: getMenu("pricing").url,
    score: getMenu("score").url,
    stats: getMenu("stats").url,
    subscription: getMenu("subscription").url,
    support: getMenu("support").url,
  },
  preloadLessonPlayer,
  preloadToday,
  privacyHref: "/privacy",
  upgradeHref: getMenu("subscription").url,
};

export function MainLearnerSite({ children }: { children: React.ReactNode }) {
  return <LearnerSiteProvider site={MAIN_SITE}>{children}</LearnerSiteProvider>;
}
