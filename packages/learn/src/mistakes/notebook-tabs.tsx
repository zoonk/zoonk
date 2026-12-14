"use client";

import { type MistakeListInput } from "@zoonk/core/mistakes/contract";
import { useExtracted } from "next-intl";
import { PageTab, PageTabs } from "../_components/page-tabs";

export type NotebookStatus = NonNullable<MistakeListInput["status"]>;

export function buildNotebookHref({
  notebook,
  offset,
  status,
}: {
  notebook: string;
  offset?: number;
  status: NotebookStatus;
}) {
  const params = new URLSearchParams([
    ...(status === "open" ? [] : [["status", status]]),
    ...(offset ? [["offset", String(offset)]] : []),
  ]);

  const query = params.toString();
  return query ? `${notebook}?${query}` : notebook;
}

export function NotebookTabs({
  notebookHref,
  status,
  unavailable,
}: {
  notebookHref: string;
  status: NotebookStatus;
  unavailable: number;
}) {
  const t = useExtracted();

  const tabs = [
    { label: t("To fix"), status: "open" as const },
    {
      label: t({
        description: "[notebook-tab] The tab listing mistakes the learner has fixed.",
        id: "fixedMistakesTab",
        message: "Fixed",
      }),
      status: "fixed" as const,
    },
    ...(unavailable > 0 || status === "unavailable"
      ? [{ label: t("Unavailable"), status: "unavailable" as const }]
      : []),
  ];

  return (
    <PageTabs data-slot="mistakes-tabs" label={t("Mistakes")}>
      {tabs.map((tab) => (
        <PageTab
          current={tab.status === status}
          href={buildNotebookHref({ notebook: notebookHref, status: tab.status })}
          key={tab.status}
        >
          {tab.label}
        </PageTab>
      ))}
    </PageTabs>
  );
}
