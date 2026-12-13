"use client";

import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
  FoldChevron,
} from "@zoonk/ui/components/collapsible";
import { useExtracted } from "next-intl";
import { useId, useState } from "react";
import {
  LIST_ROW_INTERACTIVE_CLASS,
  ListGroup,
  ListRowContent,
  ListRowLeading,
  ListRowTitle,
} from "../_components/list-group";
import { PageSection, PageSectionHeader, PageSectionTitle } from "../_components/page";
import { StatusMark } from "../_components/status-mark";
import { FoldRow } from "../today/today-fold-row";
import { getDoneChapters } from "./done-chapters";
import { SyllabusChapterRow } from "./syllabus-chapter-row";
import { type SyllabusChapter } from "./syllabus-types";

const CHAPTERS_TITLE_ID = "subject-chapters-title";

const SHOWN_UPCOMING = 4;

function ChapterRows({
  chapterHref,
  chapters,
}: {
  chapterHref: (chapterId: string) => string;
  chapters: readonly SyllabusChapter[];
}) {
  return chapters.map((chapter) => (
    <li
      aria-current={chapter.state === "current" ? "step" : undefined}
      key={chapter.chapterId ?? chapter.title}
    >
      <SyllabusChapterRow
        chapter={chapter}
        chapterHref={chapterHref}
        href={chapter.chapterId ? chapterHref(chapter.chapterId) : null}
      />
    </li>
  ));
}

function useDoneLine() {
  const t = useExtracted();

  return (chapters: readonly SyllabusChapter[]): string => {
    const known = chapters.filter((chapter) => chapter.known).length;
    const done = chapters.length - known;

    if (known === 0) {
      return t("{count, plural, one {# chapter done} other {# chapters done}}", { count: done });
    }

    if (done === 0) {
      return t(
        "{count, plural, one {# chapter you already know} other {# chapters you already know}}",
        { count: known },
      );
    }

    return t(
      "{done, plural, one {# chapter done} other {# chapters done}}, {known, plural, one {# you already know} other {# you already know}}",
      { done, known },
    );
  };
}

function DoneChapters({
  chapterHref,
  chapters,
}: {
  chapterHref: (chapterId: string) => string;
  chapters: readonly SyllabusChapter[];
}) {
  const doneLine = useDoneLine();

  return (
    <Collapsible>
      <CollapsibleTrigger className={LIST_ROW_INTERACTIVE_CLASS}>
        <ListRowLeading>
          <StatusMark status={chapters.every((chapter) => chapter.known) ? "skipped" : "done"} />
        </ListRowLeading>
        <ListRowContent>
          <ListRowTitle className="text-muted-foreground">{doneLine(chapters)}</ListRowTitle>
        </ListRowContent>
        <FoldChevron />
      </CollapsibleTrigger>
      <CollapsibleContent>
        <ul className="flex flex-col [&>li]:border-t">
          <ChapterRows chapterHref={chapterHref} chapters={chapters} />
        </ul>
      </CollapsibleContent>
    </Collapsible>
  );
}

export function SubjectChapters({
  chapterHref,
  chapters,
}: {
  chapterHref: (chapterId: string) => string;
  chapters: readonly SyllabusChapter[];
}) {
  const t = useExtracted();
  const [showAll, setShowAll] = useState(false);
  const listId = useId();
  const done = getDoneChapters(chapters);
  const ahead = chapters.filter((chapter) => chapter.state !== "done");
  const shown = showAll ? ahead : ahead.slice(0, SHOWN_UPCOMING + 1);
  const hidden = ahead.length - shown.length;

  if (chapters.length === 0) {
    return null;
  }

  return (
    <PageSection aria-labelledby={CHAPTERS_TITLE_ID}>
      <PageSectionHeader>
        <PageSectionTitle id={CHAPTERS_TITLE_ID}>{t("Chapters")}</PageSectionTitle>
      </PageSectionHeader>

      <ListGroup as="ul" id={listId}>
        {done.length > 0 && (
          <li>
            <DoneChapters chapterHref={chapterHref} chapters={done} />
          </li>
        )}

        <ChapterRows chapterHref={chapterHref} chapters={shown} />

        {hidden > 0 && (
          <li>
            <FoldRow
              controls={listId}
              label={t("{count, plural, one {# more chapter} other {# more chapters}}", {
                count: hidden,
              })}
              onToggle={() => setShowAll(true)}
              open={showAll}
            />
          </li>
        )}
      </ListGroup>
    </PageSection>
  );
}
