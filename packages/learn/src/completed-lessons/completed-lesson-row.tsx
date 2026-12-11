"use client";

import { type CompletedLesson } from "@zoonk/core/completed-lessons/contract";
import { buttonVariants } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import {
  ListRow,
  ListRowBody,
  ListRowLinkWithAction,
  ListRowTrailing,
} from "../_components/list-group";
import { useFormatIsoDate } from "../_utils/iso-date";
import { LessonRowText } from "../lessons/lesson-row-text";
import { LessonSaveButton } from "../saved-lessons/lesson-save-button";
import { type LessonSaves } from "../saved-lessons/use-lesson-saves";
import { SavedBookmarkIcon } from "../saves/save-button";

/** The bookmark's box, empty, so a row without one ends its date where the others do. */
function BookmarkSpace() {
  return (
    <span
      aria-hidden="true"
      className={cn(
        buttonVariants({ edge: "end", size: "icon-lg", variant: "ghost" }),
        "invisible",
      )}
    >
      <SavedBookmarkIcon saved={false} />
    </span>
  );
}

/** Its bookmark saves the lesson for later without opening it. */
export function LessonRow({
  href,
  lesson,
  saves,
}: {
  href: string;
  lesson: CompletedLesson;
  saves: LessonSaves;
}) {
  const formatDate = useFormatIsoDate();
  const state = { saved: lesson.saved, target: lesson.lessonId };

  const body = (
    <ListRowBody>
      <LessonRowText chapterTitle={lesson.chapterTitle} title={lesson.title} />
      <ListRowTrailing>
        <time dateTime={lesson.finishedOn}>{formatDate(lesson.finishedOn)}</time>
      </ListRowTrailing>
    </ListRowBody>
  );

  if (!lesson.available) {
    return (
      <div className="flex items-center gap-1">
        <ListRow className="min-w-0 flex-1 gap-3">{body}</ListRow>
        <BookmarkSpace />
      </div>
    );
  }

  return (
    <ListRowLinkWithAction
      action={
        <LessonSaveButton
          edge="end"
          labelled={false}
          onToggle={() => saves.toggle(state)}
          saved={saves.isSaved(state)}
          size="icon-lg"
          title={lesson.title}
          variant="ghost"
        />
      }
      href={href}
      lessonWritten
    >
      {body}
    </ListRowLinkWithAction>
  );
}
