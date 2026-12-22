"use client";

import { createContext, use } from "react";

/** What the learner's screens need from the app that serves them. */
export type LearnerSite = {
  /** Loads the lesson player ahead of a tap on a written lesson. */
  preloadLessonPlayer: () => void;
  /** Loads Today ahead of a tap that goes back to it. */
  preloadToday: () => void;
  /** Where a learner past a limit goes for more. */
  upgradeHref: string;
};

const LearnerSiteContext = createContext<LearnerSite | null>(null);

export function LearnerSiteProvider({
  children,
  site,
}: {
  children: React.ReactNode;
  site: LearnerSite;
}) {
  return <LearnerSiteContext value={site}>{children}</LearnerSiteContext>;
}

export function useLearnerSite(): LearnerSite {
  const site = use(LearnerSiteContext);

  if (!site) {
    throw new Error("Learner screens need a LearnerSiteProvider around them.");
  }

  return site;
}
