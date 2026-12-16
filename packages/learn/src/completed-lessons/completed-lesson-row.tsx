"use client";

import {
  type CompletedLesson,
  type CompletedLessonFilter,
} from "@zoonk/core/completed-lessons/contract";
import { type SavedLesson } from "@zoonk/core/saved-lessons/contract";
import { buttonVariants } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import {
  ListRow,
  ListRowContent,
  ListRowDescription,
  ListRowLeading,
  ListRowLink,
  ListRowLinkWithAction,
  ListRowTitle,
} from "../_components/list-group";
import { useFormatIsoDate } from "../_utils/iso-date";
import { LessonSaveButton } from "../saved-lessons/lesson-save-button";
import { type LessonSaves } from "../saved-lessons/use-lesson-saves";
import { SavedBookmarkIcon } from "../saves/save-button";

/** One color per group, in the filter's order, on its tab and on each of its lessons. */
const GROUP_TONES = [
  "bg-viz-accent",
  "bg-viz-secondary",
  "bg-viz-highlight",
  "bg-viz-series-4",
  "bg-viz-series-5",
  "bg-viz-series-6",
] as const;

export type GroupTones = ReadonlyMap<string, string>;

export function getGroupTones(filter: CompletedLessonFilter | null): GroupTones {
  return new Map(
    (filter?.groups ?? []).map((group, index) => [
      group.key,
      GROUP_TONES[index % GROUP_TONES.length] ?? GROUP_TONES[0],
    ]),
  );
}

export function GroupDot({ tone }: { tone: string | undefined }) {
  return (
    <span
      aria-hidden="true"
      className={cn("size-2 shrink-0 rounded-full", tone ?? "invisible")}
      data-slot="group-dot"
    />
  );
}

/** The bookmark's box, empty, so an unavailable lesson leaves the same room for its title. */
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
  tones,
}: {
  href: string;
  lesson: CompletedLesson | SavedLesson;
  /** Null without a goal to keep saves in. */
  saves: LessonSaves | null;
  tones?: GroupTones;
}) {
  const formatDate = useFormatIsoDate();
  const finished = "finishedOn" in lesson ? lesson.finishedOn : null;
  const state = { saved: "saved" in lesson ? lesson.saved : true, target: lesson.lessonId };

  const body = (
    <>
      {tones && tones.size > 0 && "group" in lesson && (
        <ListRowLeading className="size-4">
          <GroupDot tone={lesson.group === null ? undefined : tones.get(lesson.group)} />
        </ListRowLeading>
      )}
      <ListRowContent>
        <ListRowTitle>{lesson.title}</ListRowTitle>
        {(finished || lesson.chapterTitle) && (
          <ListRowDescription>
            {finished && (
              <time dateTime={finished}>
                <span aria-hidden="true">{formatDate(finished, "row", { year: "never" })}</span>
                <span className="sr-only">
                  {formatDate(finished, "sentence", { year: "always" })}
                </span>
              </time>
            )}
            {finished && lesson.chapterTitle && " · "}
            {lesson.chapterTitle}
          </ListRowDescription>
        )}
      </ListRowContent>
    </>
  );

  if (!lesson.available) {
    return (
      <div className="flex items-center gap-1">
        <ListRow className="min-w-0 flex-1 gap-3">{body}</ListRow>
        {saves && <BookmarkSpace />}
      </div>
    );
  }

  if (!saves) {
    return (
      <ListRowLink href={href} lessonWritten>
        {body}
      </ListRowLink>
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
