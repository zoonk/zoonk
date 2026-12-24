"use client";

import { LearnerFeedbackProvider } from "@zoonk/learner-web/components/feedback/learner-feedback-provider";
import { LearnerProvider } from "@zoonk/learner-web/components/learn/learner-provider";
import {
  type LearnerSite,
  LearnerSiteProvider,
  type SiteCompany,
} from "@zoonk/learner-web/components/learn/learner-site";
import { LearnerSpeechProvider } from "@zoonk/learner-web/components/speech/learner-speech-provider";
import { CompanyMark } from "@zoonk/ui/components/company-mark";
import { ZoonkLogo } from "@zoonk/ui/components/zoonk-logo";
import { openCommandPalette } from "@zoonk/ui/lib/command-palette-event";
import { SITE_URL } from "@zoonk/utils/url";
import { useMemo } from "react";

/** What stays on zoonk.com for every company, since the account covers all their sites. */
const ZOONK_PLACES = {
  allGoalsHref: `${SITE_URL}/plan`,
  places: {
    certificates: `${SITE_URL}/certificates`,
    profile: `${SITE_URL}/profile`,
    stats: `${SITE_URL}/stats`,
    support: `${SITE_URL}/support`,
  },
  privacyHref: `${SITE_URL}/privacy`,
} satisfies Partial<LearnerSite>;

function toLearnerSite({
  company,
  searchable,
}: {
  company: SiteCompany;
  searchable: boolean;
}): LearnerSite {
  const { color, logo, name } = company;

  function CompanyLogo({ className }: { className?: string }) {
    return <CompanyMark className={className} color={color} logo={logo} name={name} />;
  }

  return {
    ...ZOONK_PLACES,
    company,
    homeHref: "/",
    logo: CompanyLogo,
    name,
    openSearch: searchable ? openCommandPalette : undefined,
  };
}

export function SiteProvider({
  children,
  company,
  searchable,
}: {
  children: React.ReactNode;
  company: SiteCompany;
  /** Whether the page has its search, which opens on its products and lessons. */
  searchable: boolean;
}) {
  const site = useMemo(() => toLearnerSite({ company, searchable }), [company, searchable]);
  return <LearnerSiteProvider site={site}>{children}</LearnerSiteProvider>;
}

const TEAM_SITE: LearnerSite = {
  ...ZOONK_PLACES,
  homeHref: "/dashboard",
  logo: ZoonkLogo,
  name: "Zoonk",
};

/**
 * What a team's pages share with the learner's. It names no company, so a page's frame is in the
 * first HTML instead of waiting for whose dashboard it is.
 */
export function TeamSiteProvider({ children }: { children: React.ReactNode }) {
  return (
    <LearnerSiteProvider site={TEAM_SITE}>
      <LearnerProvider>
        <LearnerSpeechProvider>
          <LearnerFeedbackProvider>{children}</LearnerFeedbackProvider>
        </LearnerSpeechProvider>
      </LearnerProvider>
    </LearnerSiteProvider>
  );
}
