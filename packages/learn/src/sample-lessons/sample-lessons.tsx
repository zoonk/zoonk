"use client";

import { type SampleLesson } from "@zoonk/core/catalog/sample-lesson-contract";
import { BusyIcon } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import {
  BookOpenIcon,
  GraduationCapIcon,
  LanguagesIcon,
  type LucideIcon,
  PlayIcon,
} from "lucide-react";
import { useExtracted } from "next-intl";
import { type ReactNode, createContext, use, useId } from "react";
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

const GOAL_ICON: Readonly<Record<SampleLesson["kind"], LucideIcon>> = {
  exam: GraduationCapIcon,
  language: LanguagesIcon,
  learn: BookOpenIcon,
};

type SampleLessonsValue = {
  /** Opens a lesson on a page that knows where it was opened from, so its end leads back there. */
  hrefOf: (lessonId: string) => string;
  lessons: readonly SampleLesson[];
};

const SampleLessonsContext = createContext<SampleLessonsValue | null>(null);

/** The lessons a screen offers to try; a screen without a host's offers none. */
export function SampleLessonsProvider({
  children,
  ...value
}: SampleLessonsValue & { children: ReactNode }) {
  return <SampleLessonsContext value={value}>{children}</SampleLessonsContext>;
}

/** `except` is the language the learner already asked to learn: their own lesson 1 is coming. */
export function useSampleLessons(except?: string | null): readonly SampleLesson[] {
  const lessons = use(SampleLessonsContext)?.lessons ?? [];
  return except ? lessons.filter(({ course }) => course.targetLanguage !== except) : lessons;
}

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

function RowPlay() {
  return (
    <BusyIcon className="size-4 shrink-0 self-center">
      <PlayIcon aria-hidden="true" className="size-full" />
    </BusyIcon>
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
  const hrefOf = use(SampleLessonsContext)?.hrefOf ?? String;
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

/** The lessons under their title; nothing while there are none to try. */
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
