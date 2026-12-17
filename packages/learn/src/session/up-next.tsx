"use client";

import { type GoalStop } from "@zoonk/core/stops/goal-next-contract";
import { FACT_SEPARATOR } from "@zoonk/utils/facts";
import { useExtracted } from "next-intl";
import { useQuestionCount, useStopTitle } from "../_components/stop-copy";
import { StopRow, StopRows } from "../_components/stop-row";
import { useFormatDuration } from "../_utils/time-format";
import { type TaskFrameAside } from "../shell/task-frame";
import { type NextStopFacts, NextStopScreen } from "./next-stop-screen";
import { ReviewIntro, noteReviewStart, useNewToReviewsLine } from "./review-intro";
import { type LessonReadiness } from "./session-types";
import { type GoalNextStudy, getSetRows, getStopKind } from "./set-stops";
import { StopSkipMenu } from "./study-block-skip-menu";

export type UpNextActions = {
  defer?: (day: number | null) => Promise<boolean>;
  /** Reads a lesson still being written again; left out where the stop is always ready. */
  readLesson?: (lessonId: string) => Promise<LessonReadiness | null>;
  refresh: () => void;
  skip?: (stop: GoalStop) => Promise<void>;
  /** False only for a failure to show. */
  start: (stop: GoalStop) => Promise<boolean>;
};

/** Facts only a lesson being written, or refused, has. */
type DefaultedFact = "generationId" | "lesson" | "notWritten";

/** The block beside Up next from a laptop up: every stop as a row, the one shown highlighted. */
function useSetAside({ next, stopKey }: { next: GoalNextStudy; stopKey: string }): TaskFrameAside {
  const t = useExtracted();

  return {
    children: (
      <StopRows>
        {getSetRows(next).map((stop) => (
          <StopRow current={stop.key === stopKey ? "row" : undefined} key={stop.key} stop={stop} />
        ))}
      </StopRows>
    ),
    label: next.block.title ?? t("Up next"),
    title: next.block.title,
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

/** How long a stop takes and how many questions it asks, once they're known. */
function useStopFacts() {
  const formatDuration = useFormatDuration();
  const questionCount = useQuestionCount();

  return function stopFacts({ kind, minutes, questions }: GoalStop): string | null {
    return (
      [minutes && formatDuration(minutes), questions && questionCount(questions, kind)]
        .filter(Boolean)
        .join(FACT_SEPARATOR) || null
    );
  };
}

/** A practice goes by what it's on, which its mark can't say; any other stop by its own name. */
function getShownTitle({
  next: { block },
  stop,
  title,
}: {
  next: GoalNextStudy;
  stop: GoalStop;
  title: string;
}): string {
  return (stop.kind === "practice" && block.title) || title;
}

/**
 * What comes next in a goal: the stop's mark, its title, its size or one sentence, and one Start. It's the last screen of the story after a task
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
    next: GoalNextStudy;
    stop: GoalStop;
  }) {
  const { goalId } = facts;
  const title = useStopTitle();
  const stopFacts = useStopFacts();
  const alternativeAction = useAlternativeAction();
  const newToReviews = useNewToReviewsLine(goalId);
  const aside = useSetAside({ next, stopKey: stop.key });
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
      menu={<StopSkipMenu onSkip={actions.skip} stop={stop} title={title(stop)} />}
      notWritten={notWritten}
      writing={writing}
      stop={{
        about: isReview && <ReviewIntro />,
        defer:
          stop.paper?.canDefer && actions.defer
            ? actions.defer.bind(null, stop.paper.day)
            : undefined,
        facts: stopFacts(stop),
        id: stop.key,
        kind: getStopKind(stop),
        lessonId: stop.lessonId,
        line: isReview ? newToReviews : stop.summary,
        minutes: stop.minutes,
        skip: stop.canSkip && actions.skip ? actions.skip.bind(null, stop) : undefined,
        start: () => start(stop),
        started: stop.status === "active",
        title: getShownTitle({ next, stop, title: title(stop) }),
      }}
    />
  );
}
