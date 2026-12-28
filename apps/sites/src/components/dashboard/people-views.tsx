"use client";

import { type PeopleList, type PeopleView } from "@zoonk/core/brands/people/list-brand-people";
import { PageTab, PageTabs } from "@zoonk/learn/_components/page-tabs";
import { useExtracted } from "next-intl";

/** The view of who works at the company, which its public page shows too. */
export const WORK_HERE = "team-page";

/** A view nobody is in yet stays out until someone is. */
export function PeopleViews({
  counts,
  unnamed,
  view,
  workHere,
}: Pick<PeopleList, "counts" | "unnamed"> & {
  view: PeopleView | typeof WORK_HERE;
  /** How many work here, by what they say. Null for whoever can't answer about them. */
  workHere: number | null;
}) {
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
    (entry) =>
      entry.view === view ||
      counts[entry.view] > 0 ||
      // Who learns without a name to show is still somebody.
      (entry.view === "everyone" && unnamed > 0),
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
      {workHere !== null && (workHere > 0 || view === WORK_HERE) && (
        <PageTab
          count={workHere}
          current={view === WORK_HERE}
          href={`/dashboard/people?show=${WORK_HERE}`}
        >
          {t({
            description:
              "The tab with the people who say on their own page that they work, or worked, at the company.",
            message: "Work here",
          })}
        </PageTab>
      )}
    </PageTabs>
  );
}
