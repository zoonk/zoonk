"use client";

import { type SupportedLocale } from "@zoonk/utils/locale";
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

/**
 * The company whose site this is. Its mark and name take the goal menu's place in the frame, and its
 * own pages the study pages'.
 */
export type SiteCompany = {
  color: string | null;
  /** The team's own place, or null for anyone else. Read with the page, so the frame never waits for it. */
  dashboardHref: Promise<string | null>;
  /** What its site is read in, its main language first. */
  languages: readonly SupportedLocale[];
  logo: string | null;
  name: string;
  pages: readonly CompanyPage[];
};

/** A company's own pages, each shown only when it has something on it. */
export type CompanyPage = "jobs" | "news" | "products";

/** What the learner's screens need from the app that serves them. */
export type LearnerSite = {
  /** Only on a company's site. */
  company?: SiteCompany;
  /** The mark on the link home, at the size its class gives it. */
  logo: ComponentType<{ className?: string }>;
  homeHref: string;
  name: string;
  /** What a missing page offers to look for what it was; nothing when left out. */
  notFoundSearch?: ComponentType;
  /** The policy the visitor is asked to agree with. */
  privacyHref: string;
  /** Opens the app's search. An app without one leaves it out, and no screen draws a way into it. */
  openSearch?: () => void;
  places: Partial<Record<SitePlace, string>>;
  /** Where a learner past a limit subscribes. A site that sells no subscription leaves it out. */
  upgradeHref?: string;
  /** Where all of someone's goals are, for a site that shows only its own. */
  allGoalsHref?: string;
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
