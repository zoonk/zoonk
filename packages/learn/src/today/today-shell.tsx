"use client";

import { useExtracted } from "next-intl";
import { Page, PageHeader, PageHeaderContent, PageTitle } from "../_components/page";
import { PageWithAside } from "../shell/learn-shell";
import { TODAY_ASIDE_CLASS, TODAY_MAIN_CLASS } from "./today-layout";

/**
 * Only what every Today has, in its place: the day's bar, rows, side cards and docked action all
 * depend on the learner's day, so drawing them would move or vanish when the day arrives (#3067).
 */
export function TodayShell() {
  const t = useExtracted();

  return (
    <PageWithAside
      aside={<div aria-hidden="true" />}
      asideClassName={TODAY_ASIDE_CLASS}
      asideLabel={t("Your progress")}
    >
      <Page>
        <div className={TODAY_MAIN_CLASS}>
          <PageHeader>
            <PageHeaderContent className="w-full">
              <PageTitle>{t("Today")}</PageTitle>
            </PageHeaderContent>
          </PageHeader>
        </div>
      </Page>
    </PageWithAside>
  );
}
