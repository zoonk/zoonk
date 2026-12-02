"use client";

import { getLessonAgainHref } from "@/lib/public/public-hrefs";
import { saveLessonIn } from "@/lib/saved-lessons/save-lesson";
import { type SavedLesson } from "@zoonk/core/saved-lessons/contract";
import {
  type SavedLessonsCompleted,
  type SavedLessonsHrefs,
  SavedLessonsScreen,
} from "@zoonk/learn/saved-lessons/saved-lessons-screen";
import { useMemo } from "react";

const PAGE = "/saved-lessons";

const HREFS: SavedLessonsHrefs = {
  back: "/today",
  completed: "/completed-lessons",
  lesson: (lessonId) => getLessonAgainHref({ lessonId, origin: PAGE }),
};

export function SavedLessonsClient({
  completed,
  goalId,
  lessons,
}: {
  completed: SavedLessonsCompleted;
  goalId: string;
  lessons: SavedLesson[];
}) {
  const save = useMemo(() => saveLessonIn(goalId), [goalId]);
  return <SavedLessonsScreen completed={completed} hrefs={HREFS} lessons={lessons} save={save} />;
}
