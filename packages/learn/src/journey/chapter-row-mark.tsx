"use client";

import { RotateCcwIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { ChapterMark } from "../_components/chapter-mark";
import { type PathChapterView } from "./path-phases";
import { ChapterNode } from "./rail";

function isSkipped(chapter: PathChapterView): boolean {
  return chapter.skills.length > 0 || chapter.testedOut;
}

/**
 * What a chapter's row says by its mark: skipped because the learner knows it, more on an earlier
 * topic (the review mark), and on the rail a dot before it starts and the shared done check once
 * finished.
 */
export function ChapterRowMark({ chapter, onRail }: { chapter: PathChapterView; onRail: boolean }) {
  const t = useExtracted();
  const isNext = chapter.state === "current";
  const inProgress = chapter.state !== "done" && chapter.lessonsDone > 0;

  if (chapter.deeper && chapter.state === "upcoming") {
    return (
      <span className="bg-background flex size-4 items-center justify-center rounded-full">
        <RotateCcwIcon aria-hidden="true" className="text-kind-review size-3.5" />
        <span className="sr-only">{t("More on an earlier topic")}</span>
      </span>
    );
  }

  if (onRail && chapter.state === "upcoming" && !inProgress && !isSkipped(chapter)) {
    return <ChapterNode />;
  }

  const mark = <ChapterMark chapter={chapter} isNext={isNext} skipped={isSkipped(chapter)} />;

  return onRail && chapter.state === "done" ? (
    <span className="bg-background rounded-full">{mark}</span>
  ) : (
    mark
  );
}
