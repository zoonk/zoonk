import { CourseChapters } from "@/components/courses/course-chapters";
import { getLessonPath } from "@/lib/learn-paths";
import { type seeCourse } from "@zoonk/core/teams/lessons/see-course";
import { ChapterMark } from "@zoonk/learn/_components/chapter-mark";
import { type PictureState, PictureCards } from "@zoonk/learn/_components/picture-card";
import { useExtracted } from "next-intl";
import { type z } from "zod";
import { findNext } from "./find-next";
import { StopCard } from "./stop-card";

type SeenCourse = z.output<typeof seeCourse.output>;
type Lesson = SeenCourse["lessons"][number];
type OfCourse = { company: string; givenId: string };

function toState({ isDone, isGoing, isKnown }: Lesson): PictureState {
  if (isDone) {
    return "done";
  }

  if (isKnown) {
    return "known";
  }

  return isGoing ? "making" : "waiting";
}

export function LessonCard({ company, givenId, lesson }: OfCourse & { lesson: Lesson }) {
  return (
    <StopCard
      href={getLessonPath({ company, givenId, lessonId: lesson.id })}
      picture={lesson.picture}
      state={toState(lesson)}
      title={lesson.title}
    />
  );
}

/** Each chapter says how far they are in it, and the one they're in is open. */
export function ChapterCards({
  chapters,
  lessons,
  ...ofCourse
}: OfCourse & Pick<SeenCourse, "chapters" | "lessons">) {
  const t = useExtracted();
  const nextId = findNext(lessons)?.id;

  return (
    <CourseChapters
      chapters={chapters.map(({ id, title }) => {
        const its = lessons.filter(({ chapterId }) => chapterId === id);
        const left = findNext(its);
        const done = its.filter(({ isDone, isKnown }) => isDone || isKnown).length;
        const isNext = its.some((lesson) => lesson.id === nextId);

        return {
          children: (
            <PictureCards>
              {its.map((lesson) => (
                <LessonCard key={lesson.id} lesson={lesson} {...ofCourse} />
              ))}
            </PictureCards>
          ),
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
            left && done > 0
              ? t("{done, number} of {total, number}", { done, total: its.length })
              : undefined,
        };
      })}
    />
  );
}
