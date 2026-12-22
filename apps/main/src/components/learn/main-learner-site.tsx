"use client";

import { preloadToday } from "@/app/[lang]/(app)/(learn)/today/today-client-code";
import { preloadLessonPlayer } from "@/app/[lang]/explain/[goalId]/lesson-player-code";
import {
  type LearnerSite,
  LearnerSiteProvider,
} from "@zoonk/learner-web/components/learn/learner-site";

const MAIN_SITE: LearnerSite = { preloadLessonPlayer, preloadToday, upgradeHref: "/subscription" };

export function MainLearnerSite({ children }: { children: React.ReactNode }) {
  return <LearnerSiteProvider site={MAIN_SITE}>{children}</LearnerSiteProvider>;
}
