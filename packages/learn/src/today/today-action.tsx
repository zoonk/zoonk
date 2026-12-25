"use client";

import { type GoalStop } from "@zoonk/core/stops/goal-next-contract";
import { Button } from "@zoonk/ui/components/button";
import { useExtracted } from "next-intl";
import { EnterButton, EnterLink } from "../_components/enter-button";
import { LimitLogInLink, LimitMainLink, useHasWayOn } from "../_components/help-limit-notice";
import { OpeningWaitLine } from "../_components/opening-wait-line";
import { ChangeSaveError } from "../_components/save-error";
import { isLongStop, useStopTitle } from "../_components/stop-copy";
import { useSlowWait } from "../_utils/use-slow-wait";
import { useStopFocus } from "../_utils/use-stop-focus";
import { PracticeInstead } from "../session/practice-instead";
import { getUpNext } from "../session/set-stops";
import { type NextLevel } from "../session/story/story-next-level";
import { useSessionAction } from "../session/use-session-action";
import { useGoalSwitchPending } from "../shell/use-goal-switch";
import { TodayBar } from "./today-bar";
import { useTodayScreen } from "./today-context";
import { TodayExamOver } from "./today-exam-over";

function useStartLabel({ status }: GoalStop): string {
  const t = useExtracted();

  return status === "active"
    ? t("Continue")
    : t({
        description: "[start-button] Button that starts a learning activity.",
        message: "Start",
      });
}

function SkipButton({ disabled, skip }: { disabled: boolean; skip: SessionAction }) {
  const t = useExtracted();

  return (
    <Button
      busy={skip.isPending}
      disabled={disabled}
      focusableWhenDisabled
      onClick={skip.run}
      size="xl"
      variant="outline"
    >
      {t("Skip")}
    </Button>
  );
}

type SessionAction = ReturnType<typeof useSessionAction>;

function StartStop({ stop }: { stop: GoalStop }) {
  const t = useExtracted();
  const { actions } = useTodayScreen();
  const label = useStartLabel(stop);
  const focus = useStopFocus();
  const title = useStopTitle();
  const switching = useGoalSwitchPending();
  const open = actions.open(stop);

  const start = useSessionAction({
    action: "start" in open ? open.start : () => Promise.resolve(true),
    secondary: "practice" in open ? open.practice : undefined,
  });

  const skip = useSessionAction({ action: () => actions.skip(stop) });
  const wait = useSlowWait(start.isPending);

  const note = (start.failed || skip.failed || wait !== "none") && (
    <>
      <OpeningWaitLine wait={wait} />
      {start.failed && (
        <ChangeSaveError>{t("We couldn’t open the next step. Try again.")}</ChangeSaveError>
      )}
      {skip.failed && <ChangeSaveError />}
    </>
  );

  return (
    <TodayBar note={note}>
      {start.secondary ? (
        <PracticeInstead action={start.secondary} disabled={start.primaryPending} />
      ) : (
        stop.canSkip &&
        (isLongStop(stop) || start.failed) && <SkipButton disabled={start.isPending} skip={skip} />
      )}

      {"href" in open ? (
        <EnterLink
          aria-description={title(stop)}
          enabled={!switching}
          href={open.href}
          lessonWritten={open.lessonWritten}
          ref={focus}
        >
          {label}
        </EnterLink>
      ) : (
        <EnterButton
          aria-description={title(stop)}
          busy={start.primaryPending}
          disabled={skip.isPending || start.secondary?.isPending}
          onClick={start.run}
          ref={focus}
        >
          {start.failed && !start.secondary ? t("Try again") : label}
        </EnterButton>
      )}
    </TodayBar>
  );
}

function KeepGoing({ offer }: { offer: NextLevel }) {
  const t = useExtracted();
  const { actions } = useTodayScreen();

  const { failed, isPending, run } = useSessionAction({
    action: () => actions.acceptNextLevel(offer),
  });

  return (
    <TodayBar note={failed && <ChangeSaveError />}>
      <EnterButton busy={isPending} onClick={run}>
        {t({
          description: "Button that starts the next level of a plan the learner just finished.",
          message: "Keep going",
        })}
      </EnterButton>
    </TodayBar>
  );
}

function GetLessons() {
  const t = useExtracted();
  const { actions } = useTodayScreen();
  const { failed, isPending, run } = useSessionAction({ action: actions.prepare });

  return (
    <TodayBar note={failed && <ChangeSaveError />}>
      <EnterButton busy={isPending} onClick={run}>
        {t({
          description: "Button that asks for the next lessons to be made ready.",
          message: "Get lessons",
        })}
      </EnterButton>
    </TodayBar>
  );
}

/** Pinned at the page's bottom on a phone and a computer; nothing to start leaves the page without it. */
export function useTodayAction(): React.ReactNode {
  const { preparing, today } = useTodayScreen();
  const { next } = today;
  const stop = getUpNext(next);
  const hasWayOn = useHasWayOn();

  if (next.status === "finished" && !stop) {
    return next.offer && next.offer.kind !== "related" ? <KeepGoing offer={next.offer} /> : null;
  }

  if (today.examOver) {
    return <TodayExamOver />;
  }

  if (next.status === "preparing" && !stop) {
    return preparing ? null : <GetLessons />;
  }

  if (stop?.hold) {
    const limit = { status: stop.hold.status, tier: stop.hold.limit.tier };

    return hasWayOn(limit) ? (
      <TodayBar>
        <LimitLogInLink limit={limit} />
        <LimitMainLink limit={limit} />
      </TodayBar>
    ) : null;
  }

  return stop && <StartStop key={stop.key} stop={stop} />;
}
