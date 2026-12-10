"use client";

import { GenerationTimelineDescription } from "@zoonk/ui/components/generation-timeline";
import { useExtracted } from "next-intl";
import { Page, PageHeader, PageHeaderContent, PageTitle } from "../_components/page";
import { type GenerationRun } from "../generation/generation-run";
import { GenerationWait } from "../generation/generation-wait";
import { useRefreshUntilShown } from "../generation/use-refresh-until-shown";

export function TodayPreparing({
  banner = null,
  goalTitle,
  onRefresh,
  run,
}: {
  banner?: React.ReactNode;
  goalTitle: string;
  onRefresh: () => void;
  run: GenerationRun;
}) {
  const t = useExtracted();

  useRefreshUntilShown({ refresh: onRefresh, status: run.status });

  return (
    <Page data-slot="today-preparing">
      {banner}
      <PageHeader>
        <PageHeaderContent>
          <PageTitle>{t("Today")}</PageTitle>
        </PageHeaderContent>
      </PageHeader>

      <section className="max-w-column flex w-full flex-col gap-8">
        <GenerationWait kind="firstLesson" run={run}>
          <h2 className="text-reading leading-snug font-semibold wrap-break-word">
            {t("Building your {goal} plan", { goal: goalTitle })}
          </h2>
          <GenerationTimelineDescription>
            {t("It takes a minute or two. Your first lessons open here as soon as they're ready.")}
          </GenerationTimelineDescription>
        </GenerationWait>
      </section>
    </Page>
  );
}
