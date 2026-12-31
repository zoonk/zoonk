"use client";

import { type GoalView } from "@zoonk/core/goals/goal-contract";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { useFirstValue } from "@zoonk/ui/hooks/use-first-value";
import { useExtracted } from "next-intl";
import { CoverShelf } from "../_components/cover";
import { CoverFrame } from "../_components/cover-frame";
import { EnterLink } from "../_components/enter-button";
import { HeldCover } from "../_components/held-cover";
import { HeldLessonLine } from "../_components/held-lesson-line";
import { type LessonLimit } from "../_components/help-limit-notice";
import { Page, PageTitle } from "../_components/page";
import { usePressGuard } from "../_utils/use-press-guard";
import { type GenerationFirstLesson, type GenerationRun } from "../generation/generation-run";
import { useRefreshUntilShown } from "../generation/use-refresh-until-shown";
import { SetupStrip } from "../onboarding/steps/setup-strip";
import { NO_PLAN, getSetupWait } from "../onboarding/steps/setup-wait";
import { getRunStop } from "../onboarding/steps/wait-run";
import { usePlaysReadyLessons } from "../ready-lessons/ready-lessons-context";
import { PlayLessonNowButton } from "../ready-lessons/ready-lessons-sheet";
import { LessonOneReadyStatus } from "../wait/wait-strip";
import { AllStagesLink } from "./all-stages-link";
import { HEADING_CLASS, HOME_COLUMN_CLASS } from "./home-layout";

function LessonOneCover({ href, lesson }: { href: string | null; lesson: GenerationFirstLesson }) {
  const t = useExtracted();

  return (
    <CoverFrame
      line={lesson.line}
      subject={{ kind: "lesson", picture: lesson.picture ?? null }}
      title={lesson.title}
    >
      {href && (
        <EnterLink href={href} lessonWritten size="lg">
          {t({
            description: "[start-button] Button that starts a learning activity.",
            message: "Start",
          })}
        </EnterLink>
      )}
    </CoverFrame>
  );
}

/**
 * A plan still being made: its first lesson is the cover, with the wait under it until it can start.
 * One a limit holds has nothing to wait for, so its cover has the way on, over the lessons still open.
 */
export function HomePreparing({
  banner = null,
  firstLesson,
  goalKind,
  lessonHref,
  lessonLimit,
  onRefresh,
  run,
}: {
  banner?: React.ReactNode;
  firstLesson: GenerationFirstLesson | null;
  goalKind: GoalView["kind"];
  lessonHref: (lessonId: string) => string;
  lessonLimit: LessonLimit | null;
  onRefresh: () => void;
  run: GenerationRun;
}) {
  const t = useExtracted();
  const playsReady = usePlaysReadyLessons();

  useRefreshUntilShown({ refresh: onRefresh, status: run.status });

  const wait = getSetupWait({
    firstLesson,
    limit: lessonLimit,
    plan: NO_PLAN,
    stop: getRunStop(run),
  });

  const opened = useFirstValue(wait.kind);
  const pressGuard = usePressGuard(wait.kind, { arrives: true });
  const isReady = wait.kind === "lessonReady";
  const isHeld = wait.kind === "held";
  const lesson = isReady ? wait.lesson : firstLesson;

  const name = t({
    description: "Over the first lesson of a plan still being made.",
    message: "Lesson 1",
  });

  return (
    <Page className="gap-0" data-slot="home-preparing">
      <div className="pb-5 not-has-[>:not(template)]:hidden">{banner}</div>
      <LessonOneReadyStatus ready={isReady} />

      <div className={HOME_COLUMN_CLASS} {...pressGuard}>
        <div className={HEADING_CLASS}>
          <PageTitle className={lesson ? "text-base font-semibold lg:text-xl" : "sr-only"}>
            {name}
          </PageTitle>
          {goalKind !== "explain" && <AllStagesLink className="ms-auto" />}
        </div>
        {isHeld && (
          <CoverShelf>
            <HeldCover
              limit={wait.limit}
              line={<HeldLessonLine limit={wait.limit} />}
              subject={{ held: true, kind: "lesson", picture: lesson?.picture ?? null }}
              title={lesson?.title ?? name}
            />
          </CoverShelf>
        )}
        {!isHeld && lesson && (
          <CoverShelf>
            <LessonOneCover href={isReady ? lessonHref(lesson.id) : null} lesson={lesson} />
          </CoverShelf>
        )}
        {!isHeld && !isReady && (
          <SetupStrip
            arrives={opened !== wait.kind}
            goalKind={goalKind}
            lessonHref={lessonHref}
            run={run}
            wait={wait}
          />
        )}
      </div>

      {!isReady && playsReady && (
        <BottomBar>
          <BottomBarActions>
            <PlayLessonNowButton />
          </BottomBarActions>
        </BottomBar>
      )}
    </Page>
  );
}
