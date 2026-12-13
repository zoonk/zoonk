"use client";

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
} from "../_components/list-group";
import { FarTopicSheet } from "../topic-outline/far-topic-sheet";
import { useTopicOutlineActions } from "../topic-outline/topic-outline-actions";
import { type SyllabusChapter } from "./syllabus-types";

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
        <ChapterMark chapter={chapter} isNext={isNext} skipped={chapter.known} />
      </ListRowLeading>
      <ListRowBody>
        <ListRowContent>
          <ListRowTitle
            className={cn(
              "line-clamp-2",
              (chapter.state === "done" || (!href && !chapter.skillId)) && "text-muted-foreground",
            )}
          >
            {chapter.title}
          </ListRowTitle>
        </ListRowContent>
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
