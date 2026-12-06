"use client";

import { type ChapterLessonView } from "@zoonk/core/view-models/chapter/chapter-contract";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { useFormatDuration } from "../_utils/time-format";
import { DayMeter, type DaySegmentState } from "../today/day-segments";
import { getPlanLessons } from "./lesson-list";
import { DoneMark } from "./status-mark";

type MeterLesson = Pick<ChapterLessonView, "lessonId" | "minutes" | "plan" | "state">;

/** Every lesson the plan counts here is done. */
export function isEveryLessonDone(lessons: readonly MeterLesson[]): boolean {
  const counted = getPlanLessons(lessons);
  return counted.length > 0 && counted.every((lesson) => lesson.state === "done");
}

function getLessonPart(lesson: MeterLesson): DaySegmentState {
  if (lesson.state === "done") {
    return "done";
  }

  return lesson.state === "next" ? "current" : "ahead";
}

/**
 * A chapter's or a unit's lessons as a cell each, the place it holds on the left and its minutes on
 * the right. Once every lesson is done the place turns to a check.
 */
export function LessonsMeter({
  chip,
  lessons,
  place,
}: {
  chip?: React.ReactNode;
  lessons: readonly MeterLesson[];
  place: string | null;
}) {
  const t = useExtracted();
  const formatDuration = useFormatDuration();
  const counted = getPlanLessons(lessons);
  const minutes = counted.reduce((sum, lesson) => sum + lesson.minutes, 0);
  const done = counted.filter((lesson) => lesson.state === "done").length;
  const finished = isEveryLessonDone(lessons);

  return (
    <div className="flex flex-col gap-2 pt-3" data-slot="lessons-meter">
      <DayMeter
        label={t("{done, number} of {total, number} lessons done", { done, total: counted.length })}
        parts={counted.map((lesson) => ({ id: lesson.lessonId, state: getLessonPart(lesson) }))}
      />
      <p className="text-muted-foreground flex min-h-6 items-center justify-between gap-3 font-mono text-xs tabular-nums">
        <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
          {(place || finished) && (
            <span className={cn("flex items-center gap-1.5", finished && "text-success")}>
              {finished && <DoneMark />}
              {place}
              {finished && (
                <span className="sr-only">
                  {t({
                    description:
                      "[completion-status] Indicates that a learning item, task, or preparation step is finished.",
                    id: "studyItemDone",
                    message: "Done",
                  })}
                </span>
              )}
            </span>
          )}
          {chip}
        </span>
        {minutes > 0 && <span className="shrink-0">{formatDuration(minutes)}</span>}
      </p>
    </div>
  );
}
