"use client";

import { useExtracted } from "next-intl";
import { getBlockKind } from "./block-kind";
import { getDayStops } from "./day-stops";
import { type NextStopAlternative, type NextStopFacts, NextStopScreen } from "./next-stop-screen";
import { ReviewIntro, noteReviewStart, useReviewLine } from "./review-intro";
import { useSessionQueueAside } from "./session-queue";
import { getSessionQueue } from "./session-queue-rows";
import { type DayStep, type LessonReadiness } from "./session-types";
import { NamedStudyBlockSkipMenu } from "./study-block-skip-menu";
import { hasCapsules, useBlockDetail, useBlockTitle } from "./use-block-copy";
import { useSessionAction } from "./use-session-action";

export type { NextStopLesson, NextStopTap } from "./next-stop-screen";

export type NextStopActions = {
  skip?: (block: DayStep) => Promise<void>;
  refresh: () => void;
  readLesson?: (lessonId: string) => Promise<LessonReadiness | null>;
  start: (step: DayStep) => Promise<boolean>;
  stop: () => Promise<boolean>;
};

/** A verb for what the learner can do meanwhile; only an unusual step needs its name. */
function useAlternativeLabel() {
  const t = useExtracted();
  const title = useBlockTitle();

  return (alternative: DayStep): string => {
    if (alternative.checkpoint) {
      return t({
        description:
          '[challenge-button] {title} is the name of one of the day\'s challenges, such as "The Trickster", never a course.',
        message: "Start {title}",
        values: { title: title(alternative) },
      });
    }

    return alternative.kind === "review" ? t("Review now") : t("Practice now");
  };
}

/** Up next as the planned day draws it. `UpNext` is the same screen for a goal's set. */
export function NextStop({
  actions,
  alternative,
  block,
  blocks,
  minutesLeft,
  sessionBar,
  ...facts
}: NextStopFacts & {
  actions: NextStopActions;
  alternative: DayStep | null;
  block: DayStep;
  blocks: readonly DayStep[];
  minutesLeft: number;
  sessionBar: { completed: number; total: number };
}) {
  const t = useExtracted();
  const { goalId, tap } = facts;
  const title = useBlockTitle();
  const alternativeLabel = useAlternativeLabel();
  const line = useReviewLine({ block, detail: useBlockDetail()(block), goalId });
  const rows = getSessionQueue({ blocks, nextPosition: block.position });
  const aside = useSessionQueueAside({ left: minutesLeft, rows });
  const stopDay = useSessionAction({ action: actions.stop });
  const day = getDayStops({ blocks, nextPosition: block.position });

  const start = (step: DayStep) => {
    if (hasCapsules(step)) {
      noteReviewStart(goalId);
    }

    return actions.start(step);
  };

  const toAlternative = (step: DayStep): NextStopAlternative => ({
    action: alternativeLabel(step),
    kind: getBlockKind(step),
    minutes: step.estimatedMinutes,
    start: () => start(step),
    title: title(step),
  });

  return (
    <NextStopScreen
      {...facts}
      actions={actions}
      alternative={alternative && toAlternative(alternative)}
      aside={aside}
      line={{
        label: t(
          "{done, plural, =0 {# of {total} done today} one {# of {total} done today} other {# of {total} done today}}",
          { done: day.done, total: String(day.stops.length) },
        ),
        stops: day.stops,
      }}
      renderMenu={({ busy }) => (
        <NamedStudyBlockSkipMenu
          block={block}
          onSelect={tap?.state === "opening" ? undefined : actions.skip}
          onStop={sessionBar.completed > 0 ? stopDay.run : undefined}
          stopDisabled={busy || stopDay.isPending}
        />
      )}
      stop={{
        about: hasCapsules(block) && <ReviewIntro weakest={block.weakest} />,
        id: block.position,
        kind: getBlockKind(block),
        lessonId: block.kind === "learn" ? block.lessonId : null,
        line,
        minutes: block.estimatedMinutes,
        start: () => start(block),
        started: block.status === "active",
        title: title(block),
      }}
      stopDay={stopDay}
    />
  );
}
