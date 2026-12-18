"use client";

import { type GoalPathView } from "@zoonk/core/goals/goal-contract";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { useFirstValue } from "@zoonk/ui/hooks/use-first-value";
import { useExtracted } from "next-intl";
import { EnterLink } from "../_components/enter-button";
import { Page } from "../_components/page";
import { StopsLine } from "../_components/stops-line";
import { usePressGuard } from "../_utils/use-press-guard";
import { type GenerationFirstLesson, type GenerationRun } from "../generation/generation-run";
import { useRefreshUntilShown } from "../generation/use-refresh-until-shown";
import { SetupStrip } from "../onboarding/steps/setup-strip";
import { NO_PLAN, getSetupWait } from "../onboarding/steps/setup-wait";
import { getRunStop } from "../onboarding/steps/wait-run";
import { PlayLessonNowButton } from "../ready-lessons/ready-lessons-sheet";
import { LessonOneFacts, LessonOneReadyStatus } from "../wait/wait-strip";
import { TodayPageHeader } from "./today-at-rest";
import { NEXT_LESSONS } from "./today-next-wait";

/** Lesson 1 as the start of the line it leads into, the way Today draws the lessons up next. */
function LessonOne({ lesson }: { lesson: GenerationFirstLesson }) {
  return (
    <div className="flex min-w-0 flex-col gap-6" data-slot="today-lesson-one">
      <div className="flex h-32 max-w-sm items-center">
        <StopsLine label={lesson.title} onward state="ready" stops={NEXT_LESSONS} />
      </div>
      <div className="flex flex-col gap-1">
        <h2 className="text-xl font-semibold tracking-tight text-balance">{lesson.title}</h2>
        <LessonOneFacts minutes={lesson.minutes} />
      </div>
    </div>
  );
}

export function TodayPreparing({
  banner = null,
  firstLesson,
  goalKind,
  lessonHref,
  onRefresh,
  run,
}: {
  banner?: React.ReactNode;
  firstLesson: GenerationFirstLesson | null;
  goalKind: GoalPathView["kind"];
  lessonHref: (lessonId: string) => string;
  onRefresh: () => void;
  run: GenerationRun;
}) {
  const t = useExtracted();

  useRefreshUntilShown({ refresh: onRefresh, status: run.status });

  const wait = getSetupWait({ firstLesson, plan: NO_PLAN, stop: getRunStop(run), tailor: false });

  const opened = useFirstValue(wait.kind);
  const pressGuard = usePressGuard(wait.kind, { arrives: true });
  const isReady = wait.kind === "lessonReady";

  return (
    <Page data-slot="today-preparing">
      {banner}
      <TodayPageHeader title={t("Today")} />

      <section className="flex w-full min-w-0 flex-col gap-8">
        <LessonOneReadyStatus ready={isReady} />
        {isReady ? (
          <LessonOne lesson={wait.lesson} />
        ) : (
          <>
            <SetupStrip
              arrives={opened !== wait.kind}
              goalKind={goalKind}
              lessonHref={lessonHref}
              run={run}
              wait={wait}
            />
          </>
        )}
      </section>

      <BottomBar {...pressGuard}>
        <BottomBarActions>
          {isReady ? (
            <EnterLink href={lessonHref(wait.lesson.id)} lessonWritten>
              {t("Start lesson 1")}
            </EnterLink>
          ) : (
            <PlayLessonNowButton />
          )}
        </BottomBarActions>
      </BottomBar>
    </Page>
  );
}
