"use client";

import { type PlanChapterView } from "@zoonk/core/plans/plan-view-contract";
import { Spinner } from "@zoonk/ui/components/spinner";
import { RotateCcwIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { ChapterMark } from "../_components/chapter-mark";
import { useWritingLine } from "../topic-outline/use-far-topic-line";
import { ChapterNode } from "./rail";

function isSkipped(chapter: PlanChapterView): boolean {
  return chapter.skills.length > 0 || chapter.testedOut;
}

/**
 * What a chapter's row says by its mark, where it once said it in a line: being written (a
 * spinner), skipped because the learner knows it, more on an earlier topic (the review mark), and on
 * the rail a dot before it starts and the shared done check once finished.
 */
export function ChapterRowMark({
  chapter,
  isNext,
  onRail,
}: {
  chapter: PlanChapterView;
  isNext: boolean;
  onRail: boolean;
}) {
  const t = useExtracted();
  const writingLine = useWritingLine();
  const inProgress = chapter.state !== "done" && chapter.lessonsDone > 0;

  if (chapter.writing && !isNext) {
    return (
      <span className="bg-background flex size-4 items-center justify-center rounded-full">
        <Spinner className="text-muted-foreground size-3" />
        <span className="sr-only">
          {writingLine({
            far: chapter.far,
            lessons: chapter.plannedLessons,
            nextDate: chapter.nextDate,
          })}
        </span>
      </span>
    );
  }

  if (chapter.deeper && !isNext && chapter.state !== "done") {
    return (
      <span className="bg-background flex size-4 items-center justify-center rounded-full">
        <RotateCcwIcon aria-hidden="true" className="text-kind-review size-3.5" />
        <span className="sr-only">{t("More on an earlier topic")}</span>
      </span>
    );
  }

  if (onRail && chapter.state !== "done" && !isNext && !inProgress && !isSkipped(chapter)) {
    return <ChapterNode />;
  }

  const mark = <ChapterMark chapter={chapter} isNext={isNext} skipped={isSkipped(chapter)} />;

  return onRail && chapter.state === "done" ? (
    <span className="bg-background rounded-full">{mark}</span>
  ) : (
    mark
  );
}
