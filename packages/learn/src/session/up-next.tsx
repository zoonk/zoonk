"use client";

import { type GoalNext, type GoalStop } from "@zoonk/core/stops/goal-next-contract";
import { FACT_SEPARATOR } from "@zoonk/utils/facts";
import { useExtracted } from "next-intl";
import { useQuestionCount, useStopTitle } from "../_components/stop-copy";
import { StopRow, StopRows } from "../_components/stop-row";
import { useFormatDuration } from "../_utils/time-format";
import { type TaskFrameAside } from "../shell/task-frame";
import { type NextStopFacts, NextStopScreen } from "./next-stop-screen";
import { ReviewIntro } from "./review-intro";
import { type LessonReadiness } from "./session-types";
import { type StartStop, findSetStop, getSetRows, getStopKind, getStopStarts } from "./set-stops";
import { StopSkipMenu } from "./study-block-skip-menu";

export type UpNextActions = {
  defer?: (day: number | null) => Promise<boolean>;
  /** Reads a lesson still being written again; left out where the stop is always ready. */
  readLesson?: (lessonId: string) => Promise<LessonReadiness | null>;
  refresh: () => void;
  skip?: (stop: GoalStop) => Promise<void>;
  /** False only for a failure to show. */
  start: StartStop;
};

/** Facts only a lesson being written, or refused, has. */
type DefaultedFact = "generationId" | "lesson" | "notWritten";

/**
 * The block beside Up next from a laptop up: every stop as a row, the one shown highlighted. A stop
 * from outside the block, such as a dated mock or the day's mistakes, is listed alone, with no
 * block's name over it.
 */
function useSetAside({ next, stopKey }: { next: GoalNext; stopKey: string }): TaskFrameAside {
  const t = useExtracted();
  const blockRows = next.status === "study" ? getSetRows(next) : [];
  const inBlock = blockRows.some((stop) => stop.key === stopKey);
  const outside = inBlock ? null : findSetStop(next, (stop) => stop.key === stopKey);
  const rows = outside ? [outside] : blockRows;
  const title = (!outside && next.status === "study" && next.block.title) || null;

  return {
    children: (
      <StopRows>
        {rows.map((stop) => (
          <StopRow current={stop.key === stopKey ? "row" : undefined} key={stop.key} stop={stop} />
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
  next,
  stop,
  title,
}: {
  next: GoalNext;
  stop: GoalStop;
  title: string;
}): string {
  return (stop.kind === "practice" && next.status === "study" && next.block.title) || title;
}

/** An instrument's Review is a set to play, and an easier round isn't timed by what fades. */
function asksReviewQuestions({
  easier,
  kind,
  questions,
}: Pick<GoalStop, "easier" | "kind" | "questions">): boolean {
  return kind === "review" && questions !== null && !easier;
}

/**
 * What comes next in a goal: the stop's mark, its title, its size and one Start. It's the last
 * screen of the story after a task (`story`), and the session's screen on its own. `stop` is the one
 * shown: what's next, or another the learner picked.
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
    /** What comes next in the goal: a dated mock can be due with no block to study. */
    next: GoalNext;
    stop: GoalStop;
  }) {
  const title = useStopTitle();
  const stopFacts = useStopFacts();
  const alternativeAction = useAlternativeAction();
  const starts = getStopStarts({ start: actions.start, stop });
  const aside = useSetAside({ next, stopKey: stop.key });

  return (
    <NextStopScreen
      {...facts}
      actions={actions}
      alternative={
        alternative && {
          action: alternativeAction(alternative),
          kind: getStopKind(alternative),
          minutes: alternative.minutes,
          start: getStopStarts({ start: actions.start, stop: alternative }).start,
          title: title(alternative),
        }
      }
      aside={aside}
      generationId={generationId}
      lesson={lesson}
      menu={
        <StopSkipMenu onSkip={actions.skip?.bind(null, stop)} stop={stop} title={title(stop)} />
      }
      notWritten={notWritten}
      writing={writing}
      stop={{
        about: asksReviewQuestions(stop) && <ReviewIntro />,
        defer:
          stop.paper?.canDefer && actions.defer
            ? actions.defer.bind(null, stop.paper.day)
            : undefined,
        deferTo: next.datedMock?.key === stop.key ? "nextDay" : "nextLessons",
        facts: stopFacts(stop),
        id: stop.key,
        kind: getStopKind(stop),
        lessonId: stop.lessonId,
        // A lesson says what it teaches on the row that led here and on its first screen.
        line: stop.kind === "lesson" ? null : stop.summary,
        minutes: stop.minutes,
        skip: stop.canSkip ? actions.skip?.bind(null, stop) : undefined,
        ...starts,
        started: stop.status === "active",
        title: getShownTitle({ next, stop, title: title(stop) }),
      }}
    />
  );
}
