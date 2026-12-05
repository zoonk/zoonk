"use client";

import { type SyllabusChapter } from "@zoonk/core/view-models/syllabus/syllabus-contract";
import { Spinner } from "@zoonk/ui/components/spinner";
import { cn } from "@zoonk/ui/lib/utils";
import { ChapterMark } from "../_components/chapter-mark";
import {
  CURRENT_ROW_CLASS,
  ListRow,
  ListRowBody,
  ListRowButton,
  ListRowChevronSpace,
  ListRowContent,
  ListRowLeading,
  ListRowLink,
  ListRowTitle,
  ListRowTrailing,
} from "../_components/list-group";
import { useFormatPlanDate } from "../plan/plan-date-text";
import { FarTopicSheet } from "../topic-outline/far-topic-sheet";
import { useTopicOutlineActions } from "../topic-outline/topic-outline-actions";
import { useWritingLine } from "../topic-outline/use-far-topic-line";

function ChapterMeta({ chapter }: { chapter: SyllabusChapter }) {
  const formatPlanDate = useFormatPlanDate();

  if (chapter.state === "done" || !chapter.nextDate) {
    return null;
  }

  return formatPlanDate(chapter.nextDate);
}

/**
 * The row's mark says what a line once did: being written (a spinner, its line said aloud), skipped
 * because the learner knows it, next, or how far into it.
 */
function ChapterRowMark({ chapter, isNext }: { chapter: SyllabusChapter; isNext: boolean }) {
  const writingLine = useWritingLine();

  if (chapter.writing && !isNext) {
    const line = writingLine({ far: chapter.far, lessons: chapter.plannedLessons });

    return (
      <span className="flex size-4 items-center justify-center">
        <Spinner className="text-muted-foreground size-3.5" />
        {line && <span className="sr-only">{line}</span>}
      </span>
    );
  }

  return <ChapterMark chapter={chapter} isNext={isNext} skipped={chapter.known} />;
}

export function SyllabusChapterRow({
  chapter,
  chapterHref,
  href,
}: {
  chapter: SyllabusChapter;
  chapterHref: (chapterId: string) => string;
  href: string | null;
}) {
  const isNext = chapter.state === "current";
  const outlineActions = useTopicOutlineActions();

  const content = (
    <>
      <ListRowLeading>
        <ChapterRowMark chapter={chapter} isNext={isNext} />
      </ListRowLeading>
      <ListRowBody>
        <ListRowContent>
          <ListRowTitle
            className={cn(
              "line-clamp-2",
              (chapter.state === "done" || chapter.writing || (!href && !chapter.skillId)) &&
                "text-muted-foreground",
            )}
          >
            {chapter.title}
          </ListRowTitle>
        </ListRowContent>
        <ListRowTrailing>
          <ChapterMeta chapter={chapter} />
        </ListRowTrailing>
      </ListRowBody>
    </>
  );

  const className = cn(isNext && CURRENT_ROW_CLASS);

  if (!href && chapter.writing && chapter.skillId && outlineActions) {
    return (
      <FarTopicSheet
        actions={outlineActions}
        chapterHref={chapterHref}
        lessons={chapter.plannedLessons}
        nextDate={chapter.nextDate}
        skillId={chapter.skillId}
        title={chapter.title}
        trigger={<ListRowButton className={className} />}
      >
        {content}
      </FarTopicSheet>
    );
  }

  if (!href) {
    return (
      <ListRow className={className}>
        {content}
        <ListRowChevronSpace />
      </ListRow>
    );
  }

  return (
    <ListRowLink className={className} href={href}>
      {content}
    </ListRowLink>
  );
}
