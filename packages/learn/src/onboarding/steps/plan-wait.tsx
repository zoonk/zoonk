"use client";

import { type ExamDocument } from "@zoonk/core/exams/exam-document";
import { type OnboardingLibraryCourse } from "@zoonk/core/view-models/onboarding/onboarding-contract";
import { useMountTime } from "@zoonk/ui/hooks/use-mount-time";
import { useExtracted } from "next-intl";
import { use, useState } from "react";
import { type LearnBuddy } from "../../buddies/use-buddy-name";
import {
  type GenerationFirstLesson,
  type GenerationRun,
  toHeldRun,
} from "../../generation/generation-run";
import { GenerationFailureNotice, useGenerationProgress } from "../../generation/generation-wait";
import { useReadyHold } from "../../wait/use-ready-hold";
import { useDeck } from "../../wait/wait-deck";
import {
  WaitAside,
  WaitContent,
  WaitScreen,
  WaitSlot,
  useWaitScreen,
} from "../../wait/wait-screen";
import { FirstLessonLine, WaitStatus } from "../../wait/wait-status";
import { LibraryCourseOffer } from "../library-course-offer";
import { type OnboardingActions } from "../onboarding-actions";
import { useOnboardingWait } from "../onboarding-clock";
import { OnboardingColumn, OnboardingPrimaryButton } from "../onboarding-frame";
import {
  FirstLessonReadContext,
  NO_BAR,
  OnboardingScreenProvider,
  useOnboardingHost,
  useOnboardingScreen,
} from "../onboarding-host";
import { useOnboardingRail } from "../onboarding-rail";
import { NoticeReading, useNoticeProgress, useNoticeTitle } from "./notice-reading";
import { PlanBuilding, type PlanNext } from "./plan-building";
import { PlanStartNoticeProvider } from "./plan-start-notice";
import { WaitBackToQuiz, WaitBar, WaitLinkAction } from "./wait-parts";
import { type PlanWaitScreen, type WaitStop } from "./wait-run";

type Notice = { document: ExamDocument; lastNotice: boolean; stopped: WaitStop | null };

export type LibraryCourseLink = { course: OnboardingLibraryCourse; href: string };

type PlanWaitProps = {
  /** The learner's buddy, thinking over a build that stopped; `undefined` while it isn't known. */
  buddy?: LearnBuddy | null;
  children: React.ReactNode;
  /** A learn goal's first lesson, written alongside its plan; null for the other goals. */
  firstLesson: GenerationFirstLesson | null;
  lessonHref: (lessonId: string) => string;
  library: LibraryCourseLink | null;
  next: PlanNext;
  notice?: Notice;
  readWarmUp: OnboardingActions["readWarmUp"];
  run: GenerationRun;
};

/** The notice's wait comes after the plan is built, so once it showed, it's the one that may hold. */
function useShownScreen(wait: PlanWaitScreen | null): PlanWaitScreen {
  const [noticeShown, setNoticeShown] = useState(wait === "notice");

  if (wait === "notice" && !noticeShown) {
    setNoticeShown(true);
  }

  return noticeShown ? "notice" : "building";
}

/** A failure takes the strip's place; a stopped run takes the quiz away too (`useDeck`). */
function getStop({ notice, run }: { notice: Notice | null; run: GenerationRun }): WaitStop | null {
  if (notice) {
    return notice.stopped;
  }

  return run.status === "failed"
    ? { failure: run.failure ?? "generation", retry: run.retry }
    : null;
}

function BuildStatus({
  firstLesson,
  holding,
  run,
  since,
}: {
  firstLesson: GenerationFirstLesson | null;
  holding: boolean;
  run: GenerationRun;
  since: number;
}) {
  const t = useExtracted();
  const shown = holding ? toHeldRun(run) : run;
  const value = useGenerationProgress({ kind: "curriculum", run: shown, since });

  return (
    <WaitStatus
      done={holding}
      line={firstLesson && <FirstLessonLine lesson={firstLesson} />}
      value={value}
    >
      {holding ? t("Your plan is ready") : t("Building your plan")}
    </WaitStatus>
  );
}

function NoticeStatus({
  holding,
  notice,
  since,
}: {
  holding: boolean;
  notice: Notice;
  since: number;
}) {
  const t = useExtracted();
  const title = useNoticeTitle(notice.lastNotice);
  const value = useNoticeProgress({ holding, since, stopped: null });

  return (
    <WaitStatus done={holding} value={value}>
      {holding ? t("Your plan is ready") : title}
    </WaitStatus>
  );
}

