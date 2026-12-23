"use client";

import { type PeopleList, type PeopleView } from "@zoonk/core/brands/people/list-brand-people";
import { PageTab, PageTabs } from "@zoonk/learn/_components/page-tabs";
import { useExtracted } from "next-intl";

/** Everyone and followers always show; a view nobody is in yet stays out until someone is. */
export function PeopleViews({ counts, view }: Pick<PeopleList, "counts" | "view">) {
  const t = useExtracted();

  const views: { label: string; view: PeopleView }[] = [
    { label: t("Everyone"), view: "everyone" },
    {
      label: t({
        description:
          "The tab with the people who follow the company, beside “Everyone” and “Your team”. Not subscribers.",
        message: "Followers",
      }),
      view: "following",
    },
    { label: t("Your team"), view: "team" },
    { label: t("Preparing for a job"), view: "jobs" },
  ];

  const shown = views.filter(
    (entry) => entry.view === view || entry.view === "everyone" || counts[entry.view] > 0,
  );

  return (
    <PageTabs label={t("People")}>
      {shown.map((entry) => (
        <PageTab
          count={counts[entry.view]}
          current={entry.view === view}
          href={
            entry.view === "everyone" ? "/dashboard/people" : `/dashboard/people?show=${entry.view}`
          }
          key={entry.view}
        >
          {entry.label}
        </PageTab>
      ))}
    </PageTabs>
  );
}
