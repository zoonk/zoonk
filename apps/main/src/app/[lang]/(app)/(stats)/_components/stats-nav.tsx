"use client";

import { SectionNav } from "@zoonk/learner-web/components/learn/section-nav";
import { useStatsPages } from "@zoonk/learner-web/frame/stats-pages";
import { getMenu } from "@zoonk/learner-web/lib/menu";
import { useExtracted } from "next-intl";

export function StatsNav() {
  const t = useExtracted();
  const pages = useStatsPages();

  return (
    <SectionNav
      items={[
        { label: t("Overview"), url: getMenu("stats").url },
        ...pages.map((page) => ({ label: page.label, url: getMenu(page.menu).url })),
      ]}
      label={t("Your stats")}
    />
  );
}
