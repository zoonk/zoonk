"use client";

import { CourseChapters } from "@/components/courses/course-chapters";
import { getLessonPath } from "@/lib/learn-paths";
import { type seeCourse } from "@zoonk/core/teams/lessons/see-course";
import { ChapterMark } from "@zoonk/learn/_components/chapter-mark";
import {
  ListRowContent,
  ListRowLeading,
  ListRowLink,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { StatusMark } from "@zoonk/learn/_components/status-mark";
import { useExtracted } from "next-intl";
import { type z } from "zod";
import { findNext } from "./find-next";

type SeenCourse = z.output<typeof seeCourse.output>;
type Lesson = SeenCourse["lessons"][number];
type InCompany = { company: string };

export function LessonMark({
  isDone,
  isKnown = false,
  isNext,
}: {
  isDone: boolean;
  isKnown?: boolean;
  isNext: boolean;
}) {
  const t = useExtracted();

  if (isDone) {
    return (
      <StatusMark
        label={t({
          description:
            "[completion-status] Indicates that a learning item, task, or preparation step is finished.",
          id: "studyItemDone",
          message: "Done",
        })}
        status="done"
      />
    );
  }

  if (isKnown) {
    return (
      <StatusMark
        label={t({
          description:
            "A lesson of a course at work that somebody doesn't need: their practice showed they know it.",
          message: "You know this",
        })}
        status="skipped"
      />
    );
  }

  return isNext ? (
    <StatusMark label={t("Up next")} status="next" />
  ) : (
    <StatusMark label={t("Coming up")} status="todo" />
  );
}

export function LessonRow({
  givenId,
  company,
  isNext,
  lesson: { id, isDone, isKnown, minutes, title },
}: InCompany & { givenId: string; isNext: boolean; lesson: Lesson }) {
  const t = useExtracted();

  return (
    <ListRowLink href={getLessonPath({ company, givenId, lessonId: id })}>
      <ListRowLeading>
        <LessonMark isDone={isDone} isKnown={isKnown} isNext={isNext} />
      </ListRowLeading>
      <ListRowContent>
        <ListRowTitle>{title}</ListRowTitle>
      </ListRowContent>
      <ListRowTrailing>{t("{minutes} min", { minutes: String(minutes) })}</ListRowTrailing>
    </ListRowLink>
  );
}

/** Each chapter says how far they are in it, and the one they're in is open. */
export function LessonsByChapter({
  chapters,
  nextId,
  ...course
}: InCompany & Pick<SeenCourse, "chapters" | "givenId" | "lessons"> & { nextId?: string }) {
  const t = useExtracted();
  const { lessons, ...inCourse } = course;

  return (
    <CourseChapters
      chapters={chapters.map(({ id, title }) => {
        const its = lessons.filter(({ chapterId }) => chapterId === id);
        const left = findNext(its);
        const done = its.filter(({ isDone, isKnown }) => isDone || isKnown).length;
        const isNext = its.some((lesson) => lesson.id === nextId);

        const lengths = t("{count, plural, one {# lesson} other {# lessons}}", {
          count: its.length,
        });

        return {
          children: its.map((lesson) => (
            <LessonRow
              isNext={lesson.id === nextId}
              key={lesson.id}
              lesson={lesson}
              {...inCourse}
            />
          )),
          id,
          isOpen: isNext,
          mark: (
            <ChapterMark
              chapter={{
                lessonsDone: done,
                lessonsTotal: its.length,
                state: left ? "upcoming" : "done",
                writing: false,
              }}
              isNext={isNext}
            />
          ),
          title,
          value:
            left &&
            (done > 0
              ? t("{done, number} of {total, number}", { done, total: its.length })
              : lengths),
        };
      })}
    />
  );
}
