"use client";

import { type BrandProfile } from "@zoonk/core/brands/directory/contract";
import {
  LearnerSiteProvider,
  useLearnerSite,
} from "@zoonk/learner-web/components/learn/learner-site";

const NO_DASHBOARD = Promise.resolve(null);

/** A company's step on zoonk.com wears its mark, which leads back to its public page here. */
export function CompanyScreen({
  children,
  company,
}: {
  children: React.ReactNode;
  company: Pick<BrandProfile, "color" | "logo" | "name" | "slug">;
}) {
  const site = useLearnerSite();

  return (
    <LearnerSiteProvider
      site={{
        ...site,
        company: { ...company, dashboardHref: NO_DASHBOARD, languages: [], pages: [] },
        homeHref: `/b/${company.slug}`,
      }}
    >
      {children}
    </LearnerSiteProvider>
  );
}
