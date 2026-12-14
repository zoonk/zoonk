"use client";

import { type GoalStop } from "@zoonk/core/sets/set-contract";
import { useExtracted } from "next-intl";
import { useLiveLimit } from "../_components/help-limit-notice";
import { useSetProgressText } from "../_components/set-meter";
import { useStopLine, useStopTitle } from "../_components/stop-copy";
import { StopRow, StopRows } from "../_components/stop-row";
import { type TaskFrameAside } from "../shell/task-frame";
import { type NextStopFacts, NextStopScreen } from "./next-stop-screen";
import { ReviewIntro, noteReviewStart, useNewToReviewsLine } from "./review-intro";
import { type LessonReadiness } from "./session-types";
import { type GoalNextSet, getSetLine, getSetRows, getStopKind } from "./set-stops";
import { StopSkipMenu } from "./study-block-skip-menu";

export type UpNextActions = {
  /** Reads a lesson still being written again; left out where the stop is always ready. */
  readLesson?: (lessonId: string) => Promise<LessonReadiness | null>;
  refresh: () => void;
  skip?: (stop: GoalStop) => Promise<void>;
  /** False only for a failure to show. */
  start: (stop: GoalStop) => Promise<boolean>;
};

/** Facts only a lesson being written, or refused, has. */
type DefaultedFact = "generationId" | "lesson" | "notWritten";

/** The set beside Up next from a laptop up: every stop as a row, the one shown highlighted. */
function useSetAside({ next, stopKey }: { next: GoalNextSet; stopKey: string }): TaskFrameAside {
  const t = useExtracted();
  const cap = next.set.stops.find((stop) => stop.hold)?.hold?.limit;
  const limited = useLiveLimit(cap ?? null);

  return {
    children: (
      <StopRows>
        {getSetRows(next).map((stop) => (
          <StopRow
            current={stop.key === stopKey ? "row" : undefined}
            key={stop.key}
            locked={Boolean(limited && stop.hold)}
            stop={stop}
          />
        ))}
      </StopRows>
    ),
    label: next.set.title ?? t("Up next"),
    title: next.set.title,
  };
}

function useAlternativeAction() {
  const t = useExtracted();
  const title = useStopTitle();

  return (stop: GoalStop): string => {
    if (stop.kind === "review") {
      return t("Review now");
    }

    return stop.kind === "practice"
      ? t("Practice now")
      : t({
          description:
            '[study-step-button] Starts another study step while a lesson is being written. {title} names it, such as a lesson or "The Trickster".',
          message: "Start {title}",
          values: { title: title(stop) },
        });
  };
}

/**
 * What comes next in a goal: the set as a line of stops with the next one large, its minutes,
 * its title and one sentence, and one Start. It's the last screen of the story after a task
 * (`story`), and the session's screen on its own. `stop` is the one shown: what's next, or another
 * the learner picked.
 */
export function UpNext({
  actions,
  alternative = null,
  generationId = null,
  next,
  notWritten = null,
  stop,
  writing = null,
  lesson = stop.wait === "writing" || writing ? "writing" : "ready",
  ...facts
}: Omit<NextStopFacts, DefaultedFact> &
  Partial<Pick<NextStopFacts, DefaultedFact>> & {
    actions: UpNextActions;
    /** Another stop that can start while this one's lesson is written, or past the free lessons. */
    alternative?: GoalStop | null;
    next: GoalNextSet;
    stop: GoalStop;
  }) {
  const t = useExtracted();
  const { goalId } = facts;
  const title = useStopTitle();
  const stopLine = useStopLine();
  const progressText = useSetProgressText();
  const alternativeAction = useAlternativeAction();
  const newToReviews = useNewToReviewsLine(goalId);
  const aside = useSetAside({ next, stopKey: stop.key });
  const later = getSetRows(next).filter((row) => row.key !== stop.key && row.status === "todo");
  const isReview = stop.kind === "review";

  const start = (started: GoalStop) => {
    if (started.kind === "review") {
      noteReviewStart(goalId);
    }

    return actions.start(started);
  };

  return (
    <NextStopScreen
      {...facts}
      actions={actions}
      alternative={
        alternative && {
          action: alternativeAction(alternative),
          kind: getStopKind(alternative),
          minutes: alternative.minutes,
          start: () => start(alternative),
          title: title(alternative),
        }
      }
      aside={aside}
      generationId={generationId}
      lesson={lesson}
      line={{
        label: progressText(next.set.stops),
        onward: next.following !== null,
        stops: getSetLine({ next, stopKey: stop.key }),
      }}
      menu={<StopSkipMenu onSkip={actions.skip} stop={stop} title={title(stop)} />}
      notWritten={notWritten}
      writing={writing}
      stop={{
        about: (
          <>
            {isReview && <ReviewIntro />}
            {later.length > 0 && (
              <div className="with-aside:hidden">
                <details>
                  <summary className="min-h-11 cursor-pointer py-3 font-medium">
                    {t("Up next")}
                  </summary>
                  <StopRows>
                    {later.map((row) => (
                      <StopRow key={row.key} stop={row} />
                    ))}
                  </StopRows>
                </details>
              </div>
            )}
          </>
        ),
        id: stop.key,
        kind: getStopKind(stop),
        lessonId: stop.lessonId,
        line: (isReview ? newToReviews : null) ?? stopLine(stop),
        minutes: stop.minutes,
        start: () => start(stop),
        started: stop.status === "active",
        title: title(stop),
      }}
    />
  );
}
