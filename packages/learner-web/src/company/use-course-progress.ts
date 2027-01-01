"use client";

import { type CompanyCourse, type CourseLesson } from "@zoonk/core/brands/lessons/company-course";
import { listCourseLessons } from "@zoonk/core/brands/lessons/course-lessons";
import { useFinishedLessons } from "./finished-lessons";

export type CoursePart = { id: string; share: number };

const shareOf = (lessons: readonly CourseLesson[], finished: ReadonlySet<string>) =>
  lessons.filter(({ id }) => finished.has(id)).length / lessons.length;

/** How far someone is, as this device knows it: nobody needs an account to come back to a course. */
export function useCourseProgress({ chapters }: Pick<CompanyCourse, "chapters">) {
  const finished = useFinishedLessons();
  const lessons = listCourseLessons({ chapters });
  const next = lessons.find(({ id }) => !finished.has(id)) ?? null;

  const parts = chapters.map(({ id, lessons: inChapter }) => ({
    id,
    share: shareOf(inChapter, finished),
  }));

  return {
    finished,
    isStarted: parts.some(({ share }) => share > 0),
    lessons,
    /** Null once every lesson is finished. */
    next,
    /** Its chapters, each as far as someone is in it. */
    parts,
  };
}

export type CourseProgress = ReturnType<typeof useCourseProgress>;
