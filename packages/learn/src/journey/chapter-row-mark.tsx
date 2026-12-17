"use client";

import { ChapterMark } from "../_components/chapter-mark";
import { type PathChapterView } from "./path-stages";
import { ChapterNode } from "./rail";

function isSkipped(chapter: PathChapterView): boolean {
  return chapter.skills.length > 0 || chapter.lessonsKnown === chapter.lessonsTotal;
}

/**
 * What a chapter's row says by its mark: skipped because the learner knows it, and on the rail a
 * dot before it starts and the shared done check once finished.
 */
export function ChapterRowMark({ chapter, onRail }: { chapter: PathChapterView; onRail: boolean }) {
  const isNext = chapter.state === "current";
  const inProgress = chapter.state !== "done" && chapter.lessonsDone > 0;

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
