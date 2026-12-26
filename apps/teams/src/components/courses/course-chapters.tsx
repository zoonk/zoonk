"use client";

import {
  LIST_ROW_INTERACTIVE_CLASS,
  ListGroup,
  ListRowBody,
  ListRowContent,
  ListRowLeading,
  ListRowTitle,
  ListRowTrailing,
  ROW_FOLD_CLASS,
} from "@zoonk/learn/_components/list-group";
import { Button } from "@zoonk/ui/components/button";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
  FoldChevron,
} from "@zoonk/ui/components/collapsible";
import { useExtracted } from "next-intl";
import { useState } from "react";

const LONG = 30;
const SHOWN_AT_FIRST = 12;

export type CourseChapter = {
  /** Its lessons, under it. */
  children: React.ReactNode;
  id: string;
  isOpen?: boolean;
  mark: React.ReactNode;
  title: string;
  value?: React.ReactNode;
};

function ChapterFold({ children, isOpen = false, mark, title, value }: CourseChapter) {
  return (
    <Collapsible defaultOpen={isOpen}>
      <CollapsibleTrigger className={LIST_ROW_INTERACTIVE_CLASS}>
        <ListRowLeading>{mark}</ListRowLeading>
        <ListRowBody>
          <ListRowContent>
            <ListRowTitle>{title}</ListRowTitle>
          </ListRowContent>
          {value && <ListRowTrailing>{value}</ListRowTrailing>}
        </ListRowBody>
        <FoldChevron />
      </CollapsibleTrigger>
      <CollapsibleContent className={ROW_FOLD_CLASS}>
        <div className="nested-rows flex flex-col pb-2">{children}</div>
      </CollapsibleContent>
    </Collapsible>
  );
}

/** A course as long as a book, one row for each chapter. */
export function CourseChapters({ chapters }: { chapters: readonly CourseChapter[] }) {
  const t = useExtracted();
  const openAt = chapters.findIndex(({ isOpen }) => isOpen);
  const [isWhole, setIsWhole] = useState(chapters.length <= LONG);
  const shown = isWhole ? chapters : chapters.slice(0, Math.max(SHOWN_AT_FIRST, openAt + 2));
  const more = chapters.length - shown.length;

  return (
    <div className="flex flex-col gap-4">
      <ListGroup as="ol">
        {shown.map((chapter) => (
          <li key={chapter.id}>
            <ChapterFold {...chapter} />
          </li>
        ))}
      </ListGroup>
      {more > 0 && (
        <Button className="self-start" onClick={() => setIsWhole(true)} variant="outline">
          {t("{count, plural, one {Show # more chapter} other {Show # more chapters}}", {
            count: more,
          })}
        </Button>
      )}
    </div>
  );
}
