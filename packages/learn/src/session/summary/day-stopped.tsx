"use client";

import { buttonVariants } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { useEffect, useEffectEvent, useRef } from "react";
import { QuestionActions, QuestionMainAction } from "../../_components/question-actions";
import { Stage, StageKicker, StageObject, StageTitle } from "../../_components/stage";
import { StopsLine } from "../../_components/stops-line";
import { TaskActionBar } from "../../_components/task-layout";
import { useFormatDuration } from "../../_utils/time-format";
import { useLearnAnalytics } from "../../learn-context";
import { LearnLink } from "../../learn-link";
import { NextStepFailed } from "../action-failed";
import { getDayStops } from "../day-stops";
import { StoryFrame } from "../story/story-frame";
import { useSessionAction } from "../use-session-action";
import { DayReadouts } from "./day-screens";
import { useSessionSummary } from "./summary-context";

const QUIET_LINK_CLASS = cn(
  buttonVariants({ size: "xl", variant: "outline" }),
  "max-w-full shrink-0 max-lg:px-4",
);

/**
 * Done for now, one screen: the day's line with what's left, how long is left as its label, and
 * what today added so far. Continue goes on with the day; Finish is the quiet one.
 */
export function DayStopped() {
  const t = useExtracted();
  const formatDuration = useFormatDuration();
  const { actions, day, exitHref } = useSessionSummary();
  const { track } = useLearnAnalytics();
  const keepGoing = useSessionAction({ action: actions.keepGoing, enterKey: true });
  const stops = day ? getDayStops({ blocks: day.blocks, nextPosition: day.nextPosition }) : null;
  const reported = useRef(false);

  const report = useEffectEvent(() => {
    if (reported.current) {
      return;
    }

    reported.current = true;

    track({
      name: "Story Screen Shown",
      properties: { length: 1, position: 1, screen: "dayStopped" },
    });
  });

  useEffect(() => {
    report();
  }, []);

  return (
    <StoryFrame
      bar={
        <TaskActionBar note={keepGoing.failed && <NextStepFailed />}>
          <QuestionActions>
            <LearnLink
              className={QUIET_LINK_CLASS}
              data-slot="question-second-action"
              href={exitHref}
            >
              {t({
                description:
                  "[finish-button] Completes an activity, submits answers, or closes the summary.",
                message: "Finish",
              })}
            </LearnLink>
            <QuestionMainAction
              action="continue"
              busy={keepGoing.isPending}
              enter="host"
              onPress={keepGoing.run}
            />
          </QuestionActions>
        </TaskActionBar>
      }
      dots={null}
      exitHref={exitHref}
    >
      <Stage align="start" data-beat="dayStopped">
        {stops && stops.stops.length > 0 && (
          <StageObject>
            <StopsLine
              label={t(
                "{done, plural, =0 {# of {total} done today} one {# of {total} done today} other {# of {total} done today}}",
                { done: stops.done, total: String(stops.stops.length) },
              )}
              next={stops.next}
              stops={stops.stops}
            />
          </StageObject>
        )}
        {day && day.minutesLeft > 0 && (
          <StageKicker detail={t("{time} left", { time: formatDuration(day.minutesLeft) })} />
        )}
        <StageTitle>{t("Done for now")}</StageTitle>
        <DayReadouts arrives={false} className="justify-start" />
      </Stage>
    </StoryFrame>
  );
}
