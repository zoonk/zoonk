"use client";

import { type ComponentType, createContext, use } from "react";

/**
 * Pages that some apps have, others leave to another site and a few don't offer at all, by where
 * each one is. A page left out is never linked to.
 */
export type SitePlace =
  | "aboutYou"
  | "activity"
  | "brands"
  | "certificates"
  | "courses"
  | "energy"
  | "howYouLearn"
  | "level"
  | "memory"
  | "mindMaps"
  | "patterns"
  | "pricing"
  | "profile"
  | "score"
  | "stats"
  | "subscription"
  | "support";

/** What the learner's screens need from the app that serves them. */
export type LearnerSite = {
  /** The mark on the link home, at the size its class gives it. */
  logo: ComponentType<{ className?: string }>;
  homeHref: string;
  name: string;
  /** What a missing page offers to look for what it was; nothing when left out. */
  notFoundSearch?: ComponentType;
  /** The policy the visitor is asked to agree with. */
  privacyHref: string;
  places: Partial<Record<SitePlace, string>>;
  /** Loads the lesson player ahead of a tap on a written lesson. */
  preloadLessonPlayer: () => void;
  /** Loads Today ahead of a tap that goes back to it. */
  preloadToday: () => void;
  /** Where a learner past a limit subscribes. A site that sells no subscription leaves it out. */
  upgradeHref?: string;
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
