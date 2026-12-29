"use client";

import { SectionNav } from "@zoonk/learner-web/components/learn/section-nav";
import { useStatsPages } from "@zoonk/learner-web/frame/stats-pages";
import { MENU_URLS } from "@zoonk/learner-web/lib/menu-urls";
import { useExtracted } from "next-intl";

export function StatsNav() {
  const t = useExtracted();
  const pages = useStatsPages();

  return (
    <SectionNav
      items={[
        { label: t("Overview"), url: MENU_URLS.stats },
        ...pages.map((page) => ({ label: page.label, url: MENU_URLS[page.menu] })),
      ]}
      label={t("Your stats")}
    />
  );
}
