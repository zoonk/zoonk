"use client";

import { useExtracted } from "next-intl";
import { BuddyArt } from "../../buddies/buddy-art";
import { type LearnBuddy } from "../../buddies/use-buddy-name";
import {
  type GenerationFirstLesson,
  type GenerationRun,
  toHeldRun,
} from "../../generation/generation-run";
import { GenerationWait } from "../../generation/generation-wait";
import { FirstLessonRow } from "../../wait/first-lesson-row";
import { WaitHeading } from "./wait-parts";
import { isRunStopped } from "./wait-run";

/** Where the learner goes once the plan is ready: the time question, or the plan itself. */
export type PlanNext = "plan" | "timeQuestion";

/** Before the time question the plan isn't shown yet, so the heading says what comes first. */
export function PlanReadyHeading({ next }: { next: PlanNext }) {
  const t = useExtracted();

  return next === "plan" ? (
    <WaitHeading description={t("See it whenever you're ready.")} title={t("Your plan is ready")} />
  ) : (
    <WaitHeading description={t("Then you'll see your plan.")} title={t("One last question")} />
  );
}

/** The plan build's progress view: its steps, then lesson 1 being written alongside it. */
export function PlanBuilding({
  barHasMainAction,
  buddy,
  firstLesson,
  holding,
  next,
  retryInBar,
  run,
  since,
}: {
  barHasMainAction: boolean;
  /** The learner's buddy, thinking over a build that stopped; `undefined` while it isn't known. */
  buddy?: LearnBuddy | null;
  firstLesson: GenerationFirstLesson | null;
  holding: boolean;
  next: PlanNext;
  retryInBar: boolean;
  run: GenerationRun;
  since: number;
}) {
  const t = useExtracted();
  const stopped = isRunStopped(run);

  return (
    <>
      <GenerationWait
        barHasMainAction={barHasMainAction}
        className="**:data-[slot=generation-timeline-progress]:[&>span:first-child]:rounded-meter **:data-[slot=generation-timeline-segment]:rounded-none **:data-[slot=generation-timeline-segment]:*:rounded-none **:data-[slot=generation-timeline-progress]:[&>span:first-child]:gap-0 **:data-[slot=generation-timeline-progress]:[&>span:first-child]:overflow-hidden"
        doneLabel={holding ? t("Your plan is ready") : undefined}
        kind="curriculum"
        retryInBar={retryInBar}
        run={holding ? toHeldRun(run) : run}
        since={since}
      >
        {holding ? (
          <PlanReadyHeading next={next} />
        ) : (
          <WaitHeading
            buddy={
              stopped &&
              buddy !== undefined && (
                <BuddyArt
                  buddy={buddy}
                  className="[--buddy-height:--spacing(24)]"
                  expression="think"
                  fit="ink"
                  view="body"
                />
              )
            }
            description={
              stopped
                ? t("Your answers are saved.")
                : t(
                    "We're choosing what to learn first and fitting it into your days. A new subject can take a minute or two.",
                  )
            }
            title={stopped ? t("Building your plan stopped") : t("Building your plan")}
          />
        )}
      </GenerationWait>

      {firstLesson && <FirstLessonRow lesson={firstLesson} run={run} />}
    </>
  );
}