function PlanWaitBar({
  firstLesson,
  holding,
  lessonHref,
  library,
  next,
  retry,
}: Pick<PlanWaitProps, "firstLesson" | "lessonHref" | "library" | "next"> & {
  holding: boolean;
  retry: (() => void) | null;
}) {
  const t = useExtracted();
  const { release, slotShown, view } = useWaitScreen();

  if (holding) {
    return (
      <WaitBar
        // The progress view's heading already says it.
        note={
          next === "timeQuestion" && view === "quiz"
            ? t("One last question, then you'll see it.")
            : undefined
        }
      >
        <OnboardingPrimaryButton onClick={release}>
          {next === "plan" ? t("See plan") : t("Continue")}
        </OnboardingPrimaryButton>
      </WaitBar>
    );
  }

  if (firstLesson?.status === "ready") {
    const start = t({ description: "[start-button] Starts the first lesson.", message: "Start" });

    return (
      <WaitBar note={t("Your plan will be waiting when you finish.")}>
        <WaitLinkAction href={lessonHref(firstLesson.id)}>{start}</WaitLinkAction>
      </WaitBar>
    );
  }

  if (retry) {
    return (
      <WaitBar>
        <OnboardingPrimaryButton onClick={retry}>{t("Try again")}</OnboardingPrimaryButton>
      </WaitBar>
    );
  }

  if (!library && !slotShown) {
    return null;
  }

  return (
    <WaitBar library={library && <LibraryCourseOffer {...library} />}>
      <WaitSlot />
    </WaitBar>
  );
}

function PlanWaitPage({
  buddy,
  firstLesson,
  holding,
  lessonHref,
  library,
  next,
  notice,
  run,
}: Omit<PlanWaitProps, "children" | "notice" | "readWarmUp"> & {
  holding: boolean;
  notice: Notice | null;
}) {
  const since = useMountTime().getTime();
  const flowRail = useOnboardingRail();
  const screen = useOnboardingScreen();
  const stop = holding ? null : getStop({ notice, run });
  // "Start" is the bar's main action then.
  const barHasMainAction = firstLesson?.status === "ready";

  // The build's bar takes Try again unless Start holds it; a lost connection keeps its own notice.
  const retry =
    !notice && !barHasMainAction && stop && stop.failure !== "connection"
      ? (stop.retry ?? null)
      : null;

  const progress = notice ? (
    <NoticeReading
      {...notice}
      barHasMainAction={barHasMainAction}
      holding={holding}
      next={next}
      since={since}
    />
  ) : (
    <PlanBuilding
      barHasMainAction={barHasMainAction}
      buddy={buddy}
      firstLesson={firstLesson}
      holding={holding}
      next={next}
      retryInBar={retry !== null}
      run={run}
      since={since}
    />
  );

  const status = (() => {
    if (stop) {
      return (
        <GenerationFailureNotice
          barHasMainAction={barHasMainAction}
          failure={stop.failure}
          retry={stop.retry}
        />
      );
    }

    return notice ? (
      <NoticeStatus holding={holding} notice={notice} since={since} />
    ) : (
      <BuildStatus firstLesson={firstLesson} holding={holding} run={run} since={since} />
    );
  })();

  return (
    // The wait says its own run stopped, so its bar doesn't say it again.
    <PlanStartNoticeProvider run={null}>
      <OnboardingScreenProvider value={{ ...screen, bar: NO_BAR }}>
        <WaitBackToQuiz>
          {use(FirstLessonReadContext)}
          <OnboardingColumn
            bar={
              <PlanWaitBar
                firstLesson={firstLesson}
                holding={holding}
                lessonHref={lessonHref}
                library={library}
                next={next}
                retry={retry}
              />
            }
            rail={
              <>
                <WaitAside>{progress}</WaitAside>
                {flowRail}
              </>
            }
          >
            <WaitContent progress={progress} status={status} />
          </OnboardingColumn>
        </WaitBackToQuiz>
      </OnboardingScreenProvider>
    </PlanStartNoticeProvider>
  );
}

function ScreenWait({
  children,
  notice,
  readWarmUp,
  ready,
  run,
  screen,
  ...props
}: Omit<PlanWaitProps, "notice"> & {
  notice: Notice | null;
  ready: boolean;
  screen: PlanWaitScreen;
}) {
  const hold = useReadyHold(ready);
  const { coming, deck } = useDeck({ readDeck: readWarmUp, run });
  const aside = useOnboardingHost()?.kind === "page";
  // The ready screen counts while a learner who played holds it.
  useOnboardingWait(screen === "notice" ? "examNotice" : "planWait", hold.status !== "go");

  if (hold.status === "go") {
    return children;
  }

  return (
    <WaitScreen aside={aside} coming={coming} deck={deck} hold={hold} surface="planWait">
      <PlanWaitPage
        {...props}
        holding={hold.status === "hold"}
        notice={screen === "notice" ? notice : null}
        run={run}
      />
    </WaitScreen>
  );
}

/**
 * The plan's waits (its build, then its exam's notice being read), then `children` once they move
 * on. Each wait screen holds on its own: playing on the build's doesn't hold the notice's after it.
 */
export function PlanWait({
  notice,
  wait,
  ...props
}: PlanWaitProps & { wait: PlanWaitScreen | null }) {
  const screen = useShownScreen(wait);

  return (
    <ScreenWait
      key={screen}
      {...props}
      notice={notice ?? null}
      ready={wait === null}
      screen={wait ?? screen}
    />
  );
}
