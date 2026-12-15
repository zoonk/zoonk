"use client";

import { RowChevron } from "@zoonk/ui/components/row-chevron";
import { cn } from "@zoonk/ui/lib/utils";
import { BookOpenIcon } from "lucide-react";
import { ListRowChevronSpace, ListRowContent, ListRowDescription } from "../_components/list-group";
import { LearnLink } from "../learn-link";
import { FarTopicSheet } from "../topic-outline/far-topic-sheet";
import { useTopicOutlineActions } from "../topic-outline/topic-outline-actions";
import { useWritingLine } from "../topic-outline/use-far-topic-line";
import { type SyllabusChapter } from "./syllabus-types";

/** A chapter under its topic ends like the topic's own row: its words, then the chevron's slot. */
const TOPIC_CHAPTER_ROW_CLASS = "text-muted-foreground flex min-h-11 items-center gap-3 text-sm";

const TOPIC_CHAPTER_CLASS = cn(
  TOPIC_CHAPTER_ROW_CLASS,
  "hover:text-foreground held-pressed:bg-muted held-pressed:text-foreground focus-visible:ring-ring/50 row-bleed rounded-lg transition-colors outline-none focus-visible:ring-[3px]",
);

function TopicChapterLink({
  chapter,
  chapterHref,
}: {
  chapter: SyllabusChapter;
  chapterHref: ((chapterId: string) => string) | null;
}) {
  const writingLine = useWritingLine();
  const outlineActions = useTopicOutlineActions();

  const line = chapter.chapterId
    ? null
    : writingLine({ far: chapter.far, lessons: chapter.plannedLessons });

  const content = (
    <>
      <BookOpenIcon aria-hidden="true" className="size-4 shrink-0" />
      <ListRowContent className="py-1 wrap-anywhere">
        <span>{chapter.title}</span>
        {line && <ListRowDescription>{line}</ListRowDescription>}
      </ListRowContent>
    </>
  );

  if (!chapterHref || !chapter.chapterId) {
    if (chapterHref && chapter.writing && chapter.skillId && outlineActions) {
      return (
        <FarTopicSheet
          actions={outlineActions}
          chapterHref={chapterHref}
          lessons={chapter.plannedLessons}
          skillId={chapter.skillId}
          title={chapter.title}
          trigger={<button className={cn(TOPIC_CHAPTER_CLASS, "text-left")} type="button" />}
        >
          {content}
          <RowChevron />
        </FarTopicSheet>
      );
    }

    return (
      <span className={TOPIC_CHAPTER_ROW_CLASS}>
        {content}
        <ListRowChevronSpace />
      </span>
    );
  }

  return (
    <LearnLink className={TOPIC_CHAPTER_CLASS} href={chapterHref(chapter.chapterId)}>
      {content}
      <RowChevron />
    </LearnLink>
  );
}

/** Without `chapterHref` the chapters only say what's there: none opens. */
export function TopicChapters({
  chapterHref,
  chapters,
}: {
  chapterHref: ((chapterId: string) => string) | null;
  chapters: readonly SyllabusChapter[];
}) {
  return (
    <ul className="flex flex-col">
      {chapters.map((chapter) => (
        <li key={chapter.chapterId ?? chapter.title}>
          <TopicChapterLink chapter={chapter} chapterHref={chapterHref} />
        </li>
      ))}
    </ul>
  );
}
