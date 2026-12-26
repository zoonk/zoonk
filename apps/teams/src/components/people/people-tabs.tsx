"use client";

import { getCompanyPath } from "@/lib/company-paths";
import { PageTab, PageTabs } from "@zoonk/learn/_components/page-tabs";
import { useExtracted } from "next-intl";

export function PeopleTabs({
  company,
  current,
  people,
  teams,
}: {
  company: string;
  current: "people" | "teams";
  people: number;
  teams: number;
}) {
  const t = useExtracted();

  return (
    <PageTabs label={t({ id: "coworkers", message: "People" })}>
      <PageTab
        count={people}
        current={current === "people"}
        href={getCompanyPath(company, "/people")}
      >
        {t({ description: "Tab: everybody at a company.", message: "Everyone" })}
      </PageTab>
      <PageTab
        count={teams}
        current={current === "teams"}
        href={getCompanyPath(company, "/people/teams")}
      >
        {t({ description: "Tab: the teams people of a company are in.", message: "Teams" })}
      </PageTab>
    </PageTabs>
  );
}
