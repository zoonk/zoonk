"use client";

import { type GoalPathView } from "@zoonk/core/goals/goal-contract";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { useFirstValue } from "@zoonk/ui/hooks/use-first-value";
import { useExtracted } from "next-intl";
import { EnterLink } from "../_components/enter-button";
import { Page } from "../_components/page";
import { StatusRegion } from "../_components/status-region";
import { usePressGuard } from "../_utils/use-press-guard";
import { type GenerationRun } from "../generation/generation-run";
import { useRefreshUntilShown } from "../generation/use-refresh-until-shown";
import { SetupStrip } from "../onboarding/steps/setup-strip";
import { NO_PLAN, getSetupWait } from "../onboarding/steps/setup-wait";
import { getFirstLesson, getRunStop } from "../onboarding/steps/wait-run";
import { SampleLessons } from "../sample-lessons/sample-lessons";
import { TodayPageHeader } from "./today-at-rest";

/** Today before the goal has a plan to study: lesson 1 once it's written, or what's on its way. */
export function TodayPreparing({
  banner = null,
  firstLesson,
  goalKind,
  lessonHref,
  onRefresh,
  run,
}: {
  banner?: React.ReactNode;
  /** As the page read it; the run says what changed since. */
  firstLesson: Parameters<typeof getFirstLesson>[0]["read"];
  goalKind: GoalPathView["kind"];
  lessonHref: (lessonId: string) => string;
  onRefresh: () => void;
  run: GenerationRun;
}) {
  const t = useExtracted();

  useRefreshUntilShown({ refresh: onRefresh, status: run.status });

  const wait = getSetupWait({
    firstLesson: getFirstLesson({ read: firstLesson, run }),
    plan: NO_PLAN,
    stop: getRunStop(run),
    tailor: false,
  });

  const opened = useFirstValue(wait.kind);
  const pressGuard = usePressGuard(wait.kind, { arrives: true });
  const isReady = wait.kind === "lessonReady";

  return (
    <Page data-slot="today-preparing">
      {banner}
      <TodayPageHeader title={t("Today")} />

      <section className="max-w-column flex w-full flex-col gap-8">
        <StatusRegion className="sr-only">
          {isReady && opened !== wait.kind && t("Lesson 1 is ready")}
        </StatusRegion>
        <SetupStrip
          arrives={opened !== wait.kind}
          goalKind={goalKind}
          lessonHref={lessonHref}
          run={run}
          wait={wait}
        />
        {!isReady && <SampleLessons />}
      </section>

      {isReady && (
        <BottomBar {...pressGuard}>
          <BottomBarActions>
            <EnterLink href={lessonHref(wait.lesson.id)} lessonWritten>
              {t("Start lesson 1")}
            </EnterLink>
          </BottomBarActions>
        </BottomBar>
      )}
    </Page>
  );
}
