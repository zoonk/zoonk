import { SectionPage } from "@zoonk/learner-web/components/learn/section-page";
import { LearnerClock } from "@zoonk/learner-web/components/learner/learner-clock";
import { LearnerSummarySeed } from "@zoonk/learner-web/components/learner/learner-summary-seed";
import { MENU_URLS } from "@zoonk/learner-web/lib/menu-urls";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { StatsNav } from "./_components/stats-nav";

export const metadata: Metadata = { robots: { follow: false, index: false } };

export default async function StatsLayout({ children }: LayoutProps<"/[lang]">) {
  const t = await getExtracted();

  return (
    <>
      <SectionPage
        hub={{ href: MENU_URLS.stats, title: t("Statistics") }}
        measure="list"
        nav={<StatsNav />}
      >
        <LearnerClock>{children}</LearnerClock>
      </SectionPage>
      <LearnerSummarySeed />
    </>
  );
}
