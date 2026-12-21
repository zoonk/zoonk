"use client";

import { useCourseGoal } from "@/components/catalog/course-progress";
import { type CourseLevel } from "@zoonk/db/enums";
import { StatusMark } from "@zoonk/learn/_components/status-mark";
import { useExtracted } from "next-intl";
import { useEffect, useRef } from "react";
import { type CourseTone } from "./course-tone";
import { openChapter } from "./outline-more";

function useHereLabel(): string {
  const t = useExtracted();

  return t({
    description: "On a course's outline, marks the chapter or level the learner's plan is at",
    message: "You are here",
  });
}

/**
 * A chapter's number, or on the chapter of the next lesson in the learner's plan the mark the plan
 * shows where the learner is. That chapter's row opens, and a fold hiding it unfolds, so it shows.
 */
export function OutlineChapterNumber({
  chapterId,
  courseId,
  number,
  tone,
}: {
  chapterId: string;
  courseId: string;
  number: string;
  tone: CourseTone;
}) {
  const isHere = useCourseGoal(courseId)?.courseChapterId === chapterId;
  const mark = useRef<HTMLElement>(null);

  useEffect(() => {
    const chapter = mark.current?.closest("[data-chapter]");

    if (isHere && chapter) {
      openChapter(chapter);
    }
  }, [isHere]);

  return (
    <i className="st-chapter-number" data-tone={isHere ? undefined : tone} ref={mark}>
      {isHere ? <StatusMark status="next" /> : number}
    </i>
  );
}

/** Spoken after the name of the chapter the learner's plan is at, whose mark is only drawn. */
export function OutlineChapterHere({
  chapterId,
  courseId,
}: {
  chapterId: string;
  courseId: string;
}) {
  const label = useHereLabel();

  if (useCourseGoal(courseId)?.courseChapterId !== chapterId) {
    return null;
  }

  return <span className="sr-only"> {label}</span>;
}

/** A level's mark while the next lesson in the learner's plan is at that level but not in a chapter yet. */
export function OutlineLevelHere({ courseId, level }: { courseId: string; level: CourseLevel }) {
  const label = useHereLabel();
  const goal = useCourseGoal(courseId);

  if (goal?.courseChapterId !== null || goal.courseLevel !== level) {
    return null;
  }

  return <StatusMark className="ms-3 inline-flex align-middle" label={label} status="next" />;
}
