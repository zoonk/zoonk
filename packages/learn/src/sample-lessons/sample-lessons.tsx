"use client";

import { type SampleLesson } from "@zoonk/core/catalog/sample-lesson-contract";
import { RowPlay } from "@zoonk/ui/components/row-chevron";
import { cn } from "@zoonk/ui/lib/utils";
import { BookOpenIcon, GraduationCapIcon, LanguagesIcon, type LucideIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useId } from "react";
import {
  ListGroup,
  ListRowButton,
  ListRowContent,
  ListRowDescription,
  ListRowIcon,
  ListRowLink,
  ListRowTitle,
  ListRowTrailing,
} from "../_components/list-group";
import { PageSectionTitle } from "../_components/page";
import { useFormatDuration } from "../_utils/time-format";
import { useSampleLessonHref, useSampleLessons } from "./sample-lessons-context";

const GOAL_ICON: Readonly<Record<SampleLesson["kind"], LucideIcon>> = {
  exam: GraduationCapIcon,
  language: LanguagesIcon,
  learn: BookOpenIcon,
};

/** "Try a lesson" names the same thing everywhere: a title, a row and a screen. */
export function useTryLessonWords(): string {
  const t = useExtracted();

  return t({
    description:
      "Over a short list of real lessons anyone can play now, to see how Zoonk works. One lesson each, never a whole course.",
    message: "Try a lesson",
  });
}

function RowFace({ course, kind, lesson }: SampleLesson) {
  const formatDuration = useFormatDuration();
  const Icon = GOAL_ICON[kind];

  return (
    <>
      <ListRowIcon>
        <Icon />
      </ListRowIcon>
      <ListRowContent>
        <ListRowTitle>{course.title}</ListRowTitle>
        <ListRowDescription>{lesson.title}</ListRowDescription>
      </ListRowContent>
      <ListRowTrailing>{formatDuration(lesson.minutes)}</ListRowTrailing>
    </>
  );
}

/** `play` starts the lesson itself, for a screen that saves something first; `playing` is the one on its way. */
export type PlaySampleLesson = { play: (lessonId: string) => void; playing: string | null };

export function SampleLessonRows({
  disabled = false,
  except,
  labelledBy,
  onPlay,
}: {
  disabled?: boolean;
  except?: string | null;
  labelledBy: string;
  onPlay?: PlaySampleLesson;
}) {
  const hrefOf = useSampleLessonHref() ?? String;
  const lessons = useSampleLessons(except);

  return (
    <ListGroup aria-labelledby={labelledBy} data-slot="sample-lessons" role="group">
      {lessons.map((item) =>
        onPlay ? (
          <ListRowButton
            aria-busy={onPlay.playing === item.lesson.id || undefined}
            chevron={false}
            disabled={disabled}
            key={item.lesson.id}
            onClick={() => onPlay.play(item.lesson.id)}
          >
            <RowFace {...item} />
            <RowPlay />
          </ListRowButton>
        ) : (
          <ListRowLink
            end={<RowPlay />}
            href={hrefOf(item.lesson.id)}
            key={item.lesson.id}
            lessonWritten
          >
            <RowFace {...item} />
          </ListRowLink>
        ),
      )}
    </ListGroup>
  );
}

export function SampleLessons({
  className,
  ...rows
}: Omit<React.ComponentProps<typeof SampleLessonRows>, "labelledBy"> & { className?: string }) {
  const title = useTryLessonWords();
  const titleId = useId();

  if (useSampleLessons(rows.except).length === 0) {
    return null;
  }

  return (
    <section aria-labelledby={titleId} className={cn("flex flex-col gap-1", className)}>
      <PageSectionTitle id={titleId}>{title}</PageSectionTitle>
      <SampleLessonRows labelledBy={titleId} {...rows} />
    </section>
  );
}
