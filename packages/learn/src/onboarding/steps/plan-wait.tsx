"use client";

import { type GoalPathView } from "@zoonk/core/goals/goal-contract";
import { useFirstValue } from "@zoonk/ui/hooks/use-first-value";
import { useMountTime } from "@zoonk/ui/hooks/use-mount-time";
import { useExtracted } from "next-intl";
import { EnterLink } from "../../_components/enter-button";
import { StatusRegion } from "../../_components/status-region";
import { usePressGuard } from "../../_utils/use-press-guard";
import { type GenerationRun } from "../../generation/generation-run";
import { GenerationWait } from "../../generation/generation-wait";
import { WaitLessons } from "../../wait/wait-lessons";
import { useOnboardingWait } from "../onboarding-clock";
import {
  OnboardingActions,
  OnboardingColumn,
  OnboardingHeading,
  OnboardingPrimaryButton,
  OnboardingSubject,
  OnboardingTitle,
} from "../onboarding-frame";
import { NoticeReading, type PlanNotice, useNoticeTitle } from "./notice-reading";
import { SetupStrip } from "./setup-strip";
import { type SetupWait, isReadingNotice } from "./setup-wait";
import { WAITING_RUN } from "./wait-run";

type PlanWaitProps = {
  goalKind: GoalPathView["kind"];
  lessonHref: (lessonId: string) => string;
  notice: PlanNotice | null;
  /** Shows the plan, once it's ready. */
  onSeePlan: () => void;
  run: GenerationRun | null;
  subject: string;
  wait: SetupWait;
};

/** Where there's no lesson to play meanwhile: the build's own progress, or what it ended in. */
function OwnProgress({
  notice,
  run,
  strip,
  subject,
  wait,
}: Pick<PlanWaitProps, "notice" | "run" | "subject" | "wait"> & { strip: React.ReactNode }) {
  const t = useExtracted();
  const since = useMountTime().getTime();
  const noticeTitle = useNoticeTitle(notice?.lastNotice ?? false);
  const reading = isReadingNotice(wait) ? notice : null;

  const title = {
    lesson: reading ? noticeTitle : t("Getting lesson 1 ready"),
    lessonReady: t("Lesson 1 is ready"),
    plan: reading ? noticeTitle : t("Building your plan"),
    planReady: t("Your plan is ready"),
    stopped: t("Building your plan stopped"),
  }[wait.kind];

  const heading = (
    <OnboardingHeading>
      <OnboardingSubject>{subject}</OnboardingSubject>
      <OnboardingTitle>{title}</OnboardingTitle>
    </OnboardingHeading>
  );

  if (wait.kind !== "lesson" && wait.kind !== "plan") {
    return (
      <>
        {heading}
        {wait.kind !== "planReady" && strip}
      </>
    );
  }

  return (
    <>
      {heading}
      {reading ? (
        <NoticeReading {...reading} since={since} />
      ) : (
        <GenerationWait kind="curriculum" run={run ?? WAITING_RUN} since={since} />
      )}
    </>
  );
}

function PlanWaitAction({
  lessonHref,
  onSeePlan,
  wait,
}: Pick<PlanWaitProps, "lessonHref" | "onSeePlan" | "wait">) {
  const t = useExtracted();

  if (wait.kind === "lessonReady") {
    return (
      <EnterLink href={lessonHref(wait.lesson.id)} lessonWritten>
        {t("Start lesson 1")}
      </EnterLink>
    );
  }

  return <OnboardingPrimaryButton onClick={onSeePlan}>{t("See plan")}</OnboardingPrimaryButton>;
}

function useReadyAnnouncement(wait: SetupWait): string | null {
  const t = useExtracted();

  if (wait.kind === "lessonReady") {
    return t("Lesson 1 is ready");
  }

  return wait.kind === "planReady" ? t("Your plan is ready") : null;
}

/**
 * Setup once its questions ran out: lessons to play meanwhile, and the way on once lesson 1 or the
 * plan is there. Nothing moves on by itself. Lesson 1 ready as this opens is all there is to show.
 */
export function PlanWait({ wait, ...props }: PlanWaitProps) {
  const opened = useFirstValue(wait.kind);
  const pressGuard = usePressGuard(wait.kind, { arrives: true });
  const isReady = wait.kind === "lessonReady" || wait.kind === "planReady";
  const announcement = useReadyAnnouncement(wait);
  const { goalKind, lessonHref, notice, onSeePlan, run, subject } = props;

  useOnboardingWait(isReadingNotice(wait) ? "examNotice" : "planWait", !isReady);

  const strip = (
    <SetupStrip
      arrives={wait.kind !== opened}
      goalKind={goalKind}
      lessonHref={lessonHref}
      notice={notice}
      run={run}
      wait={wait}
    />
  );

  const own = <OwnProgress notice={notice} run={run} strip={strip} subject={subject} wait={wait} />;

  return (
    <OnboardingColumn
      bar={
        isReady && (
          <div className="contents" {...pressGuard}>
            <OnboardingActions>
              <PlanWaitAction lessonHref={lessonHref} onSeePlan={onSeePlan} wait={wait} />
            </OnboardingActions>
          </div>
        )
      }
    >
      <StatusRegion className="sr-only">
        {!isReady || wait.kind === opened ? null : announcement}
      </StatusRegion>
      {opened === "lessonReady" ? (
        own
      ) : (
        <WaitLessons strip={strip} subject={subject}>
          {own}
        </WaitLessons>
      )}
    </OnboardingColumn>
  );
}
