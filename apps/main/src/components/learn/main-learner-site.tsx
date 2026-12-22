"use client";

import {
  type LearnerSite,
  LearnerSiteProvider,
} from "@zoonk/learner-web/components/learn/learner-site";
import { preloadLessonPlayer } from "@zoonk/learner-web/explain/lesson-player-code";
import { getMenu } from "@zoonk/learner-web/lib/menu";
import { preloadToday } from "@zoonk/learner-web/today/today-client-code";
import { SiteLogo } from "@zoonk/ui/components/site-logo";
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
    aboutYou: getMenu("aboutYou").url,
    activity: getMenu("activity").url,
    brands: getMenu("brands").url,
    certificates: getMenu("certificates").url,
    courses: getMenu("courses").url,
    energy: getMenu("energy").url,
    howYouLearn: getMenu("howYouLearn").url,
    level: getMenu("level").url,
    memory: getMenu("memory").url,
    mindMaps: getMenu("mindMaps").url,
    patterns: getMenu("patterns").url,
    pricing: getMenu("pricing").url,
    profile: getMenu("profile").url,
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
