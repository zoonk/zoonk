"use client";

import { type GoalNext, type GoalStop } from "@zoonk/core/sets/set-contract";
import { useExtracted } from "next-intl";
import { useLiveLimit } from "../_components/help-limit-notice";
import { useSetProgressText } from "../_components/set-meter";
import { useStopLine, useStopTitle } from "../_components/stop-copy";
import { StopRow, StopRows } from "../_components/stop-row";
import { type TaskFrameAside } from "../shell/task-frame";
import { type NextStopFacts, NextStopScreen } from "./next-stop-screen";
import { ReviewIntro, noteReviewStart, useNewToReviewsLine } from "./review-intro";
import { type LessonReadiness } from "./session-types";
import { type ShownStop, getSetLine, getShownStops, getStopKind } from "./set-stops";
import { StopSkipMenu } from "./study-block-skip-menu";

export type UpNextActions = {
  defer?: (shown: ShownStop) => Promise<boolean>;
  /** Reads a lesson still being written again; left out where the stop is always ready. */
  readLesson?: (lessonId: string) => Promise<LessonReadiness | null>;
  refresh: () => void;
  skip?: (shown: ShownStop) => Promise<void>;
  /** False only for a failure to show. */
  start: (shown: ShownStop) => Promise<boolean>;
};

/** Facts only a lesson being written, or refused, has. */
type DefaultedFact = "generationId" | "lesson" | "notWritten";

/**
 * The set beside Up next from a laptop up: every stop as a row, the one shown highlighted. A dated
 * mock isn't part of the set, so its list has no set's name over it.
 */
function useSetAside({ next, stopKey }: { next: GoalNext; stopKey: string }): TaskFrameAside {
  const t = useExtracted();
  const isDated = next.datedMock?.key === stopKey;

  const rows = getShownStops(next).filter(
    ({ stop }) => isDated || stop.key !== next.datedMock?.key,
  );

  const cap = rows.find(({ stop }) => stop.hold)?.stop.hold?.limit;
  const limited = useLiveLimit(cap ?? null);
  // As on the hero, an account is a way on, not a lock: the rows keep their minutes.
  const locks = limited !== null && limited.tier !== "guest";
  const title = next.status === "set" && !isDated ? next.set.title : null;

  return {
    children: (
      <StopRows>
        {rows.map(({ stop }) => (
          <StopRow
            current={stop.key === stopKey ? "row" : undefined}
            key={stop.key}
            locked={locks && Boolean(stop.hold)}
            stop={stop}
          />
        ))}
      </StopRows>
    ),
    label: title ?? t("Up next"),
    title,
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
 * (`story`), and the session's screen on its own. `shown` is the one it's about: what's next, or another
 * the learner picked.
 */
export function UpNext({
  actions,
  alternative = null,
  generationId = null,
  next,
  notWritten = null,
  shown,
  writing = null,
  lesson = shown.stop.wait === "writing" || writing ? "writing" : "ready",
  ...facts
}: Omit<NextStopFacts, DefaultedFact> &
  Partial<Pick<NextStopFacts, DefaultedFact>> & {
    actions: UpNextActions;
    /** Another stop that can start while this one's lesson is written, or past the free lessons. */
    alternative?: ShownStop | null;
    next: GoalNext;
    shown: ShownStop;
  }) {
  const { stop } = shown;
  const { goalId } = facts;
  const title = useStopTitle();
  const stopLine = useStopLine();
  const progressText = useSetProgressText();
  const alternativeAction = useAlternativeAction();
  const newToReviews = useNewToReviewsLine(goalId);
  const aside = useSetAside({ next, stopKey: stop.key });
  const isReview = stop.kind === "review";

  const start = (started: ShownStop) => {
    if (started.stop.kind === "review") {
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
          action: alternativeAction(alternative.stop),
          kind: getStopKind(alternative.stop),
          minutes: alternative.stop.minutes,
          start: () => start(alternative),
          title: title(alternative.stop),
        }
      }
      aside={aside}
      generationId={generationId}
      lesson={lesson}
      line={{
        label: progressText(next.status === "set" ? next.set.stops : [stop]),
        onward: next.status === "set" ? next.following !== null : next.status === "preparing",
        stops: getSetLine({ next, stopKey: stop.key }),
      }}
      menu={
        <StopSkipMenu onSkip={actions.skip?.bind(null, shown)} stop={stop} title={title(stop)} />
      }
      notWritten={notWritten}
      writing={writing}
      stop={{
        about: isReview && <ReviewIntro />,
        defer: stop.paper?.canDefer && actions.defer ? actions.defer.bind(null, shown) : undefined,
        id: stop.key,
        kind: getStopKind(stop),
        lessonId: stop.lessonId,
        line: (isReview ? newToReviews : null) ?? stopLine(stop),
        minutes: stop.minutes,
        start: () => start(shown),
        started: stop.status === "active",
        title: title(stop),
      }}
    />
  );
}
