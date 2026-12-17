"use client";

import { type ExamDocument } from "@zoonk/core/exams/exam-document";
import { GenerationTimeline } from "@zoonk/ui/components/generation-timeline";
import { useAnimatedProgress } from "@zoonk/ui/hooks/use-animated-progress";
import { MS_PER_SECOND } from "@zoonk/utils/date";
import { useExtracted } from "next-intl";
import { WaitMeter } from "../../generation/generation-wait";

/** Reading a notice and fitting it into the plan usually takes about four minutes. */
const READING_SECONDS = 240;

const PLAN_BUILT_PROGRESS = 40;

/** The whole bar's length, whose first part, the plan's build, is over by the time this one shows. */
export const NOTICE_SECONDS = READING_SECONDS / (1 - PLAN_BUILT_PROGRESS / 100);

/** Bars given the same `since` show the same value, wherever on the screen they are. */
export function useNoticeProgress(since: number): number {
  return useAnimatedProgress({
    active: true,
    estimatedMs: READING_SECONDS * MS_PER_SECOND,
    progress: PLAN_BUILT_PROGRESS,
    since,
    target: 100,
  });
}

export function useNoticeTitle(lastNotice: boolean): string {
  const t = useExtracted();

  return lastNotice
    ? t("Reading the last edition’s official documents")
    : t("Reading the exam’s official documents");
}

export type PlanNotice = { document: ExamDocument; lastNotice: boolean };

/** What the plan will follow once the notice is read. */
export function NoticeWords({ document, lastNotice }: PlanNotice) {
  const t = useExtracted();

  return (
    <p className="text-muted-foreground text-sm">
      {lastNotice
        ? t(
            "The next edition’s documents aren’t out yet, so your plan follows the last one’s subjects and topics. We’ll tell you when the new ones are out.",
          )
        : t(
            "{document, select, notice {Your plan will follow the exam’s subjects, topics and dates.} other {Your plan will follow the official guide’s parts, topics and dates.}}",
            { document },
          )}
    </p>
  );
}

export function NoticeReading({ since, ...notice }: PlanNotice & { since: number }) {
  const title = useNoticeTitle(notice.lastNotice);
  const value = useNoticeProgress(since);

  return (
    <GenerationTimeline>
      <NoticeWords {...notice} />
      <WaitMeter
        done={false}
        label={title}
        statuses={["active"]}
        step={null}
        value={value}
        weights={[NOTICE_SECONDS]}
      />
    </GenerationTimeline>
  );
}
