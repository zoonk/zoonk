"use client";

import {
  type CompletedLesson,
  type CompletedLessonFilter,
} from "@zoonk/core/completed-lessons/contract";
import { buttonVariants } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import { useFormatter } from "next-intl";
import {
  ListRow,
  ListRowBody,
  ListRowContent,
  ListRowLeading,
  ListRowLinkWithAction,
  ListRowTitle,
  ListRowTrailing,
} from "../_components/list-group";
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

const DAY_START = "YYYY-MM-".length;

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
  tones,
}: {
  href: string;
  lesson: CompletedLesson;
  saves: LessonSaves;
  tones: GroupTones;
}) {
  const format = useFormatter();
  const state = { saved: lesson.saved, target: lesson.lessonId };

  const body = (
    <>
      {tones.size > 0 && (
        <ListRowLeading className="size-4">
          <GroupDot tone={lesson.group === null ? undefined : tones.get(lesson.group)} />
        </ListRowLeading>
      )}
      <ListRowBody>
        <ListRowContent>
          <ListRowTitle>{lesson.title}</ListRowTitle>
        </ListRowContent>
        <ListRowTrailing>
          <time className="tabular-nums" dateTime={lesson.finishedOn}>
            {format.number(Number(lesson.finishedOn.slice(DAY_START)))}
          </time>
        </ListRowTrailing>
      </ListRowBody>
    </>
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
      prefetch="intent"
    >
      {body}
    </ListRowLinkWithAction>
  );
}
