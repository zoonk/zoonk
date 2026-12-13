"use client";

import { type ExamDocument } from "@zoonk/core/exams/exam-document";
import {
  GenerationTimeline,
  GenerationTimelineHeader,
  GenerationTimelineStatus,
} from "@zoonk/ui/components/generation-timeline";
import { useAnimatedProgress } from "@zoonk/ui/hooks/use-animated-progress";
import { useExtracted } from "next-intl";
import { GenerationFailureNotice, WaitMeter } from "../../generation/generation-wait";
import { PlanReadyHeading } from "./plan-building";
import { WaitHeading } from "./wait-parts";
import { type WaitStop } from "./wait-run";

/** Reading a notice and fitting it into the plan usually takes about four minutes. */
const READING_MS = 240_000;

const PLAN_BUILT_PROGRESS = 40;

/** Bars given the same `since` show the same value, wherever on the screen they are. */
export function useNoticeProgress({
  holding,
  since,
  stopped,
}: {
  holding: boolean;
  since: number;
  stopped: WaitStop | null;
}): number {
  return useAnimatedProgress({
    active: !holding && !stopped,
    estimatedMs: READING_MS,
    progress: holding ? 100 : PLAN_BUILT_PROGRESS,
    since,
    target: 100,
  });
}

export function useNoticeTitle(lastNotice: boolean): string {
  const t = useExtracted();

  return lastNotice
    ? t("Reading the last edition's official documents")
    : t("Reading the exam's official documents");
}

export function NoticeReading({
  barHasMainAction,
  document,
  holding,
  lastNotice,
  since,
  stopped,
}: {
  barHasMainAction: boolean;
  document: ExamDocument;
  holding: boolean;
  lastNotice: boolean;
  since: number;
  stopped: WaitStop | null;
}) {
  const t = useExtracted();

  const stop = holding ? null : stopped;

  const title = useNoticeTitle(lastNotice);
  const value = useNoticeProgress({ holding, since, stopped: stop });

  return (
    <GenerationTimeline data-paused={stop ? "" : undefined}>
      <GenerationTimelineHeader>
        {!stop &&
          (holding ? (
            <PlanReadyHeading />
          ) : (
            <WaitHeading
              description={
                lastNotice
                  ? t(
                      "The next edition's documents aren't out yet, so your plan follows the last one's subjects and topics. We'll tell you when the new ones are out. This usually takes a few minutes.",
                    )
                  : t(
                      "{document, select, notice {Your plan will follow the exam's subjects, topics and dates.} other {Your plan will follow the official guide's parts, topics and dates.}} This usually takes a few minutes.",
                      { document },
                    )
              }
              title={title}
            />
          ))}

        {stop ? (
          <GenerationFailureNotice
            barHasMainAction={barHasMainAction}
            failure={stop.failure}
            retry={stop.retry}
          />
        ) : (
          <WaitMeter
            label={title}
            step={null}
            done={holding}
            statuses={[holding ? "completed" : "active"]}
            value={value}
            weights={[READING_MS / 1000 / (1 - PLAN_BUILT_PROGRESS / 100)]}
          />
        )}
      </GenerationTimelineHeader>

      <GenerationTimelineStatus>{holding ? t("Your plan is ready") : ""}</GenerationTimelineStatus>
    </GenerationTimeline>
  );
}
