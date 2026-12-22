"use client";

import {
  type LearnerSite,
  LearnerSiteProvider,
} from "@zoonk/learner-web/components/learn/learner-site";
import { MENU_URLS } from "@zoonk/learner-web/lib/menu-urls";
import { SiteLogo } from "@zoonk/ui/components/site-logo";
import { openCommandPalette } from "@zoonk/ui/lib/command-palette-event";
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
  openSearch: openCommandPalette,
  places: {
    aboutYou: MENU_URLS.aboutYou,
    activity: MENU_URLS.activity,
    brands: MENU_URLS.brands,
    certificates: MENU_URLS.certificates,
    courses: MENU_URLS.courses,
    energy: MENU_URLS.energy,
    howYouLearn: MENU_URLS.howYouLearn,
    level: MENU_URLS.level,
    memory: MENU_URLS.memory,
    mindMaps: MENU_URLS.mindMaps,
    patterns: MENU_URLS.patterns,
    pricing: MENU_URLS.pricing,
    profile: MENU_URLS.profile,
    score: MENU_URLS.score,
    stats: MENU_URLS.stats,
    subscription: MENU_URLS.subscription,
    support: MENU_URLS.support,
  },
  privacyHref: "/privacy",
  upgradeHref: MENU_URLS.subscription,
};

export function MainLearnerSite({ children }: { children: React.ReactNode }) {
  return <LearnerSiteProvider site={MAIN_SITE}>{children}</LearnerSiteProvider>;
}
